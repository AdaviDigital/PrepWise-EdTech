const router = require('express').Router();
const asyncHandler = require('../utils/asyncHandler');
const { authenticate } = require('../middleware/auth');
const prisma = require('../config/db');
const gamification = require('../services/gamification.service');

router.get(
  '/me',
  authenticate,
  asyncHandler(async (req, res) => {
    const profile = await gamification.getOrCreateProfile(req.user.id);
    const badges = await prisma.userBadge.findMany({
      where: { userId: req.user.id },
      include: { badge: true },
      orderBy: { earnedAt: 'desc' },
    });
    res.json({ success: true, data: { ...profile, badges: badges.map((b) => b.badge) } });
  })
);

router.get(
  '/leaderboard',
  asyncHandler(async (req, res) => {
    const { scope = 'GLOBAL', schoolId, limit = 20 } = req.query;
    const leaderboard = await gamification.getLeaderboard({ scope, schoolId, limit: Number(limit) });
    res.json({ success: true, data: leaderboard });
  })
);

router.get(
  '/badges',
  asyncHandler(async (req, res) => {
    const badges = await prisma.badge.findMany({ orderBy: { name: 'asc' } });
    res.json({ success: true, data: badges });
  })
);

router.post(
  '/checkin',
  authenticate,
  asyncHandler(async (req, res) => {
    const result = await gamification.awardXp(req.user.id, 'DAILY_LOGIN');
    res.json({ success: true, data: result });
  })
);

module.exports = router;
