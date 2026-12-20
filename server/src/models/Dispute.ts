import { Schema, model } from 'mongoose';
import { fileSchema, schemaOptions } from './shared.js';

const disputeSchema = new Schema({
  referenceCode: { type: String, trim: true, uppercase: true, match: /^DS-[A-Z0-9-]{4,40}$/ },
  openedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true, immutable: true },
  respondentId: { type: Schema.Types.ObjectId, ref: 'User', immutable: true },
  targetModel: { type: String, required: true, enum: ['Item', 'Claim', 'Recovery'], immutable: true },
  targetId: { type: Schema.Types.ObjectId, refPath: 'targetModel', required: true, immutable: true },
  reason: { type: String, required: true, enum: ['Ownership', 'SuspiciousListing', 'UnsafeHandoff', 'Misconduct', 'Other'] },
  description: { type: String, required: true, trim: true, minlength: 10, maxlength: 5000, select: false },
  evidence: { type: [fileSchema], default: [], select: false, validate: (files: unknown[]) => files.length <= 5 },
  status: { type: String, enum: ['Open', 'UnderReview', 'Resolved', 'Dismissed', 'Withdrawn'], default: 'Open', required: true },
  assignedTo: { type: Schema.Types.ObjectId, ref: 'User' },
  resolvedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  resolvedAt: Date,
  resolution: { type: String, trim: true, maxlength: 3000, select: false },
}, schemaOptions);

disputeSchema.pre('validate', function () {
  if (this.openedBy?.equals(this.respondentId)) this.invalidate('respondentId', 'A dispute cannot be against its opener.');
  if (['Resolved', 'Dismissed'].includes(this.status) && (!this.resolvedBy || !this.resolvedAt || !this.resolution)) this.invalidate('resolution', 'A resolved dispute needs a decision, reviewer, and time.');
  if (this.resolvedBy && (this.resolvedBy.equals(this.openedBy) || this.resolvedBy.equals(this.respondentId))) this.invalidate('resolvedBy', 'A dispute participant cannot resolve the dispute.');
});
disputeSchema.index({ referenceCode: 1 }, { unique: true, partialFilterExpression: { referenceCode: { $type: 'string' } } });
disputeSchema.index({ targetModel: 1, targetId: 1, openedBy: 1 }, { unique: true, partialFilterExpression: { status: { $in: ['Open', 'UnderReview'] } }, name: 'one_active_dispute_per_opener_and_target' });
disputeSchema.index({ assignedTo: 1, status: 1, createdAt: 1 });
disputeSchema.index({ openedBy: 1, createdAt: -1 });
disputeSchema.index({ status: 1, createdAt: 1 });

export const Dispute = model('Dispute', disputeSchema, 'disputes');
