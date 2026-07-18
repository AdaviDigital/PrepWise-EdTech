const { z } = require('zod');

const examBodyEnum = z.enum([
  'COMMON_ENTRANCE', 'BECE', 'WAEC', 'NECO', 'NABTEB', 'JAMB_UTME', 'POST_UTME',
  'GST', 'SEMESTER', 'ICAN', 'ACCA', 'PMP', 'CIPM', 'NIM', 'IELTS', 'TOEFL', 'GRE', 'GMAT', 'OTHER',
]);

const createQuestionSchema = z.object({
  subjectId: z.string().uuid(),
  topicId: z.string().uuid().optional(),
  examBody: examBodyEnum.optional(),
  examYear: z.number().int().min(1990).max(2100).optional(),
  type: z.enum(['MCQ', 'THEORY', 'TRUE_FALSE', 'FILL_BLANK']).default('MCQ'),
  difficulty: z.enum(['EASY', 'MEDIUM', 'HARD']).default('MEDIUM'),
  prompt: z.string().min(1),
  options: z
    .array(z.object({ key: z.string().min(1).max(2), text: z.string().min(1) }))
    .optional(),
  correctAnswer: z.string().min(1),
  explanation: z.string().optional(),
  imageUrl: z.string().url().optional(),
  tags: z.array(z.string()).optional(),
});

const bulkImportSchema = z.object({
  questions: z.array(createQuestionSchema).min(1).max(500),
});

const searchQuestionsSchema = z.object({
  subjectId: z.string().uuid().optional(),
  examBody: examBodyEnum.optional(),
  difficulty: z.enum(['EASY', 'MEDIUM', 'HARD']).optional(),
  topicId: z.string().uuid().optional(),
  q: z.string().optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

module.exports = { createQuestionSchema, bulkImportSchema, searchQuestionsSchema };
