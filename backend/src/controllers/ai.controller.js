const prisma = require('../config/db');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const aiService = require('../services/ai.service');
const storageService = require('../services/storage.service');
const gamification = require('../services/gamification.service');

async function logInteraction({ userId, type, prompt, response, subjectTag, tokensUsed }) {
  return prisma.aiInteraction.create({
    data: { userId, type, prompt: prompt.slice(0, 4000), response: response.slice(0, 8000), subjectTag, tokensUsed },
  });
}

// POST /ai/chat — AI Study Assistant
const chat = asyncHandler(async (req, res) => {
  const { prompt, subjectId, history } = req.body;
  const formattedHistory = (history || []).map((h) => ({ role: h.role, content: h.content }));

  const { content, tokensUsed, grounded } = await aiService.chatCompletion({
    prompt,
    subjectId,
    history: formattedHistory,
  });

  await logInteraction({ userId: req.user.id, type: 'CHAT', prompt, response: content, tokensUsed });
  await gamification.awardXp(req.user.id, 'AI_SESSION');

  res.json({ success: true, data: { reply: content, grounded } });
});

// POST /ai/homework-help — AI Homework Helper (image/PDF/DOCX upload, OCR'd then explained+solved)
const homeworkHelp = asyncHandler(async (req, res) => {
  let questionText = req.body.prompt;

  if (req.file) {
    const { text } = await storageService.extractTextFromFile(req.file.buffer, req.file.mimetype);
    questionText = questionText ? `${questionText}\n\n${text}` : text;
  }
  if (!questionText) throw ApiError.badRequest('Provide a question via "prompt" or upload a file');

  const prompt = `A student uploaded this homework question:\n"""${questionText}"""\n
Read it, identify the subject/topic, then respond with:
1) A short explanation of the underlying concept
2) A full step-by-step solution
3) One similar practice question for the student to try`;

  const { content, tokensUsed } = await aiService.chatCompletion({ prompt });
  await logInteraction({ userId: req.user.id, type: 'HOMEWORK_HELP', prompt: questionText, response: content, tokensUsed });
  await gamification.awardXp(req.user.id, 'AI_SESSION');

  res.json({ success: true, data: { reply: content } });
});

// POST /ai/essay-check — grammar + WAEC-style scoring feedback
const essayCheck = asyncHandler(async (req, res) => {
  const { essay, examBody } = req.body;
  const prompt = `Check this student essay for grammar, structure and argument quality${
    examBody ? ` using ${examBody} marking standards` : ''
  }. Give specific, actionable feedback and an estimated score out of 20.\n\nEssay:\n"""${essay}"""`;

  const { content, tokensUsed } = await aiService.chatCompletion({ prompt, temperature: 0.3 });
  await logInteraction({ userId: req.user.id, type: 'ESSAY_CHECK', prompt: essay, response: content, tokensUsed });

  res.json({ success: true, data: { feedback: content } });
});

// POST /ai/flashcards — generate + save a flashcard deck
const generateFlashcards = asyncHandler(async (req, res) => {
  const { topic, count } = req.body;
  const cards = await aiService.generateFlashcards({ topic, count });

  const deck = await prisma.flashcardDeck.create({
    data: {
      userId: req.user.id,
      title: topic,
      cards: { create: cards.map((c) => ({ front: c.front, back: c.back })) },
    },
    include: { cards: true },
  });

  await logInteraction({
    userId: req.user.id,
    type: 'FLASHCARD_GEN',
    prompt: topic,
    response: `${cards.length} flashcards generated`,
  });

  res.status(201).json({ success: true, data: deck });
});

// POST /ai/note-summary — summarise text/topic into a saved Note
const summarizeNote = asyncHandler(async (req, res) => {
  const { text, title } = req.body;
  const prompt = `Summarise the following into clear, exam-focused revision notes with headings and bullet points:\n\n"""${text}"""`;
  const { content, tokensUsed } = await aiService.chatCompletion({ prompt, temperature: 0.3 });

  const note = await prisma.note.create({
    data: { userId: req.user.id, title: title || text.slice(0, 60), content, isAiGenerated: true },
  });

  await logInteraction({ userId: req.user.id, type: 'NOTE_SUMMARY', prompt: text, response: content, tokensUsed });

  res.status(201).json({ success: true, data: note });
});

// POST /ai/study-plan — AI Study Planner
const generateStudyPlan = asyncHandler(async (req, res) => {
  const { examBody, weakSubjects, daysUntilExam, hoursPerDay } = req.body;
  const plan = await aiService.generateStudyPlan({ examBody, weakSubjects, daysUntilExam, hoursPerDay });

  const targetDate = new Date(Date.now() + daysUntilExam * 86400000);
  const saved = await prisma.studyPlan.create({
    data: {
      userId: req.user.id,
      title: `${examBody} Study Plan`,
      examBody,
      targetDate,
      tasks: {
        create: (plan.weeks || []).flatMap((week, wi) =>
          (week.tasks || []).map((task, ti) => ({
            title: `${week.weekLabel || `Week ${wi + 1}`}: ${task}`,
            subjectName: week.focus,
            scheduledAt: new Date(Date.now() + (wi * 7 + ti) * 86400000),
            durationMins: Math.round(hoursPerDay * 60),
          }))
        ),
      },
    },
    include: { tasks: true },
  });

  await logInteraction({
    userId: req.user.id,
    type: 'STUDY_PLAN',
    prompt: `${examBody}, ${daysUntilExam} days, weak: ${(weakSubjects || []).join(',')}`,
    response: `Generated ${saved.tasks.length} tasks`,
  });

  res.status(201).json({ success: true, data: saved });
});

// GET /ai/exam-predictor/:examBody — AI Exam Predictor
const examPredictor = asyncHandler(async (req, res) => {
  const prediction = await aiService.predictExamReadiness(req.user.id, req.params.examBody);
  await logInteraction({
    userId: req.user.id,
    type: 'EXAM_PREDICTION',
    prompt: req.params.examBody,
    response: JSON.stringify(prediction).slice(0, 1000),
  });
  res.json({ success: true, data: prediction });
});

module.exports = {
  chat,
  homeworkHelp,
  essayCheck,
  generateFlashcards,
  summarizeNote,
  generateStudyPlan,
  examPredictor,
};
