# 🔐 Cryptex - Le Jeu des Mystères

Un jeu de puzzle unique basé sur le concept du Cryptex de Léonard de Vinci, composé de 6 manches progressives.

## 🎮 Concept du Jeu

Le Cryptex est un dispositif cylindrique composé de 6 roues rotatives avec des lettres. Le but est de trouver le bon alignement de lettres pour résoudre chaque manche.

### Fonctionnalités

- **Code de partie** : l'admin crée une partie avec un code de 6 caractères que les joueurs saisissent
- **Mode Admin** : saisir `ADMIN` comme code, puis se connecter avec `admin2026` (mot de passe initial `admin2026`, modifiable)
- **Multijoueur synchronisé** : état partagé dans Postgres, synchronisation par polling (2-3 s)
- **2 modes** : libre (chacun son rythme) ou contrôlé (l'admin lance chaque manche et révèle les indices)
- **6 Manches progressives** : de facile à expert, solutions modifiables par l'admin
- **Mobile-first** : optimisé pour les écrans tactiles

## 🚀 Démarrage Rapide

Prérequis : Node 22+, Postgres local (base `cryptex_dev`).

```bash
npm install
cp .env.example .env.local   # puis DATABASE_URL=postgres://<user>@localhost:5432/cryptex_dev
npm run db:migrate           # crée les tables
npm run dev:full             # API (port 3001) + front Vite (port 3000)
```

Puis ouvrez http://localhost:3000. Le serveur de dev (`dev/server.ts`) exécute exactement
le même handler que la Vercel Function `api/game.ts`.

### Vérifications

```bash
npm run lint
npm run typecheck
npm test            # unitaires, composants et intégration API (base cryptex_test)
npm run test:e2e    # smoke test Playwright multijoueur (base cryptex_test)
npm run build
```

Les tests API et e2e utilisent la base `cryptex_test` (créée une fois avec `createdb cryptex_test`,
migrée automatiquement ; surcharge possible via `TEST_DATABASE_URL`).

## 🎯 Comment Jouer

### En tant que Joueur

1. Entrez le code de partie (6 caractères) donné par l'admin
2. Entrez votre nom d'utilisateur
3. Attendez que l'admin lance la partie
4. Faites glisser les roues pour former le mot
5. Validez votre réponse

### En tant qu'Admin

1. Entrez le code `ADMIN`
2. Connectez-vous avec `admin2026` et son mot de passe
3. Créez une partie (code de 6 caractères) et configurez les manches (mots, indices)
4. Cliquez sur "Lancer la Partie" quand tous les joueurs sont connectés
5. Suivez la progression des joueurs

## 🏗️ Architecture

```
cryptex-game/
├── api/
│   ├── game.ts               # Vercel Function /api/game (et /api/game/* via rewrites)
│   └── _lib/                 # Code partagé (non exposé comme function)
│       ├── auth.ts           # Admin : mot de passe bcrypt + JWT
│       ├── db/               # Schéma Drizzle + pool pg (SSL auto pour Neon)
│       └── game/             # Logique pure, accès base, routage HTTP
├── drizzle/                  # Migrations SQL versionnées (drizzle-kit)
├── dev/                      # Serveur Express de dev (même handler que Vercel)
├── scripts/migrate.ts        # npm run db:migrate
├── src/                      # Front React (Zustand, Framer Motion, Tailwind 4)
├── tests/api/                # Tests unitaires + intégration API (Postgres local)
└── e2e/                      # Smoke test Playwright
```

## 🔄 Synchronisation

Toutes les instances serverless partagent l'état via Postgres (une ligne `game_state`,
une ligne par joueur dans `players`). Les clients interrogent `/api/game` par polling :
salle d'attente (2 s), jeu (2 s), panneau admin (3 s). Les actions d'administration
exigent le token admin (`Authorization: Bearer <jwt>`).

## 🚀 Déploiement Vercel + Neon

1. Ajouter Neon au projet Vercel via l'intégration **Vercel Marketplace** : elle injecte
   `DATABASE_URL` (poolée) et `DATABASE_URL_UNPOOLED` (directe).
2. Définir dans Vercel : `JWT_SECRET` (obligatoire en production, chaîne aléatoire longue) et,
   optionnellement, `ADMIN_INITIAL_PASSWORD`.
3. Appliquer les migrations sur la base Neon depuis un poste local :

   ```bash
   DATABASE_URL_UNPOOLED="postgres://…neon.tech/…?sslmode=require" npm run db:migrate
   ```

4. Supprimer les anciennes variables `MONGODB_URI`, `KV_*` du projet Vercel.

## 🎨 Technologies

- **React 19** + TypeScript
- **Vite** - Build tool
- **Tailwind CSS v4** - Styling
- **Framer Motion** - Animations
- **Zustand** - State management
- **Postgres** (Neon en prod) + **Drizzle ORM**
- **Express** - Serveur de dev local
- **Vitest**, **Testing Library**, **Playwright** - Tests
- **Vercel** - Déploiement production

## 📝 Solutions par défaut

| Manche | Nom | Solution | Difficulté |
|--------|-----|----------|------------|
| 1 | L'Éveil | AURORE | Facile |
| 2 | Le Mystère | ENIGME | Moyen |
| 3 | La Quête | TRESOR | Moyen |
| 4 | Le Savoir | ESPRIT | Difficile |
| 5 | Le Pouvoir | FORCES | Difficile |
| 6 | L'Ultime | VAINCU | Expert |

> L'admin peut modifier ces solutions dans le panel d'administration.

## 📄 License

MIT
