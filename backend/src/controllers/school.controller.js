const prisma = require('../config/db');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');

// GET /schools
const listSchools = asyncHandler(async (req, res) => {
  const { state, q } = req.query;
  const schools = await prisma.school.findMany({
    where: {
      ...(state ? { state } : {}),
      ...(q ? { name: { contains: q, mode: 'insensitive' } } : {}),
    },
    include: { _count: { select: { students: true } } },
    orderBy: { name: 'asc' },
  });
  res.json({ success: true, data: schools });
});

// POST /schools (admin — onboard a new institution)
const createSchool = asyncHandler(async (req, res) => {
  const school = await prisma.school.create({ data: req.body });
  res.status(201).json({ success: true, data: school });
});

// GET /schools/:id
const getSchool = asyncHandler(async (req, res) => {
  const school = await prisma.school.findUnique({
    where: { id: req.params.id },
    include: { classes: true, _count: { select: { students: true } } },
  });
  if (!school) throw ApiError.notFound('School not found');
  res.json({ success: true, data: school });
});

// PATCH /schools/:id (school-admin/admin)
const updateSchool = asyncHandler(async (req, res) => {
  const school = await prisma.school.update({ where: { id: req.params.id }, data: req.body });
  res.json({ success: true, data: school });
});

// POST /schools/:id/classes
const addClass = asyncHandler(async (req, res) => {
  const cls = await prisma.schoolClass.create({ data: { ...req.body, schoolId: req.params.id } });
  res.status(201).json({ success: true, data: cls });
});

// POST /schools/:id/invite — attach an existing user (teacher/student) to a school by email
const inviteMember = asyncHandler(async (req, res) => {
  const { email, role } = req.body;
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) throw ApiError.notFound('No PrepWise account found for that email — ask them to register first');

  const updated = await prisma.user.update({
    where: { id: user.id },
    data: { schoolId: req.params.id, role: role || user.role },
  });
  res.json({ success: true, data: { id: updated.id, email: updated.email, role: updated.role } });
});

// GET /schools/:id/dashboard — aggregated stats for the School Dashboard
const dashboard = asyncHandler(async (req, res) => {
  const schoolId = req.params.id;

  const [studentCount, teacherCount, classCount, recentAttempts] = await Promise.all([
    prisma.user.count({ where: { schoolId, role: 'STUDENT' } }),
    prisma.user.count({ where: { schoolId, role: 'TEACHER' } }),
    prisma.schoolClass.count({ where: { schoolId } }),
    prisma.examAttempt.findMany({
      where: { status: 'GRADED', user: { schoolId } },
      orderBy: { createdAt: 'desc' },
      take: 200,
      select: { percentage: true, exam: { select: { examBody: true, subject: { select: { name: true } } } } },
    }),
  ]);

  const avgScore = recentAttempts.length
    ? Math.round(recentAttempts.reduce((sum, a) => sum + (a.percentage || 0), 0) / recentAttempts.length)
    : null;

  const bySubject = {};
  for (const a of recentAttempts) {
    const name = a.exam.subject?.name || 'General';
    bySubject[name] = bySubject[name] || [];
    if (a.percentage != null) bySubject[name].push(a.percentage);
  }
  const subjectAverages = Object.entries(bySubject).map(([name, scores]) => ({
    subject: name,
    average: Math.round(scores.reduce((a, b) => a + b, 0) / scores.length),
    attempts: scores.length,
  }));

  res.json({
    success: true,
    data: { studentCount, teacherCount, classCount, avgScore, cbtRunsThisPeriod: recentAttempts.length, subjectAverages },
  });
});

module.exports = { listSchools, createSchool, getSchool, updateSchool, addClass, inviteMember, dashboard };
