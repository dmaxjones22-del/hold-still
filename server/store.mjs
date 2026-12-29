// Where rooms live. One long-running server keeps them in memory. On a host that runs several server instances,
// players in one room can be connected to different instances, so rooms live in Postgres and instances
// pass messages to each other with LISTEN/NOTIFY.
import { randomUUID } from 'node:crypto';
import pg from 'pg';

/** Postgres refuses NOTIFY payloads of 8000 bytes or more. */
const NOTIFY_CHUNK = 7000;
const ROOM_LIFETIME = '6 hours';
/** Across all instances, so nobody can fill the database with rooms. */
const MAX_ROOMS = 2000;

export class MemoryStore {
  constructor() {
    this.kind = 'memory';
    this.instance = randomUUID().slice(0, 8);
    this.rooms = new Map();
  }

  async ready() { return true; }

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

  publish() {}

  async close() {}
}

export class PostgresStore {
  constructor({ url, listenUrl = url, onMessage }) {
    this.kind = 'postgres';
    this.instance = randomUUID().slice(0, 8);
    this.onMessage = onMessage;
    this.listenUrl = listenUrl;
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
