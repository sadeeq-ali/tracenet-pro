import { AppError } from './AppError.js';

function readBody(body: unknown, allowedFields: string[]) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new AppError('Send a JSON object.', 400);
  }
  const input = body as Record<string, unknown>;
  if (Object.keys(input).some((key) => !allowedFields.includes(key))) {
    throw new AppError('The request contains an unsupported field.', 400);
  }
  return input;
}

function readEmail(value: unknown) {
  if (typeof value !== 'string') throw new AppError('Enter a valid email address.', 400);
  const email = value.trim().toLowerCase();
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new AppError('Enter a valid email address.', 400);
  }
  return email;
}

function readPassword(value: unknown, registering: boolean) {
  // bcrypt accepts at most 72 bytes. Reject longer values instead of truncating.
  if (typeof value !== 'string' || value.length < (registering ? 12 : 1) || Buffer.byteLength(value, 'utf8') > 72) {
    throw new AppError(registering ? 'Use a password of at least 12 characters and at most 72 bytes.' : 'Enter a valid password.', 400);
  }
  return value;
}

export function validateRegistration(body: unknown) {
  const input = readBody(body, ['name', 'email', 'password']);
  if (typeof input.name !== 'string' || input.name.trim().length < 2 || input.name.trim().length > 80) {
    throw new AppError('Your name must contain 2–80 characters.', 400);
  }
  return { name: input.name.trim(), email: readEmail(input.email), password: readPassword(input.password, true) };
}

export function validateLogin(body: unknown) {
  const input = readBody(body, ['email', 'password', 'rememberMe']);
  if (input.rememberMe !== undefined && typeof input.rememberMe !== 'boolean') {
    throw new AppError('Remember me must be true or false.', 400);
  }
  return { email: readEmail(input.email), password: readPassword(input.password, false), rememberMe: input.rememberMe === true };
}
