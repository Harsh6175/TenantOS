const mongoose = require('mongoose');

const billingSchema = new mongoose.Schema(
  {
    plan: {
      type: String,
      enum: ['starter', 'growth', 'enterprise'],
      default: 'starter',
    },
    billingEmail: { type: String, required: true, lowercase: true, trim: true },
    seats: { type: Number, default: 5, min: 1 },
    paymentMethodLast4: { type: String, default: '4242' },
  },
  { timestamps: true }
);

module.exports = billingSchema;
