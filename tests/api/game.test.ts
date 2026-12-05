// Tests d'intégration de /api/game contre la base Postgres locale de test (cryptex_test).
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import { sql } from 'drizzle-orm';
import * as schema from '../../api/_lib/db/schema.js';
import { closeDb, getDb, type Database } from '../../api/_lib/db/client.js';
import { createApp } from '../../dev/app.js';

const db = getDb();
const app = createApp(db);

// Deuxième pool indépendant : simule une autre instance serverless qui partage la même base.
const otherPool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 2 });
const otherApp = createApp(drizzle(otherPool, { schema }) as Database);

async function adminToken(): Promise<string> {
  const res = await request(app)
    .post('/api/game?action=admin-auth')
    .send({ username: 'admin2026', password: 'admin2026' })
    .expect(200);
  return res.body.token as string;
}

function asAdmin(token: string) {
  const auth = { Authorization: `Bearer ${token}` };
  return {
    post: (action: string, body: object = {}) =>
      request(app).post(`/api/game?action=${action}`).set(auth).send(body),
    get: () => request(app).get('/api/game?admin=true').set(auth),
    put: (body: object) => request(app).put('/api/game').set(auth).send(body),
  };
}

const post = (action: string, body: object = {}) => request(app).post(`/api/game?action=${action}`).send(body);

async function setupGame(mode: 'free' | 'controlled' = 'free') {
  const token = await adminToken();
  const admin = asAdmin(token);
  await admin.post('create-game', { code: 'abcd12' }).expect(200);
  if (mode === 'controlled') await admin.post('set-mode', { mode }).expect(200);
  return admin;
}

beforeEach(async () => {
  await db.execute(sql`TRUNCATE game_state, players, admin_users`);
});

afterAll(async () => {
  await otherPool.end();
  await closeDb();
});

describe('authentification admin', () => {
  it('refuse un mauvais mot de passe et délivre un token valide sinon', async () => {
    await post('admin-auth', { username: 'admin2026', password: 'nope' }).expect(401);
    await post('admin-auth', { username: 'someone', password: 'admin2026' }).expect(401);
    await post('admin-auth', {}).expect(400);

    const token = await adminToken();
    await request(app).post('/api/game?action=admin-verify').set('Authorization', `Bearer ${token}`).expect(200);
    await request(app).post('/api/game?action=admin-verify').set('Authorization', 'Bearer faux').expect(401);
  });

  it('protège les actions admin et la vue admin (solutions)', async () => {
    for (const action of ['create-game', 'start', 'reset', 'set-mode', 'launch-round', 'reveal-hint', 'end-game']) {
      await post(action, { code: 'abcd12', mode: 'free', roundId: 1 }).expect(401);
    }
    await request(app).get('/api/game?admin=true').expect(401);
    await request(app).put('/api/game').send({ roundId: 1, updates: { name: 'x' } }).expect(401);

    const pub = await request(app).get('/api/game').expect(200);
    expect(pub.body.rounds).toHaveLength(6);
    expect(pub.body.rounds[0]).not.toHaveProperty('solution');
    expect(pub.body.rounds[0].solutionLength).toBe(6);
  });

  it('permet de changer le mot de passe', async () => {
    const admin = asAdmin(await adminToken());
    await admin.post('admin-change-password', { currentPassword: 'faux', newPassword: 'nouveau' }).expect(401);
    await admin.post('admin-change-password', { currentPassword: 'admin2026', newPassword: 'nouveau' }).expect(200);
    await post('admin-auth', { username: 'admin2026', password: 'admin2026' }).expect(401);
    await post('admin-auth', { username: 'admin2026', password: 'nouveau' }).expect(200);
  });
});

