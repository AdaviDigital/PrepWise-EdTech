const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const speakeasy = require('speakeasy');
const qrcode = require('qrcode');
const prisma = require('../config/db');
const env = require('../config/env');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { signAccessToken, signRefreshToken, verifyRefreshToken, expiryToDate } = require('../utils/tokens');
const { sendEmail } = require('../utils/email');

const REFRESH_COOKIE_OPTS = {
  httpOnly: true,
  secure: env.nodeEnv === 'production',
  sameSite: 'lax',
  maxAge: 30 * 24 * 60 * 60 * 1000,
  path: '/api/v1/auth',
};

function publicUser(user) {
  // eslint-disable-next-line no-unused-vars
  const { passwordHash, twoFactorSecret, ...safe } = user;
  return safe;
}

async function issueSession(res, user) {
  const accessToken = signAccessToken(user);
  const refreshToken = signRefreshToken(user);

  await prisma.refreshToken.create({
    data: {
      token: refreshToken,
      userId: user.id,
      expiresAt: expiryToDate(env.jwt.refreshExpiresIn),
    },
  });

  res.cookie('refreshToken', refreshToken, REFRESH_COOKIE_OPTS);
  return { accessToken, refreshToken };
}

// POST /auth/register
const register = asyncHandler(async (req, res) => {
  const { firstName, lastName, email, phone, password, role, level } = req.body;

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) throw ApiError.conflict('An account with this email already exists');

  const passwordHash = await bcrypt.hash(password, 12);

  const user = await prisma.user.create({
    data: {
      firstName,
      lastName,
      email,
      phone,
      passwordHash,
      role,
      level,
      studentProfile: role === 'STUDENT' ? { create: {} } : undefined,
      teacherProfile: role === 'TEACHER' ? { create: {} } : undefined,
      gamificationProfile: { create: {} },
    },
  });

  const verifyToken = jwt.sign({ sub: user.id, purpose: 'verify-email' }, env.jwt.accessSecret, {
    expiresIn: '1d',
  });
  const verifyUrl = `${env.clientUrl}/verify-email.html?token=${verifyToken}`;
  await sendEmail({
    to: user.email,
    subject: 'Welcome to PrepWise — verify your email',
    text: `Hi ${firstName}, welcome to PrepWise! Verify your email: ${verifyUrl}`,
  });

  const { accessToken } = await issueSession(res, user);

  res.status(201).json({
    success: true,
    message: 'Account created. Please check your email to verify your address.',
    data: { user: publicUser(user), accessToken },
  });
});

// POST /auth/login
const login = asyncHandler(async (req, res) => {
  const { email, password, totpCode } = req.body;

  const user = await prisma.user.findUnique({ where: { email } });
  if (!user || !user.passwordHash) throw ApiError.unauthorized('Invalid email or password');
  if (!user.isActive) throw ApiError.forbidden('This account has been disabled');

  const valid = await bcrypt.compare(password, user.passwordHash);
  if (!valid) throw ApiError.unauthorized('Invalid email or password');

  if (user.twoFactorEnabled) {
    if (!totpCode) {
      return res.status(200).json({ success: true, requiresTwoFactor: true, message: 'Enter your 2FA code to continue' });
    }
    const verified = speakeasy.totp.verify({
      secret: user.twoFactorSecret,
      encoding: 'base32',
      token: totpCode,
      window: 1,
    });
    if (!verified) throw ApiError.unauthorized('Invalid 2FA code');
  }

  await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
  const { accessToken } = await issueSession(res, user);

  res.json({ success: true, data: { user: publicUser(user), accessToken } });
});

// POST /auth/refresh
const refresh = asyncHandler(async (req, res) => {
  const token = req.body.refreshToken || req.cookies?.refreshToken;
  if (!token) throw ApiError.unauthorized('Refresh token missing');

  let payload;
  try {
    payload = verifyRefreshToken(token);
  } catch {
    throw ApiError.unauthorized('Invalid or expired refresh token');
  }

  const stored = await prisma.refreshToken.findUnique({ where: { token } });
  if (!stored || stored.revoked || stored.expiresAt < new Date()) {
    throw ApiError.unauthorized('Refresh token is no longer valid');
  }

  const user = await prisma.user.findUnique({ where: { id: payload.sub } });
  if (!user || !user.isActive) throw ApiError.unauthorized('Account not found or disabled');

  // Rotate: revoke the old token, issue a new pair
  await prisma.refreshToken.update({ where: { id: stored.id }, data: { revoked: true } });
  const { accessToken } = await issueSession(res, user);

  res.json({ success: true, data: { accessToken } });
});

// POST /auth/logout
const logout = asyncHandler(async (req, res) => {
  const token = req.body.refreshToken || req.cookies?.refreshToken;
  if (token) {
    await prisma.refreshToken.updateMany({ where: { token }, data: { revoked: true } });
  }
  res.clearCookie('refreshToken', { path: '/api/v1/auth' });
  res.json({ success: true, message: 'Logged out' });
});

// GET /auth/me
const me = asyncHandler(async (req, res) => {
  const user = await prisma.user.findUnique({
    where: { id: req.user.id },
    include: { studentProfile: true, teacherProfile: true, gamificationProfile: true, school: true },
  });
  if (!user) throw ApiError.notFound('User not found');
  res.json({ success: true, data: publicUser(user) });
});

