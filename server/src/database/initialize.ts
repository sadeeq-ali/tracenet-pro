import { databaseModels } from '../models/index.js';
import { seedDefaultCategories } from './seedCategories.js';

// Additive only: never use syncIndexes(), drop(), or deleteMany() here.
export async function initializeDatabase(log: (message: string) => void = console.info) {
  for (const model of databaseModels) {
    try {
      await model.createCollection();
      await model.createIndexes();
      log(`Ready: ${model.collection.collectionName}`);
    } catch {
      // Do not print connection strings or private records in error messages.
      throw new Error(`Could not initialize ${model.collection.collectionName}. Check database permissions, existing index definitions, and duplicate values. No data or indexes were removed.`);
    }
  }

  const inserted = await seedDefaultCategories();
  log(`Categories inserted: ${inserted}. Existing records were preserved.`);
  return { collections: databaseModels.length, categoriesInserted: inserted };
}
