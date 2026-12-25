import mongoose from 'mongoose';
import { tenantIsolationPlugin } from '../plugins/tenantIsolationPlugin.js';

const auditLogSchema = new mongoose.Schema(
  {
    actorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: false },
    actorEmail: { type: String, required: true },
    actorRole: { type: String, default: 'System' },
    action: { type: String, required: true },
    resource: { type: String, required: true },
    outcome: { type: String, enum: ['allowed', 'denied'], default: 'allowed' },
    ipAddress: { type: String },
    detail: { type: String, default: '' },
    metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
  },
  { timestamps: true }
);

auditLogSchema.plugin(tenantIsolationPlugin);
auditLogSchema.index({ tenantId: 1, createdAt: -1 });

export const AuditLog = mongoose.model('AuditLog', auditLogSchema);
