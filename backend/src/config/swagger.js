const swaggerJsdoc = require('swagger-jsdoc');

/**
 * Hand-authored OpenAPI summary covering every route group. This is
 * intentionally a high-level reference (not every field/response is
 * exhaustively documented) — see the README and route files for full
 * request/response shapes. Expand with JSDoc `@openapi` blocks above
 * individual route handlers and swagger-jsdoc will merge them in.
 */
const definition = {
  openapi: '3.0.3',
  info: {
    title: 'PrepWise API',
    version: '1.0.0',
    description:
      "Nigeria's AI-Powered Study Assistant & Examination Success Platform — REST API. " +
      'All endpoints are prefixed with /api/v1. Authenticated endpoints expect ' +
      '`Authorization: Bearer <accessToken>`.',
    contact: { name: 'PrepWise', email: 'olatundeajayi87@yahoo.com' },
  },
  servers: [
    { url: '/api/v1', description: 'Current server' },
  ],
  components: {
    securitySchemes: {
      bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
    },
  },
  security: [{ bearerAuth: [] }],
  tags: [
    { name: 'Auth', description: 'Registration, login, tokens, OAuth, 2FA, password reset' },
    { name: 'Users', description: 'Profiles, avatars, parent-child linking' },
    { name: 'Subjects', description: 'Curriculum subjects & topics' },
    { name: 'Questions', description: 'Question bank (browse, answer, author, AI-generate)' },
    { name: 'Exams', description: 'CBT exam engine — attempts, grading, leaderboards' },
    { name: 'AI', description: 'AI Study Assistant, Homework Helper, Essay Checker, Flashcards, Study Planner, Exam Predictor' },
    { name: 'Study Plans', description: 'Manual study plan & task CRUD' },
    { name: 'Library', description: 'Digital library resources' },
    { name: 'Videos', description: 'Video learning & live classes' },
    { name: 'Notes', description: 'Notes & flashcard decks' },
    { name: 'Gamification', description: 'XP, streaks, badges, leaderboard' },
    { name: 'Community', description: 'Forum posts, comments, study groups' },
    { name: 'Blog', description: 'SEO blog content' },
    { name: 'Billing', description: 'Plans, checkout (Paystack/Flutterwave/Stripe), subscriptions' },
    { name: 'Notifications', description: 'In-app / email / SMS / WhatsApp notifications' },
    { name: 'Support', description: 'Support tickets' },
    { name: 'Schools', description: 'Institution management & dashboards' },
    { name: 'Teachers', description: 'Assignments & class analytics' },
    { name: 'Parents', description: 'Linked-child progress dashboards' },
    { name: 'Admin', description: 'Platform-wide analytics & moderation' },
  ],
  paths: {
    '/auth/register': { post: { tags: ['Auth'], summary: 'Create an account', security: [] } },
    '/auth/login': { post: { tags: ['Auth'], summary: 'Log in with email + password (+ optional 2FA code)', security: [] } },
    '/auth/refresh': { post: { tags: ['Auth'], summary: 'Rotate an access token using a refresh token', security: [] } },
    '/auth/me': { get: { tags: ['Auth'], summary: 'Get the current authenticated user' } },
    '/auth/google': { get: { tags: ['Auth'], summary: 'Start Google OAuth login', security: [] } },
    '/auth/microsoft': { get: { tags: ['Auth'], summary: 'Start Microsoft OAuth login', security: [] } },

    '/users/me/profile': {
      get: { tags: ['Users'], summary: "Get the current user's full profile" },
      patch: { tags: ['Users'], summary: 'Update profile fields' },
    },
    '/users/me/link-child': { post: { tags: ['Users'], summary: 'Parent: link a student account by email' } },

    '/subjects': { get: { tags: ['Subjects'], summary: 'List subjects (optionally filtered by level)', security: [] } },

    '/questions': { get: { tags: ['Questions'], summary: 'Search the question bank', security: [] } },
    '/questions/{id}/answer': { post: { tags: ['Questions'], summary: 'Submit an answer for instant feedback' } },
    '/questions/ai-generate': { post: { tags: ['Questions'], summary: 'Teacher/Admin: AI-generate a batch of questions' } },

    '/exams': { get: { tags: ['Exams'], summary: 'Browse CBT exams', security: [] } },
    '/exams/{id}/start': { post: { tags: ['Exams'], summary: 'Start a randomized/timed CBT attempt' } },
    '/exams/attempts/{attemptId}/answer': { post: { tags: ['Exams'], summary: 'Answer/flag a question during an attempt' } },
    '/exams/attempts/{attemptId}/submit': { post: { tags: ['Exams'], summary: 'Submit and auto-grade an attempt' } },
    '/exams/attempts/{attemptId}/review': { get: { tags: ['Exams'], summary: 'Review a graded attempt with explanations' } },

    '/ai/chat': { post: { tags: ['AI'], summary: 'AI Study Assistant chat (RAG-grounded)' } },
    '/ai/homework-help': { post: { tags: ['AI'], summary: 'Upload a homework file/photo for OCR + AI explanation' } },
    '/ai/essay-check': { post: { tags: ['AI'], summary: 'Grammar & WAEC-style essay scoring feedback' } },
    '/ai/flashcards': { post: { tags: ['AI'], summary: 'Generate and save a flashcard deck from a topic' } },
    '/ai/study-plan': { post: { tags: ['AI'], summary: 'Generate a personalised study plan' } },
    '/ai/exam-predictor/{examBody}': { get: { tags: ['AI'], summary: 'Predicted score & readiness for an exam body' } },

    '/library': { get: { tags: ['Library'], summary: 'Browse books, past questions, notes, slides, worksheets', security: [] } },
    '/videos': { get: { tags: ['Videos'], summary: 'Browse recorded & live video lessons', security: [] } },

    '/notes': { get: { tags: ['Notes'], summary: "List the user's notes" } },
    '/notes/flashcard-decks': { get: { tags: ['Notes'], summary: "List the user's flashcard decks" } },

    '/gamification/me': { get: { tags: ['Gamification'], summary: "Get the user's XP/level/streak/badges" } },
    '/gamification/leaderboard': { get: { tags: ['Gamification'], summary: 'Global or school leaderboard', security: [] } },

    '/community/posts': { get: { tags: ['Community'], summary: 'Browse forum posts', security: [] } },
    '/community/groups': { get: { tags: ['Community'], summary: 'Browse public study groups', security: [] } },

    '/blog': { get: { tags: ['Blog'], summary: 'List published blog posts', security: [] } },

    '/billing/plans': { get: { tags: ['Billing'], summary: 'List subscription plans', security: [] } },
    '/billing/checkout': { post: { tags: ['Billing'], summary: 'Initialize a Paystack/Flutterwave/Stripe checkout' } },
    '/billing/verify': { post: { tags: ['Billing'], summary: 'Verify a payment and activate the subscription' } },

    '/notifications': { get: { tags: ['Notifications'], summary: "List the user's notifications" } },

    '/support': {
      get: { tags: ['Support'], summary: "List the user's tickets (or all, for admins)" },
      post: { tags: ['Support'], summary: 'Open a support ticket' },
    },

    '/schools': { get: { tags: ['Schools'], summary: 'List/search schools', security: [] } },
    '/schools/{id}/dashboard': { get: { tags: ['Schools'], summary: 'Institution dashboard analytics' } },

    '/teachers/me/students': { get: { tags: ['Teachers'], summary: "List the teacher's school students" } },
    '/teachers/me/assignments': { get: { tags: ['Teachers'], summary: "List the teacher's assignments" } },

    '/parents/children/{studentId}/overview': { get: { tags: ['Parents'], summary: "A linked child's progress overview" } },

    '/admin/overview': { get: { tags: ['Admin'], summary: 'Platform-wide headline metrics' } },
  },
};

const swaggerSpec = swaggerJsdoc({ definition, apis: [] });

module.exports = swaggerSpec;
