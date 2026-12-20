import type { Request, Response } from 'express';
import { User, publicUser } from '../models/User.js';
import { AppError } from '../utils/AppError.js';

export async function listUsers(req: Request, res: Response) {
  const page = Number(req.query.page || 1);
  if (!Number.isSafeInteger(page) || page < 1 || page > 10000) throw new AppError('Enter a valid page number.', 400);
  const limit = 20;
  const [users, total] = await Promise.all([
    User.find().sort({ createdAt: -1, _id: -1 }).skip((page - 1) * limit).limit(limit),
    User.countDocuments(),
  ]);
  res.json({ users: users.map(publicUser), page, limit, total });
}
