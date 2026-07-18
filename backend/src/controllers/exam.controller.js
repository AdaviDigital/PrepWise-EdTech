const prisma = require('../config/db');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const cbtService = require('../services/cbt.service');

// GET /exams — browse available CBT exams
const listExams = asyncHandler(async (req, res) => {
  const { examBody, subjectId } = req.query;
  const exams = await prisma.exam.findMany({
    where: {
      isPublished: true,
      ...(examBody ? { examBody } : {}),
      ...(subjectId ? { subjectId } : {}),
    },
    include: { subject: { select: { name: true } }, _count: { select: { examQuestions: true } } },
    orderBy: { createdAt: 'desc' },
  });
  res.json({ success: true, data: exams });
});

// GET /exams/:id
const getExam = asyncHandler(async (req, res) => {
  const exam = await prisma.exam.findUnique({
    where: { id: req.params.id },
    include: { subject: true, _count: { select: { examQuestions: true } } },
  });
  if (!exam) throw ApiError.notFound('Exam not found');
  res.json({ success: true, data: exam });
});

// POST /exams (teacher/admin — CBT Creator)
const createExam = asyncHandler(async (req, res) => {
  const { questionIds, ...examData } = req.body;
  const exam = await prisma.exam.create({
    data: {
      ...examData,
      createdById: req.user.id,
      examQuestions: questionIds
        ? { create: questionIds.map((questionId, order) => ({ questionId, order })) }
        : undefined,
    },
  });
  res.status(201).json({ success: true, data: exam });
});

// POST /exams/:id/start — begin an attempt
const startAttempt = asyncHandler(async (req, res) => {
  const result = await cbtService.startAttempt({ userId: req.user.id, examId: req.params.id });
  res.status(201).json({ success: true, data: result });
});

// POST /exams/attempts/:attemptId/answer
const answerQuestion = asyncHandler(async (req, res) => {
  const { questionId, selectedAnswer, isFlagged } = req.body;
  const response = await cbtService.answerQuestion({
    attemptId: req.params.attemptId,
    userId: req.user.id,
    questionId,
    selectedAnswer,
    isFlagged,
  });
  res.json({ success: true, data: response });
});

// POST /exams/attempts/:attemptId/submit
const submitAttempt = asyncHandler(async (req, res) => {
  const result = await cbtService.submitAttempt({ attemptId: req.params.attemptId, userId: req.user.id });
  res.json({ success: true, data: result });
});

// GET /exams/attempts/:attemptId/review
const reviewAttempt = asyncHandler(async (req, res) => {
  const attempt = await cbtService.reviewAttempt({ attemptId: req.params.attemptId, userId: req.user.id });
  res.json({ success: true, data: attempt });
});

// GET /exams/attempts/me — result history for the logged-in student
const myAttempts = asyncHandler(async (req, res) => {
  const attempts = await prisma.examAttempt.findMany({
    where: { userId: req.user.id, status: { in: ['GRADED', 'SUBMITTED'] } },
    include: { exam: { select: { title: true, examBody: true, subject: { select: { name: true } } } } },
    orderBy: { createdAt: 'desc' },
    take: 50,
  });
  res.json({ success: true, data: attempts });
});

// GET /exams/leaderboard/:examId
const examLeaderboard = asyncHandler(async (req, res) => {
  const attempts = await prisma.examAttempt.findMany({
    where: { examId: req.params.examId, status: 'GRADED' },
    orderBy: [{ percentage: 'desc' }, { timeSpentSec: 'asc' }],
    take: 20,
    include: { user: { select: { firstName: true, lastName: true, avatarUrl: true } } },
  });
  res.json({
    success: true,
    data: attempts.map((a, i) => ({ rank: i + 1, percentage: a.percentage, timeSpentSec: a.timeSpentSec, user: a.user })),
  });
});

module.exports = {
  listExams,
  getExam,
  createExam,
  startAttempt,
  answerQuestion,
  submitAttempt,
  reviewAttempt,
  myAttempts,
  examLeaderboard,
};
