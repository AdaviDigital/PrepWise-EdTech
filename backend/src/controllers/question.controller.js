const prisma = require('../config/db');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const aiService = require('../services/ai.service');
const gamification = require('../services/gamification.service');

function stripAnswer(q) {
  // eslint-disable-next-line no-unused-vars
  const { correctAnswer, ...safe } = q;
  return safe;
}

// GET /questions  (search/browse — answers hidden)
const searchQuestions = asyncHandler(async (req, res) => {
  const { subjectId, examBody, difficulty, topicId, q, page, pageSize } = req.query;
  const take = pageSize;
  const skip = (page - 1) * pageSize;

  const where = {
    isPublished: true,
    ...(subjectId ? { subjectId } : {}),
    ...(examBody ? { examBody } : {}),
    ...(difficulty ? { difficulty } : {}),
    ...(topicId ? { topicId } : {}),
    ...(q ? { prompt: { contains: q, mode: 'insensitive' } } : {}),
  };

  const [questions, total] = await Promise.all([
    prisma.question.findMany({
      where,
      take,
      skip,
      orderBy: { createdAt: 'desc' },
      include: { subject: { select: { name: true } }, topic: { select: { name: true } } },
    }),
    prisma.question.count({ where }),
  ]);

  res.json({
    success: true,
    data: questions.map(stripAnswer),
    pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) },
  });
});

// GET /questions/:id (single, answer hidden)
const getQuestion = asyncHandler(async (req, res) => {
  const question = await prisma.question.findUnique({
    where: { id: req.params.id },
    include: { subject: true, topic: true },
  });
  if (!question) throw ApiError.notFound('Question not found');
  res.json({ success: true, data: stripAnswer(question) });
});

// POST /questions/:id/answer  (student submits an answer for instant AI-backed feedback outside of a formal exam)
const answerQuestion = asyncHandler(async (req, res) => {
  const { selectedAnswer } = req.body;
  const question = await prisma.question.findUnique({ where: { id: req.params.id } });
  if (!question) throw ApiError.notFound('Question not found');

  const isCorrect = selectedAnswer === question.correctAnswer;
  if (isCorrect) {
    await gamification.awardXp(req.user.id, 'QUESTION_ANSWERED_CORRECT');
  }

  res.json({
    success: true,
    data: {
      isCorrect,
      correctAnswer: question.correctAnswer,
      explanation: question.explanation,
    },
  });
});

// POST /questions  (teacher/admin — create)
const createQuestion = asyncHandler(async (req, res) => {
  const question = await prisma.question.create({ data: { ...req.body, authorId: req.user.id } });
  res.status(201).json({ success: true, data: question });
});

// POST /questions/bulk-import (admin — CSV/JSON import of past questions)
const bulkImport = asyncHandler(async (req, res) => {
  const { questions } = req.body;
  const created = await prisma.$transaction(
    questions.map((q) => prisma.question.create({ data: { ...q, authorId: req.user.id } }))
  );
  res.status(201).json({ success: true, data: { count: created.length } });
});

// PATCH /questions/:id (teacher/admin)
const updateQuestion = asyncHandler(async (req, res) => {
  const question = await prisma.question.update({ where: { id: req.params.id }, data: req.body });
  res.json({ success: true, data: question });
});

// DELETE /questions/:id (admin)
const deleteQuestion = asyncHandler(async (req, res) => {
  await prisma.question.update({ where: { id: req.params.id }, data: { isPublished: false } });
  res.json({ success: true, message: 'Question unpublished' });
});

// POST /questions/ai-generate (teacher — AI Question Generator)
const aiGenerateQuestions = asyncHandler(async (req, res) => {
  const { topic, subjectId, examBody, difficulty = 'MEDIUM', count = 10 } = req.body;

  const prompt = `Generate exactly ${count} ${difficulty.toLowerCase()}-difficulty multiple choice questions
for the topic "${topic}" (Nigerian ${examBody || 'secondary school'} curriculum). Respond ONLY as a JSON array:
[{"prompt": "...", "options": [{"key":"A","text":"..."},{"key":"B","text":"..."},{"key":"C","text":"..."},{"key":"D","text":"..."}], "correctAnswer": "A", "explanation": "..."}]`;

  const { content } = await aiService.chatCompletion({
    prompt,
    system: 'You output only valid JSON, nothing else.',
    temperature: 0.5,
  });

  let generated;
  try {
    generated = JSON.parse(content);
  } catch {
    throw ApiError.internal('AI did not return valid question JSON — try again');
  }

  const saved = await prisma.$transaction(
    generated.map((q) =>
      prisma.question.create({
        data: {
          subjectId,
          examBody,
          difficulty,
          type: 'MCQ',
          prompt: q.prompt,
          options: q.options,
          correctAnswer: q.correctAnswer,
          explanation: q.explanation,
          authorId: req.user.id,
          tags: ['ai-generated'],
        },
      })
    )
  );

  res.status(201).json({ success: true, data: saved });
});

module.exports = {
  searchQuestions,
  getQuestion,
  answerQuestion,
  createQuestion,
  bulkImport,
  updateQuestion,
  deleteQuestion,
  aiGenerateQuestions,
};
