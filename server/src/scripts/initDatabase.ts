import dotenv from 'dotenv';
import mongoose from 'mongoose';
import { fileURLToPath } from 'node:url';
import { initializeDatabase } from '../database/initialize.js';

// Initialization needs only the database URI, not authentication or Admin secrets.
dotenv.config({ path: fileURLToPath(new URL('../../.env', import.meta.url)), quiet: true });

try {
  const uri = process.env.MONGODB_URI?.trim();
  if (!uri || !/^mongodb(?:\+srv)?:\/\//.test(uri)) {
    throw new Error('Set MONGODB_URI in server/.env before initializing the database.');
  }
  await mongoose.connect(uri, { autoCreate: false, autoIndex: false, serverSelectionTimeoutMS: 10000 });
  await initializeDatabase();
  console.info('Database initialization complete.');
} catch (error) {
  if (error instanceof Error && (error.message.startsWith('Could not initialize ') || error.message.startsWith('Set MONGODB_URI'))) {
    console.error(error.message);
  } else {
    console.error('Database initialization failed. Check MongoDB availability, permissions, and category conflicts. Existing data was not deleted.');
  }
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
