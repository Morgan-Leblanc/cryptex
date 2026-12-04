// Serveur de développement local : expose la même Vercel Function (api/game.ts) via Express.
// Lancer avec `npm run server` (port 3001, proxifié par Vite sur /api).
import { getDb } from '../api/_lib/db/client.js';
import { createApp } from './app.js';

const PORT = Number(process.env.PORT ?? 3001);

createApp(getDb()).listen(PORT, () => {
  console.log(`Cryptex API (dev) : http://localhost:${PORT}/api/game`);
});

