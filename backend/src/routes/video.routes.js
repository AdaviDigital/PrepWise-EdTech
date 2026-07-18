const router = require('express').Router();
const { z } = require('zod');
const prisma = require('../config/db');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { authenticate, requireRole } = require('../middleware/auth');
const validate = require('../middleware/validate');

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const { subjectId, isLive } = req.query;
    const videos = await prisma.video.findMany({
      where: {
        ...(subjectId ? { subjectId } : {}),
        ...(isLive !== undefined ? { isLive: isLive === 'true' } : {}),
      },
      orderBy: { createdAt: 'desc' },
      include: { subject: { select: { name: true } } },
    });
    res.json({ success: true, data: videos });
  })
);

router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const video = await prisma.video.findUnique({ where: { id: req.params.id } });
    if (!video) throw ApiError.notFound('Video not found');
    res.json({ success: true, data: video });
  })
);

router.post(
  '/',
  authenticate,
  requireRole('ADMIN', 'TEACHER'),
  validate({
    body: z.object({
      subjectId: z.string().uuid().optional(),
      title: z.string().min(1),
      description: z.string().optional(),
      videoUrl: z.string().url(),
      thumbnailUrl: z.string().url().optional(),
      durationSec: z.number().int().optional(),
      isLive: z.boolean().default(false),
      scheduledAt: z.coerce.date().optional(),
    }),
  }),
  asyncHandler(async (req, res) => {
    const video = await prisma.video.create({ data: req.body });
    res.status(201).json({ success: true, data: video });
  })
);

module.exports = router;
