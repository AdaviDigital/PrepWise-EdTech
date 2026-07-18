const router = require('express').Router();
const { z } = require('zod');
const prisma = require('../config/db');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { authenticate } = require('../middleware/auth');
const validate = require('../middleware/validate');

// ---- Forum posts ----
router.get(
  '/posts',
  asyncHandler(async (req, res) => {
    const { subjectTag, q } = req.query;
    const posts = await prisma.communityPost.findMany({
      where: {
        ...(subjectTag ? { subjectTag } : {}),
        ...(q ? { title: { contains: q, mode: 'insensitive' } } : {}),
      },
      include: {
        author: { select: { firstName: true, lastName: true, avatarUrl: true } },
        _count: { select: { comments: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    res.json({ success: true, data: posts });
  })
);

router.get(
  '/posts/:id',
  asyncHandler(async (req, res) => {
    const post = await prisma.communityPost.findUnique({
      where: { id: req.params.id },
      include: {
        author: { select: { firstName: true, lastName: true, avatarUrl: true } },
        comments: {
          include: { author: { select: { firstName: true, lastName: true, avatarUrl: true } } },
          orderBy: { createdAt: 'asc' },
        },
      },
    });
    if (!post) throw ApiError.notFound('Post not found');
    res.json({ success: true, data: post });
  })
);

router.post(
  '/posts',
  authenticate,
  validate({ body: z.object({ title: z.string().min(1).max(200), body: z.string().min(1), subjectTag: z.string().max(60).optional() }) }),
  asyncHandler(async (req, res) => {
    const post = await prisma.communityPost.create({ data: { ...req.body, authorId: req.user.id } });
    res.status(201).json({ success: true, data: post });
  })
);

router.post(
  '/posts/:id/comments',
  authenticate,
  validate({ body: z.object({ body: z.string().min(1).max(3000) }) }),
  asyncHandler(async (req, res) => {
    const post = await prisma.communityPost.findUnique({ where: { id: req.params.id } });
    if (!post) throw ApiError.notFound('Post not found');
    const comment = await prisma.communityComment.create({
      data: { postId: post.id, authorId: req.user.id, body: req.body.body },
    });
    res.status(201).json({ success: true, data: comment });
  })
);

router.patch(
  '/posts/:id/mark-answered',
  authenticate,
  asyncHandler(async (req, res) => {
    const post = await prisma.communityPost.findUnique({ where: { id: req.params.id } });
    if (!post) throw ApiError.notFound('Post not found');
    if (post.authorId !== req.user.id && req.user.role !== 'ADMIN') throw ApiError.forbidden();
    const updated = await prisma.communityPost.update({ where: { id: post.id }, data: { isAnswered: true } });
    res.json({ success: true, data: updated });
  })
);

// ---- Study groups ----
router.get(
  '/groups',
  asyncHandler(async (req, res) => {
    const groups = await prisma.studyGroup.findMany({
      where: { isPrivate: false },
      include: { _count: { select: { members: true } } },
      orderBy: { createdAt: 'desc' },
    });
    res.json({ success: true, data: groups });
  })
);

router.post(
  '/groups',
  authenticate,
  validate({ body: z.object({ name: z.string().min(1).max(120), description: z.string().max(500).optional(), isPrivate: z.boolean().default(false) }) }),
  asyncHandler(async (req, res) => {
    const group = await prisma.studyGroup.create({
      data: { ...req.body, members: { create: { userId: req.user.id } } },
    });
    res.status(201).json({ success: true, data: group });
  })
);

router.post(
  '/groups/:id/join',
  authenticate,
  asyncHandler(async (req, res) => {
    const membership = await prisma.studyGroupMember.upsert({
      where: { groupId_userId: { groupId: req.params.id, userId: req.user.id } },
      update: {},
      create: { groupId: req.params.id, userId: req.user.id },
    });
    res.status(201).json({ success: true, data: membership });
  })
);

router.delete(
  '/groups/:id/leave',
  authenticate,
  asyncHandler(async (req, res) => {
    await prisma.studyGroupMember.deleteMany({ where: { groupId: req.params.id, userId: req.user.id } });
    res.json({ success: true, message: 'Left group' });
  })
);

module.exports = router;
