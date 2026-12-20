import { Schema, model } from 'mongoose';
import { fileSchema, schemaOptions } from './shared.js';

const evidenceSchema = new Schema({
  description: { type: String, required: true, trim: true, minlength: 10, maxlength: 5000 },
  verificationAnswer: { type: String, trim: true, maxlength: 2000 },
  files: { type: [fileSchema], default: [], validate: (files: unknown[]) => files.length <= 5 },
}, { _id: false, strict: 'throw' });

const claimSchema = new Schema({
  referenceCode: { type: String, trim: true, uppercase: true, match: /^CL-[A-Z0-9-]{4,40}$/ },
  foundItemId: { type: Schema.Types.ObjectId, ref: 'Item', required: true, immutable: true },
  lostItemId: { type: Schema.Types.ObjectId, ref: 'Item', immutable: true },
  matchId: { type: Schema.Types.ObjectId, ref: 'Match', immutable: true },
  claimantId: { type: Schema.Types.ObjectId, ref: 'User', required: true, immutable: true },
  evidence: { type: evidenceSchema, required: true, select: false },
  status: { type: String, enum: ['Pending', 'UnderReview', 'NeedsInformation', 'Approved', 'Rejected', 'Withdrawn'], default: 'Pending', required: true },
  reviewedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  reviewedAt: Date,
  decisionReason: { type: String, trim: true, maxlength: 2000, select: false },
}, schemaOptions);

claimSchema.pre('validate', function () {
  if (this.lostItemId?.equals(this.foundItemId)) this.invalidate('lostItemId', 'Lost and found reports must differ.');
  if (['Approved', 'Rejected'].includes(this.status) && (!this.reviewedBy || !this.reviewedAt)) this.invalidate('reviewedAt', 'A decision needs a reviewer and review time.');
  if (this.reviewedBy?.equals(this.claimantId)) this.invalidate('reviewedBy', 'Claimants cannot review their own claims.');
});
claimSchema.index({ referenceCode: 1 }, { unique: true, partialFilterExpression: { referenceCode: { $type: 'string' } } });
claimSchema.index({ foundItemId: 1, claimantId: 1 }, { unique: true });
claimSchema.index({ foundItemId: 1 }, { unique: true, partialFilterExpression: { status: 'Approved' }, name: 'one_approved_claim_per_found_item' });
claimSchema.index({ claimantId: 1, status: 1, createdAt: -1 });
claimSchema.index({ foundItemId: 1, status: 1, createdAt: -1 });
claimSchema.index({ status: 1, createdAt: 1 });

export const Claim = model('Claim', claimSchema, 'claims');
