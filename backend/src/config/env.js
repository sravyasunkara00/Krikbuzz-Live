import { existsSync } from 'node:fs';

if (existsSync('.env')) process.loadEnvFile('.env');

export const env = {
  port: Number(process.env.PORT) || 4000,
  databaseUrl: process.env.DATABASE_URL,
};
