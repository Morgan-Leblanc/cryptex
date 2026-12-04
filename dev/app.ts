// Application Express qui monte le handler de /api/game (dev local et tests d'intégration).
import express, { type Express } from 'express';
import type { Database } from '../api/_lib/db/client.js';
import { handleGameRequest, type ApiRequest, type ApiResponse } from '../api/_lib/game/handler.js';

export function createApp(db: Database): Express {
  const app = express();
  app.use(express.json());
  app.use('/api/game', (req, res, next) => {
    const apiReq: ApiRequest = {
      method: req.method,
      url: req.originalUrl,
      query: req.query as Record<string, unknown>,
      body: req.body,
      headers: req.headers,
    };
    handleGameRequest(apiReq, res as unknown as ApiResponse, db).catch(next);
  });
  return app;
}
