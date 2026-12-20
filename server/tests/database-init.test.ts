import assert from 'node:assert/strict';
import { test } from 'node:test';
import { randomBytes } from 'node:crypto';
import mongoose from 'mongoose';
import { databaseModels, Category } from '../src/models/index.js';
import { prepareReportCategories } from '../src/database/seedCategories.js';
import { initializeDatabase } from '../src/database/initialize.js';

// Opt-in, isolated database only. No fake users, reports, or other domain data are inserted.
test('database initialization is additive, repeatable and seeds categories only', { skip: !process.env.SCHEMA_TEST_MONGODB_URI, timeout: 60000 }, async () => {
  const uri = new URL(process.env.SCHEMA_TEST_MONGODB_URI!);
  uri.pathname = `/tracenet_schema_test_${randomBytes(8).toString('hex')}`;
  await mongoose.connect(uri.toString(), { autoCreate: false, autoIndex: false });
  try {
    // A fresh server prepares categories without requiring manual initialization.
    assert.equal(await prepareReportCategories(), 7);
    assert.equal(await Category.countDocuments({ isActive: true }), 7);
    assert.equal(await prepareReportCategories(), 0);
    const first = await initializeDatabase(() => {});
    assert.equal(first.collections, 12);
    assert.equal(first.categoriesInserted, 0);
    const before = await Category.find().sort({ slug: 1 }).lean();
    // Existing categories and custom indexes must not be overwritten or removed.
    await Category.updateOne({ slug: 'electronics' }, { $set: { description: 'Existing category description', isActive: false } });
    await Category.updateOne({ slug: 'bags-backpacks' }, { $set: { name: 'Bags', slug: 'legacy-bags' } });
    await Category.collection.createIndex({ description: 1 }, { name: 'keep_custom_index' });
    const edited = await Category.find().sort({ slug: 1 }).lean();
    assert.equal(await prepareReportCategories(), 0);
    assert.deepEqual(await Category.find().sort({ slug: 1 }).lean(), edited);
    const second = await initializeDatabase(() => {});
    assert.equal(second.categoriesInserted, 0);
    assert.deepEqual(await Category.find().sort({ slug: 1 }).lean(), edited);
    assert.equal(edited.length, before.length);
    const indexes = await Category.collection.indexes();
    assert.ok(indexes.some(index => index.name === 'keep_custom_index'));
    await assert.rejects(Category.create({ name: 'Another name', slug: 'electronics' }), (error: unknown) => !!error && typeof error === 'object' && 'code' in error && error.code === 11000);
    for (const model of databaseModels) {
      assert.ok(await mongoose.connection.db!.listCollections({ name: model.collection.collectionName }).hasNext());
      const actualIndexes = await model.collection.indexes();
      for (const [keys] of model.schema.indexes()) {
        // MongoDB represents text index keys differently from Mongoose.
        assert.ok(actualIndexes.some(index => Object.values(keys).includes('text') ? !!index.weights : JSON.stringify(index.key) === JSON.stringify(keys)), `${model.modelName} is missing ${JSON.stringify(keys)}`);
      }
      if (model.modelName !== 'Category') assert.equal(await model.collection.countDocuments(), 0);
    }
  } finally {
    // Only the newly generated test database is removed, never MONGODB_URI's database.
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  }
});
