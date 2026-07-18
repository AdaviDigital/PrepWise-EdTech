const { z } = require('zod');

const chatSchema = z.object({
  prompt: z.string().min(1).max(4000),
  subjectId: z.string().uuid().optional(),
  history: z
    .array(z.object({ role: z.enum(['user', 'assistant']), content: z.string() }))
    .max(20)
    .optional(),
});

const essayCheckSchema = z.object({
  essay: z.string().min(20).max(8000),
  examBody: z.string().optional(),
});

const flashcardGenSchema = z.object({
  topic: z.string().min(1).max(200),
  count: z.number().int().min(1).max(30).default(10),
});

const noteSummarySchema = z.object({
  text: z.string().min(20).max(20000),
  title: z.string().max(150).optional(),
});

const studyPlanGenSchema = z.object({
  examBody: z.string().min(1),
  weakSubjects: z.array(z.string()).max(10).optional(),
  daysUntilExam: z.number().int().min(1).max(1000),
  hoursPerDay: z.number().min(0.5).max(12).default(2),
});

module.exports = { chatSchema, essayCheckSchema, flashcardGenSchema, noteSummarySchema, studyPlanGenSchema };
