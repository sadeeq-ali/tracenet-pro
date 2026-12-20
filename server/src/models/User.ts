import { Schema, model } from 'mongoose';

export type Role = 'User' | 'Admin';

// Only these safe fields are returned to the frontend.
export type PublicUser = {
  id: string;
  name: string;
  email: string;
  role: Role;
};

const userSchema = new Schema({
  name: { type: String, required: true, trim: true, minlength: 2, maxlength: 80 },
  email: { type: String, required: true, trim: true, lowercase: true, unique: true, maxlength: 254 },
  passwordHash: { type: String, required: true, select: false },
  role: { type: String, enum: ['User', 'Admin'], default: 'User', required: true },
}, { timestamps: true });

export const User = model('User', userSchema);

export function publicUser(user: { _id: { toString(): string }; name: string; email: string; role: string }): PublicUser {
  return { id: user._id.toString(), name: user.name, email: user.email, role: user.role as Role };
}
