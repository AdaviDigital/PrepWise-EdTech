const { z } = require('zod');

const initPaymentSchema = z.object({
  planTier: z.enum(['BASIC', 'PREMIUM', 'SCHOOL', 'ENTERPRISE']),
  billingCycle: z.enum(['MONTHLY', 'ANNUAL', 'TERM', 'CUSTOM']).default('MONTHLY'),
  provider: z.enum(['PAYSTACK', 'FLUTTERWAVE', 'STRIPE']),
  couponCode: z.string().max(40).optional(),
});

const verifyPaymentSchema = z.object({
  reference: z.string().min(1),
  provider: z.enum(['PAYSTACK', 'FLUTTERWAVE', 'STRIPE']),
});

module.exports = { initPaymentSchema, verifyPaymentSchema };
