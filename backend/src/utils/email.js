const nodemailer = require('nodemailer');
const env = require('../config/env');
const logger = require('./logger');

let transporter = null;

function getTransporter() {
  if (transporter) return transporter;
  if (!env.mail.host) {
    logger.warn('[email] SMTP not configured — emails will be logged instead of sent');
    return null;
  }
  transporter = nodemailer.createTransport({
    host: env.mail.host,
    port: env.mail.port,
    secure: env.mail.port === 465,
    auth: env.mail.user ? { user: env.mail.user, pass: env.mail.pass } : undefined,
  });
  return transporter;
}

/**
 * Sends a transactional email, or logs it if SMTP isn't configured
 * (handy for local development).
 */
async function sendEmail({ to, subject, html, text }) {
  const t = getTransporter();
  if (!t) {
    logger.info(`[email:dev] To: ${to} | Subject: ${subject}\n${text || html}`);
    return { simulated: true };
  }
  return t.sendMail({ from: env.mail.from, to, subject, html, text });
}

module.exports = { sendEmail };
