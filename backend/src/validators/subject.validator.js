const { z } = require('zod');

const levelEnum = z.enum(['PRIMARY', 'SECONDARY', 'TERTIARY', 'PROFESSIONAL']);

const createSubjectSchema = z.object({
  name: z.string().min(1).max(80),
  slug: z.string().min(1).max(80),
  level: z.array(levelEnum).min(1),
  iconKey: z.string().max(40).optional(),
});

const createTopicSchema = z.object({
  name: z.string().min(1).max(120),
  slug: z.string().min(1).max(120),
});

module.exports = { createSubjectSchema, createTopicSchema };
