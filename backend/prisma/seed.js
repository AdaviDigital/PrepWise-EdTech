/* eslint-disable no-console */
const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Seeding PrepWise database...');

  // ---------------- Plans ----------------
  const plans = [
    { tier: 'FREE', name: 'Free', priceMonthly: 0, priceAnnual: 0, features: ['5 AI questions/day', '1 CBT mock/week', 'Limited question bank'] },
    { tier: 'BASIC', name: 'Basic', priceMonthly: 120000, priceAnnual: 1150000, features: ['Unlimited AI questions', '5 CBT mocks/week', 'Full question bank', 'Study planner'] },
    { tier: 'PREMIUM', name: 'Premium', priceMonthly: 250000, priceAnnual: 2400000, features: ['Everything in Basic', 'Unlimited CBT mocks', 'AI Exam Predictor', 'Video lessons & live classes', 'Offline downloads'] },
    { tier: 'SCHOOL', name: 'School', priceMonthly: 0, priceAnnual: 0, features: ['Institution dashboard', 'Teacher & CBT tools', 'Bulk student accounts', 'Dedicated support'] },
    { tier: 'ENTERPRISE', name: 'Enterprise', priceMonthly: 0, priceAnnual: 0, features: ['Multi-school rollout', 'Custom branding', 'SSO', 'Dedicated onboarding'] },
  ];
  for (const p of plans) {
    await prisma.plan.upsert({ where: { tier: p.tier }, update: p, create: p });
  }
  console.log(`  ✓ ${plans.length} plans`);

  // ---------------- Badges ----------------
  const badges = [
    { key: 'streak-7', name: '7-Day Streak', description: 'Studied 7 days in a row' },
    { key: 'streak-30', name: '30-Day Streak', description: 'Studied 30 days in a row' },
    { key: 'level-10', name: 'Level 10', description: 'Reached level 10' },
    { key: 'xp-5000', name: 'XP Grinder', description: 'Earned 5,000 XP' },
    { key: 'perfect-score', name: 'Perfect Score', description: '100% on a full mock exam' },
  ];
  for (const b of badges) {
    await prisma.badge.upsert({ where: { key: b.key }, update: b, create: b });
  }
  console.log(`  ✓ ${badges.length} badges`);

  // ---------------- Subjects ----------------
  const subjectDefs = [
    { name: 'Mathematics', slug: 'mathematics', level: ['PRIMARY', 'SECONDARY', 'TERTIARY'] },
    { name: 'English Language', slug: 'english-language', level: ['PRIMARY', 'SECONDARY'] },
    { name: 'Physics', slug: 'physics', level: ['SECONDARY'] },
    { name: 'Chemistry', slug: 'chemistry', level: ['SECONDARY'] },
    { name: 'Biology', slug: 'biology', level: ['SECONDARY'] },
    { name: 'Economics', slug: 'economics', level: ['SECONDARY', 'TERTIARY'] },
    { name: 'Government', slug: 'government', level: ['SECONDARY'] },
    { name: 'Geography', slug: 'geography', level: ['SECONDARY'] },
    { name: 'Commerce', slug: 'commerce', level: ['SECONDARY'] },
    { name: 'Computer Studies', slug: 'computer-studies', level: ['SECONDARY', 'TERTIARY'] },
  ];
  const subjects = {};
  for (const s of subjectDefs) {
    subjects[s.slug] = await prisma.subject.upsert({ where: { slug: s.slug }, update: s, create: s });
  }
  console.log(`  ✓ ${subjectDefs.length} subjects`);

  // ---------------- Topics ----------------
  const mathTopics = ['Algebra', 'Quadratic Equations', 'Trigonometry', 'Geometry', 'Statistics'];
  for (const name of mathTopics) {
    await prisma.topic.upsert({
      where: { subjectId_slug: { subjectId: subjects.mathematics.id, slug: name.toLowerCase().replace(/\s+/g, '-') } },
      update: {},
      create: { subjectId: subjects.mathematics.id, name, slug: name.toLowerCase().replace(/\s+/g, '-') },
    });
  }
  console.log('  ✓ sample topics');

  // ---------------- Sample questions ----------------
  const sampleQuestions = [
    {
      subjectId: subjects.mathematics.id,
      examBody: 'WAEC',
      examYear: 2024,
      difficulty: 'MEDIUM',
      prompt: 'Solve for x: 2x² − 5x − 3 = 0',
      options: [
        { key: 'A', text: 'x = 3 or x = -0.5' },
        { key: 'B', text: 'x = -3 or x = 0.5' },
        { key: 'C', text: 'x = 3 or x = 0.5' },
        { key: 'D', text: 'x = -3 or x = -0.5' },
      ],
      correctAnswer: 'A',
      explanation: 'Using the quadratic formula with a=2, b=-5, c=-3: x = (5 ± 7) / 4, giving x = 3 or x = -0.5.',
    },
    {
      subjectId: subjects['english-language'].id,
      examBody: 'WAEC',
      examYear: 2024,
      difficulty: 'MEDIUM',
      prompt: 'Choose the option that best completes: "Neither the teacher nor the students ___ satisfied."',
      options: [
        { key: 'A', text: 'was' },
        { key: 'B', text: 'were' },
        { key: 'C', text: 'is' },
        { key: 'D', text: 'are' },
      ],
      correctAnswer: 'B',
      explanation: 'With "neither...nor", the verb agrees with the subject closer to it — "students" is plural, so "were" is correct.',
    },
    {
      subjectId: subjects.physics.id,
      examBody: 'JAMB_UTME',
      examYear: 2025,
      difficulty: 'HARD',
      prompt: 'A body of mass 2kg accelerates at 5m/s². What is the net force acting on it?',
      options: [
        { key: 'A', text: '2.5 N' },
        { key: 'B', text: '5 N' },
        { key: 'C', text: '10 N' },
        { key: 'D', text: '20 N' },
      ],
      correctAnswer: 'C',
      explanation: 'Using F = ma: F = 2kg × 5m/s² = 10N.',
    },
    {
      subjectId: subjects.mathematics.id,
      examBody: 'WAEC',
      examYear: 2024,
      difficulty: 'EASY',
      prompt: 'What is 15% of 200?',
      options: [
        { key: 'A', text: '20' },
        { key: 'B', text: '25' },
        { key: 'C', text: '30' },
        { key: 'D', text: '35' },
      ],
      correctAnswer: 'C',
      explanation: '15% of 200 = 0.15 × 200 = 30.',
    },
  ];
  for (const q of sampleQuestions) {
    await prisma.question.create({ data: q });
  }
  console.log(`  ✓ ${sampleQuestions.length} sample questions`);

  // ---------------- Sample exam ----------------
  const allQuestions = await prisma.question.findMany();
  await prisma.exam.upsert({
    where: { id: 'seed-demo-waec-maths' },
    update: {},
    create: {
      id: 'seed-demo-waec-maths',
      title: 'WAEC Mathematics Practice Mock',
      examBody: 'WAEC',
      subjectId: subjects.mathematics.id,
      durationMins: 60,
      totalMarks: allQuestions.length,
      isRandomized: true,
      examQuestions: {
        create: allQuestions.map((q, i) => ({ questionId: q.id, order: i })),
      },
    },
  });
  console.log('  ✓ demo exam');

  // ---------------- Demo users ----------------
  const passwordHash = await bcrypt.hash('Password123!', 12);

  const admin = await prisma.user.upsert({
    where: { email: 'admin@prepwise.ng' },
    update: {},
    create: {
      email: 'admin@prepwise.ng',
      firstName: 'PrepWise',
      lastName: 'Admin',
      role: 'ADMIN',
      passwordHash,
      isEmailVerified: true,
      gamificationProfile: { create: {} },
    },
  });

  const school = await prisma.school.upsert({
    where: { slug: 'distinction-grade-college' },
    update: {},
    create: {
      name: 'Distinction Grade College',
      slug: 'distinction-grade-college',
      state: 'Lagos',
      contactEmail: 'info@distinctiongrade.ng',
      planTier: 'SCHOOL',
      isVerified: true,
    },
  });

  const student = await prisma.user.upsert({
    where: { email: 'student@prepwise.ng' },
    update: {},
    create: {
      email: 'student@prepwise.ng',
      firstName: 'Chiamaka',
      lastName: 'Okafor',
      role: 'STUDENT',
      level: 'SECONDARY',
      passwordHash,
      isEmailVerified: true,
      schoolId: school.id,
      studentProfile: { create: { currentClass: 'SS3', targetExams: ['WAEC', 'JAMB_UTME'], examYear: 2027 } },
      gamificationProfile: { create: { xp: 3420, level: 7, currentStreak: 47, longestStreak: 62 } },
    },
  });

  const parent = await prisma.user.upsert({
    where: { email: 'parent@prepwise.ng' },
    update: {},
    create: {
      email: 'parent@prepwise.ng',
      firstName: 'Mrs.',
      lastName: 'Okafor',
      role: 'PARENT',
      passwordHash,
      isEmailVerified: true,
      gamificationProfile: { create: {} },
    },
  });
  await prisma.parentStudent.upsert({
    where: { parentId_studentId: { parentId: parent.id, studentId: student.id } },
    update: {},
    create: { parentId: parent.id, studentId: student.id, relationship: 'Mother' },
  });

  const teacher = await prisma.user.upsert({
    where: { email: 'teacher@prepwise.ng' },
    update: {},
    create: {
      email: 'teacher@prepwise.ng',
      firstName: 'Adewale',
      lastName: 'Johnson',
      role: 'TEACHER',
      passwordHash,
      isEmailVerified: true,
      schoolId: school.id,
      teacherProfile: { create: { bio: 'Physics teacher', yearsExperience: 8 } },
      gamificationProfile: { create: {} },
    },
  });

  console.log('  ✓ demo users: admin@prepwise.ng / student@prepwise.ng / parent@prepwise.ng / teacher@prepwise.ng');
  console.log('    (password for all demo accounts: Password123!)');
  console.log(`  ✓ demo school: ${school.name}, demo teacher: ${teacher.email}`);

  // ---------------- Blog post ----------------
  await prisma.blogPost.upsert({
    where: { slug: 'time-management-waec' },
    update: {},
    create: {
      authorId: admin.id,
      title: '10 Time-Management Tricks for WAEC Theory Papers',
      slug: 'time-management-waec',
      excerpt: 'Practical strategies to help WAEC candidates finish theory papers with time to review.',
      content: 'Full article content goes here...',
      category: 'WAEC Tips',
      isPublished: true,
      publishedAt: new Date(),
    },
  });
  console.log('  ✓ sample blog post');

  console.log('✅ Seed complete.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