describe('création de partie et rejoindre', () => {
  it("refuse de rejoindre tant qu'aucune partie n'est créée", async () => {
    await post('validate-code', { code: 'ABCD' }).expect(404);
    await post('join', { username: 'alice' }).expect(404);
  });

  it('refuse un code de partie invalide', async () => {
    const admin = asAdmin(await adminToken());
    for (const code of ['abcd', 'abcdefg', 'ab-d12', 'ADMIN1']) {
      await admin.post('create-game', { code }).expect(400);
    }
  });

  it('valide le code (insensible à la casse) et laisse rejoindre', async () => {
    await setupGame();
    await post('validate-code', { code: 'zzzz99' }).expect(401);
    const valid = await post('validate-code', { code: 'AbCd12' }).expect(200);
    expect(valid.body.gameId).toMatch(/^game_/);

    const join = await post('join', { username: 'alice', avatar: 'https://gif/a' }).expect(200);
    expect(join.body.game.accessCode).toBe('ABCD12');
    expect(join.body.game.connectedPlayers).toEqual(['alice']);
    await post('join', { username: '   ' }).expect(400);
  });

  it('ne perd aucun joueur lors de connexions simultanées', async () => {
    await setupGame();
    const names = Array.from({ length: 15 }, (_, i) => `joueur${i}`);
    await Promise.all(names.map((username) => post('join', { username }).expect(200)));

    const state = await request(app).get('/api/game').expect(200);
    expect(state.body.playerCount).toBe(15);
    expect([...state.body.connectedPlayers].sort()).toEqual([...names].sort());
  });

  it('rejoindre deux fois conserve la progression et met à jour l’avatar', async () => {
    const admin = await setupGame();
    await post('join', { username: 'alice' }).expect(200);
    await admin.post('start').expect(200);
    await post('complete-round', { username: 'alice', roundId: 1, timeSeconds: 12 }).expect(200);

    const again = await post('join', { username: 'alice', avatar: 'gif' }).expect(200);
    expect(again.body.player.roundsCompleted[0]).toBe(true);
    expect(again.body.player.avatar).toBe('gif');
  });

  it('refuse un nouveau joueur une fois la partie lancée, mais accepte la reconnexion', async () => {
    const admin = await setupGame();
    await post('join', { username: 'alice' }).expect(200);
    await admin.post('start').expect(200);

    await post('join', { username: 'bob' }).expect(403);
    const reco = await post('reconnect', { username: 'alice' }).expect(200);
    expect(reco.body.game.isStarted).toBe(true);
  });

  it("l'état est partagé entre instances (pas de cache mémoire)", async () => {
    await setupGame();
    await post('join', { username: 'alice' }).expect(200);
    const seen = await request(otherApp).get('/api/game').expect(200);
    expect(seen.body.connectedPlayers).toEqual(['alice']);
    await request(otherApp).post('/api/game?action=join').send({ username: 'bob' }).expect(200);
    const back = await request(app).get('/api/game').expect(200);
    expect(back.body.playerCount).toBe(2);
  });
});

describe('mode libre', () => {
  it('fait progresser chaque joueur à son rythme jusqu’à la victoire', async () => {
    const admin = await setupGame();
    await post('join', { username: 'alice' }).expect(200);
    await post('join', { username: 'bob' }).expect(200);
    await admin.post('start').expect(200);
    await admin.post('start').expect(400);

    const players = await request(app).get('/api/game').expect(200);
    expect(players.body.isStarted).toBe(true);

    const wrong = await post('check', { roundId: 1, solution: 'faux' }).expect(200);
    expect(wrong.body).toEqual({ correct: false });
    const right = await post('check', { roundId: '1', solution: 'aurore' }).expect(200);
    expect(right.body).toEqual({ correct: true, solution: 'AURORE' });

    for (let roundId = 1; roundId <= 6; roundId++) {
      const res = await post('complete-round', { username: 'alice', roundId, timeSeconds: 10 }).expect(200);
      expect(res.body.isFinished).toBe(roundId === 6);
      expect(res.body.nextRound).toBe(roundId === 6 ? null : roundId + 1);
    }
    await post('complete-round', { username: 'bob', roundId: 1, timeSeconds: 5 }).expect(200);

    const board = await request(app).get('/api/game/leaderboard').expect(200);
    expect(board.body.leaderboard.map((e: { username: string }) => e.username)).toEqual(['alice', 'bob']);
    expect(board.body.leaderboard[0]).toMatchObject({ rank: 1, isFinished: true, totalTime: 60, roundsCompleted: 6 });

    const bob = await request(app).get('/api/game/player/bob').expect(200);
    expect(bob.body.currentRound).toBe(1);
    await request(app).get('/api/game/player/inconnu').expect(404);
  });

  it('valide les paramètres de complete-round', async () => {
    await setupGame();
    await post('join', { username: 'alice' }).expect(200);
    await post('complete-round', { username: 'alice' }).expect(400);
    await post('complete-round', { username: 'alice', roundId: 7 }).expect(400);
    await post('complete-round', { username: 'ghost', roundId: 1 }).expect(404);
  });
});

