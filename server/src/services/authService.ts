import bcrypt from 'bcrypt';
import { User, type Role } from '../models/User.js';
import { AppError } from '../utils/AppError.js';

export async function createUser(input: { name: string; email: string; password: string }, role: Role = 'User') {
  if (await User.exists({ email: input.email })) {
    throw new AppError('An account with this email already exists.', 409);
  }
  const passwordHash = await bcrypt.hash(input.password, 12);
  // Explicit fields prevent users from supplying their own role or password hash.
  return User.create({ name: input.name, email: input.email, passwordHash, role });
}

// Comparing a hash even for an unknown email avoids an obvious fast failure.
const dummyHash = bcrypt.hash('not-a-real-account-password', 12);

export async function checkCredentials(email: string, password: string) {
  const user = await User.findOne({ email }).select('+passwordHash');
  const matches = await bcrypt.compare(password, user?.passwordHash || await dummyHash);
  if (!user || !matches) throw new AppError('Email or password is incorrect.', 401);
  return user;
}
