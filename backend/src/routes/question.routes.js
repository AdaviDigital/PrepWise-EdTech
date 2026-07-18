const router = require('express').Router();
const { z } = require('zod');
const { authenticate, requireRole } = require('../middleware/auth');
const validate = require('../middleware/validate');
const { aiLimiter } = require('../middleware/rateLimiter');
const ctrl = require('../controllers/question.controller');
const {
  createQuestionSchema,
  bulkImportSchema,
  searchQuestionsSchema,
} = require('../validators/question.validator');

router.get('/', validate({ query: searchQuestionsSchema }), ctrl.searchQuestions);
router.get('/:id', ctrl.getQuestion);

router.post(
  '/:id/answer',
  authenticate,
  validate({ body: z.object({ selectedAnswer: z.string().min(1) }) }),
  ctrl.answerQuestion
);

router.post(
  '/',
  authenticate,
  requireRole('ADMIN', 'TEACHER'),
  validate({ body: createQuestionSchema }),
  ctrl.createQuestion
);
router.post(
  '/bulk-import',
  authenticate,
  requireRole('ADMIN'),
  validate({ body: bulkImportSchema }),
  ctrl.bulkImport
);
router.post(
  '/ai-generate',
  authenticate,
  requireRole('ADMIN', 'TEACHER'),
  aiLimiter,
  ctrl.aiGenerateQuestions
);
router.patch('/:id', authenticate, requireRole('ADMIN', 'TEACHER'), ctrl.updateQuestion);
router.delete('/:id', authenticate, requireRole('ADMIN'), ctrl.deleteQuestion);

module.exports = router;
