import assert from 'node:assert/strict';
import { test } from 'node:test';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { randomBytes } from 'node:crypto';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import mongoose from 'mongoose';
import sharp from 'sharp';

test('complete reporting API workflow', { skip: !process.env.TEST_MONGODB_URI, timeout: 120000 }, async t => {
  const uri = new URL(process.env.TEST_MONGODB_URI!);
  uri.pathname = `/tracenet_reports_test_${randomBytes(8).toString('hex')}`;
  const storage = await mkdtemp(join(tmpdir(), 'tracenet-reports-'));
  const socket = createServer().listen(0, '127.0.0.1');
  await once(socket, 'listening');
  const address = socket.address(); assert.ok(address && typeof address !== 'string');
  const port = address.port;
  await new Promise<void>(resolve => socket.close(() => resolve()));
  const origin = 'http://localhost:5174';
  const environment = { ...process.env, NODE_ENV: 'test', MONGODB_URI: uri.toString(), JWT_SECRET: randomBytes(32).toString('hex'), PORT: String(port), UPLOAD_DIR: storage, CORS_ORIGINS: origin };
  const cwd = new URL('../', import.meta.url);
  const db = await mongoose.createConnection(uri.toString()).asPromise();
  const init = spawn(process.execPath, ['dist/scripts/initDatabase.js'], { cwd, env: environment, stdio: 'ignore' });
  assert.equal((await once(init, 'exit'))[0], 0);
  const child = spawn(process.execPath, ['dist/server.js'], { cwd, env: environment, stdio: ['ignore', 'pipe', 'pipe'] });
  let output = ''; child.stdout!.on('data', data => output += data); child.stderr!.on('data', data => output += data);
  const base = `http://localhost:${port}/api`;
  const request = (path: string, cookie = '', method = 'GET', body?: unknown) => fetch(base + path, {
    method, headers: { Origin: origin, 'X-Requested-With': 'TRACENET', ...(cookie ? { Cookie: cookie } : {}), ...(body instanceof FormData ? {} : { 'Content-Type': 'application/json' }) },
    body: body === undefined ? undefined : body instanceof FormData ? body : JSON.stringify(body),
  });
  async function status(response: Response, expected: number) {
    assert.equal(response.status, expected, await response.clone().text());
    return response;
  }
  const png = await sharp({ create: { width: 8, height: 8, channels: 3, background: '#2563eb' } }).png().toBuffer();
  function multipart(data: unknown, files: { name: string; type: string; buffer: Buffer }[] = [{ name: 'report.png', type: 'image/png', buffer: png }]) {
    const form = new FormData(); form.append('data', JSON.stringify(data));
    for (const file of files) form.append('images', new Blob([new Uint8Array(file.buffer)], { type: file.type }), file.name);
    return form;
  }
  try {
    let ready = false;
    for (let n = 0; n < 100; n++) {
      try { if ((await request('/health')).ok) { ready = true; break } } catch {}
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    assert.ok(ready, output);
    async function register(email: string) {
      const response = await status(await request('/auth/register', '', 'POST', { name: 'Report Tester', email, password: 'Reporting-test-password-498!' }), 201);
      return { cookie: response.headers.get('set-cookie')!.split(';')[0], user: (await response.json()).user };
    }
    const owner = await register('reporter@example.com');
    const stranger = await register('other@example.com');
    const admin = await register('admin@example.com');
    await db.collection('users').updateOne({ _id: new mongoose.Types.ObjectId(admin.user.id) }, { $set: { role: 'Admin' } });
    const categories = await (await status(await request('/categories', owner.cookie), 200)).json();
    assert.equal(categories.categories.length, 7);
    const details = { title: 'Blue campus backpack', reportType: 'Lost', description: 'A blue backpack with a red strap.', categoryId: categories.categories[0].id, location: { name: 'KUST Central Library' }, occurredAt: '2025-01-01T10:00:00Z', privateDetails: { serialNumber: 'PRIVATE-ONLY', characteristics: 'Private mark on the inside.' } };
    let report: any; let imageUrl = '';
    await t.test('creates Lost and Found reports with verified images and persistent details', async () => {
      report = (await (await status(await request('/items', owner.cookie, 'POST', multipart(details)), 201)).json()).item;
      assert.equal(report.reportType, 'Lost'); assert.equal(report.reporter.id, owner.user.id);
      assert.equal(report.images.length, 1); assert.equal(report.privateDetails.serialNumber, 'PRIVATE-ONLY');
      imageUrl = report.images[0].url.slice(4);
      const image = await status(await request(imageUrl, stranger.cookie), 200);
      assert.equal(image.headers.get('content-type'), 'image/webp');
      assert.ok((await image.arrayBuffer()).byteLength);
      const found = (await (await status(await request('/items', stranger.cookie, 'POST', { ...details, reportType: 'Found', title: 'Found library notebook' }), 201)).json()).item;
      assert.equal(found.reportType, 'Found');
      assert.equal((await db.collection('items').findOne({ _id: new mongoose.Types.ObjectId(report.id) }))!.title, details.title);
      await status(await request('/items', owner.cookie, 'POST', { ...details, title: 'Second lost report' }), 201);
    });
    await t.test('search, filters, pagination and My Reports use database records', async () => {
      const browse = await (await request('/items?limit=1', stranger.cookie)).json();
      assert.equal(browse.total, 3); assert.equal(browse.items.length, 1); assert.equal(browse.pages, 3);
      const page2 = await (await request('/items?limit=1&page=2', stranger.cookie)).json();
      assert.notEqual(page2.items[0].id, browse.items[0].id);
      assert.equal((await (await request('/items?reportType=Found', owner.cookie)).json()).total, 1);
      assert.equal((await (await request('/items?q=blue', owner.cookie)).json()).total, 3);
      assert.equal((await (await request('/items?q=%5B.*%5D', owner.cookie)).json()).total, 0);
      assert.equal((await (await request('/items/mine', owner.cookie)).json()).total, 2);
      assert.equal((await (await request('/items/mine', stranger.cookie)).json()).total, 1);
      await status(await request('/items?page=-1', owner.cookie), 400);
      await status(await request('/items?categoryId=invalid', owner.cookie), 400);
      await status(await request('/items?status=Archived', owner.cookie), 400);
    });
    await t.test('authentication, privacy and ownership are enforced', async () => {
      await status(await request('/items'), 401);
      await status(await request('/categories'), 401);
      await status(await request(imageUrl), 401);
      await status(await request('/items/admin', owner.cookie), 403);
      await status(await request('/items/stats', owner.cookie), 403);
      await status(await request(`/items/${report.id}`, stranger.cookie, 'PATCH', { title: 'Not allowed' }), 403);
      await status(await request(`/items/${report.id}`, stranger.cookie, 'DELETE', {}), 403);
      const publicItem = (await (await request(`/items/${report.id}`, stranger.cookie)).json()).item;
      assert.equal(publicItem.privateDetails, undefined); assert.equal(publicItem.canManage, false);
      assert.equal(publicItem.reporter.email, undefined);
      const list = JSON.stringify(await (await request('/items', stranger.cookie)).json());
      assert.ok(!list.includes('PRIVATE-ONLY'));
    });
    await t.test('accepts the exact six-image limit and cleans all six on deletion', async () => {
      const response = await status(await request('/items', owner.cookie, 'POST', multipart(details, Array.from({ length: 6 }, () => ({ name: 'image.png', type: 'image/png', buffer: png })))), 201);
      const six = (await response.json()).item;
      assert.equal(six.images.length, 6);
      await status(await request(`/items/${six.id}`, owner.cookie, 'DELETE', {}), 204);
      assert.equal((await readdir(storage)).length, 1);
    });
    await t.test('rejects unsupported fields, invalid categories/dates and invalid image content', async () => {
      const count = await db.collection('items').countDocuments();
      const originalFiles = await readdir(storage);
      await status(await request('/items', owner.cookie, 'POST', { ...details, reporterId: stranger.user.id }), 400);
      await status(await request('/items', owner.cookie, 'POST', { ...details, status: 'Recovered' }), 400);
      await status(await request('/items', owner.cookie, 'POST', { ...details, categoryId: new mongoose.Types.ObjectId().toString() }), 400);
      await status(await request('/items', owner.cookie, 'POST', { ...details, occurredAt: '2999-01-01' }), 400);
      await status(await request('/items', owner.cookie, 'POST', multipart(details, [{ name: 'fake.png', type: 'image/png', buffer: Buffer.from('not an image') }])), 400);
      await status(await request('/items', owner.cookie, 'POST', multipart(details, [{ name: 'script.svg', type: 'image/svg+xml', buffer: Buffer.from('<svg/>') }])), 400);
      await status(await request('/items', owner.cookie, 'POST', multipart(details, [{ name: 'too-big.png', type: 'image/png', buffer: Buffer.alloc(10 * 1024 * 1024 + 1) }])), 413);
      await status(await request('/items', owner.cookie, 'POST', multipart(details, Array.from({ length: 7 }, () => ({ name: 'image.png', type: 'image/png', buffer: png })))), 400);
      assert.deepEqual(await readdir(storage), originalFiles);
      assert.equal(await db.collection('items').countDocuments(), count);
    });
    await t.test('edits details and replaces/removes images without orphaning files', async () => {
      await status(await request(`/items/${report.id}`, owner.cookie, 'PATCH', { retainImageKeys: ['not-owned.webp'] }), 400);
      const edited = (await (await status(await request(`/items/${report.id}`, owner.cookie, 'PATCH', multipart({ title: 'Edited campus backpack', retainImageKeys: [] })), 200)).json()).item;
      assert.equal(edited.title, 'Edited campus backpack');
      assert.notEqual(edited.images[0].key, report.images[0].key);
      await status(await request(imageUrl, owner.cookie), 404);
      assert.equal((await readdir(storage)).length, 1);
      imageUrl = edited.images[0].url.slice(4);
      await status(await request(`/items/${report.id}`, owner.cookie, 'PATCH', { reportType: 'Found' }), 400);
    });
    await t.test('reporter status and Admin moderation are persisted and protect images', async () => {
      await status(await request(`/items/${report.id}/status`, owner.cookie, 'PATCH', { status: 'Recovered' }), 200);
      assert.equal((await (await request('/items?status=Recovered', stranger.cookie)).json()).total, 1);
      await status(await request(`/items/${report.id}/status`, owner.cookie, 'PATCH', { moderationStatus: 'Hidden' }), 403);
      await status(await request(`/items/${report.id}/status`, admin.cookie, 'PATCH', { moderationStatus: 'Hidden', moderationReason: 'Review required' }), 200);
      await status(await request(`/items/${report.id}`, stranger.cookie), 404);
      await status(await request(imageUrl, stranger.cookie), 404);
      await status(await request(`/items/${report.id}`, owner.cookie), 200);
      await status(await request(imageUrl, admin.cookie), 200);
      assert.equal((await (await request('/items/admin?moderationStatus=Hidden', admin.cookie)).json()).total, 1);
      assert.equal((await (await request('/items/stats', admin.cookie)).json()).total, 3);
      await status(await request(`/items/${report.id}/status`, admin.cookie, 'PATCH', { moderationStatus: 'Visible', status: 'Active' }), 200);
    });
    await t.test('delete removes listings and media but preserves referenced history', async () => {
      await status(await request(`/items/${report.id}`, owner.cookie, 'DELETE', {}), 204);
      await status(await request(`/items/${report.id}`, admin.cookie), 404);
      await status(await request(imageUrl, owner.cookie), 404);
      assert.equal((await readdir(storage)).length, 0);
      const stored = await db.collection('items').findOne({ _id: new mongoose.Types.ObjectId(report.id) });
      assert.ok(stored!.deletedAt); assert.equal(stored!.status, 'Archived');
      assert.equal((await (await request('/items/admin', admin.cookie)).json()).total, 2);
      await status(await request('/items/not-an-id', owner.cookie), 400);
      await status(await request(`/items/${new mongoose.Types.ObjectId()}`, owner.cookie), 404);
    });
  } finally {
    if (child.exitCode === null && child.signalCode === null) { const exited = once(child, 'exit'); child.kill('SIGTERM'); await exited }
    await db.dropDatabase(); await db.close(); await rm(storage, { recursive: true, force: true });
  }
});
