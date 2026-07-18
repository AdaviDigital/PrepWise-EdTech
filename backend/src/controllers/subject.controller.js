const prisma = require('../config/db');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');

// GET /subjects
const listSubjects = asyncHandler(async (req, res) => {
  const { level } = req.query;
  const subjects = await prisma.subject.findMany({
    where: level ? { level: { has: level } } : undefined,
    orderBy: { name: 'asc' },
    include: { _count: { select: { questions: true, topics: true } } },
  });
  res.json({ success: true, data: subjects });
});

// GET /subjects/:slug
const getSubject = asyncHandler(async (req, res) => {
  const subject = await prisma.subject.findUnique({
    where: { slug: req.params.slug },
    include: { topics: true, _count: { select: { questions: true } } },
  });
  if (!subject) throw ApiError.notFound('Subject not found');
  res.json({ success: true, data: subject });
});

// POST /subjects (admin)
const createSubject = asyncHandler(async (req, res) => {
  const subject = await prisma.subject.create({ data: req.body });
  res.status(201).json({ success: true, data: subject });
});

// POST /subjects/:id/topics (admin/teacher)
const addTopic = asyncHandler(async (req, res) => {
  const topic = await prisma.topic.create({ data: { ...req.body, subjectId: req.params.id } });
  res.status(201).json({ success: true, data: topic });
});

module.exports = { listSubjects, getSubject, createSubject, addTopic };
