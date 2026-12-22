// Check settings separately so env.ts stays focused on reading .env.
export function validateEnv(settings: {
  nodeEnv: string;
  port: number;
  mongodbUri: string;
  jwtSecret: string;
  corsOrigins: string[];
}) {
  const { nodeEnv, port, mongodbUri, jwtSecret, corsOrigins } = settings;

  // Stop early if a setting is invalid, instead of failing later during a request.
  if (!['development', 'test', 'production'].includes(nodeEnv)) {
    throw new Error('NODE_ENV must be development, test, or production.');
  }
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('PORT must be an integer between 1 and 65535.');
  }
  if (!mongodbUri || !/^mongodb(?:\+srv)?:\/\//.test(mongodbUri)) {
    throw new Error('Set MONGODB_URI to a MongoDB connection string in server/.env.');
  }
  if (!jwtSecret || jwtSecret.length < 32 || jwtSecret.includes('change-me')) {
    throw new Error('Set JWT_SECRET to a random secret of at least 32 characters in server/.env.');
  }
  if (!corsOrigins.length || corsOrigins.some((origin) => {
    try {
      const url = new URL(origin);
      return !['http:', 'https:'].includes(url.protocol) || url.origin !== origin;
    } catch {
      return true;
    }
  })) {
    throw new Error('CORS_ORIGINS must contain comma-separated HTTP(S) origins without trailing slashes.');
  }
}
