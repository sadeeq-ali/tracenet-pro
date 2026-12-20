import { Schema, model } from 'mongoose';
import { entityLinkSchema, schemaOptions } from './shared.js';

const notificationSchema = new Schema({
  recipientId: { type: Schema.Types.ObjectId, ref: 'User', required: true, immutable: true },
  actorId: { type: Schema.Types.ObjectId, ref: 'User', immutable: true },
  type: { type: String, required: true, enum: ['Match', 'Claim', 'Message', 'Report', 'Recovery', 'Dispute', 'System'] },
  title: { type: String, required: true, trim: true, maxlength: 160 },
  body: { type: String, required: true, trim: true, maxlength: 2000 },
  relatedEntity: { type: entityLinkSchema, default: undefined },
  readAt: { type: Date, default: null },
  // Optional caller-provided key prevents duplicate delivery of the same event.
  deduplicationKey: { type: String, trim: true, minlength: 1, maxlength: 200 },
}, schemaOptions);

notificationSchema.index({ recipientId: 1, readAt: 1, createdAt: -1 });
notificationSchema.index({ recipientId: 1, createdAt: -1 });
notificationSchema.index({ recipientId: 1, deduplicationKey: 1 }, { unique: true, partialFilterExpression: { deduplicationKey: { $type: 'string' } } });

export const Notification = model('Notification', notificationSchema, 'notifications');
