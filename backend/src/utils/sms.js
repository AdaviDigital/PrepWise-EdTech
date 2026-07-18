const env = require('../config/env');
const logger = require('./logger');

let client = null;

function getClient() {
  if (client) return client;
  const { sid, authToken } = env.sms.twilio;
  if (!sid || !authToken) {
    logger.warn('[sms] Twilio not configured — messages will be logged instead of sent');
    return null;
  }
  // eslint-disable-next-line global-require
  const twilio = require('twilio');
  client = twilio(sid, authToken);
  return client;
}

async function sendSms({ to, body }) {
  const c = getClient();
  if (!c) {
    logger.info(`[sms:dev] To: ${to} | ${body}`);
    return { simulated: true };
  }
  return c.messages.create({ to, from: env.sms.twilio.fromNumber, body });
}

async function sendWhatsApp({ to, body }) {
  const c = getClient();
  if (!c) {
    logger.info(`[whatsapp:dev] To: ${to} | ${body}`);
    return { simulated: true };
  }
  return c.messages.create({
    to: `whatsapp:${to}`,
    from: env.sms.twilio.whatsappFrom,
    body,
  });
}

module.exports = { sendSms, sendWhatsApp };
