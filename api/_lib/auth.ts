import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { eq } from 'drizzle-orm';
import type { Database } from './db/client.js';
import { adminUsers } from './db/schema.js';

export const ADMIN_USERNAME = 'admin2026';
/** Mot de passe initial (créé au premier login) tant qu'il n'a pas été changé depuis le panneau admin. */
const DEFAULT_ADMIN_PASSWORD = 'admin2026';
const DEV_JWT_SECRET = 'cryptex-dev-only-secret';

export interface AdminTokenPayload {
  username: string;
  isAdmin: boolean;
}

function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET;
  if (secret) return secret;
  if (process.env.VERCEL_ENV === 'production') {
    throw new Error('JWT_SECRET environment variable must be set in production');
  }
  return DEV_JWT_SECRET;
}

export function generateAdminToken(username: string): string {
  return jwt.sign({ username, isAdmin: true }, getJwtSecret(), { expiresIn: '24h' });
}

export function verifyAdminToken(token: string): AdminTokenPayload | null {
  try {
    const payload = jwt.verify(token, getJwtSecret());
    if (typeof payload === 'object' && payload.isAdmin === true && typeof payload.username === 'string') {
      return { username: payload.username, isAdmin: true };
    }
    return null;
  } catch {
    return null;
  }
}

/** Extrait et vérifie le token `Authorization: Bearer <jwt>`. */
export function getAdminFromHeader(authorization: string | undefined): AdminTokenPayload | null {
  if (!authorization?.startsWith('Bearer ')) return null;
  return verifyAdminToken(authorization.slice('Bearer '.length));
}

export function isAdminUsername(username: string): boolean {
  return username.toLowerCase() === ADMIN_USERNAME.toLowerCase();
}

export async function setAdminPassword(db: Database, password: string): Promise<void> {
  const passwordHash = await bcrypt.hash(password, 10);
  await db
    .insert(adminUsers)
    .values({ username: ADMIN_USERNAME, passwordHash })
    .onConflictDoUpdate({ target: adminUsers.username, set: { passwordHash } });
}

export async function verifyAdminPassword(db: Database, password: string): Promise<boolean> {
  let [admin] = await db.select().from(adminUsers).where(eq(adminUsers.username, ADMIN_USERNAME));
  if (!admin) {
    await setAdminPassword(db, process.env.ADMIN_INITIAL_PASSWORD || DEFAULT_ADMIN_PASSWORD);
    [admin] = await db.select().from(adminUsers).where(eq(adminUsers.username, ADMIN_USERNAME));
  }
  return bcrypt.compare(password, admin.passwordHash);
}
