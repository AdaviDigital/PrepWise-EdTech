const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { verifyAccessToken } = require('../utils/tokens');
const prisma = require('../config/db');

/**
 * Verifies the Bearer access token and attaches `req.user` (a lightweight
 * copy of the JWT claims). Use `loadFullUser` after this if you need the
 * full database record.
 */
const authenticate = asyncHandler(async (req, res, next) => {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : req.cookies?.accessToken;

  if (!token) throw ApiError.unauthorized('Authentication token missing');

  try {
    const payload = verifyAccessToken(token);
    req.user = { id: payload.sub, role: payload.role, email: payload.email };
    next();
  } catch (err) {
    throw ApiError.unauthorized('Invalid or expired token');
  }
});

/** Optional auth: attaches req.user if a valid token is present, otherwise continues anonymously. */
const authenticateOptional = asyncHandler(async (req, res, next) => {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : req.cookies?.accessToken;
  if (!token) return next();
  try {
    const payload = verifyAccessToken(token);
    req.user = { id: payload.sub, role: payload.role, email: payload.email };
  } catch {
    // ignore invalid token — treat as anonymous
  }
  next();
});

/** Restricts a route to one or more roles. Call after `authenticate`. */
function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) throw ApiError.unauthorized();
    if (!roles.includes(req.user.role)) {
      throw ApiError.forbidden(`This action requires one of the following roles: ${roles.join(', ')}`);
    }
    next();
  };
}

/** Loads the full Prisma User record onto req.dbUser. Use sparingly — most routes only need req.user's claims. */
const loadFullUser = asyncHandler(async (req, res, next) => {
  if (!req.user) throw ApiError.unauthorized();
  const dbUser = await prisma.user.findUnique({ where: { id: req.user.id } });
  if (!dbUser || !dbUser.isActive) throw ApiError.unauthorized('Account not found or disabled');
  req.dbUser = dbUser;
  next();
});

/**
 * Ensures a parent can only access data for their own linked children,
 * and a student can only access their own data. Admins/teachers pass through
 * (route-level checks should still scope teacher access to their own classes).
 */
const ensureSelfOrLinkedParent = (studentIdParam = 'studentId') =>
  asyncHandler(async (req, res, next) => {
    const targetId = req.params[studentIdParam];
    if (req.user.role === 'ADMIN' || req.user.role === 'TEACHER' || req.user.role === 'SCHOOL_ADMIN') {
      return next();
    }
    if (req.user.role === 'STUDENT') {
      if (req.user.id !== targetId) throw ApiError.forbidden('You can only access your own data');
      return next();
    }
    if (req.user.role === 'PARENT') {
      const link = await prisma.parentStudent.findFirst({
        where: { parentId: req.user.id, studentId: targetId },
      });
      if (!link) throw ApiError.forbidden('This student is not linked to your parent account');
      return next();
    }
    throw ApiError.forbidden();
  });

module.exports = {
  authenticate,
  authenticateOptional,
  requireRole,
  loadFullUser,
  ensureSelfOrLinkedParent,
};
