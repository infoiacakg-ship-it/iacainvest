import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';

const code = await readFile(new URL('../dist/selfhost/index.js', import.meta.url), 'utf8');
const {default: app} = await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'));

class Bucket {
  data = new Map(); next = 1;
  async get(key) { const o = this.data.get(key); return o ? {etag: o.etag, json: async () => JSON.parse(o.value), text: async () => o.value} : null; }
  async put(key, value, options = {}) { const o = this.data.get(key), c = options.onlyIf; if (c?.etagDoesNotMatch === '*' && o) return null; if (c?.etagMatches && o?.etag !== c.etagMatches) return null; const etag = String(this.next++); this.data.set(key, {value, etag}); return {etag}; }
  async delete(key) { this.data.delete(key); }
  async list({prefix, cursor, limit = 50}) { const all = [...this.data.keys()].filter(k => k.startsWith(prefix)).sort(), start = Number(cursor || 0); return {objects: all.slice(start, start + limit).map(key => ({key})), truncated: start + limit < all.length, cursor: String(start + limit)}; }
}

const TOKEN = 'x'.repeat(40);
const origin = 'https://iaca-test.example.workers.dev';
const json = {'content-type': 'application/json', origin};

// 1. Forged platform headers are ignored when setup is disabled.
{
  const bucket = new Bucket(), env = {BUCKET: bucket, ADMIN_BOOTSTRAP_EMAIL: 'owner@example.com'};
  const forged = {...json, 'oai-authenticated-user-id': 'attacker', 'oai-authenticated-user-email': 'owner@example.com'};
  assert.equal((await app.fetch(new Request(origin + '/api/admin/enroll', {method: 'POST', headers: forged, body: '{}'}), env)).status, 403, 'forged enroll rejected');
  assert.equal(bucket.data.has('auth/owner.json'), false);
  assert.equal((await app.fetch(new Request(origin + '/api/admin/settings', {headers: forged}), env)).status, 403, 'forged admin read rejected');
  assert.equal((await app.fetch(new Request(origin + '/owner-setup'), env)).status, 404, 'setup disabled without token');
}

// 2. Forged headers are ignored even when setup is enabled; only the signed cookie works.
{
  const bucket = new Bucket(), env = {BUCKET: bucket, ADMIN_BOOTSTRAP_EMAIL: 'owner@example.com', ADMIN_SETUP_TOKEN: TOKEN};
  const forged = {...json, 'oai-authenticated-user-id': 'attacker', 'oai-authenticated-user-email': 'owner@example.com'};
  assert.equal((await app.fetch(new Request(origin + '/api/admin/enroll', {method: 'POST', headers: forged, body: '{}'}), env)).status, 403);
  const bad = await app.fetch(new Request(origin + '/owner-setup', {method: 'POST', headers: {origin}, body: new URLSearchParams({token: 'wrong'})}), env);
  assert.equal(bad.status, 403);
  assert.equal(bad.headers.get('Set-Cookie'), null);
  const good = await app.fetch(new Request(origin + '/owner-setup', {method: 'POST', headers: {origin}, body: new URLSearchParams({token: TOKEN})}), env);
  assert.equal(good.status, 303);
  const cookie = good.headers.get('Set-Cookie').split(';')[0];
  assert.match(cookie, /^__Host-iaca-owner-setup=\d+\.[0-9a-f]{64}$/);
  const enroll = await app.fetch(new Request(origin + '/api/admin/enroll', {method: 'POST', headers: {...json, cookie}, body: '{}'}), env);
  assert.equal(enroll.status, 200, 'owner enrolls with signed cookie');
  assert.equal(JSON.parse(bucket.data.get('auth/owner.json').value).userId, 'selfhost-owner');
  assert.equal((await app.fetch(new Request(origin + '/api/admin/settings', {headers: {cookie}}), env)).status, 200, 'owner can use admin');
  const tampered = cookie.replace(/.$/, c => c === '0' ? '1' : '0');
  assert.equal((await app.fetch(new Request(origin + '/api/admin/settings', {headers: {cookie: tampered}}), env)).status, 403, 'tampered cookie rejected');
  const expired = '__Host-iaca-owner-setup=1.' + 'a'.repeat(64);
  assert.equal((await app.fetch(new Request(origin + '/api/admin/settings', {headers: {cookie: expired}}), env)).status, 403, 'expired cookie rejected');
  // After the token secret is removed, the cookie no longer grants anything.
  const after = {BUCKET: bucket, ADMIN_BOOTSTRAP_EMAIL: 'owner@example.com'};
  assert.equal((await app.fetch(new Request(origin + '/api/admin/settings', {headers: {cookie}}), after)).status, 403, 'cookie dead without token');
}

// 3. Preview host is not indexed; public pages render.
{
  const env = {BUCKET: new Bucket()};
  const robots = await app.fetch(new Request(origin + '/robots.txt'), env);
  assert.match(await robots.text(), /Disallow: \//);
  const page = await app.fetch(new Request(origin + '/ru'), env);
  assert.equal(page.status, 200);
  assert.equal(page.headers.get('X-Robots-Tag'), 'noindex, nofollow');
  assert.match(await page.text(), /IACA/);
  const prod = await app.fetch(new Request('https://iacainvest.com/ru'), env);
  assert.equal(prod.status, 200);
  assert.notEqual(prod.headers.get('X-Robots-Tag'), 'noindex, nofollow');
}

console.log('selfhost tests passed');
