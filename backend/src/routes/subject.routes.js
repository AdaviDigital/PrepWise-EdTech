const router = require('express').Router();
const { authenticate, requireRole } = require('../middleware/auth');
const validate = require('../middleware/validate');
const ctrl = require('../controllers/subject.controller');
const { createSubjectSchema, createTopicSchema } = require('../validators/subject.validator');

router.get('/', ctrl.listSubjects);
router.get('/:slug', ctrl.getSubject);

router.post('/', authenticate, requireRole('ADMIN'), validate({ body: createSubjectSchema }), ctrl.createSubject);
router.post(
  '/:id/topics',
  authenticate,
  requireRole('ADMIN', 'TEACHER'),
  validate({ body: createTopicSchema }),
  ctrl.addTopic
);

module.exports = router;
