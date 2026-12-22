import dotenv from 'dotenv';
import { validateEnv } from './validateEnv.js';

// Read server/.env, even if you start Node from a different folder.
dotenv.config({ path: new URL('../../.env', import.meta.url), quiet: true });

// process.env contains the values from .env.
// The value after || is used when a setting is missing or empty.
export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT || 4000),
  mongodbUri: (process.env.MONGODB_URI || '').trim(),
  jwtSecret: process.env.JWT_SECRET || '',
  corsOrigins: (process.env.CORS_ORIGINS || 'http://localhost:5174')
    .split(',') // Allow more than one frontend address.
    .map(address => address.trim()) // Remove spaces around each address.
    .filter(address => address !== ''), // Ignore empty entries.
};

// Show a clear error if required settings are missing or incorrect.
validateEnv(env);
