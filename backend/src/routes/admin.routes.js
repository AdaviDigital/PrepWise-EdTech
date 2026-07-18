const router = require('express').Router();
const prisma = require('../config/db');
const asyncHandler = require('../utils/asyncHandler');
const { authenticate, requireRole } = require('../middleware/auth');

router.use(authenticate, requireRole('ADMIN'));

// GET /admin/overview — headline platform metrics
router.get(
  '/overview',
  asyncHandler(async (req, res) => {
    const [userCount, studentCount, schoolCount, questionCount, examAttemptCount, activeSubscriptions, revenueAgg] =
      await Promise.all([
        prisma.user.count(),
        prisma.user.count({ where: { role: 'STUDENT' } }),
        prisma.school.count(),
        prisma.question.count({ where: { isPublished: true } }),
        prisma.examAttempt.count({ where: { status: 'GRADED' } }),
        prisma.subscription.count({ where: { isActive: true } }),
        prisma.payment.aggregate({ where: { status: 'SUCCESSFUL' }, _sum: { amount: true } }),
      ]);

    res.json({
      success: true,
      data: {
        userCount,
        studentCount,
        schoolCount,
        questionCount,
        examAttemptCount,
        activeSubscriptions,
        totalRevenueKobo: revenueAgg._sum.amount || 0,
      },
    });
  })
);

// GET /admin/users-by-role
router.get(
  '/users-by-role',
  asyncHandler(async (req, res) => {
    const grouped = await prisma.user.groupBy({ by: ['role'], _count: { _all: true } });
    res.json({ success: true, data: grouped.map((g) => ({ role: g.role, count: g._count._all })) });
  })
);

// GET /admin/popular-subjects
router.get(
  '/popular-subjects',
  asyncHandler(async (req, res) => {
    const grouped = await prisma.examAttempt.groupBy({
      by: ['examId'],
      _count: { _all: true },
      orderBy: { _count: { examId: 'desc' } },
      take: 10,
    });
    const withDetails = await Promise.all(
      grouped.map(async (g) => {
        const exam = await prisma.exam.findUnique({ where: { id: g.examId }, select: { title: true, examBody: true } });
        return { exam, attempts: g._count._all };
      })
    );
    res.json({ success: true, data: withDetails });
  })
);

// GET /admin/support-tickets/summary
router.get(
  '/support-tickets/summary',
  asyncHandler(async (req, res) => {
    const grouped = await prisma.supportTicket.groupBy({ by: ['status'], _count: { _all: true } });
    res.json({ success: true, data: grouped.map((g) => ({ status: g.status, count: g._count._all })) });
  })
);

// GET /admin/audit-logs
router.get(
  '/audit-logs',
  asyncHandler(async (req, res) => {
    const logs = await prisma.auditLog.findMany({
      orderBy: { createdAt: 'desc' },
      take: 200,
      include: { user: { select: { email: true, firstName: true, lastName: true } } },
    });
    res.json({ success: true, data: logs });
  })
);

module.exports = router;
