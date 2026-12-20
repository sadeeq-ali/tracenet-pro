import assert from 'node:assert/strict';
import { test } from 'node:test';
import mongoose, { Types } from 'mongoose';
import { User, Session, Category, Item, Match, Claim, Conversation, Message, Notification, Recovery, Dispute, AuditLog, databaseModels } from '../src/models/index.js';

// These are in-memory validation fixtures. Nothing in this file connects to MongoDB.
const first = new Types.ObjectId();
const second = new Types.ObjectId();
const third = new Types.ObjectId();
const past = new Date('2025-01-01T10:00:00Z');
const item = () => ({ reporterId: first, reportType: 'Lost', title: 'Example item', description: 'A sufficiently detailed description.', categoryId: second, location: { name: 'Library' }, occurredAt: past });
const claim = () => ({ foundItemId: first, claimantId: second, evidence: { description: 'Private distinguishing details.' } });
const recovery = () => ({ claimId: first, foundItemId: second, ownerId: first, finderId: third });
const dispute = () => ({ openedBy: first, respondentId: second, targetModel: 'Item', targetId: third, reason: 'Ownership', description: 'Details for the authorized reviewer.' });
const file = () => ({ url: '/uploads/test.png', name: 'test.png', mimeType: 'image/png', sizeBytes: 100 });

const cases = [
  { name: 'User', create: () => new User({ name: 'Validation Only', email: 'validation@example.com', passwordHash: 'not-persisted' }) },
  { name: 'Session', create: () => new Session({ _id: '123e4567-e89b-42d3-a456-426614174000', userId: first, expiresAt: new Date(Date.now() + 60000) }) },
  { name: 'Category', create: () => new Category({ name: 'Electronics', slug: 'electronics' }) },
  { name: 'Item', create: () => new Item(item()) },
  { name: 'Match', create: () => new Match({ lostItemId: first, foundItemId: second, score: 94, source: 'Manual' }) },
  { name: 'Claim', create: () => new Claim(claim()) },
  { name: 'Conversation', create: () => new Conversation({ itemId: first, participantIds: [first, second] }) },
  { name: 'Message', create: () => new Message({ conversationId: first, senderId: second, body: 'Hello' }) },
  { name: 'Notification', create: () => new Notification({ recipientId: first, type: 'System', title: 'Notice', body: 'An account notification.' }) },
  { name: 'Recovery', create: () => new Recovery(recovery()) },
  { name: 'Dispute', create: () => new Dispute(dispute()) },
  { name: 'AuditLog', create: () => new AuditLog({ actorType: 'User', actorId: first, action: 'item.created', outcome: 'Success', summary: 'Report created.' }) },
];
for (const entry of cases) {
  test(`${entry.name}: valid document passes validation without database writes`, async () => {
    await entry.create().validate();
  });
}

async function invalid(document: mongoose.Document, path?: string) {
  await assert.rejects(document.validate(), (error: unknown) => {
    assert.ok(error instanceof mongoose.Error.ValidationError);
    if (path) assert.ok(error.errors[path], `Expected validation error on ${path}, got ${Object.keys(error.errors)}`);
    return true;
  });
}

test('all 12 models have the intended distinct collections and timestamps', () => {
  assert.deepEqual(databaseModels.map(model => model.collection.collectionName).sort(), ['users', 'sessions', 'items', 'categories', 'matches', 'claims', 'conversations', 'messages', 'notifications', 'recoveries', 'disputes', 'auditlogs'].sort());
  for (const model of databaseModels) {
    assert.ok(model.schema.path('createdAt'));
    assert.ok(model.schema.path('updatedAt'));
  }
  assert.equal(Session.schema.path('_id').instance, 'String');
  assert.equal(User.schema.path('passwordHash').options.select, false);
  assert.equal(Session.schema.path('expiresAt').options.expires, 0);
});

test('User role/default and Session required fields preserve authentication contracts', async () => {
  assert.equal(cases[0].create().get('role'), 'User');
  await invalid(new User({ name: 'Name', email: 'person@example.com', passwordHash: 'not-persisted', role: 'SuperAdmin' }), 'role');
  await invalid(new Session({ _id: 'session', userId: first }), 'expiresAt');
});

test('category rejects invalid slugs and duplicate aliases', async () => {
  await invalid(new Category({ name: 'Category', slug: 'has spaces' }), 'slug');
  await invalid(new Category({ name: 'Category', slug: 'category', aliases: ['Bags', 'bags'] }), 'aliases');
});

test('items share one collection but validate report type, status, dates, ObjectIds and location', async () => {
  await new Item({ ...item(), reportType: 'Found' }).validate();
  for (const [patch, path] of [
    [{ reportType: 'Other' }, 'reportType'], [{ status: 'Lost' }, 'status'],
    [{ categoryId: 'invalid-id' }, 'categoryId'], [{ occurredAt: new Date(Date.now() + 60000) }, 'occurredAt'],
    [{ location: {} }, 'location.name'], [{ status: 'Recovered' }, 'recoveredAt'], [{ status: 'Closed' }, 'closedAt'],
    [{ recoveredAt: new Date('2024-01-01') }, 'recoveredAt'],
  ] as const) await invalid(new Item({ ...item(), ...patch }), path);
});

