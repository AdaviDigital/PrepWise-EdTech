const OpenAI = require('openai');
const env = require('../config/env');
const logger = require('../utils/logger');
const prisma = require('../config/db');

let client = null;
function getClient() {
  if (client) return client;
  if (!env.openai.apiKey) {
    logger.warn('[ai] OPENAI_API_KEY not set — AI endpoints will return a simulated response');
    return null;
  }
  client = new OpenAI({ apiKey: env.openai.apiKey });
  return client;
}

const SYSTEM_PROMPT = `You are the PrepWise AI Study Assistant, a patient, encouraging tutor for
Nigerian students preparing for Common Entrance, BECE, WAEC, NECO, NABTEB, JAMB UTME, Post-UTME,
tertiary and professional exams (ICAN, ACCA, IELTS, TOEFL, GRE, GMAT, PMP, CIPM, NIM).
Always:
- Ground answers in the Nigerian curriculum and the exam body the student mentions, if any.
- Teach step-by-step rather than only giving a final answer.
- Keep explanations clear and age-appropriate for the student's level.
- Where useful, end with a short practice question or a suggestion for what to study next.
- Be warm and motivating, never condescending.`;

/**
 * Retrieves lightweight "grounding" context for a prompt from our own
 * question bank / notes (a simple keyword-based retrieval stand-in for a
 * full vector-database RAG pipeline — swap `retrieveContext` for a real
 * embeddings + vector DB (e.g. pgvector, Pinecone, Weaviate) lookup in
 * production without changing the rest of this service).
 */
async function retrieveContext(query, { subjectId } = {}) {
  const where = {
    isPublished: true,
    ...(subjectId ? { subjectId } : {}),
    OR: query
      .split(/\s+/)
      .filter((w) => w.length > 3)
      .slice(0, 5)
      .map((word) => ({ prompt: { contains: word, mode: 'insensitive' } })),
  };

  if (!where.OR || where.OR.length === 0) return [];

  const matches = await prisma.question.findMany({
    where,
    take: 3,
    select: { prompt: true, explanation: true, subject: { select: { name: true } } },
  });

  return matches;
}

function buildGroundedMessages({ system = SYSTEM_PROMPT, context = [], history = [], prompt }) {
  const contextBlock = context.length
    ? `Relevant reference material from the PrepWise question bank:\n${context
        .map((c, i) => `(${i + 1}) [${c.subject?.name || 'General'}] ${c.prompt}${c.explanation ? ` — ${c.explanation}` : ''}`)
        .join('\n')}\n\nUse this only if relevant to the student's question.`
    : '';

  return [
    { role: 'system', content: [system, contextBlock].filter(Boolean).join('\n\n') },
    ...history,
    { role: 'user', content: prompt },
  ];
}

/**
 * Core chat completion used by the AI Study Assistant, Homework Helper,
 * essay checking, etc. Returns simulated content if no API key is configured
 * so the API is fully runnable in a demo/sandbox environment.
 */
async function chatCompletion({ prompt, history = [], subjectId, system, temperature = 0.4 }) {
  const openai = getClient();
  const context = await retrieveContext(prompt, { subjectId }).catch(() => []);
  const messages = buildGroundedMessages({ system, context, history, prompt });

  if (!openai) {
    return {
      content: `(Simulated response — configure OPENAI_API_KEY for live answers)\n\nHere's how I'd approach "${prompt.slice(
        0,
        120
      )}": break the concept into its core definition, walk through a worked example, then try a similar practice question yourself.`,
      tokensUsed: 0,
      grounded: context.length > 0,
    };
  }

  const completion = await openai.chat.completions.create({
    model: env.openai.model,
    messages,
    temperature,
  });

  return {
    content: completion.choices[0].message.content,
    tokensUsed: completion.usage?.total_tokens || 0,
    grounded: context.length > 0,
  };
}

/** Generates flashcards (front/back pairs) as structured JSON from a topic or text. */
async function generateFlashcards({ topic, count = 10 }) {
  const { content } = await chatCompletion({
    prompt: `Create exactly ${count} exam-style flashcards for the topic: "${topic}". Respond ONLY with a JSON array of objects like [{"front": "...", "back": "..."}], no prose, no markdown fences.`,
    system: 'You output only valid JSON, nothing else.',
    temperature: 0.3,
  });
  try {
    return JSON.parse(content);
  } catch {
    // Fall back gracefully if the model (or simulated stub) didn't return clean JSON
    return [{ front: topic, back: content.slice(0, 400) }];
  }
}

/** Generates a short structured study plan (used by the Study Planner feature). */
async function generateStudyPlan({ examBody, weakSubjects = [], daysUntilExam, hoursPerDay = 2 }) {
  const prompt = `Build a ${hoursPerDay}-hour/day study plan for a Nigerian student preparing for ${examBody},
with ${daysUntilExam} days remaining. Prioritise these weak subjects: ${weakSubjects.join(', ') || 'general revision'}.
Respond ONLY as JSON: {"weeks": [{"weekLabel": "Week 1", "focus": "...", "tasks": ["...", "..."]}]}`;
  const { content } = await chatCompletion({ prompt, system: 'You output only valid JSON, nothing else.', temperature: 0.3 });
  try {
    return JSON.parse(content);
  } catch {
    return { weeks: [{ weekLabel: 'Week 1', focus: weakSubjects[0] || 'General revision', tasks: [content.slice(0, 300)] }] };
  }
}

/**
 * Predicts an exam score/readiness based on a student's recent exam attempts.
 * Uses real historical accuracy per subject (from Postgres) blended with a
 * simple heuristic — swap in a trained model for production-grade prediction.
 */
async function predictExamReadiness(userId, examBody) {
  const attempts = await prisma.examAttempt.findMany({
    where: { userId, status: 'GRADED', exam: { examBody } },
    orderBy: { createdAt: 'desc' },
    take: 20,
    select: { percentage: true, exam: { select: { subjectId: true, subject: { select: { name: true } } } } },
  });

  if (attempts.length === 0) {
    return {
      readinessPercent: null,
      message: 'Take a few CBT mock exams first so I can generate a reliable prediction.',
      bySubject: [],
    };
  }

  const bySubjectMap = {};
  for (const a of attempts) {
    const key = a.exam.subject?.name || 'General';
    bySubjectMap[key] = bySubjectMap[key] || [];
    if (a.percentage != null) bySubjectMap[key].push(a.percentage);
  }
  const bySubject = Object.entries(bySubjectMap).map(([name, scores]) => ({
    subject: name,
    averagePercent: Math.round(scores.reduce((a, b) => a + b, 0) / scores.length),
  }));

  const overall = Math.round(bySubject.reduce((sum, s) => sum + s.averagePercent, 0) / bySubject.length);
  const weakest = [...bySubject].sort((a, b) => a.averagePercent - b.averagePercent).slice(0, 3);

  return {
    readinessPercent: overall,
    successProbability: Math.min(97, Math.max(5, overall - 5)),
    recommendedTopics: weakest.map((w) => w.subject),
    bySubject,
    studyHoursSuggested: Math.max(1, Math.round((100 - overall) / 8)),
  };
}

module.exports = {
  chatCompletion,
  generateFlashcards,
  generateStudyPlan,
  predictExamReadiness,
  retrieveContext,
};
