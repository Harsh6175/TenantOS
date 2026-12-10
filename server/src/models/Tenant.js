import mongoose from 'mongoose';

const brandingSchema = new mongoose.Schema(
  {
    companyName: { type: String, required: true, trim: true },
    tagline: { type: String, default: 'Enterprise Multi-Tenant Workspace' },
    customDomain: { type: String, trim: true, lowercase: true },
    supportEmail: { type: String, trim: true, lowercase: true },
    logoText: { type: String, maxlength: 4, default: 'TO' },
    logoUrl: { type: String, default: '' },
    primaryColor: { type: String, default: '#0F172A' },
    accentColor: { type: String, default: '#0284C7' },
    surfaceTheme: { type: String, enum: ['light', 'slate'], default: 'light' },
    radius: { type: String, enum: ['sharp', 'soft', 'round'], default: 'soft' },
  },
  { _id: false }
);

const tenantSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    plan: { type: String, enum: ['starter', 'growth', 'enterprise'], default: 'growth' },
    status: { type: String, enum: ['active', 'trial', 'suspended'], default: 'active' },
    seatsLimit: { type: Number, default: 25 },
    apiQuotaMonthly: { type: Number, default: 250000 },
    branding: { type: brandingSchema, required: true },
  },
  { timestamps: true }
);

export const Tenant = mongoose.model('Tenant', tenantSchema);
