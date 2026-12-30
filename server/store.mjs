// Where rooms live. One long-running server keeps them in memory. On a host that runs several server instances,
// players in one room can be connected to different instances, so rooms live in Postgres and instances
// pass messages to each other with LISTEN/NOTIFY.
import { createHmac, randomUUID } from 'node:crypto';
import pg from 'pg';
import { SlidingWindow } from './limits.mjs';

/** Postgres refuses NOTIFY payloads of 8000 bytes or more. */
const NOTIFY_CHUNK = 7000;
const ROOM_LIFETIME = '6 hours';
/** Across all instances, so nobody can fill the database with rooms. */
const MAX_ROOMS = 2000;
/** Joins with a wrong code that one address gets per window, across all instances. */
const FAILED_JOINS = 20;
const FAILED_JOINS_MS = 60_000;

export class MemoryStore {
  constructor() {
    this.kind = 'memory';
    this.instance = randomUUID().slice(0, 8);
    this.rooms = new Map();
    this.failedJoins = new SlidingWindow(FAILED_JOINS, FAILED_JOINS_MS);
  }

  async ready() { return true; }

  async get(code) {
    const room = this.rooms.get(code);
    return room ? structuredClone(room) : null;
  }

  async create(code, room) {
    if (this.rooms.has(code) || this.rooms.size >= MAX_ROOMS) return false;
    this.rooms.set(code, structuredClone(room));
    return true;
  }

  /** Runs `change` on the room (null if missing). It returns the new room, or null to delete it. */
  async update(code, change) {
    const current = this.rooms.get(code);
    const next = change(current ? structuredClone(current) : null);
    if (next) this.rooms.set(code, structuredClone(next));
    else this.rooms.delete(code);
  }

  /**
   * Counts a join from this address as failed before it is tried, so attempts made at the same moment can't all slip
   * under the limit. Returns false if the address has used up its allowance. Call `forgiveJoin` if the room exists.
   */
  async countJoin(ip) {
    if (this.failedJoins.blocked(ip)) return false;
    this.failedJoins.add(ip);
    return true;
  }

  async forgiveJoin(ip) { this.failedJoins.undo(ip); }

  sweep() { this.failedJoins.sweep(); }

  publish() {}

  async close() {}
}

export class PostgresStore {
  constructor({ url, listenUrl = url, onMessage }) {
    this.kind = 'postgres';
    this.instance = randomUUID().slice(0, 8);
    this.onMessage = onMessage;
    this.listenUrl = listenUrl;
    // Keeps visitors' addresses out of the database. Every instance has the same URL, so they agree on the hash.
    this.hashAddress = (ip) => createHmac('sha256', url).update(ip).digest('base64url');
    this.pool = new pg.Pool({ connectionString: url, max: 5 });
    this.pool.on('error', (err) => console.error('room store pool:', err.message));
    this.parts = new Map();
    this.publishing = Promise.resolve(); // one query at a time, in order
    this.nextMessage = 1;
  }

