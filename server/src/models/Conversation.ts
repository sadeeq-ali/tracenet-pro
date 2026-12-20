import { Schema, model } from 'mongoose';
import { schemaOptions, uniqueIds } from './shared.js';

const conversationSchema = new Schema({
  itemId: { type: Schema.Types.ObjectId, ref: 'Item', required: true, immutable: true },
  claimId: { type: Schema.Types.ObjectId, ref: 'Claim', immutable: true },
  participantIds: {
    type: [{ type: Schema.Types.ObjectId, ref: 'User' }], required: true, immutable: true,
    validate: { validator: (ids: { toString(): string }[]) => ids.length === 2 && uniqueIds(ids), message: 'A conversation needs two different participants.' },
  },
  // Derived from sorted participants; a scalar index avoids multikey uniqueness mistakes.
  participantKey: { type: String, required: true, immutable: true, match: /^[a-f\d]{24}:[a-f\d]{24}$/ },
  status: { type: String, enum: ['Open', 'Closed'], default: 'Open', required: true },
  lastMessageAt: Date,
  closedAt: Date,
}, schemaOptions);

conversationSchema.pre('validate', function () {
  if (Array.isArray(this.participantIds) && this.participantIds.length === 2 && uniqueIds(this.participantIds)) {
    this.participantKey = this.participantIds.map(id => id.toString()).sort().join(':');
  }
  if (this.status === 'Closed' && !this.closedAt) this.invalidate('closedAt', 'A closed conversation needs a closure time.');
});
conversationSchema.index({ itemId: 1, participantKey: 1 }, { unique: true });
conversationSchema.index({ participantIds: 1, status: 1, lastMessageAt: -1 });
conversationSchema.index({ claimId: 1 }, { partialFilterExpression: { claimId: { $type: 'objectId' } } });

export const Conversation = model('Conversation', conversationSchema, 'conversations');
