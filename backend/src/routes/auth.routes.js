const router = require('express').Router();
const passport = require('../config/passport');
const env = require('../config/env');
const validate = require('../middleware/validate');
const { authenticate } = require('../middleware/auth');
const { authLimiter } = require('../middleware/rateLimiter');
const ctrl = require('../controllers/auth.controller');
const {
  registerSchema,
  loginSchema,
  refreshSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
  changePasswordSchema,
  verifyEmailSchema,
} = require('../validators/auth.validator');

router.post('/register', authLimiter, validate({ body: registerSchema }), ctrl.register);
router.post('/login', authLimiter, validate({ body: loginSchema }), ctrl.login);
router.post('/refresh', validate({ body: refreshSchema }), ctrl.refresh);
router.post('/logout', ctrl.logout);
router.get('/me', authenticate, ctrl.me);

router.post('/forgot-password', authLimiter, validate({ body: forgotPasswordSchema }), ctrl.forgotPassword);
router.post('/reset-password', authLimiter, validate({ body: resetPasswordSchema }), ctrl.resetPassword);
router.post('/change-password', authenticate, validate({ body: changePasswordSchema }), ctrl.changePassword);
router.post('/verify-email', validate({ body: verifyEmailSchema }), ctrl.verifyEmail);

router.post('/2fa/setup', authenticate, ctrl.setupTwoFactor);
router.post('/2fa/verify', authenticate, ctrl.verifyTwoFactor);
router.post('/2fa/disable', authenticate, ctrl.disableTwoFactor);

// ---- OAuth: Google ----
router.get('/google', passport.authenticate('google', { scope: ['profile', 'email'], session: false }));
router.get(
  '/google/callback',
  passport.authenticate('google', { session: false, failureRedirect: `${env.clientUrl}/login.html?error=oauth` }),
  async (req, res, next) => {
    try {
      const { accessToken } = await ctrl.handleOAuthLogin(res, req.user);
      res.redirect(`${env.clientUrl}/oauth-callback.html?accessToken=${accessToken}`);
    } catch (err) {
      next(err);
    }
  }
);

// ---- OAuth: Microsoft ----
router.get('/microsoft', passport.authenticate('microsoft', { session: false }));
router.get(
  '/microsoft/callback',
  passport.authenticate('microsoft', { session: false, failureRedirect: `${env.clientUrl}/login.html?error=oauth` }),
  async (req, res, next) => {
    try {
      const { accessToken } = await ctrl.handleOAuthLogin(res, req.user);
      res.redirect(`${env.clientUrl}/oauth-callback.html?accessToken=${accessToken}`);
    } catch (err) {
      next(err);
    }
  }
);

module.exports = router;
