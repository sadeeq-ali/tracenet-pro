import { connectDatabase, disconnectDatabase } from '../config/database.js';
import { User } from '../models/User.js';
import { validateRegistration } from '../utils/authValidation.js';
import { createUser } from '../services/authService.js';
import { AppError } from '../utils/AppError.js';

// Set these in the terminal environment; never pass passwords as command arguments.
try {
  const input = validateRegistration({
    name: process.env.ADMIN_NAME,
    email: process.env.ADMIN_EMAIL,
    password: process.env.ADMIN_PASSWORD,
  });
  await connectDatabase();
  await User.init();
  const existing = await User.findOne({ email: input.email });
  if (existing) {
    if (existing.role !== 'Admin') throw new AppError('This email belongs to a User. The seed will not promote an existing account.', 409);
    console.info('Admin already exists. No account or password was changed.');
  } else {
    await createUser(input, 'Admin');
    console.info('Admin created.');
  }
} catch (error) {
  console.error(error instanceof AppError ? error.message : 'Admin seed failed. Check configuration and database availability.');
  process.exitCode = 1;
} finally {
  delete process.env.ADMIN_PASSWORD;
  await disconnectDatabase();
}
