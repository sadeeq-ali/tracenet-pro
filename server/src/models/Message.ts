import { Schema, model } from 'mongoose';
import { fileSchema, schemaOptions, uniqueIds } from './shared.js';

const receiptSchema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  readAt: { type: Date, required: true },
}, { _id: false, strict: 'throw' });

const messageSchema = new Schema({
  conversationId: { type: Schema.Types.ObjectId, ref: 'Conversation', required: true, immutable: true },
  senderId: { type: Schema.Types.ObjectId, ref: 'User', required: true, immutable: true },
  body: { type: String, trim: true, maxlength: 10000 },
  attachments: { type: [fileSchema], default: [], validate: (files: unknown[]) => files.length <= 5 },
  readBy: { type: [receiptSchema], default: [], validate: (receipts: { userId: { toString(): string } }[]) => receipts.length <= 2 && uniqueIds(receipts.map(receipt => receipt.userId)) },
  editedAt: Date,
  deletedAt: Date,
}, schemaOptions);

messageSchema.pre('validate', function () {
  if (!this.body && !this.attachments?.length && !this.deletedAt) this.invalidate('body', 'A message needs text or an attachment.');
  if (this.readBy?.some(receipt => receipt.userId?.equals(this.senderId))) this.invalidate('readBy', 'Read receipts are for recipients, not the sender.');
});
messageSchema.index({ conversationId: 1, createdAt: -1, _id: -1 });
messageSchema.index({ senderId: 1, createdAt: -1 });

export const Message = model('Message', messageSchema, 'messages');
