import mongoose from 'mongoose';
import { tenantIsolationPlugin } from '../plugins/tenantIsolationPlugin.js';

const invitationSchema = new mongoose.Schema(
  {
    email: { type: String, required: true, lowercase: true, trim: true },
    roleId: { type: mongoose.Schema.Types.ObjectId, ref: 'Role', required: true },
    invitedByEmail: { type: String, required: true },
    tokenPreview: { type: String, required: true },
    tokenHash: { type: String, required: true, select: false },
    invitedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    status: { type: String, enum: ['pending', 'accepted', 'revoked', 'expired'], default: 'pending' },
    expiresAt: { type: Date, required: true, index: { expireAfterSeconds: 0 } },
  },
  { timestamps: true }
);

invitationSchema.plugin(tenantIsolationPlugin);
invitationSchema.index({ tenantId: 1, email: 1, status: 1 });

export const Invitation = mongoose.model('Invitation', invitationSchema);