describe('mode contrôlé', () => {
  it("synchronise manches, indices et gagnants entre l'admin et les joueurs", async () => {
    const admin = await setupGame('controlled');
    await Promise.all(['alice', 'bob', 'carol'].map((username) => post('join', { username }).expect(200)));
    await admin.post('launch-round').expect(400); // partie non lancée
    await admin.post('start').expect(200);

    await post('check', { roundId: 1, solution: 'AURORE' }).expect(400); // manche pas encore lancée
    const launch = await admin.post('launch-round').expect(200);
    expect(launch.body).toMatchObject({ currentRound: 1, roundActive: true });

    // Indice révélé visible par les joueurs
    const hint = await admin.post('reveal-hint', { roundId: 1 }).expect(200);
    expect(hint.body.hint).toBe("C'est un moment de la journée");
    const pub = await request(app).get('/api/game').expect(200);
    expect(pub.body).toMatchObject({ currentRound: 1, roundActive: true, gameMode: 'controlled' });
    expect(pub.body.rounds[0].hints).toEqual(["C'est un moment de la journée"]);
    expect(pub.body.rounds[1].hints).toEqual([]);

    await post('check', { roundId: 2, solution: 'ENIGME' }).expect(400); // pas la manche courante
    expect((await post('check', { roundId: 1, solution: 'AURORE' }).expect(200)).body.correct).toBe(true);

    // Deux joueurs trouvent en même temps : positions distinctes, aucun gagnant perdu.
    const [a, b] = await Promise.all([
      post('complete-round', { username: 'alice', roundId: 1, timeSeconds: 8 }).expect(200),
      post('complete-round', { username: 'bob', roundId: 1, timeSeconds: 9 }).expect(200),
    ]);
    expect([a.body.position, b.body.position].sort()).toEqual([1, 2]);
    // Doublon ignoré
    await post('complete-round', { username: 'alice', roundId: 1, timeSeconds: 8 }).expect(200);

    const adminView = await admin.get().expect(200);
    expect(adminView.body.totalWinners).toBe(2);
    expect(adminView.body.roundWinners).toEqual([
      { username: 'alice', time: 8 },
      { username: 'bob', time: 9 },
    ]);
    expect(adminView.body.rounds[0].solution).toBe('AURORE');

    const alice = await request(app).get('/api/game/player/alice').expect(200);
    expect(alice.body).toMatchObject({ hasFoundCurrentRound: true, currentRound: 1, roundActive: true });

    await admin.post('end-round').expect(200);
    expect((await request(app).get('/api/game').expect(200)).body.roundActive).toBe(false);

    // Manche suivante : le statut "trouvé" est remis à zéro
    await admin.post('launch-round').expect(200);
    const aliceNext = await request(app).get('/api/game/player/alice').expect(200);
    expect(aliceNext.body).toMatchObject({ hasFoundCurrentRound: false, currentRound: 2 });
  });

  it('termine la partie après la 6e manche pour les joueurs ayant tout trouvé', async () => {
    const admin = await setupGame('controlled');
    await post('join', { username: 'alice' }).expect(200);
    await post('join', { username: 'bob' }).expect(200);
    await admin.post('start').expect(200);
    for (let roundId = 1; roundId <= 6; roundId++) {
      await admin.post('launch-round').expect(200);
      await post('complete-round', { username: 'alice', roundId, timeSeconds: 3 }).expect(200);
      await admin.post('end-round').expect(200);
    }
    await admin.post('launch-round').expect(400);
    const board = await request(app).get('/api/game/leaderboard').expect(200);
    expect(board.body.leaderboard[0]).toMatchObject({ username: 'alice', isFinished: true });
    expect(board.body.leaderboard[1]).toMatchObject({ username: 'bob', isFinished: false });
  });

  it('limite les indices et retire un joueur qui quitte des gagnants', async () => {
    const admin = await setupGame('controlled');
    await post('join', { username: 'alice' }).expect(200);
    await admin.post('start').expect(200);
    await admin.post('launch-round').expect(200);
    for (let i = 0; i < 3; i++) await admin.post('reveal-hint', { roundId: 1 }).expect(200);
    await admin.post('reveal-hint', { roundId: 1 }).expect(400);
    await admin.post('reveal-hint', { roundId: 9 }).expect(400);

    await post('complete-round', { username: 'alice', roundId: 1, timeSeconds: 4 }).expect(200);
    await post('leave', { username: 'alice' }).expect(200);
    const view = await admin.get().expect(200);
    expect(view.body.totalWinners).toBe(0);
    expect(view.body.playerCount).toBe(0);
  });

  it('changer de mode remet la progression à zéro', async () => {
    const admin = await setupGame();
    await post('join', { username: 'alice' }).expect(200);
    await admin.post('start').expect(200);
    await post('complete-round', { username: 'alice', roundId: 1, timeSeconds: 4 }).expect(200);
    await admin.post('set-mode', { mode: 'invalide' }).expect(400);
    await admin.post('set-mode', { mode: 'controlled' }).expect(200);
    const alice = await request(app).get('/api/game/player/alice').expect(200);
    expect(alice.body.roundsCompleted).toEqual([false, false, false, false, false, false]);
    expect(alice.body.gameMode).toBe('controlled');
  });
});