test('item images, geographic coordinates and private projections are constrained', async () => {
  await new Item({ ...item(), images: [file()], location: { name: 'Library', point: { coordinates: [71.4, 33.5] } } }).validate();
  await invalid(new Item({ ...item(), images: Array.from({ length: 7 }, file) }), 'images');
  await invalid(new Item({ ...item(), images: [{ ...file(), mimeType: 'application/pdf' }] }), 'images');
  await invalid(new Item({ ...item(), location: { name: 'Library', point: { coordinates: [181, 91] } } }), 'location.point.coordinates');
  await invalid(new Item({ ...item(), images: [{ ...file(), url: 'javascript:alert(1)' }] }));
  assert.equal(Item.schema.path('privateDetails').options.select, false);
  assert.equal(Claim.schema.path('evidence').options.select, false);
  assert.equal(Dispute.schema.path('description').options.select, false);
});

test('matches reject self-pairs, out-of-range scores and incomplete reviews', async () => {
  await invalid(new Match({ lostItemId: first, foundItemId: first, score: 80, source: 'Manual' }), 'foundItemId');
  await invalid(new Match({ lostItemId: first, foundItemId: second, score: 101, source: 'Manual' }), 'score');
  await invalid(new Match({ lostItemId: first, foundItemId: second, score: 80, source: 'Manual', status: 'Reviewed' }), 'reviewedAt');
});

test('claims require private proof and independent decision attribution', async () => {
  await invalid(new Claim({ foundItemId: first, claimantId: second }), 'evidence');
  await invalid(new Claim({ ...claim(), lostItemId: first }), 'lostItemId');
  await invalid(new Claim({ ...claim(), status: 'Approved' }), 'reviewedAt');
  await invalid(new Claim({ ...claim(), status: 'Approved', reviewedBy: second, reviewedAt: past }), 'reviewedBy');
  await new Claim({ ...claim(), status: 'Approved', reviewedBy: third, reviewedAt: past }).validate();
});

test('conversation participant keys are independent of participant order', async () => {
  const a = new Conversation({ itemId: third, participantIds: [first, second] });
  const b = new Conversation({ itemId: third, participantIds: [second, first] });
  await a.validate();
  await b.validate();
  assert.equal(a.participantKey, b.participantKey);
  await invalid(new Conversation({ itemId: third, participantIds: [first, first] }), 'participantIds');
  await invalid(new Conversation({ itemId: third, participantIds: [first] }), 'participantIds');
});

test('messages need content and valid distinct recipient read receipts', async () => {
  await invalid(new Message({ conversationId: first, senderId: second }), 'body');
  await new Message({ conversationId: first, senderId: second, attachments: [file()] }).validate();
  await invalid(new Message({ conversationId: first, senderId: second, body: 'Hello', readBy: [{ userId: second, readAt: past }] }), 'readBy');
  await invalid(new Message({ conversationId: first, senderId: second, body: 'Hello', readBy: [{ userId: third, readAt: past }, { userId: third, readAt: past }] }), 'readBy');
});

test('notifications validate event types and linked entity types', async () => {
  await invalid(new Notification({ recipientId: first, type: 'Unknown', title: 'Notice', body: 'Body' }), 'type');
  await invalid(new Notification({ recipientId: first, type: 'System', title: 'Notice', body: 'Body', relatedEntity: { model: 'Unknown', id: second } }), 'relatedEntity.model');
});

test('recoveries require distinct users, arranged handoff details, and return confirmations', async () => {
  await invalid(new Recovery({ ...recovery(), finderId: first }), 'finderId');
  await invalid(new Recovery({ ...recovery(), status: 'Arranged' }), 'scheduledAt');
  await invalid(new Recovery({ ...recovery(), status: 'Returned', returnedAt: past }), 'returnedAt');
  await new Recovery({ ...recovery(), status: 'Closed', ownerConfirmedAt: past, finderConfirmedAt: past, returnedAt: past, closedAt: past }).validate();
});

test('disputes validate targets and prevent participants from deciding the outcome', async () => {
  await invalid(new Dispute({ ...dispute(), targetModel: 'User' }), 'targetModel');
  await invalid(new Dispute({ ...dispute(), respondentId: first }), 'respondentId');
  await invalid(new Dispute({ ...dispute(), status: 'Resolved' }), 'resolution');
  await invalid(new Dispute({ ...dispute(), status: 'Resolved', resolvedBy: first, resolvedAt: past, resolution: 'Resolved' }), 'resolvedBy');
});

test('audit logs require actor attribution and reject unknown fields', async () => {
  await invalid(new AuditLog({ actorType: 'User', action: 'item.created', outcome: 'Success', summary: 'Created' }), 'actorId');
  await invalid(new AuditLog({ actorType: 'System', actorId: first, action: 'item.created', outcome: 'Success', summary: 'Created' }), 'actorId');
  assert.throws(() => new AuditLog({ actorType: 'System', action: 'item.created', outcome: 'Success', summary: 'Created', password: 'never-store-this' }), mongoose.Error.StrictModeError);
});

test('database-enforced uniqueness is explicitly declared for important relationships', () => {
  const hasUnique = (schema: mongoose.Schema, key: Record<string, number>) => schema.indexes().some(([fields, options]) => JSON.stringify(fields) === JSON.stringify(key) && options.unique);
  assert.ok(hasUnique(Match.schema, { lostItemId: 1, foundItemId: 1 }));
  assert.ok(hasUnique(Claim.schema, { foundItemId: 1, claimantId: 1 }));
  assert.ok(hasUnique(Conversation.schema, { itemId: 1, participantKey: 1 }));
  assert.ok(hasUnique(Recovery.schema, { claimId: 1 }));
  assert.ok(Claim.schema.indexes().some(([, options]) => options.name === 'one_approved_claim_per_found_item' && options.partialFilterExpression?.status === 'Approved'));
});
