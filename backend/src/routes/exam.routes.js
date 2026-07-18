const router = require('express').Router();
const { authenticate, requireRole } = require('../middleware/auth');
const validate = require('../middleware/validate');
const ctrl = require('../controllers/exam.controller');
const { createExamSchema, answerSchema } = require('../validators/exam.validator');

router.get('/', ctrl.listExams);
router.get('/attempts/me', authenticate, ctrl.myAttempts);
router.get('/leaderboard/:examId', ctrl.examLeaderboard);
router.get('/:id', ctrl.getExam);

router.post(
  '/',
  authenticate,
  requireRole('ADMIN', 'TEACHER'),
  validate({ body: createExamSchema }),
  ctrl.createExam
);

router.post('/:id/start', authenticate, ctrl.startAttempt);
router.post(
  '/attempts/:attemptId/answer',
  authenticate,
  validate({ body: answerSchema }),
  ctrl.answerQuestion
);
router.post('/attempts/:attemptId/submit', authenticate, ctrl.submitAttempt);
router.get('/attempts/:attemptId/review', authenticate, ctrl.reviewAttempt);

module.exports = router;
