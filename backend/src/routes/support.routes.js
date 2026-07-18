const router = require('express').Router();
const { z } = require('zod');
const prisma = require('../config/db');
const asyncHandler = require('../utils/asyncHandler');
const { authenticate, requireRole } = require('../middleware/auth');
const validate = require('../middleware/validate');
const notificationService = require('../services/notification.service');

/**
 * POST /support/public — used by the public Contact page (no login required).
 * Finds or creates a lightweight "guest" user record from the submitted email
 * so the ticket has a normal owner, then files the ticket. If the email
 * already belongs to a real account, the ticket is simply attached to it.
 */
router.post(
  '/public',
  validate({
    body: z.object({
      name: z.string().min(1).max(120),
      email: z.string().email(),
      subject: z.string().min(1).max(150),
      message: z.string().min(1).max(4000),
    }),
  }),
  asyncHandler(async (req, res) => {
    const { name, email, subject, message } = req.body;
    const [firstName, ...rest] = name.trim().split(/\s+/);
    const lastName = rest.join(' ') || '—';

    const owner = await prisma.user.upsert({
      where: { email },
      update: {},
      create: { email, firstName, lastName, role: 'STUDENT', isActive: true },
    });

    const ticket = await prisma.supportTicket.create({
      data: { ownerId: owner.id, subject, message },
    });

    await notificationService.notify({
      userId: owner.id,
      channel: 'EMAIL',
      to: email,
      title: "We've received your message",
      body: `Hi ${firstName}, thanks for contacting PrepWise. We'll get back to you within one business day.`,
    });

    res.status(201).json({ success: true, message: "Thanks — we'll get back to you within one business day.", data: { id: ticket.id } });
  })
);

router.use(authenticate);

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const isStaff = ['ADMIN'].includes(req.user.role);
    const tickets = await prisma.supportTicket.findMany({
      where: isStaff ? {} : { ownerId: req.user.id },
      orderBy: { createdAt: 'desc' },
      include: { owner: { select: { firstName: true, lastName: true, email: true } } },
    });
    res.json({ success: true, data: tickets });
  })
);

router.post(
  '/',
  validate({ body: z.object({ subject: z.string().min(1).max(150), message: z.string().min(1).max(4000) }) }),
  asyncHandler(async (req, res) => {
    const ticket = await prisma.supportTicket.create({ data: { ...req.body, ownerId: req.user.id } });
    res.status(201).json({ success: true, data: ticket });
  })
);

router.patch(
  '/:id',
  requireRole('ADMIN'),
  validate({
    body: z.object({
      status: z.enum(['OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED']).optional(),
      agentId: z.string().uuid().optional(),
    }),
  }),
  asyncHandler(async (req, res) => {
    const ticket = await prisma.supportTicket.update({ where: { id: req.params.id }, data: req.body });
    res.json({ success: true, data: ticket });
  })
);

module.exports = router;
