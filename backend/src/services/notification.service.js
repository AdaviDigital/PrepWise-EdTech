const prisma = require('../config/db');
const { sendEmail } = require('../utils/email');
const { sendSms, sendWhatsApp } = require('../utils/sms');
const logger = require('../utils/logger');

/**
 * Sends a notification through the requested channel and persists a record
 * of it. In-app notifications are stored only (delivered via GET /notifications
 * or a websocket layer you add later); email/SMS/WhatsApp are dispatched
 * immediately (best-effort — failures are logged, not thrown, so a
 * notification failure never breaks the calling request).
 */
async function notify({ userId, channel, title, body, to }) {
  const record = await prisma.notification.create({
    data: { userId, channel, title, body, status: 'QUEUED' },
  });

  try {
    if (channel === 'EMAIL' && to) {
      await sendEmail({ to, subject: title, text: body });
    } else if (channel === 'SMS' && to) {
      await sendSms({ to, body: `${title}: ${body}` });
    } else if (channel === 'WHATSAPP' && to) {
      await sendWhatsApp({ to, body: `${title}: ${body}` });
    }
    // PUSH / IN_APP: no external dispatch needed here — the client polls/fetches them.

    return prisma.notification.update({ where: { id: record.id }, data: { status: 'SENT' } });
  } catch (err) {
    logger.warn(`[notification] failed to send ${channel} notification: ${err.message}`);
    return prisma.notification.update({ where: { id: record.id }, data: { status: 'FAILED' } });
  }
}

async function notifyMany(targets) {
  return Promise.all(targets.map((t) => notify(t)));
}

module.exports = { notify, notifyMany };
