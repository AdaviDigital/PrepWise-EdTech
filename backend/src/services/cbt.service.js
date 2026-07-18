const prisma = require('../config/db');
const ApiError = require('../utils/ApiError');
const gamification = require('./gamification.service');

/** Shuffles an array in place (Fisher–Yates) without mutating the original. */
function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * Starts a new exam attempt. If the exam is randomized and has no
 * pre-assigned questions, a fresh set is pulled from the question bank
 * matching the exam's subject/examBody so every attempt feels unique.
 */
async function startAttempt({ userId, examId }) {
  const exam = await prisma.exam.findUnique({
    where: { id: examId },
    include: { examQuestions: { include: { question: true }, orderBy: { order: 'asc' } } },
  });
  if (!exam || !exam.isPublished) throw ApiError.notFound('Exam not found');

  let questions = exam.examQuestions.map((eq) => eq.question);

  if (exam.isRandomized) {
    const pool = await prisma.question.findMany({
      where: {
        isPublished: true,
        ...(exam.subjectId ? { subjectId: exam.subjectId } : {}),
        examBody: exam.examBody,
      },
      take: 100,
    });
    const size = questions.length > 0 ? questions.length : Math.min(20, pool.length);
    questions = shuffle(pool).slice(0, size);
  }

  if (questions.length === 0) throw ApiError.badRequest('No questions are available for this exam yet');

  const attempt = await prisma.examAttempt.create({
    data: {
      examId,
      userId,
      status: 'IN_PROGRESS',
      startedAt: new Date(),
      totalMarks: questions.length,
      responses: {
        create: questions.map((q) => ({ questionId: q.id })),
      },
    },
    include: { responses: true },
  });

  // Strip correct answers before returning to the client
  const safeQuestions = questions.map((q) => ({
    id: q.id,
    prompt: q.prompt,
    type: q.type,
    options: q.options,
    imageUrl: q.imageUrl,
    difficulty: q.difficulty,
  }));

  return { attemptId: attempt.id, durationMins: exam.durationMins, questions: safeQuestions };
}

/** Records a single answer for an in-progress attempt (used for autosave / question flagging). */
async function answerQuestion({ attemptId, userId, questionId, selectedAnswer, isFlagged }) {
  const attempt = await prisma.examAttempt.findFirst({ where: { id: attemptId, userId } });
  if (!attempt) throw ApiError.notFound('Exam attempt not found');
  if (attempt.status !== 'IN_PROGRESS') throw ApiError.badRequest('This exam attempt is no longer active');

  return prisma.examResponse.update({
    where: { attemptId_questionId: { attemptId, questionId } },
    data: {
      selectedAnswer,
      isFlagged: isFlagged ?? undefined,
      answeredAt: new Date(),
    },
  });
}

/** Submits the attempt, grades every MCQ/objective response automatically, and updates gamification. */
async function submitAttempt({ attemptId, userId }) {
  const attempt = await prisma.examAttempt.findFirst({
    where: { id: attemptId, userId },
    include: { responses: { include: { question: true } } },
  });
  if (!attempt) throw ApiError.notFound('Exam attempt not found');
  if (attempt.status === 'SUBMITTED' || attempt.status === 'GRADED') {
    throw ApiError.badRequest('This exam attempt has already been submitted');
  }

  let score = 0;
  const gradedResponses = await Promise.all(
    attempt.responses.map(async (r) => {
      const isObjective = r.question.type === 'MCQ' || r.question.type === 'TRUE_FALSE';
      let isCorrect = null;
      let marksAwarded = 0;
      if (isObjective && r.selectedAnswer != null) {
        isCorrect = r.selectedAnswer === r.question.correctAnswer;
        marksAwarded = isCorrect ? 1 : 0;
        score += marksAwarded;
      }
      return prisma.examResponse.update({
        where: { id: r.id },
        data: { isCorrect, marksAwarded },
      });
    })
  );

  const totalMarks = attempt.responses.length;
  const percentage = totalMarks > 0 ? Math.round((score / totalMarks) * 100) : 0;
  const timeSpentSec = attempt.startedAt ? Math.round((Date.now() - attempt.startedAt.getTime()) / 1000) : null;

  const updated = await prisma.examAttempt.update({
    where: { id: attemptId },
    data: {
      status: 'GRADED',
      submittedAt: new Date(),
      score,
      totalMarks,
      percentage,
      timeSpentSec,
    },
  });

  const gamificationResult = await gamification.awardXp(
    userId,
    percentage === 100 ? 'PERFECT_SCORE' : 'EXAM_COMPLETED'
  );

  return { attempt: updated, responses: gradedResponses, gamification: gamificationResult };
}

/** Returns a full review (question, selected answer, correct answer, explanation) for a graded attempt. */
async function reviewAttempt({ attemptId, userId }) {
  const attempt = await prisma.examAttempt.findFirst({
    where: { id: attemptId, userId },
    include: {
      exam: { select: { title: true, examBody: true } },
      responses: { include: { question: true } },
    },
  });
  if (!attempt) throw ApiError.notFound('Exam attempt not found');
  return attempt;
}

module.exports = { startAttempt, answerQuestion, submitAttempt, reviewAttempt };
