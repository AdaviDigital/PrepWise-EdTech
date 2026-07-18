const express = require('express');
const router = express.Router();
const prisma = require('../config/db');
const logger = require('../utils/logger');
const paymentService = require('../services/payment.service');
const { fulfillPayment } = require('../controllers/payment.controller');

/**
 * IMPORTANT: these routes must receive the RAW request body (not JSON-parsed)
 * because Paystack/Stripe signatures are computed over the exact raw bytes.
 * This router is mounted in app.js *before* the global express.json()
 * middleware for that reason — see app.js.
 */

// POST /webhooks/paystack
router.post('/paystack', express.raw({ type: '*/*' }), async (req, res) => {
  const signature = req.headers['x-paystack-signature'];
  const valid = paymentService.verifyPaystackWebhookSignature(req.body, signature);
  if (!valid) {
    logger.warn('[webhook:paystack] invalid signature');
    return res.status(401).json({ success: false, message: 'Invalid signature' });
  }

  const event = JSON.parse(req.body.toString('utf8'));
  if (event.event === 'charge.success') {
    const reference = event.data.reference;
    const payment = await prisma.payment.findUnique({ where: { reference } });
    if (payment) await fulfillPayment(payment);
  }

  res.status(200).json({ received: true });
});

// POST /webhooks/flutterwave
router.post('/flutterwave', express.raw({ type: '*/*' }), async (req, res) => {
  const signature = req.headers['verif-hash'];
  const valid = paymentService.verifyFlutterwaveWebhookSignature(signature);
  if (!valid) {
    logger.warn('[webhook:flutterwave] invalid signature');
    return res.status(401).json({ success: false, message: 'Invalid signature' });
  }

  const event = JSON.parse(req.body.toString('utf8'));
  if (event.status === 'successful') {
    const reference = event.txRef || event.data?.tx_ref;
    const payment = await prisma.payment.findUnique({ where: { reference } });
    if (payment) await fulfillPayment(payment);
  }

  res.status(200).json({ received: true });
});

// POST /webhooks/stripe
router.post('/stripe', express.raw({ type: 'application/json' }), async (req, res) => {
  let event;
  try {
    event = paymentService.constructStripeEvent(req.body, req.headers['stripe-signature']);
  } catch (err) {
    logger.warn(`[webhook:stripe] signature verification failed: ${err.message}`);
    return res.status(400).json({ success: false, message: 'Invalid signature' });
  }

  if (event?.type === 'checkout.session.completed') {
    const session = event.data.object;
    const reference = session.client_reference_id;
    const payment = await prisma.payment.findUnique({ where: { reference } });
    if (payment) await fulfillPayment(payment);
  }

  res.status(200).json({ received: true });
});

module.exports = router;
