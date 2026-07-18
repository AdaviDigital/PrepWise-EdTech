const router = require('express').Router();
const { z } = require('zod');
const { authenticate } = require('../middleware/auth');
const validate = require('../middleware/validate');
const ctrl = require('../controllers/studyplan.controller');

router.use(authenticate);

const createPlanSchema = z.object({
  title: z.string().min(1).max(150),
  examBody: z.string().optional(),
  targetDate: z.coerce.date().optional(),
});

const createTaskSchema = z.object({
  title: z.string().min(1).max(200),
  subjectName: z.string().max(80).optional(),
  scheduledAt: z.coerce.date(),
  durationMins: z.number().int().min(5).max(480).default(25),
  isPomodoro: z.boolean().default(false),
});

const updateTaskSchema = z.object({
  title: z.string().min(1).max(200).optional(),
  scheduledAt: z.coerce.date().optional(),
  durationMins: z.number().int().min(5).max(480).optional(),
  isDone: z.boolean().optional(),
});

router.get('/', ctrl.listPlans);
router.get('/:id', ctrl.getPlan);
router.post('/', validate({ body: createPlanSchema }), ctrl.createPlan);
router.post('/:id/tasks', validate({ body: createTaskSchema }), ctrl.addTask);
router.patch('/tasks/:taskId', validate({ body: updateTaskSchema }), ctrl.updateTask);
router.delete('/:id', ctrl.deletePlan);

module.exports = router;
