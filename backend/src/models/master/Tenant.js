const mongoose = require('mongoose');

const tenantSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      match: /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/,
    },
    dbName: { type: String, required: true, unique: true },
    status: {
      type: String,
      enum: ['active', 'suspended'],
      default: 'active',
    },
    branding: {
      companyName: { type: String, trim: true },
      logoUrl: { type: String, default: '' },
      primaryColor: { type: String, default: '#2563eb' },
      secondaryColor: { type: String, default: '#1e293b' },
    },
  },
  { timestamps: true }
);

module.exports = tenantSchema;
