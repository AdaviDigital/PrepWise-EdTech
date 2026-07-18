const prisma = require('../config/db');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');

const listResources = asyncHandler(async (req, res) => {
  const { subjectId, type, examBody, q, page = 1, pageSize = 20 } = req.query;
  const take = Math.min(Number(pageSize) || 20, 100);
  const skip = (Math.max(Number(page) || 1, 1) - 1) * take;

  const where = {
    ...(subjectId ? { subjectId } : {}),
    ...(type ? { type } : {}),
    ...(examBody ? { examBody } : {}),
    ...(q ? { title: { contains: q, mode: 'insensitive' } } : {}),
  };

  const [items, total] = await Promise.all([
    prisma.libraryResource.findMany({ where, take, skip, orderBy: { createdAt: 'desc' } }),
    prisma.libraryResource.count({ where }),
  ]);

  res.json({ success: true, data: items, pagination: { page: Number(page), pageSize: take, total } });
});

const getResource = asyncHandler(async (req, res) => {
  const resource = await prisma.libraryResource.findUnique({ where: { id: req.params.id } });
  if (!resource) throw ApiError.notFound('Resource not found');
  res.json({ success: true, data: resource });
});

const downloadResource = asyncHandler(async (req, res) => {
  const resource = await prisma.libraryResource.update({
    where: { id: req.params.id },
    data: { downloadCount: { increment: 1 } },
  });
  res.json({ success: true, data: { fileUrl: resource.fileUrl } });
});

const createResource = asyncHandler(async (req, res) => {
  const resource = await prisma.libraryResource.create({ data: req.body });
  res.status(201).json({ success: true, data: resource });
});

module.exports = { listResources, getResource, downloadResource, createResource };
