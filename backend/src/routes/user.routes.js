const router = require('express').Router();
const { z } = require('zod');
const { authenticate, requireRole } = require('../middleware/auth');
const validate = require('../middleware/validate');
const upload = require('../middleware/upload');
const ctrl = require('../controllers/user.controller');
const { updateProfileSchema, linkChildSchema, updateStudentProfileSchema } = require('../validators/user.validator');

router.use(authenticate);

router.get('/me/profile', ctrl.getProfile);
router.patch('/me/profile', validate({ body: updateProfileSchema }), ctrl.updateProfile);
router.patch('/me/student-profile', validate({ body: updateStudentProfileSchema }), ctrl.updateStudentProfile);
router.post('/me/avatar', upload.single('avatar'), ctrl.uploadAvatar);

router.post('/me/link-child', validate({ body: linkChildSchema }), ctrl.linkChild);
router.get('/me/children', ctrl.listChildren);
router.delete('/me/children/:studentId', ctrl.unlinkChild);

// Admin / school-admin user management
router.get('/', requireRole('ADMIN', 'SCHOOL_ADMIN'), ctrl.listUsers);
router.patch(
  '/:id/status',
  requireRole('ADMIN'),
  validate({ body: z.object({ isActive: z.boolean() }) }),
  ctrl.setUserActive
);

module.exports = router;
