process.env.JWT_ACCESS_SECRET = 'test-access-secret';
process.env.JWT_REFRESH_SECRET = 'test-refresh-secret';
process.env.DATABASE_URL = 'postgresql://user:pass@localhost:5432/prepwise';

const { signAccessToken, signRefreshToken, verifyAccessToken, verifyRefreshToken, expiryToDate } = require('../src/utils/tokens');
const ApiError = require('../src/utils/ApiError');

describe('tokens util', () => {
  const fakeUser = { id: 'user-123', role: 'STUDENT', email: 'test@prepwise.ng' };

  it('signs and verifies an access token round-trip', () => {
    const token = signAccessToken(fakeUser);
    const payload = verifyAccessToken(token);
    expect(payload.sub).toBe(fakeUser.id);
    expect(payload.role).toBe('STUDENT');
  });

  it('signs and verifies a refresh token round-trip', () => {
    const token = signRefreshToken(fakeUser);
    const payload = verifyRefreshToken(token);
    expect(payload.sub).toBe(fakeUser.id);
    expect(payload.jti).toBeDefined();
  });

  it('rejects a token signed with the wrong secret', () => {
    const jwt = require('jsonwebtoken');
    const badToken = jwt.sign({ sub: 'x' }, 'wrong-secret');
    expect(() => verifyAccessToken(badToken)).toThrow();
  });

  it('converts an expiresIn string into a future date', () => {
    const date = expiryToDate('30d');
    const diffDays = (date.getTime() - Date.now()) / 86400000;
    expect(diffDays).toBeGreaterThan(29);
    expect(diffDays).toBeLessThan(31);
  });
});

describe('ApiError', () => {
  it('builds the right status codes via static helpers', () => {
    expect(ApiError.badRequest().statusCode).toBe(400);
    expect(ApiError.unauthorized().statusCode).toBe(401);
    expect(ApiError.forbidden().statusCode).toBe(403);
    expect(ApiError.notFound().statusCode).toBe(404);
    expect(ApiError.conflict().statusCode).toBe(409);
    expect(ApiError.internal().statusCode).toBe(500);
  });

  it('marks errors as operational', () => {
    const err = ApiError.badRequest('bad input');
    expect(err.isOperational).toBe(true);
    expect(err.message).toBe('bad input');
  });
});
