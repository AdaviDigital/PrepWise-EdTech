const router = require('express').Router();
const { z } = require('zod');
const prisma = require('../config/db');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { authenticate } = require('../middleware/auth');
const validate = require('../middleware/validate');

router.use(authenticate);

// ---- Notes ----
router.get(
  '/',
  asyncHandler(async (req, res) => {
    const notes = await prisma.note.findMany({ where: { userId: req.user.id }, orderBy: { createdAt: 'desc' } });
    res.json({ success: true, data: notes });
  })
);

router.post(
  '/',
  validate({ body: z.object({ title: z.string().min(1).max(150), content: z.string().min(1), topicId: z.string().uuid().optional() }) }),
  asyncHandler(async (req, res) => {
    const note = await prisma.note.create({ data: { ...req.body, userId: req.user.id } });
    res.status(201).json({ success: true, data: note });
  })
);

router.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const note = await prisma.note.findFirst({ where: { id: req.params.id, userId: req.user.id } });
    if (!note) throw ApiError.notFound('Note not found');
    await prisma.note.delete({ where: { id: note.id } });
    res.json({ success: true, message: 'Note deleted' });
  })
);

// ---- Flashcard decks ----
router.get(
  '/flashcard-decks',
  asyncHandler(async (req, res) => {
    const decks = await prisma.flashcardDeck.findMany({
      where: { userId: req.user.id },
      include: { cards: true },
      orderBy: { createdAt: 'desc' },
    });
    res.json({ success: true, data: decks });
  })
);

router.post(
  '/flashcard-decks/:deckId/review',
  validate({ body: z.object({ cardId: z.string().uuid(), knewIt: z.boolean() }) }),
  asyncHandler(async (req, res) => {
    const { cardId, knewIt } = req.body;
    const card = await prisma.flashcard.findFirst({
      where: { id: cardId, deckId: req.params.deckId, deck: { userId: req.user.id } },
    });
    if (!card) throw ApiError.notFound('Flashcard not found');

    // Simple spaced-repetition: known cards come back in 3 days, unknown ones tomorrow.
    const nextReviewAt = new Date(Date.now() + (knewIt ? 3 : 1) * 86400000);
    const updated = await prisma.flashcard.update({
      where: { id: cardId },
      data: { lastReviewedAt: new Date(), nextReviewAt },
    });
    res.json({ success: true, data: updated });
  })
);

module.exports = router;
