import { Schema, model } from 'mongoose';
import { entityLinkSchema, schemaOptions } from './shared.js';

const auditLogSchema = new Schema({
  actorType: { type: String, enum: ['User', 'System'], required: true, immutable: true },
  actorId: { type: Schema.Types.ObjectId, ref: 'User', immutable: true },
  action: { type: String, required: true, immutable: true, maxlength: 100, match: /^[a-z][a-z0-9_]*(?:\.[a-z][a-z0-9_]*)+$/ },
  target: { type: entityLinkSchema, default: undefined, immutable: true },
  // Sessions use UUID strings and cannot use the ObjectId target link.
  sessionId: { type: String, maxlength: 100, immutable: true },
  outcome: { type: String, enum: ['Success', 'Failure'], required: true, immutable: true },
  summary: { type: String, trim: true, required: true, maxlength: 1000, immutable: true },
  changedFields: { type: [{ type: String, maxlength: 100 }], default: [], immutable: true, validate: (fields: string[]) => fields.length <= 50 && new Set(fields).size === fields.length },
  requestId: { type: String, trim: true, maxlength: 100, immutable: true },
  occurredAt: { type: Date, default: Date.now, required: true, immutable: true },
}, schemaOptions);

auditLogSchema.pre('validate', function () {
  if (this.actorType === 'User' && !this.actorId) this.invalidate('actorId', 'A user action needs an actor.');
  if (this.actorType === 'System' && this.actorId) this.invalidate('actorId', 'A system action cannot claim a user actor.');
});
auditLogSchema.index({ actorId: 1, occurredAt: -1 });
auditLogSchema.index({ 'target.model': 1, 'target.id': 1, occurredAt: -1 });
auditLogSchema.index({ action: 1, occurredAt: -1 });
auditLogSchema.index({ requestId: 1 }, { partialFilterExpression: { requestId: { $type: 'string' } } });

export const AuditLog = model('AuditLog', auditLogSchema, 'auditlogs');