  /** Opens the LISTEN connection if it isn't open. It is also the one that publishes, which keeps messages in order. */
  ready() {
    this.connecting ??= this.#listen().catch((err) => {
      this.connecting = null;
      throw err;
    });
    return this.connecting;
  }

  async #listen() {
    const client = new pg.Client({ connectionString: this.listenUrl, keepAlive: true });
    const lost = () => {
      if (this.client !== client) return;
      this.client = null;
      this.connecting = null;
      if (!this.closed) setTimeout(() => this.ready().catch(() => {}), 500).unref();
    };
    client.on('error', (err) => {
      console.error('room store listener:', err.message);
      lost();
    });
    client.on('end', lost);
    client.on('notification', ({ payload }) => this.#receive(payload));
    await client.connect();
    await client.query(`LISTEN hs_${this.instance}`);
    this.client = client;
    return true;
  }

  async get(code) {
    const { rows } = await this.pool.query('select data from rooms where code = $1', [code]);
    return rows[0]?.data ?? null;
  }

  async create(code, room) {
    await this.pool.query(`delete from rooms where updated_at < now() - interval '${ROOM_LIFETIME}'`);
    const { rowCount } = await this.pool.query(
      'insert into rooms (code, data) select $1, $2::jsonb where (select count(*) from rooms) < $3 on conflict (code) do nothing',
      [code, JSON.stringify(room), MAX_ROOMS],
    );
    return rowCount === 1;
  }

  async update(code, change) {
    const client = await this.pool.connect();
    try {
      await client.query('begin');
      const { rows } = await client.query('select data from rooms where code = $1 for update', [code]);
      const next = change(rows[0]?.data ?? null);
      if (next) await client.query('update rooms set data = $2, updated_at = now() where code = $1', [code, JSON.stringify(next)]);
      else await client.query('delete from rooms where code = $1', [code]);
      await client.query('commit');
    } catch (err) {
      await client.query('rollback').catch(() => {});
      throw err;
    } finally {
      client.release();
    }
  }

  /** See MemoryStore. One statement, so instances can't both take the last attempt. */
  async countJoin(ip) {
    const { rows } = await this.pool.query(
      `insert into failed_joins as f (address, attempts) values ($1, 1)
       on conflict (address) do update set
         attempts = case when f.started_at < now() - $2 * interval '1 ms' then 1 else least(f.attempts, $3) + 1 end,
         started_at = case when f.started_at < now() - $2 * interval '1 ms' then now() else f.started_at end
       returning attempts`,
      [this.hashAddress(ip), FAILED_JOINS_MS, FAILED_JOINS],
    );
    return rows[0].attempts <= FAILED_JOINS;
  }

  async forgiveJoin(ip) {
    await this.pool.query('update failed_joins set attempts = greatest(attempts - 1, 0) where address = $1', [this.hashAddress(ip)]);
  }

  sweep() {
    if (Date.now() - (this.sweptAt ?? 0) < FAILED_JOINS_MS) return;
    this.sweptAt = Date.now();
    this.pool.query(
      `delete from failed_joins where address in
         (select address from failed_joins where started_at < now() - $1 * interval '1 ms' for update skip locked)`,
      [FAILED_JOINS_MS],
    ).catch((err) => console.error('failed joins sweep:', err.message));
  }

  publish(instance, message) {
    // Escaped to ASCII, so a chunk's length is its size in bytes and no character is split.
    const text = JSON.stringify(message).replace(/[\u007f-\uffff]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
    const id = `${this.instance}.${this.nextMessage++}`;
    const count = Math.ceil(text.length / NOTIFY_CHUNK);
    for (let i = 0; i < count; i++) {
      const payload = `${id}|${i}|${count}|${text.slice(i * NOTIFY_CHUNK, (i + 1) * NOTIFY_CHUNK)}`;
      this.publishing = this.publishing
        .then(() => this.ready())
        .then(() => this.client.query('select pg_notify($1, $2)', [`hs_${instance}`, payload]))
        .catch((err) => console.error('room store publish:', err.message));
    }
  }

  #receive(payload) {
    const [id, index, count] = payload.split('|', 3);
    const body = payload.slice(id.length + index.length + count.length + 3);
    const parts = this.parts.get(id) ?? [];
    parts[Number(index)] = body;
    if (parts.filter((part) => part !== undefined).length < Number(count)) {
      this.parts.set(id, parts);
      if (this.parts.size > 200) this.parts.delete(this.parts.keys().next().value);
      return;
    }
    this.parts.delete(id);
    this.onMessage(JSON.parse(parts.join('')));
  }

  async close() {
    this.closed = true;
    await this.client?.end().catch(() => {});
    await this.pool.end().catch(() => {});
  }
}

export function openStore({ onMessage }) {
  const url = process.env.DATABASE_URL?.trim();
  if (!url) return new MemoryStore();
  // LISTEN needs a direct connection; a transaction pooler would drop it.
  return new PostgresStore({ url, listenUrl: process.env.DATABASE_URL_UNPOOLED?.trim() || url, onMessage });
}
