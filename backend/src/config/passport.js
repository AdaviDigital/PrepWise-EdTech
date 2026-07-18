const passport = require('passport');
const { Strategy: GoogleStrategy } = require('passport-google-oauth20');
const { Strategy: MicrosoftStrategy } = require('passport-microsoft');
const env = require('./env');
const logger = require('../utils/logger');

/**
 * OAuth strategies are only registered if their credentials are present in
 * the environment, so the server boots cleanly in dev/demo setups that
 * haven't configured Google/Microsoft apps yet. The actual account
 * creation/lookup happens in auth.controller.js#handleOAuthLogin so both
 * providers share one code path.
 */

if (env.oauth.google.clientId && env.oauth.google.clientSecret) {
  passport.use(
    new GoogleStrategy(
      {
        clientID: env.oauth.google.clientId,
        clientSecret: env.oauth.google.clientSecret,
        callbackURL: env.oauth.google.callbackUrl || '/api/v1/auth/google/callback',
      },
      (accessToken, refreshToken, profile, done) => {
        done(null, {
          provider: 'google',
          providerId: profile.id,
          email: profile.emails?.[0]?.value,
          firstName: profile.name?.givenName,
          lastName: profile.name?.familyName,
          avatarUrl: profile.photos?.[0]?.value,
        });
      }
    )
  );
} else {
  logger.warn('[passport] Google OAuth not configured (GOOGLE_CLIENT_ID/SECRET missing)');
}

if (env.oauth.microsoft.clientId && env.oauth.microsoft.clientSecret) {
  passport.use(
    new MicrosoftStrategy(
      {
        clientID: env.oauth.microsoft.clientId,
        clientSecret: env.oauth.microsoft.clientSecret,
        callbackURL: env.oauth.microsoft.callbackUrl || '/api/v1/auth/microsoft/callback',
        scope: ['user.read'],
      },
      (accessToken, refreshToken, profile, done) => {
        done(null, {
          provider: 'microsoft',
          providerId: profile.id,
          email: profile.emails?.[0]?.value || profile._json?.mail,
          firstName: profile.name?.givenName,
          lastName: profile.name?.familyName,
          avatarUrl: null,
        });
      }
    )
  );
} else {
  logger.warn('[passport] Microsoft OAuth not configured (MICROSOFT_CLIENT_ID/SECRET missing)');
}

// Stateless: we don't use Passport sessions (JWT instead), but session()
// middleware requires these to exist if it's ever mounted.
passport.serializeUser((user, done) => done(null, user));
passport.deserializeUser((obj, done) => done(null, obj));

module.exports = passport;
