import type { VercelRequest, VercelResponse } from '@vercel/node';
import { getDb } from './_lib/db/client.js';
import { handleGameRequest } from './_lib/game/handler.js';

// Vercel Function : /api/game (et /api/game/* via les rewrites de vercel.json).
export default async function handler(req: VercelRequest, res: VercelResponse) {
  await handleGameRequest(req, res, getDb());
}