describe('administration de la partie', () => {
  it('met à jour une manche en ne gardant que les champs autorisés', async () => {
    const admin = await setupGame();
    const res = await admin
      .put({ roundId: 2, updates: { solution: 'chat-noir 2', name: 'Nouveau', id: 99, hints: ['a', 3] } })
      .expect(200);
    expect(res.body.round).toMatchObject({ id: 2, solution: 'CHATNOIR', name: 'Nouveau', hints: ['a'] });
    await admin.put({ roundId: 2, updates: { solution: '123' } }).expect(400);
    await admin.put({ roundId: 42, updates: { name: 'x' } }).expect(404);

    const pub = await request(app).get('/api/game').expect(200);
    expect(pub.body.rounds[1].solutionLength).toBe(8);
  });

  it('reset vide les joueurs et change resetAt (déconnexion des joueurs)', async () => {
    const admin = await setupGame();
    await post('join', { username: 'alice' }).expect(200);
    const before = (await request(app).get('/api/game')).body;
    await admin.post('reset').expect(200);
    const after = (await request(app).get('/api/game')).body;
    expect(after.playerCount).toBe(0);
    expect(after.accessCode).toBeNull();
    expect(after.resetAt).not.toBe(before.resetAt);
    await post('validate-code', { code: 'ABCD12' }).expect(404);
  });

  it('end-game supprime la partie : plus de code, joueurs vidés, resetAt changé', async () => {
    const admin = await setupGame();
    await post('join', { username: 'alice' }).expect(200);
    await admin.post('start').expect(200);
    const before = (await request(app).get('/api/game')).body;

    await admin.post('end-game').expect(200);

    // Vue admin : plus de code d'accès → l'écran de création s'affiche
    const adminView = (await admin.get().expect(200)).body;
    expect(adminView).toMatchObject({ accessCode: null, isActive: false, isStarted: false, playerCount: 0 });
    // Vue joueur : la partie a disparu (détectée par le polling)
    const pub = (await request(app).get('/api/game')).body;
    expect(pub.accessCode).toBeNull();
    expect(pub.resetAt).not.toBe(before.resetAt);
    await post('validate-code', { code: 'ABCD12' }).expect(404);
  });

  it('end-game et admin-logout empêchent de rejoindre', async () => {
    const admin = await setupGame();
    await admin.post('end-game').expect(200);
    await post('join', { username: 'alice' }).expect(404);

    const admin2 = await setupGame();
    await post('join', { username: 'alice' }).expect(200);
    await admin2.post('admin-logout').expect(200);
    const state = (await request(app).get('/api/game')).body;
    expect(state).toMatchObject({ playerCount: 0, isActive: false, isStarted: false });
  });

  it('renvoie 400 pour une action inconnue et 405 pour une méthode non gérée', async () => {
    await post('inconnue').expect(400);
    await post('toString').expect(400);
    await request(app).delete('/api/game').expect(405);
    await request(app).options('/api/game').expect(204);
  });
});
