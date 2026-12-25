import mongoose from 'mongoose';
import { tenantIsolationPlugin } from '../plugins/tenantIsolationPlugin.js';

const invoiceSchema = new mongoose.Schema(
  {
    invoiceNumber: { type: String, required: true },
    period: { type: String, required: true },
    amountUsd: { type: Number, required: true },
    status: { type: String, enum: ['paid', 'open'], default: 'open' },
    issuedAt: { type: Date, default: Date.now },
    paidAt: { type: Date },
  },
  { timestamps: true }
);

invoiceSchema.plugin(tenantIsolationPlugin);
invoiceSchema.index({ tenantId: 1, issuedAt: -1 });

export const Invoice = mongoose.model('Invoice', invoiceSchema);
