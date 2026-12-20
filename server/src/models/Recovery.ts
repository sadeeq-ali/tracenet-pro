import { Schema, model } from 'mongoose';
import { locationSchema, schemaOptions } from './shared.js';

const milestoneSchema = new Schema({
  stage: { type: String, required: true, enum: ['ItemReported', 'MatchIdentified', 'ClaimSubmitted', 'OwnershipVerified', 'CommunicationEstablished', 'HandoffArranged', 'ItemReturned', 'CaseClosed'] },
  at: { type: Date, required: true },
  actorId: { type: Schema.Types.ObjectId, ref: 'User' },
  note: { type: String, trim: true, maxlength: 1000 },
}, { _id: false, strict: 'throw' });

const recoverySchema = new Schema({
  referenceCode: { type: String, trim: true, uppercase: true, match: /^RC-[A-Z0-9-]{4,40}$/ },
  claimId: { type: Schema.Types.ObjectId, ref: 'Claim', required: true, immutable: true },
  foundItemId: { type: Schema.Types.ObjectId, ref: 'Item', required: true, immutable: true },
  lostItemId: { type: Schema.Types.ObjectId, ref: 'Item', immutable: true },
  ownerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, immutable: true },
  finderId: { type: Schema.Types.ObjectId, ref: 'User', required: true, immutable: true },
  conversationId: { type: Schema.Types.ObjectId, ref: 'Conversation' },
  status: { type: String, enum: ['Pending', 'Arranged', 'Returned', 'Closed', 'Cancelled', 'Disputed'], default: 'Pending', required: true },
  handoffLocation: { type: locationSchema, default: undefined, select: false },
  scheduledAt: Date,
  ownerConfirmedAt: Date,
  finderConfirmedAt: Date,
  returnedAt: Date,
  closedAt: Date,
  milestones: { type: [milestoneSchema], default: [], validate: (values: unknown[]) => values.length <= 100 },
}, schemaOptions);

recoverySchema.pre('validate', function () {
  if (this.ownerId?.equals(this.finderId)) this.invalidate('finderId', 'Owner and finder must be different users.');
  if (this.lostItemId?.equals(this.foundItemId)) this.invalidate('lostItemId', 'Lost and found reports must differ.');
  if (this.status === 'Arranged' && (!this.handoffLocation || !this.scheduledAt)) this.invalidate('scheduledAt', 'An arranged handoff needs a location and time.');
  if (['Returned', 'Closed'].includes(this.status) && (!this.returnedAt || !this.ownerConfirmedAt || !this.finderConfirmedAt)) this.invalidate('returnedAt', 'A return needs both confirmations and a return time.');
  if (this.status === 'Closed' && !this.closedAt) this.invalidate('closedAt', 'A closed recovery needs a closure time.');
  if (this.closedAt && this.returnedAt && this.closedAt < this.returnedAt) this.invalidate('closedAt', 'Closure cannot precede return.');
});
recoverySchema.index({ referenceCode: 1 }, { unique: true, partialFilterExpression: { referenceCode: { $type: 'string' } } });
recoverySchema.index({ claimId: 1 }, { unique: true });
recoverySchema.index({ foundItemId: 1 }, { unique: true, partialFilterExpression: { status: { $in: ['Pending', 'Arranged', 'Returned', 'Closed', 'Disputed'] } }, name: 'one_non_cancelled_recovery_per_found_item' });
recoverySchema.index({ ownerId: 1, status: 1, updatedAt: -1 });
recoverySchema.index({ finderId: 1, status: 1, updatedAt: -1 });

export const Recovery = model('Recovery', recoverySchema, 'recoveries');
