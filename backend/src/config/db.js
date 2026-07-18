const { PrismaClient } = require('@prisma/client');
const env = require('./env');

// Reuse a single PrismaClient instance across hot-reloads in dev
// and across serverless invocations where the module is cached.
const globalForPrisma = globalThis;

const prisma =
  globalForPrisma.__prepwisePrisma ||
  new PrismaClient({
    log: env.nodeEnv === 'development' ? ['warn', 'error'] : ['error'],
  });

if (env.nodeEnv !== 'production') {
  globalForPrisma.__prepwisePrisma = prisma;
}

module.exports = prisma;
