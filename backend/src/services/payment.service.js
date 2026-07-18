const crypto = require('crypto');
const Stripe = require('stripe');
const env = require('../config/env');
const ApiError = require('../utils/ApiError');

const stripe = env.payments.stripe.secretKey ? new Stripe(env.payments.stripe.secretKey) : null;

// ------------------------------------------------------------
// Paystack
// ------------------------------------------------------------

async function initPaystack({ email, amountKobo, reference, metadata }) {
  if (!env.payments.paystack.secretKey) {
    return { authorization_url: null, reference, simulated: true };
  }
  const res = await fetch('https://api.paystack.co/transaction/initialize', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.payments.paystack.secretKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ email, amount: amountKobo, reference, metadata, currency: 'NGN' }),
  });
  const data = await res.json();
  if (!res.ok || !data.status) throw ApiError.badRequest(data.message || 'Paystack initialization failed');
  return data.data;
}

async function verifyPaystack(reference) {
  if (!env.payments.paystack.secretKey) {
    return { status: 'success', reference, amount: 0, simulated: true };
  }
  const res = await fetch(`https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`, {
    headers: { Authorization: `Bearer ${env.payments.paystack.secretKey}` },
  });
  const data = await res.json();
  if (!res.ok || !data.status) throw ApiError.badRequest(data.message || 'Paystack verification failed');
  return data.data; // { status: 'success'|'failed', amount, currency, ... }
}

function verifyPaystackWebhookSignature(rawBody, signatureHeader) {
  if (!env.payments.paystack.secretKey) return true; // dev mode
  const hash = crypto
    .createHmac('sha512', env.payments.paystack.secretKey)
    .update(rawBody)
    .digest('hex');
  return hash === signatureHeader;
}

// ------------------------------------------------------------
// Flutterwave
// ------------------------------------------------------------

async function initFlutterwave({ email, amountNaira, reference, metadata, redirectUrl }) {
  if (!env.payments.flutterwave.secretKey) {
    return { link: null, reference, simulated: true };
  }
  const res = await fetch('https://api.flutterwave.com/v3/payments', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.payments.flutterwave.secretKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      tx_ref: reference,
      amount: amountNaira,
      currency: 'NGN',
      redirect_url: redirectUrl,
      customer: { email },
      meta: metadata,
    }),
  });
  const data = await res.json();
  if (!res.ok || data.status !== 'success') throw ApiError.badRequest(data.message || 'Flutterwave initialization failed');
  return data.data; // { link }
}

async function verifyFlutterwave(transactionId) {
  if (!env.payments.flutterwave.secretKey) {
    return { status: 'successful', simulated: true };
  }
  const res = await fetch(`https://api.flutterwave.com/v3/transactions/${transactionId}/verify`, {
    headers: { Authorization: `Bearer ${env.payments.flutterwave.secretKey}` },
  });
  const data = await res.json();
  if (!res.ok) throw ApiError.badRequest(data.message || 'Flutterwave verification failed');
  return data.data;
}

function verifyFlutterwaveWebhookSignature(signatureHeader) {
  if (!env.payments.flutterwave.secretKey) return true; // dev mode
  return signatureHeader === process.env.FLUTTERWAVE_WEBHOOK_HASH;
}

// ------------------------------------------------------------
// Stripe
// ------------------------------------------------------------

async function initStripeCheckout({ email, amountUsdCents, reference, successUrl, cancelUrl, planName }) {
  if (!stripe) {
    return { url: null, reference, simulated: true };
  }
  const session = await stripe.checkout.sessions.create({
    mode: 'payment',
    customer_email: email,
    client_reference_id: reference,
    line_items: [
      {
        price_data: {
          currency: 'usd',
          product_data: { name: planName || 'PrepWise Subscription' },
          unit_amount: amountUsdCents,
        },
        quantity: 1,
      },
    ],
    success_url: successUrl,
    cancel_url: cancelUrl,
  });
  return { url: session.url, id: session.id };
}

function constructStripeEvent(rawBody, signature) {
  if (!stripe) return null;
  return stripe.webhooks.constructEvent(rawBody, signature, env.payments.stripe.webhookSecret);
}

// ------------------------------------------------------------

function generateReference(prefix = 'PW') {
  return `${prefix}_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
}

module.exports = {
  initPaystack,
  verifyPaystack,
  verifyPaystackWebhookSignature,
  initFlutterwave,
  verifyFlutterwave,
  verifyFlutterwaveWebhookSignature,
  initStripeCheckout,
  constructStripeEvent,
  generateReference,
};
