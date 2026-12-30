// Account storage: Postgres when DATABASE_URL is set, otherwise a JSON file for local dev and tests.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import pg from 'pg';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SCRYPT_N = 16384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const KEYLEN = 32;

export function hashPassword(password) {
  const salt = randomBytes(16);
  const derived = scryptSync(password, salt, KEYLEN, { N: SCRYPT_N, r: SCRYPT_R, p: SCRYPT_P });
  return `scrypt$${SCRYPT_N}$${SCRYPT_R}$${SCRYPT_P}$${salt.toString('base64url')}$${derived.toString('base64url')}`;
}

export function verifyPassword(password, stored) {
  const parts = String(stored).split('$');
  if (parts.length !== 6 || parts[0] !== 'scrypt') return false;
  const N = Number(parts[1]);
  const r = Number(parts[2]);
  const p = Number(parts[3]);
  const salt = Buffer.from(parts[4], 'base64url');
  const expected = Buffer.from(parts[5], 'base64url');
  const derived = scryptSync(password, salt, expected.length, { N, r, p });
  return expected.length === derived.length && timingSafeEqual(expected, derived);
}

export function cleanUsername(raw) {
  const u = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  if (!/^[a-z0-9_]{3,20}$/.test(u)) return null;
  return u;
}

export class FileAccountStore {
  constructor(filePath) {
    this.filePath = filePath;
    this.data = { nextId: 1, users: {} };
    this.load();
  }

  load() {
    try {
      if (fs.existsSync(this.filePath)) {
        this.data = JSON.parse(fs.readFileSync(this.filePath, 'utf8'));
      }
    } catch {
      this.data = { nextId: 1, users: {} };
    }
    if (!this.data.users) this.data.users = {};
    if (!this.data.nextId) this.data.nextId = 1;
  }

  persist() {
    const dir = path.dirname(this.filePath);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(this.filePath, JSON.stringify(this.data));
  }

  async ready() { return true; }

  async createUser(username, passwordHash) {
    if (this.data.users[username]) return { ok: false, reason: 'exists' };
    const id = this.data.nextId++;
    this.data.users[username] = { id, passwordHash, profile: {} };
    this.persist();
    return { ok: true, id, username };
  }

  async findByUsername(username) {
    const row = this.data.users[username];
    return row ? { id: row.id, username, passwordHash: row.passwordHash, profile: row.profile ?? {} } : null;
  }

  async findById(id) {
    for (const [username, row] of Object.entries(this.data.users)) {
      if (row.id === id) return { id: row.id, username, passwordHash: row.passwordHash, profile: row.profile ?? {} };
    }
    return null;
  }

  async saveProfile(id, profile) {
    for (const row of Object.values(this.data.users)) {
      if (row.id !== id) continue;
      row.profile = profile;
      this.persist();
      return true;
    }
    return false;
  }
}

export class PgAccountStore {
  constructor(url) {
    this.pool = new pg.Pool({ connectionString: url, max: 4 });
    this.pool.on('error', (err) => console.error('account store pool:', err.message));
  }

  async ready() {
    await this.pool.query('select 1');
    return true;
  }

  async close() { await this.pool.end(); }

  async createUser(username, passwordHash) {
    try {
      const { rows } = await this.pool.query(
        'insert into hold_still_accounts (username, password_hash, profile) values ($1, $2, $3) returning id',
        [username, passwordHash, {}],
      );
      return { ok: true, id: Number(rows[0].id), username };
    } catch (error) {
      if (error.code === '23505') return { ok: false, reason: 'exists' };
      throw error;
    }
  }

  async findByUsername(username) {
    const { rows } = await this.pool.query(
      'select id, username, password_hash, profile from hold_still_accounts where lower(username) = lower($1)',
      [username],
    );
    const row = rows[0];
    if (!row) return null;
    return { id: Number(row.id), username: row.username, passwordHash: row.password_hash, profile: row.profile ?? {} };
  }

  async findById(id) {
    const { rows } = await this.pool.query(
      'select id, username, password_hash, profile from hold_still_accounts where id = $1',
      [id],
    );
    const row = rows[0];
    if (!row) return null;
    return { id: Number(row.id), username: row.username, passwordHash: row.password_hash, profile: row.profile ?? {} };
  }

  async saveProfile(id, profile) {
    const { rowCount } = await this.pool.query(
      'update hold_still_accounts set profile = $2, updated_at = now() where id = $1',
      [id, profile],
    );
    return rowCount > 0;
  }
}

export async function openAccountStore() {
  const url = process.env.DATABASE_URL?.trim();
  if (url) return new PgAccountStore(url);
  const file = process.env.ACCOUNT_STORE_PATH?.trim()
    || path.join(ROOT, 'data', 'accounts.json');
  return new FileAccountStore(file);
}