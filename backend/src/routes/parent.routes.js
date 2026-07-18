const router = require('express').Router();
const { z } = require('zod');
const prisma = require('../config/db');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { authenticate, requireRole, ensureSelfOrLinkedParent } = require('../middleware/auth');
const validate = require('../middleware/validate');
const { examBodyEnum } = require('../validators/exam.validator');
const aiService = require('../services/ai.service');

router.use(authenticate, requireRole('PARENT', 'ADMIN'));

// GET /parents/children/:studentId/overview — progress, attendance-proxy, weak areas, AI note
router.get(
  '/children/:studentId/overview',
  ensureSelfOrLinkedParent('studentId'),
  asyncHandler(async (req, res) => {
    const { studentId } = req.params;

    const student = await prisma.user.findUnique({
      where: { id: studentId },
      include: { studentProfile: true, gamificationProfile: true },
    });
    if (!student) throw ApiError.notFound('Student not found');

    const recentAttempts = await prisma.examAttempt.findMany({
      where: { userId: studentId, status: 'GRADED' },
      orderBy: { createdAt: 'desc' },
      take: 30,
      select: {
        percentage: true,
        createdAt: true,
        exam: { select: { title: true, examBody: true, subject: { select: { name: true } } } },
      },
    });

    const bySubject = {};
    for (const a of recentAttempts) {
      const name = a.exam.subject?.name || 'General';
      bySubject[name] = bySubject[name] || [];
      if (a.percentage != null) bySubject[name].push(a.percentage);
    }
    const subjectAverages = Object.entries(bySubject)
      .map(([subject, scores]) => ({ subject, average: Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) }))
      .sort((a, b) => a.average - b.average);

    const studyMinutesThisWeek = await prisma.studyTask.aggregate({
      where: {
        plan: { userId: studentId },
        isDone: true,
        scheduledAt: { gte: new Date(Date.now() - 7 * 86400000) },
      },
      _sum: { durationMins: true },
    });

    res.json({
      success: true,
      data: {
        student: {
          id: student.id,
          name: `${student.firstName} ${student.lastName}`,
          level: student.level,
          currentClass: student.studentProfile?.currentClass,
        },
        gamification: student.gamificationProfile,
        subjectAverages,
        weakestSubjects: subjectAverages.slice(0, 3),
        recentAttempts: recentAttempts.slice(0, 10),
        studyMinutesThisWeek: studyMinutesThisWeek._sum.durationMins || 0,
      },
    });
  })
);

// GET /parents/children/:studentId/predictor/:examBody — reuse the AI predictor for a linked child
router.get(
  '/children/:studentId/predictor/:examBody',
  ensureSelfOrLinkedParent('studentId'),
  validate({ params: z.object({ studentId: z.string().uuid(), examBody: examBodyEnum }) }),
  asyncHandler(async (req, res) => {
    const prediction = await aiService.predictExamReadiness(req.params.studentId, req.params.examBody);
    res.json({ success: true, data: prediction });
  })
);

module.exports = router;
