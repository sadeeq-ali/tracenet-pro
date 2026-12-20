import assert from 'node:assert/strict';
import { test } from 'node:test';
import { spawn, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { randomBytes } from 'node:crypto';
import { createServer } from 'node:net';
import mongoose from 'mongoose';
import bcrypt from 'bcrypt';

// Never use the application's database. Each run creates and drops only its own database.
const sourceUri = process.env.TEST_MONGODB_URI;
const root = new URL('../', import.meta.url);
const origin = 'http://localhost:5173';
const password = 'Example-test-password-482!';

async function freePort() {
  const server = createServer();
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  const port = address.port;
  await new Promise<void>((resolve) => server.close(() => resolve()));
  return port;
}

async function stop(child: ChildProcess) {
  if (child.exitCode !== null || child.signalCode !== null) return;
  const closed = once(child, 'exit');
  child.kill('SIGTERM');
  await closed;
}

test('authentication and roles against MongoDB', { skip: !sourceUri, timeout: 120000 }, async (t) => {
  const uri = new URL(sourceUri!);
  uri.pathname = `/tracenet_test_${randomBytes(8).toString('hex')}`;
  const db = await mongoose.createConnection(uri.toString()).asPromise();
  const port = await freePort();
  const base = `http://localhost:${port}/api`;
  const environment = { ...process.env, NODE_ENV: 'test', PORT: String(port), MONGODB_URI: uri.toString(), JWT_SECRET: randomBytes(32).toString('hex'), CORS_ORIGINS: origin };
  let server: ChildProcess | undefined;
  async function start(mode = 'test') {
    const child = spawn(process.execPath, ['dist/server.js'], { cwd: root, env: { ...environment, NODE_ENV: mode }, stdio: ['ignore', 'pipe', 'pipe'] });
    let output = '';
    child.stdout!.on('data', (data) => { output += data; });
    child.stderr!.on('data', (data) => { output += data; });
    for (let attempt = 0; attempt < 100; attempt++) {
      try { if ((await fetch(`${base}/health`)).ok) return child; } catch {}
      if (child.exitCode !== null) throw new Error(`Server exited: ${output}`);
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    await stop(child);
    throw new Error(`Server did not start: ${output}`);
  }
  const request = (path: string, body?: unknown, cookie?: string, extra: Record<string, string> = {}) => fetch(`${base}${path}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { Origin: origin, 'Content-Type': 'application/json', 'X-Requested-With': 'TRACENET', ...(cookie ? { Cookie: cookie } : {}), ...extra },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  function cookie(response: Response) {
    const header = response.headers.get('set-cookie');
    assert.ok(header);
    return header.split(';')[0];
  }
  async function seed(email: string) {
    const child = spawn(process.execPath, ['dist/scripts/seedAdmin.js'], { cwd: root, env: { ...environment, ADMIN_NAME: 'Test Administrator', ADMIN_EMAIL: email, ADMIN_PASSWORD: password }, stdio: ['ignore', 'pipe', 'pipe'] });
    const [code] = await once(child, 'exit');
    return code;
  }
  try {
    server = await start();
    let userCookie = '';
    let userId = '';
    await t.test('registers User, hashes password, and hides sensitive fields', async () => {
      const response = await request('/auth/register', { name: 'Test Person', email: ' PERSON@example.com ', password });
      assert.equal(response.status, 201);
      assert.match(response.headers.get('set-cookie')!, /HttpOnly/);
      assert.match(response.headers.get('set-cookie')!, /SameSite=Lax/);
      assert.doesNotMatch(response.headers.get('set-cookie')!, /Max-Age/);
      userCookie = cookie(response);
      const data = await response.json();
      assert.deepEqual(Object.keys(data.user).sort(), ['email', 'id', 'name', 'role']);
      assert.equal(data.user.role, 'User');
      assert.equal(data.user.email, 'person@example.com');
      userId = data.user.id;
      const stored = await db.collection('users').findOne({ email: 'person@example.com' });
      assert.ok(stored);
      assert.notEqual(stored.passwordHash, password);
      assert.equal(await bcrypt.compare(password, stored.passwordHash), true);
    });
    await t.test('handles duplicates, validation, malformed JSON and CSRF', async () => {
      assert.equal((await request('/auth/register', { name: 'Other Person', email: 'PERSON@example.com', password })).status, 409);
      assert.equal((await request('/auth/register', { name: 'New Person', email: 'new@example.com', password, role: 'Admin' })).status, 400);
      assert.equal((await request('/auth/register', { name: 'New Person', email: 'new@example.com', password: 'short' })).status, 400);
      assert.equal((await request('/auth/login', { email: { $ne: null }, password })).status, 400);
      assert.equal((await request('/auth/logout', {}, userCookie, { Origin: 'https://untrusted.example' })).status, 403);
      assert.equal((await request('/auth/logout', {}, userCookie, { 'X-Requested-With': '' })).status, 403);
      assert.equal((await request('/auth/logout', {}, userCookie, { Origin: '' })).status, 403);
      assert.equal((await fetch(`${base}/auth/login`, { method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json', 'X-Requested-With': 'TRACENET' }, body: '{bad' })).status, 400);
    });
    await t.test('retains sessions after server restart and protects Admin endpoints', async () => {
      assert.equal((await request('/auth/me', undefined, userCookie)).status, 200);
      assert.equal((await request('/auth/me')).status, 401);
      assert.equal((await request('/users')).status, 401);
      assert.equal((await request('/users', undefined, userCookie)).status, 403);
      assert.equal((await request('/auth/me', undefined, 'tracenet_session=invalid')).status, 401);
      await stop(server!);
      server = await start();
      assert.equal((await request('/auth/me', undefined, userCookie)).status, 200);
    });
    await t.test('rejects incorrect credentials and supports Remember me', async () => {
      const wrong = await request('/auth/login', { email: 'person@example.com', password: 'wrong-password' });
      const unknown = await request('/auth/login', { email: 'missing@example.com', password: 'wrong-password' });
      assert.equal(wrong.status, 401);
      assert.deepEqual(await wrong.json(), await unknown.json());
      const response = await request('/auth/login', { email: 'PERSON@example.com', password, rememberMe: true });
      assert.equal(response.status, 200);
      assert.match(response.headers.get('set-cookie')!, /Max-Age=2592000/);
      userCookie = cookie(response);
    });
    await t.test('logout revokes the session and clears the cookie', async () => {
      const response = await request('/auth/logout', {}, userCookie);
      assert.equal(response.status, 204);
      assert.match(response.headers.get('set-cookie')!, /Expires=Thu, 01 Jan 1970/);
      assert.equal((await request('/auth/me', undefined, userCookie)).status, 401);
      assert.equal((await request('/auth/logout', {})).status, 204);
    });
    await t.test('seed is repeatable, refuses promotion, and Admin can list users', async () => {
      assert.equal(await seed('admin@example.com'), 0);
      const first = await db.collection('users').findOne({ email: 'admin@example.com' });
      assert.equal(await seed('admin@example.com'), 0);
      assert.equal((await db.collection('users').findOne({ email: 'admin@example.com' }))!.passwordHash, first!.passwordHash);
      assert.equal(await seed('person@example.com'), 1);
      assert.equal((await db.collection('users').findOne({ email: 'person@example.com' }))!.role, 'User');
      const login = await request('/auth/login', { email: 'admin@example.com', password });
      const adminCookie = cookie(login);
      assert.equal((await login.json()).user.role, 'Admin');
      const users = await request('/users', undefined, adminCookie);
      assert.equal(users.status, 200);
      assert.ok((await users.json()).users.every((user: object) => !('passwordHash' in user)));
      // Role changes are enforced from MongoDB without waiting for JWT expiry.
      await db.collection('users').updateOne({ email: 'admin@example.com' }, { $set: { role: 'User' } });
      assert.equal((await request('/users', undefined, adminCookie)).status, 403);
    });
    await t.test('expired sessions and removed accounts cannot authenticate', async () => {
      const login = await request('/auth/login', { email: 'person@example.com', password });
      const saved = cookie(login);
      await db.collection('sessions').updateMany({ userId: new mongoose.Types.ObjectId(userId) }, { $set: { expiresAt: new Date(0) } });
      assert.equal((await request('/auth/me', undefined, saved)).status, 401);
      const again = cookie(await request('/auth/login', { email: 'person@example.com', password }));
      await db.collection('users').deleteOne({ _id: new mongoose.Types.ObjectId(userId) });
      assert.equal((await request('/auth/me', undefined, again)).status, 401);
    });
    await t.test('production cookies have Secure, HttpOnly and the host-only prefix', async () => {
      await stop(server!);
      server = await start('production');
      const response = await request('/auth/login', { email: 'admin@example.com', password });
      assert.equal(response.status, 200);
      const header = response.headers.get('set-cookie')!;
      assert.match(header, /^__Host-tracenet_session=/);
      assert.match(header, /; Secure/);
      assert.match(header, /; HttpOnly/);
      assert.doesNotMatch(header, /Domain=/);
      assert.equal((await request('/auth/me', undefined, cookie(response))).status, 200);
    });
    await t.test('rate limits repeated login attempts', async () => {
      let limited = false;
      for (let attempt = 0; attempt < 31; attempt++) {
        const response = await request('/auth/login', { email: 'invalid', password: 'x' });
        if (response.status === 429) { limited = true; break; }
      }
      assert.equal(limited, true);
    });
  } finally {
    if (server) await stop(server);
    await db.dropDatabase();
    await db.close();
  }
});
