import { Schema, model } from 'mongoose';

// A JWT must also have a live session. Deleting it makes logout immediate.
const sessionSchema = new Schema({
  _id: { type: String, required: true },
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  expiresAt: { type: Date, required: true, expires: 0 },
}, { timestamps: true });

export const Session = model('Session', sessionSchema);
