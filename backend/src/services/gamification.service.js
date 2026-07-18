const prisma = require('../config/db');

const XP_PER_LEVEL = 500;

const XP_REWARDS = {
  EXAM_COMPLETED: 40,
  PERFECT_SCORE: 100,
  DAILY_LOGIN: 10,
  QUESTION_ANSWERED_CORRECT: 5,
  FLASHCARD_REVIEWED: 3,
  AI_SESSION: 5,
};

async function getOrCreateProfile(userId) {
  return prisma.gamificationProfile.upsert({
    where: { userId },
    update: {},
    create: { userId },
  });
}

function isSameDay(a, b) {
  if (!a || !b) return false;
  return a.toDateString() === b.toDateString();
}

function isYesterday(date, reference) {
  const yesterday = new Date(reference);
  yesterday.setDate(yesterday.getDate() - 1);
  return date && date.toDateString() === yesterday.toDateString();
}

/** Awards XP, updates level and streak, and returns the updated profile plus any newly earned badges. */
async function awardXp(userId, reason, extraXp = 0) {
  const profile = await getOrCreateProfile(userId);
  const xpGain = (XP_REWARDS[reason] || 0) + extraXp;
  const now = new Date();

  let { currentStreak, longestStreak } = profile;
  if (!isSameDay(profile.lastActiveDate, now)) {
    if (isYesterday(profile.lastActiveDate, now)) {
      currentStreak += 1;
    } else {
      currentStreak = 1;
    }
    longestStreak = Math.max(longestStreak, currentStreak);
  }

  const newXp = profile.xp + xpGain;
  const newLevel = Math.max(1, Math.floor(newXp / XP_PER_LEVEL) + 1);

  const updated = await prisma.gamificationProfile.update({
    where: { userId },
    data: {
      xp: newXp,
      level: newLevel,
      coins: profile.coins + Math.round(xpGain / 2),
      currentStreak,
      longestStreak,
      lastActiveDate: now,
    },
  });

  const newBadges = await checkAndAwardBadges(userId, updated);

  return { profile: updated, xpGained: xpGain, leveledUp: newLevel > profile.level, newBadges };
}

const BADGE_RULES = [
  { key: 'streak-7', name: '7-Day Streak', description: 'Studied 7 days in a row', check: (p) => p.currentStreak >= 7 },
  { key: 'streak-30', name: '30-Day Streak', description: 'Studied 30 days in a row', check: (p) => p.currentStreak >= 30 },
  { key: 'level-10', name: 'Level 10', description: 'Reached level 10', check: (p) => p.level >= 10 },
  { key: 'xp-5000', name: 'XP Grinder', description: 'Earned 5,000 XP', check: (p) => p.xp >= 5000 },
];

async function checkAndAwardBadges(userId, profile) {
  const earned = [];
  for (const rule of BADGE_RULES) {
    if (!rule.check(profile)) continue;
    const badge = await prisma.badge.upsert({
      where: { key: rule.key },
      update: {},
      create: { key: rule.key, name: rule.name, description: rule.description },
    });
    const existing = await prisma.userBadge.findUnique({
      where: { userId_badgeId: { userId, badgeId: badge.id } },
    });
    if (!existing) {
      await prisma.userBadge.create({ data: { userId, badgeId: badge.id } });
      earned.push(badge);
    }
  }
  return earned;
}

async function getLeaderboard({ scope = 'GLOBAL', schoolId, limit = 20 } = {}) {
  const where = scope === 'SCHOOL' && schoolId ? { user: { schoolId } } : {};
  const rows = await prisma.gamificationProfile.findMany({
    where,
    orderBy: { xp: 'desc' },
    take: limit,
    select: {
      xp: true,
      level: true,
      currentStreak: true,
      user: { select: { id: true, firstName: true, lastName: true, avatarUrl: true } },
    },
  });
  return rows.map((r, i) => ({ rank: i + 1, ...r }));
}

module.exports = { getOrCreateProfile, awardXp, getLeaderboard, XP_REWARDS };
