const router = require('express').Router();
const { z } = require('zod');
const prisma = require('../config/db');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { authenticate, requireRole } = require('../middleware/auth');
const validate = require('../middleware/validate');

router.use(authenticate, requireRole('TEACHER', 'ADMIN'));

// GET /teachers/me/students — students in the teacher's school
router.get(
  '/me/students',
  asyncHandler(async (req, res) => {
    const teacher = await prisma.user.findUnique({ where: { id: req.user.id } });
    if (!teacher.schoolId) return res.json({ success: true, data: [] });

    const students = await prisma.user.findMany({
      where: { schoolId: teacher.schoolId, role: 'STUDENT' },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        avatarUrl: true,
        studentProfile: { select: { currentClass: true } },
        gamificationProfile: { select: { xp: true, level: true } },
      },
      orderBy: { firstName: 'asc' },
    });
    res.json({ success: true, data: students });
  })
);

// GET /teachers/me/analytics — average scores across exams this teacher created
router.get(
  '/me/analytics',
  asyncHandler(async (req, res) => {
    const exams = await prisma.exam.findMany({
      where: { createdById: req.user.id },
      include: {
        attempts: { where: { status: 'GRADED' }, select: { percentage: true, userId: true } },
      },
    });

    const data = exams.map((e) => ({
      examId: e.id,
      title: e.title,
      attemptCount: e.attempts.length,
      averagePercentage: e.attempts.length
        ? Math.round(e.attempts.reduce((s, a) => s + (a.percentage || 0), 0) / e.attempts.length)
        : null,
    }));

    res.json({ success: true, data });
  })
);

// ---- Assignments ----
router.get(
  '/me/assignments',
  asyncHandler(async (req, res) => {
    const assignments = await prisma.assignment.findMany({
      where: { createdById: req.user.id },
      orderBy: { createdAt: 'desc' },
    });
    res.json({ success: true, data: assignments });
  })
);

router.post(
  '/me/assignments',
  validate({
    body: z.object({
      title: z.string().min(1).max(200),
      instructions: z.string().min(1),
      dueDate: z.coerce.date().optional(),
    }),
  }),
  asyncHandler(async (req, res) => {
    const assignment = await prisma.assignment.create({ data: { ...req.body, createdById: req.user.id } });
    res.status(201).json({ success: true, data: assignment });
  })
);

router.delete(
  '/me/assignments/:id',
  asyncHandler(async (req, res) => {
    const assignment = await prisma.assignment.findFirst({ where: { id: req.params.id, createdById: req.user.id } });
    if (!assignment) throw ApiError.notFound('Assignment not found');
    await prisma.assignment.delete({ where: { id: assignment.id } });
    res.json({ success: true, message: 'Assignment deleted' });
  })
);

module.exports = router;
