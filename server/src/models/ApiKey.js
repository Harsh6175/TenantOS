import mongoose from 'mongoose';
import { tenantIsolationPlugin } from '../plugins/tenantIsolationPlugin.js';

const apiKeySchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    prefix: { type: String, required: true },
    keyHash: { type: String, required: true, select: false },
    scopes: [{ type: String, required: true }],
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    lastUsedAt: { type: Date },
    revokedAt: { type: Date },
  },
  { timestamps: true }
);

apiKeySchema.plugin(tenantIsolationPlugin);
apiKeySchema.index({ tenantId: 1, prefix: 1 });

export const ApiKey = mongoose.model('ApiKey', apiKeySchema);
