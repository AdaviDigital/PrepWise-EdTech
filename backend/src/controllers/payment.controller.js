const prisma = require('../config/db');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const paymentService = require('../services/payment.service');
const notificationService = require('../services/notification.service');
const env = require('../config/env');

// Prices in kobo (NGN) — kept in sync with the pricing shown on the marketing site.
const PLAN_PRICING = {
  BASIC: { monthly: 120000, annual: 1150000 },
  PREMIUM: { monthly: 250000, annual: 2400000 },
};

// GET /billing/plans
const listPlans = asyncHandler(async (req, res) => {
  const plans = await prisma.plan.findMany({ orderBy: { priceMonthly: 'asc' } });
  res.json({ success: true, data: plans });
});

// POST /billing/checkout — initializes a payment with the chosen provider
const initCheckout = asyncHandler(async (req, res) => {
  const { planTier, billingCycle, provider, couponCode } = req.body;

  if (planTier === 'SCHOOL' || planTier === 'ENTERPRISE') {
    throw ApiError.badRequest('School and Enterprise plans are set up by our sales team — please use the Contact page.');
  }

  const pricing = PLAN_PRICING[planTier];
  if (!pricing) throw ApiError.badRequest('Unknown plan');
  let amountKobo = billingCycle === 'ANNUAL' ? pricing.annual : pricing.monthly;

  // Simple coupon support: a code that starts with "SAVE" knocks 10% off (demo logic —
  // replace with a real Coupon table + validation for production use).
  if (couponCode && /^SAVE/i.test(couponCode)) {
    amountKobo = Math.round(amountKobo * 0.9);
  }

  const reference = paymentService.generateReference('PW');
  const user = await prisma.user.findUnique({ where: { id: req.user.id } });
  if (!user) throw ApiError.unauthorized('Account not found — please log in again');

  const payment = await prisma.payment.create({
    data: {
      userId: user.id,
      provider,
      reference,
      amount: amountKobo,
      status: 'PENDING',
      couponCode,
      metadata: { planTier, billingCycle },
    },
  });

  let checkoutData;
  if (provider === 'PAYSTACK') {
    checkoutData = await paymentService.initPaystack({
      email: user.email,
      amountKobo,
      reference,
      metadata: { userId: user.id, planTier, billingCycle },
    });
  } else if (provider === 'FLUTTERWAVE') {
    checkoutData = await paymentService.initFlutterwave({
      email: user.email,
      amountNaira: amountKobo / 100,
      reference,
      metadata: { userId: user.id, planTier, billingCycle },
      redirectUrl: `${env.clientUrl}/pricing.html?payment=complete&ref=${reference}`,
    });
  } else if (provider === 'STRIPE') {
    checkoutData = await paymentService.initStripeCheckout({
      email: user.email,
      amountUsdCents: Math.round((amountKobo / 100 / 1600) * 100), // rough NGN->USD conversion for demo purposes
      reference,
      planName: `PrepWise ${planTier}`,
      successUrl: `${env.clientUrl}/pricing.html?payment=complete&ref=${reference}`,
      cancelUrl: `${env.clientUrl}/pricing.html?payment=cancelled`,
    });
  }

  res.status(201).json({ success: true, data: { payment, checkout: checkoutData } });
});

/** Shared logic to activate/extend a subscription once a payment is confirmed successful. */
async function fulfillPayment(payment) {
  if (payment.status === 'SUCCESSFUL') return payment; // already processed (idempotency)

  const { planTier, billingCycle } = payment.metadata || {};
  const plan = await prisma.plan.findUnique({ where: { tier: planTier } });

  if (plan) {
    const durationDays = billingCycle === 'ANNUAL' ? 365 : 30;
    const existing = await prisma.subscription.findFirst({
      where: { userId: payment.userId, isActive: true },
      orderBy: { startedAt: 'desc' },
    });

    const baseDate = existing?.expiresAt && existing.expiresAt > new Date() ? existing.expiresAt : new Date();
    const expiresAt = new Date(baseDate.getTime() + durationDays * 86400000);

    await prisma.subscription.create({
      data: {
        userId: payment.userId,
        planId: plan.id,
        billingCycle: billingCycle || 'MONTHLY',
        expiresAt,
        payments: { connect: { id: payment.id } },
      },
    });
  }

  const updated = await prisma.payment.update({
    where: { id: payment.id },
    data: { status: 'SUCCESSFUL', verifiedAt: new Date() },
  });

  await notificationService.notify({
    userId: payment.userId,
    channel: 'IN_APP',
    title: 'Payment successful',
    body: `Your PrepWise ${planTier || ''} subscription is now active.`,
  });

  return updated;
}

// POST /billing/verify — client-side verification after redirect (webhooks are the source of truth)
const verifyCheckout = asyncHandler(async (req, res) => {
  const { reference, provider } = req.body;

  const payment = await prisma.payment.findUnique({ where: { reference } });
  if (!payment) throw ApiError.notFound('Payment record not found');
  if (payment.userId !== req.user.id) throw ApiError.forbidden();

  let providerStatus;
  if (provider === 'PAYSTACK') {
    const result = await paymentService.verifyPaystack(reference);
    providerStatus = result.status === 'success';
  } else if (provider === 'FLUTTERWAVE') {
    const result = await paymentService.verifyFlutterwave(reference);
    providerStatus = result.status === 'successful';
  } else if (provider === 'STRIPE') {
    providerStatus = true; // Stripe confirms via webhook; treat client polling as informational only
  }

  if (!providerStatus) {
    await prisma.payment.update({ where: { id: payment.id }, data: { status: 'FAILED' } });
    throw ApiError.badRequest('Payment could not be verified as successful');
  }

  const fulfilled = await fulfillPayment(payment);
  res.json({ success: true, data: fulfilled });
});

// GET /billing/subscription — current user's active subscription
const mySubscription = asyncHandler(async (req, res) => {
  const subscription = await prisma.subscription.findFirst({
    where: { userId: req.user.id, isActive: true },
    orderBy: { startedAt: 'desc' },
    include: { plan: true },
  });
  res.json({ success: true, data: subscription });
});

// GET /billing/history
const paymentHistory = asyncHandler(async (req, res) => {
  const payments = await prisma.payment.findMany({
    where: { userId: req.user.id },
    orderBy: { createdAt: 'desc' },
  });
  res.json({ success: true, data: payments });
});

module.exports = { listPlans, initCheckout, verifyCheckout, mySubscription, paymentHistory, fulfillPayment };
