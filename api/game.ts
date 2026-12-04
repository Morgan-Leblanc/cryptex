import { getDb } from './_lib/db/client.js';
import { handleGameRequest, type ApiRequest, type ApiResponse } from './_lib/game/handler.js';

// Vercel Function (runtime Node) : /api/game, et /api/game/* via les rewrites de vercel.json.
// Le runtime fournit req.query / req.body (JSON parsé) et res.status() / res.json().
export default async function handler(req: ApiRequest, res: ApiResponse) {
  await handleGameRequest(req, res, getDb());
}
