const rateLimit = require('express-rate-limit');
const env = require('../config/env');

/**
 * General API limiter — generous, protects against runaway clients/bots.
 * Falls back to in-memory store automatically if Redis isn't reachable;
 * for multi-instance deployments, wire up `rate-limit-redis` with the
 * shared `config/redis.js` client (kept simple here for portability).
 */
const apiLimiter = rateLimit({
  windowMs: env.rateLimit.windowMs,
  max: env.rateLimit.max,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many requests, please try again later.' },
});

/** Tighter limiter for auth endpoints to slow down credential stuffing / brute force. */
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many attempts. Please wait before trying again.' },
});

/** Limiter for AI endpoints — these are the most expensive calls to backends like OpenAI. */
const aiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'You are sending requests too quickly. Please slow down.' },
});

module.exports = { apiLimiter, authLimiter, aiLimiter };
