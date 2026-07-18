const { z } = require('zod');

const updateProfileSchema = z.object({
  firstName: z.string().min(1).max(80).optional(),
  lastName: z.string().min(1).max(80).optional(),
  phone: z.string().min(7).max(20).optional(),
  state: z.string().max(60).optional(),
  level: z.enum(['PRIMARY', 'SECONDARY', 'TERTIARY', 'PROFESSIONAL']).optional(),
});

const linkChildSchema = z.object({
  studentEmail: z.string().email(),
  relationship: z.string().max(40).optional(),
});

const updateStudentProfileSchema = z.object({
  currentClass: z.string().max(40).optional(),
  targetExams: z
    .array(
      z.enum([
        'COMMON_ENTRANCE', 'BECE', 'WAEC', 'NECO', 'NABTEB', 'JAMB_UTME', 'POST_UTME',
        'GST', 'SEMESTER', 'ICAN', 'ACCA', 'PMP', 'CIPM', 'NIM', 'IELTS', 'TOEFL', 'GRE', 'GMAT', 'OTHER',
      ])
    )
    .optional(),
  targetScore: z.number().int().min(0).max(400).optional(),
  examYear: z.number().int().min(2020).max(2100).optional(),
  onboardingDone: z.boolean().optional(),
});

module.exports = { updateProfileSchema, linkChildSchema, updateStudentProfileSchema };
