import mongoose from 'mongoose';
import { env } from './env.js';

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