// POST /auth/forgot-password
const forgotPassword = asyncHandler(async (req, res) => {
  const { email } = req.body;
  const user = await prisma.user.findUnique({ where: { email } });
  // Always return 200 to avoid leaking which emails are registered
  if (user) {
    const resetToken = jwt.sign({ sub: user.id, purpose: 'reset-password' }, env.jwt.accessSecret, {
      expiresIn: '30m',
    });
    const resetUrl = `${env.clientUrl}/reset-password.html?token=${resetToken}`;
    await sendEmail({
      to: user.email,
      subject: 'Reset your PrepWise password',
      text: `Reset your password here (valid 30 minutes): ${resetUrl}`,
    });
  }
  res.json({ success: true, message: 'If that email exists, a reset link has been sent.' });
});

// POST /auth/reset-password
const resetPassword = asyncHandler(async (req, res) => {
  const { token, newPassword } = req.body;
  let payload;
  try {
    payload = jwt.verify(token, env.jwt.accessSecret);
  } catch {
    throw ApiError.badRequest('Invalid or expired reset link');
  }
  if (payload.purpose !== 'reset-password') throw ApiError.badRequest('Invalid reset token');

  const passwordHash = await bcrypt.hash(newPassword, 12);
  await prisma.user.update({ where: { id: payload.sub }, data: { passwordHash } });
  await prisma.refreshToken.updateMany({ where: { userId: payload.sub }, data: { revoked: true } });

  res.json({ success: true, message: 'Password reset successfully. Please log in again.' });
});

// POST /auth/change-password (authenticated)
const changePassword = asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.body;
  const user = await prisma.user.findUnique({ where: { id: req.user.id } });
  if (!user) throw ApiError.unauthorized('Account not found — please log in again');
  const valid = await bcrypt.compare(currentPassword, user.passwordHash || '');
  if (!valid) throw ApiError.unauthorized('Current password is incorrect');

  const passwordHash = await bcrypt.hash(newPassword, 12);
  await prisma.user.update({ where: { id: user.id }, data: { passwordHash } });
  res.json({ success: true, message: 'Password changed successfully' });
});

// POST /auth/verify-email
const verifyEmail = asyncHandler(async (req, res) => {
  const { token } = req.body;
  let payload;
  try {
    payload = jwt.verify(token, env.jwt.accessSecret);
  } catch {
    throw ApiError.badRequest('Invalid or expired verification link');
  }
  if (payload.purpose !== 'verify-email') throw ApiError.badRequest('Invalid verification token');

  await prisma.user.update({ where: { id: payload.sub }, data: { isEmailVerified: true } });
  res.json({ success: true, message: 'Email verified successfully' });
});

// POST /auth/2fa/setup (authenticated) — returns a QR code the user scans in an authenticator app
const setupTwoFactor = asyncHandler(async (req, res) => {
  const secret = speakeasy.generateSecret({ name: `PrepWise (${req.user.email})` });
  await prisma.user.update({ where: { id: req.user.id }, data: { twoFactorSecret: secret.base32 } });
  const qrDataUrl = await qrcode.toDataURL(secret.otpauth_url);
  res.json({ success: true, data: { qrDataUrl, secret: secret.base32 } });
});

// POST /auth/2fa/verify (authenticated) — confirms setup and turns 2FA on
const verifyTwoFactor = asyncHandler(async (req, res) => {
  const { totpCode } = req.body;
  const user = await prisma.user.findUnique({ where: { id: req.user.id } });
  if (!user) throw ApiError.unauthorized('Account not found — please log in again');
  if (!user.twoFactorSecret) throw ApiError.badRequest('Run 2FA setup first');

  const verified = speakeasy.totp.verify({
    secret: user.twoFactorSecret,
    encoding: 'base32',
    token: totpCode,
    window: 1,
  });
  if (!verified) throw ApiError.badRequest('Invalid code');

  await prisma.user.update({ where: { id: user.id }, data: { twoFactorEnabled: true } });
  res.json({ success: true, message: '2FA enabled' });
});

// POST /auth/2fa/disable (authenticated)
const disableTwoFactor = asyncHandler(async (req, res) => {
  await prisma.user.update({
    where: { id: req.user.id },
    data: { twoFactorEnabled: false, twoFactorSecret: null },
  });
  res.json({ success: true, message: '2FA disabled' });
});

/**
 * Shared handler for OAuth callbacks (Google / Microsoft). `profile` is the
 * normalized profile Passport gives us in src/config/passport.js.
 */
async function handleOAuthLogin(res, { provider, providerId, email, firstName, lastName, avatarUrl }) {
  const idField = provider === 'google' ? 'googleId' : 'microsoftId';

  let user = await prisma.user.findFirst({ where: { OR: [{ email }, { [idField]: providerId }] } });

  if (!user) {
    user = await prisma.user.create({
      data: {
        email,
        firstName: firstName || 'PrepWise',
        lastName: lastName || 'User',
        avatarUrl,
        isEmailVerified: true,
        [idField]: providerId,
        gamificationProfile: { create: {} },
        studentProfile: { create: {} },
      },
    });
  } else if (!user[idField]) {
    user = await prisma.user.update({ where: { id: user.id }, data: { [idField]: providerId } });
  }

  const { accessToken } = await issueSession(res, user);
  return { user, accessToken };
}

module.exports = {
  register,
  login,
  refresh,
  logout,
  me,
  forgotPassword,
  resetPassword,
  changePassword,
  verifyEmail,
  setupTwoFactor,
  verifyTwoFactor,
  disableTwoFactor,
  handleOAuthLogin,
  publicUser,
};
