import { Schema, model } from 'mongoose';
import { schemaOptions } from './shared.js';

const score = { type: Number, min: 0, max: 100 };
const scoresSchema = new Schema({ image: score, description: score, category: score, color: score, location: score, dateTime: score }, { _id: false, strict: 'throw' });

const matchSchema = new Schema({
  lostItemId: { type: Schema.Types.ObjectId, ref: 'Item', required: true, immutable: true },
  foundItemId: { type: Schema.Types.ObjectId, ref: 'Item', required: true, immutable: true },
  score: { type: Number, min: 0, max: 100, required: true },
  scores: { type: scoresSchema, default: undefined },
  source: { type: String, enum: ['Manual', 'System'], required: true },
  algorithmVersion: { type: String, trim: true, maxlength: 100 },
  status: { type: String, enum: ['New', 'Reviewed', 'Dismissed', 'Confirmed'], default: 'New', required: true },
  reviewedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  reviewedAt: Date,
  reviewNote: { type: String, trim: true, maxlength: 2000, select: false },
}, schemaOptions);

matchSchema.pre('validate', function () {
  if (this.lostItemId?.equals(this.foundItemId)) this.invalidate('foundItemId', 'A match needs two different reports.');
  if (this.status !== 'New' && (!this.reviewedBy || !this.reviewedAt)) this.invalidate('reviewedAt', 'A reviewed match needs a reviewer and review time.');
});
matchSchema.index({ lostItemId: 1, foundItemId: 1 }, { unique: true });
matchSchema.index({ lostItemId: 1, status: 1, score: -1 });
matchSchema.index({ foundItemId: 1, status: 1, score: -1 });
matchSchema.index({ status: 1, createdAt: -1 });

export const Match = model('Match', matchSchema, 'matches');
