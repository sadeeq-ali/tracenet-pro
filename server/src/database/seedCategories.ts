import { Category } from '../models/Category.js';
import { defaultCategories } from './defaultCategories.js';

// Add missing defaults only. Keep existing names, IDs, and inactive categories intact.
export async function seedDefaultCategories() {
  let inserted = 0;
  for (const category of defaultCategories) {
    await new Category(category).validate();
    const lookup = { $or: [{ slug: category.slug }, { name: { $in: [category.name, ...category.aliases] } }] };
    // Reuse existing categories by slug or case-insensitive name without editing them.
    if (await Category.findOne(lookup).collation({ locale: 'en', strength: 2 })) continue;
    try {
      const now = new Date();
      const result = await Category.updateOne(
        { slug: category.slug },
        { $setOnInsert: { ...category, isActive: true, createdAt: now, updatedAt: now } },
        { upsert: true, runValidators: true, timestamps: false },
      );
      inserted += result.upsertedCount;
    } catch (error) {
      // Another initializer may have inserted the same category concurrently.
      if (!(error instanceof Error && 'code' in error && error.code === 11000 &&
          await Category.findOne(lookup).collation({ locale: 'en', strength: 2 }))) throw error;
    }
  }
  return inserted;
}

// Report forms need categories even when db:init has not been run manually.
export async function prepareReportCategories() {
  await Category.createCollection();
  await Category.createIndexes();
  return seedDefaultCategories();
}
