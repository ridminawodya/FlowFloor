import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from './generated/prisma/client.js';

try {
  process.loadEnvFile(fileURLToPath(new URL('../.env', import.meta.url)));
} catch {
  // No .env file: the host provides the variables.
}

export function requireEnv(name: string) {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is missing (apps/api/.env or host settings)`);
  return value;
}

export function dbOptions() {
  const url = requireEnv('DATABASE_URL');
  const local = ['localhost', '127.0.0.1'].includes(new URL(url).hostname);
  // Remote connections are encrypted, without certificate verification.
  return {
    adapter: new PrismaPg({ connectionString: url, ssl: local ? false : { rejectUnauthorized: false } }),
  };
}

export function hashPin(pin: string) {
  const salt = randomBytes(16);
  return `${salt.toString('hex')}:${scryptSync(pin, salt, 32).toString('hex')}`;
}

export function verifyPin(pin: string, stored: string) {
  const [salt, hash] = stored.split(':');
  const actual = scryptSync(pin, Buffer.from(salt, 'hex'), 32);
  return timingSafeEqual(actual, Buffer.from(hash, 'hex'));
}
