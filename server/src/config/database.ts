import mongoose from 'mongoose';
import { env } from './env.js';
import { User } from '../models/User.js';
import { Session } from '../models/Session.js';
import { prepareReportCategories } from '../database/seedCategories.js';
import { describeDatabaseError } from '../utils/databaseError.js';

mongoose.connection.on('error', () => console.error('MongoDB connection error.'));
mongoose.connection.on('disconnected', () => console.warn('MongoDB disconnected.'));

export async function connectDatabase() {
  // await means: wait for MongoDB to connect before continuing.
  await mongoose.connect(env.mongodbUri, { serverSelectionTimeoutMS: 5000 });
  console.info('MongoDB connected.');
}

export async function disconnectDatabase() {
  await mongoose.disconnect();
}

// Complete the API's database setup before it starts listening.
export async function connectDB() {
  try {
    await connectDatabase();
    await User.init();
    await Session.init();
    await prepareReportCategories();
  } catch (error) {
    console.error(describeDatabaseError(error));
    process.exit(1);
  }
}
