const router = require('express').Router();

router.use('/auth', require('./auth.routes'));
router.use('/users', require('./user.routes'));
router.use('/subjects', require('./subject.routes'));
router.use('/questions', require('./question.routes'));
router.use('/exams', require('./exam.routes'));
router.use('/ai', require('./ai.routes'));
router.use('/study-plans', require('./studyplan.routes'));
router.use('/library', require('./library.routes'));
router.use('/videos', require('./video.routes'));
router.use('/notes', require('./notes.routes'));
router.use('/gamification', require('./gamification.routes'));
router.use('/community', require('./community.routes'));
router.use('/blog', require('./blog.routes'));
router.use('/billing', require('./payment.routes'));
router.use('/notifications', require('./notification.routes'));
router.use('/support', require('./support.routes'));
router.use('/schools', require('./school.routes'));
router.use('/teachers', require('./teacher.routes'));
router.use('/parents', require('./parent.routes'));
router.use('/admin', require('./admin.routes'));

router.get('/', (req, res) => {
  res.json({
    success: true,
    message: "PrepWise API — Learn Smarter. Prepare Better. Succeed With Confidence.",
    docs: '/api/v1/docs',
  });
});

module.exports = router;
