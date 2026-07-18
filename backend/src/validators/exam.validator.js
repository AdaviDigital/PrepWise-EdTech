const { z } = require('zod');

const examBodyEnum = z.enum([
  'COMMON_ENTRANCE', 'BECE', 'WAEC', 'NECO', 'NABTEB', 'JAMB_UTME', 'POST_UTME',
  'GST', 'SEMESTER', 'ICAN', 'ACCA', 'PMP', 'CIPM', 'NIM', 'IELTS', 'TOEFL', 'GRE', 'GMAT', 'OTHER',
]);

const createExamSchema = z.object({
  title: z.string().min(1).max(150),
  examBody: examBodyEnum,
  subjectId: z.string().uuid().optional(),
  durationMins: z.number().int().min(5).max(240).default(60),
  totalMarks: z.number().int().min(1).default(100),
  isRandomized: z.boolean().default(true),
  questionIds: z.array(z.string().uuid()).optional(),
});

const answerSchema = z.object({
  questionId: z.string().uuid(),
  selectedAnswer: z.string().max(2000).optional(),
  isFlagged: z.boolean().optional(),
});

module.exports = { createExamSchema, answerSchema, examBodyEnum };
