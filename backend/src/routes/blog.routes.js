const router = require('express').Router();
const { z } = require('zod');
const prisma = require('../config/db');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { authenticate, requireRole } = require('../middleware/auth');
const validate = require('../middleware/validate');

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const { category, page = 1, pageSize = 12 } = req.query;
    const take = Math.min(Number(pageSize) || 12, 50);
    const skip = (Math.max(Number(page) || 1, 1) - 1) * take;
    const where = { isPublished: true, ...(category ? { category } : {}) };

    const [posts, total] = await Promise.all([
      prisma.blogPost.findMany({ where, take, skip, orderBy: { publishedAt: 'desc' } }),
      prisma.blogPost.count({ where }),
    ]);
    res.json({ success: true, data: posts, pagination: { page: Number(page), pageSize: take, total } });
  })
);

router.get(
  '/:slug',
  asyncHandler(async (req, res) => {
    const post = await prisma.blogPost.findUnique({ where: { slug: req.params.slug } });
    if (!post || !post.isPublished) throw ApiError.notFound('Post not found');
    res.json({ success: true, data: post });
  })
);

router.post(
  '/',
  authenticate,
  requireRole('ADMIN'),
  validate({
    body: z.object({
      title: z.string().min(1).max(200),
      slug: z.string().min(1).max(220),
      excerpt: z.string().max(300).optional(),
      content: z.string().min(1),
      category: z.string().max(60).optional(),
      coverImageUrl: z.string().url().optional(),
      isPublished: z.boolean().default(false),
    }),
  }),
  asyncHandler(async (req, res) => {
    const post = await prisma.blogPost.create({
      data: {
        ...req.body,
        authorId: req.user.id,
        publishedAt: req.body.isPublished ? new Date() : null,
      },
    });
    res.status(201).json({ success: true, data: post });
  })
);

router.patch(
  '/:id',
  authenticate,
  requireRole('ADMIN'),
  asyncHandler(async (req, res) => {
    const data = { ...req.body };
    if (data.isPublished === true) data.publishedAt = new Date();
    const post = await prisma.blogPost.update({ where: { id: req.params.id }, data });
    res.json({ success: true, data: post });
  })
);

router.delete(
  '/:id',
  authenticate,
  requireRole('ADMIN'),
  asyncHandler(async (req, res) => {
    await prisma.blogPost.delete({ where: { id: req.params.id } });
    res.json({ success: true, message: 'Post deleted' });
  })
);

module.exports = router;
