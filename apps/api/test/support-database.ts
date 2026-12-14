import { inject } from 'vitest';
import { resetConfigForTests } from '../src/config';
import { PrismaService } from '../src/core/prisma.service';

const configKeys = [
  'DATABASE_URL',
  'NODE_ENV',
  'JWT_SECRET',
  'RESEND_API_KEY',
  'EMAIL_FROM',
  'EMAIL_OUTBOX_ENCRYPTION_KEY',
  'PUBLIC_APP_URL',
] as const;

export async function connectTestDatabase() {
  const savedEnvironment = new Map<string, string | undefined>();
  for (const key of configKeys) savedEnvironment.set(key, process.env[key]);
  Object.assign(process.env, {
    DATABASE_URL: inject('databaseUrl'),
    NODE_ENV: 'test',
    JWT_SECRET: 'test-secret-de-test-tres-long-0123456789',
    RESEND_API_KEY: 're_test_placeholder',
    EMAIL_FROM: 'tests@example.com',
    EMAIL_OUTBOX_ENCRYPTION_KEY: Buffer.alloc(32, 7).toString('base64'),
    PUBLIC_APP_URL: 'http://localhost:4200',
  });
  resetConfigForTests();

  const prisma = new PrismaService();
  try {
    await prisma.$connect();
  } catch (error) {
    await prisma.$disconnect();
    for (const key of configKeys) {
      const value = savedEnvironment.get(key);
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    resetConfigForTests();
    throw error;
  }

  return {
    prisma,
    close: async () => {
      await prisma.$disconnect();
      for (const key of configKeys) {
        const value = savedEnvironment.get(key);
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
      resetConfigForTests();
    },
  };
}
