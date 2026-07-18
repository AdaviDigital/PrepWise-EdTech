const router = require('express').Router();
const { z } = require('zod');
const { authenticate, requireRole } = require('../middleware/auth');
const validate = require('../middleware/validate');
const ctrl = require('../controllers/library.controller');

router.get('/', ctrl.listResources);
router.get('/:id', ctrl.getResource);
router.post('/:id/download', authenticate, ctrl.downloadResource);

router.post(
  '/',
  authenticate,
  requireRole('ADMIN', 'TEACHER'),
  validate({
    body: z.object({
      subjectId: z.string().uuid().optional(),
      type: z.enum(['BOOK', 'PAST_QUESTION', 'REVISION_NOTE', 'SLIDE', 'WORKSHEET']),
      title: z.string().min(1),
      description: z.string().optional(),
      fileUrl: z.string().url(),
      thumbnailUrl: z.string().url().optional(),
      examBody: z.string().optional(),
      examYear: z.number().int().optional(),
    }),
  }),
  ctrl.createResource
);

module.exports = router;
