const router = require('express').Router();
const { z } = require('zod');
const { authenticate, requireRole } = require('../middleware/auth');
const validate = require('../middleware/validate');
const ctrl = require('../controllers/school.controller');

router.get('/', ctrl.listSchools);
router.get('/:id', ctrl.getSchool);
router.get('/:id/dashboard', authenticate, requireRole('SCHOOL_ADMIN', 'ADMIN'), ctrl.dashboard);

router.post(
  '/',
  authenticate,
  requireRole('ADMIN'),
  validate({
    body: z.object({
      name: z.string().min(1).max(150),
      slug: z.string().min(1).max(160),
      state: z.string().max(60).optional(),
      address: z.string().max(250).optional(),
      contactEmail: z.string().email().optional(),
      contactPhone: z.string().max(30).optional(),
    }),
  }),
  ctrl.createSchool
);

router.patch('/:id', authenticate, requireRole('SCHOOL_ADMIN', 'ADMIN'), ctrl.updateSchool);

router.post(
  '/:id/classes',
  authenticate,
  requireRole('SCHOOL_ADMIN', 'ADMIN'),
  validate({
    body: z.object({
      name: z.string().min(1).max(100),
      level: z.enum(['PRIMARY', 'SECONDARY', 'TERTIARY', 'PROFESSIONAL']),
    }),
  }),
  ctrl.addClass
);

router.post(
  '/:id/invite',
  authenticate,
  requireRole('SCHOOL_ADMIN', 'ADMIN'),
  validate({ body: z.object({ email: z.string().email(), role: z.enum(['STUDENT', 'TEACHER']).optional() }) }),
  ctrl.inviteMember
);

module.exports = router;
