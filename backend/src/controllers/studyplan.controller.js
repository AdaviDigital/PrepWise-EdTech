const prisma = require('../config/db');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const gamification = require('../services/gamification.service');

// GET /study-plans
const listPlans = asyncHandler(async (req, res) => {
  const plans = await prisma.studyPlan.findMany({
    where: { userId: req.user.id },
    include: { tasks: { orderBy: { scheduledAt: 'asc' } } },
    orderBy: { createdAt: 'desc' },
  });
  res.json({ success: true, data: plans });
});

// GET /study-plans/:id
const getPlan = asyncHandler(async (req, res) => {
  const plan = await prisma.studyPlan.findFirst({
    where: { id: req.params.id, userId: req.user.id },
    include: { tasks: { orderBy: { scheduledAt: 'asc' } } },
  });
  if (!plan) throw ApiError.notFound('Study plan not found');
  res.json({ success: true, data: plan });
});

// POST /study-plans (manual creation, without AI)
const createPlan = asyncHandler(async (req, res) => {
  const plan = await prisma.studyPlan.create({ data: { ...req.body, userId: req.user.id } });
  res.status(201).json({ success: true, data: plan });
});

// POST /study-plans/:id/tasks
const addTask = asyncHandler(async (req, res) => {
  const plan = await prisma.studyPlan.findFirst({ where: { id: req.params.id, userId: req.user.id } });
  if (!plan) throw ApiError.notFound('Study plan not found');
  const task = await prisma.studyTask.create({ data: { ...req.body, planId: plan.id } });
  res.status(201).json({ success: true, data: task });
});

// PATCH /study-plans/tasks/:taskId  (e.g. mark done)
const updateTask = asyncHandler(async (req, res) => {
  const task = await prisma.studyTask.findUnique({ where: { id: req.params.taskId }, include: { plan: true } });
  if (!task || task.plan.userId !== req.user.id) throw ApiError.notFound('Task not found');

  const updated = await prisma.studyTask.update({ where: { id: task.id }, data: req.body });
  if (req.body.isDone === true) {
    await gamification.awardXp(req.user.id, 'AI_SESSION', 2); // small bonus for completing a planned task
  }
  res.json({ success: true, data: updated });
});

// DELETE /study-plans/:id
const deletePlan = asyncHandler(async (req, res) => {
  const plan = await prisma.studyPlan.findFirst({ where: { id: req.params.id, userId: req.user.id } });
  if (!plan) throw ApiError.notFound('Study plan not found');
  await prisma.studyPlan.delete({ where: { id: plan.id } });
  res.json({ success: true, message: 'Study plan deleted' });
});

module.exports = { listPlans, getPlan, createPlan, addTask, updateTask, deletePlan };
