import mongoose from 'mongoose';
import { tenantIsolationPlugin } from '../plugins/tenantIsolationPlugin.js';

const membershipSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: false, index: true },
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    title: { type: String, default: 'Workspace Member', trim: true },
    roleId: { type: mongoose.Schema.Types.ObjectId, ref: 'Role', required: true },
    status: { type: String, enum: ['active', 'suspended', 'pending'], default: 'active' },
    tokenVersion: { type: Number, default: 1 },
    lastActiveAt: { type: Date, default: Date.now },
    joinedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

membershipSchema.plugin(tenantIsolationPlugin);
membershipSchema.index({ tenantId: 1, email: 1 }, { unique: true });

export const Membership = mongoose.model('Membership', membershipSchema);
