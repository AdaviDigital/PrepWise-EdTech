const router = require('express').Router();
const { authenticate } = require('../middleware/auth');
const validate = require('../middleware/validate');
const upload = require('../middleware/upload');
const { aiLimiter } = require('../middleware/rateLimiter');
const ctrl = require('../controllers/ai.controller');
const { examBodyEnum } = require('../validators/exam.validator');
const { z } = require('zod');
const {
  chatSchema,
  essayCheckSchema,
  flashcardGenSchema,
  noteSummarySchema,
  studyPlanGenSchema,
} = require('../validators/ai.validator');

router.use(authenticate, aiLimiter);

router.post('/chat', validate({ body: chatSchema }), ctrl.chat);
router.post('/homework-help', upload.single('file'), ctrl.homeworkHelp);
router.post('/essay-check', validate({ body: essayCheckSchema }), ctrl.essayCheck);
router.post('/flashcards', validate({ body: flashcardGenSchema }), ctrl.generateFlashcards);
router.post('/note-summary', validate({ body: noteSummarySchema }), ctrl.summarizeNote);
router.post('/study-plan', validate({ body: studyPlanGenSchema }), ctrl.generateStudyPlan);
router.get('/exam-predictor/:examBody', validate({ params: z.object({ examBody: examBodyEnum }) }), ctrl.examPredictor);

module.exports = router;
