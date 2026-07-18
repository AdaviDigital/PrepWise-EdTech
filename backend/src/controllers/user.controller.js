const prisma = require('../config/db');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const storageService = require('../services/storage.service');
const { publicUser } = require('./auth.controller');

// GET /users/me/profile
const getProfile = asyncHandler(async (req, res) => {
  const user = await prisma.user.findUnique({
    where: { id: req.user.id },
    include: {
      studentProfile: true,
      teacherProfile: { include: { subjects: true } },
      gamificationProfile: true,
      school: true,
    },
  });
  if (!user) throw ApiError.notFound('User not found');
  res.json({ success: true, data: publicUser(user) });
});

// PATCH /users/me/profile
const updateProfile = asyncHandler(async (req, res) => {
  const user = await prisma.user.update({ where: { id: req.user.id }, data: req.body });
  res.json({ success: true, data: publicUser(user) });
});

// PATCH /users/me/student-profile
const updateStudentProfile = asyncHandler(async (req, res) => {
  const profile = await prisma.studentProfile.upsert({
    where: { userId: req.user.id },
    update: req.body,
    create: { userId: req.user.id, ...req.body },
  });
  res.json({ success: true, data: profile });
});

// POST /users/me/avatar (multipart)
const uploadAvatar = asyncHandler(async (req, res) => {
  if (!req.file) throw ApiError.badRequest('No file uploaded');
  const { url } = await storageService.uploadBuffer(req.file.buffer, { folder: 'prepwise/avatars', resourceType: 'image' });
  const user = await prisma.user.update({ where: { id: req.user.id }, data: { avatarUrl: url } });
  res.json({ success: true, data: { avatarUrl: user.avatarUrl } });
});

// POST /users/me/link-child  (parent links a student by email)
const linkChild = asyncHandler(async (req, res) => {
  if (req.user.role !== 'PARENT') throw ApiError.forbidden('Only parent accounts can link a child');
  const { studentEmail, relationship } = req.body;

  const student = await prisma.user.findUnique({ where: { email: studentEmail } });
  if (!student || student.role !== 'STUDENT') throw ApiError.notFound('No student account found with that email');

  const link = await prisma.parentStudent.upsert({
    where: { parentId_studentId: { parentId: req.user.id, studentId: student.id } },
    update: { relationship: relationship || 'Parent' },
    create: { parentId: req.user.id, studentId: student.id, relationship: relationship || 'Parent' },
  });

  res.status(201).json({ success: true, data: link });
});

// GET /users/me/children (parent's linked students)
const listChildren = asyncHandler(async (req, res) => {
  const links = await prisma.parentStudent.findMany({
    where: { parentId: req.user.id },
    include: {
      student: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          avatarUrl: true,
          level: true,
          studentProfile: true,
          gamificationProfile: true,
        },
      },
    },
  });
  res.json({ success: true, data: links.map((l) => ({ ...l.student, relationship: l.relationship })) });
});

// DELETE /users/me/children/:studentId
const unlinkChild = asyncHandler(async (req, res) => {
  await prisma.parentStudent.deleteMany({ where: { parentId: req.user.id, studentId: req.params.studentId } });
  res.json({ success: true, message: 'Child unlinked' });
});

// GET /users (admin/school-admin — list & search users)
const listUsers = asyncHandler(async (req, res) => {
  const { role, schoolId, q, page = '1', pageSize = '20' } = req.query;
  const take = Math.min(parseInt(pageSize, 10) || 20, 100);
  const skip = (Math.max(parseInt(page, 10) || 1, 1) - 1) * take;

  const where = {
    ...(role ? { role } : {}),
    ...(schoolId ? { schoolId } : {}),
    ...(q
      ? {
          OR: [
            { firstName: { contains: q, mode: 'insensitive' } },
            { lastName: { contains: q, mode: 'insensitive' } },
            { email: { contains: q, mode: 'insensitive' } },
          ],
        }
      : {}),
  };

  const [users, total] = await Promise.all([
    prisma.user.findMany({ where, take, skip, orderBy: { createdAt: 'desc' } }),
    prisma.user.count({ where }),
  ]);

  res.json({
    success: true,
    data: users.map(publicUser),
    pagination: { page: Number(page), pageSize: take, total, totalPages: Math.ceil(total / take) },
  });
});

// PATCH /users/:id/status (admin — activate/deactivate)
const setUserActive = asyncHandler(async (req, res) => {
  const { isActive } = req.body;
  const user = await prisma.user.update({ where: { id: req.params.id }, data: { isActive: !!isActive } });
  res.json({ success: true, data: publicUser(user) });
});

module.exports = {
  getProfile,
  updateProfile,
  updateStudentProfile,
  uploadAvatar,
  linkChild,
  listChildren,
  unlinkChild,
  listUsers,
  setUserActive,
};
