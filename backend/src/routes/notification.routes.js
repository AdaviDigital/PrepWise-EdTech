const router = require('express').Router();
const prisma = require('../config/db');
const asyncHandler = require('../utils/asyncHandler');
const { authenticate } = require('../middleware/auth');

router.use(authenticate);

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const { unreadOnly } = req.query;
    const notifications = await prisma.notification.findMany({
      where: { userId: req.user.id, ...(unreadOnly === 'true' ? { status: { not: 'READ' } } : {}) },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    res.json({ success: true, data: notifications });
  })
);

router.patch(
  '/:id/read',
  asyncHandler(async (req, res) => {
    const notification = await prisma.notification.updateMany({
      where: { id: req.params.id, userId: req.user.id },
      data: { status: 'READ', readAt: new Date() },
    });
    res.json({ success: true, data: notification });
  })
);

router.patch(
  '/read-all',
  asyncHandler(async (req, res) => {
    await prisma.notification.updateMany({
      where: { userId: req.user.id, status: { not: 'READ' } },
      data: { status: 'READ', readAt: new Date() },
    });
    res.json({ success: true, message: 'All notifications marked as read' });
  })
);

module.exports = router;
