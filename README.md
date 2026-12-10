# GameBattles (working title)

A competitive gaming ladder platform: players and clans join ladders for the games they play, challenge each other, and climb rated standings. Tournaments and news sit alongside the ladders. Everything is free to start; tournaments already store entry fees and prize pools, so paid entry can be added later.

"GameBattles" is a placeholder and another company's trademark. The name lives in one place, `src/lib/site.ts`, so renaming the site is a one-line change.

## Getting started

Requires Node.js 22 or newer.

```bash
npm install          # also generates the Prisma client
npm run db:setup     # creates prisma/dev.db, applies migrations, seeds demo data
npm run dev          # http://localhost:3000
```

The seed creates 90 players, 12 clans, 12 games with 24 ladders, about 2,400 simulated matches, tournaments and news posts. Every demo account's password is `password123`; sign in as **demo** (an admin).

Run `npm run db:seed` any time to wipe the database and reseed it.

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build` / `npm start` | Production build and server (the build reads the database, so set it up first) |
| `npm test` | Unit tests (Vitest) |
| `npm run lint` / `npm run typecheck` | ESLint / TypeScript |
| `npm run db:migrate` | Create and apply a migration after editing `prisma/schema.prisma` |

## Stack

- **Next.js 16** (App Router, React 19, Cache Components) with **TypeScript** and **Tailwind CSS 4**
- **Prisma 7** with **SQLite** for local development. To move to Postgres, change the provider in `prisma/schema.prisma`, swap the driver adapter in `src/lib/db.ts` (and the seed) for `@prisma/adapter-pg`, and create a fresh migration.
- Email/password accounts built in: scrypt password hashes, and server-side sessions stored as a SHA-256 of an httpOnly cookie token.

## Ratings

Ladders use **Glicko-2** by default, with classic **Elo** available per ladder (`Ladder.ratingSystem`; the seeded Madden ladder uses Elo for comparison).

Glicko-2 keeps Elo's core idea (beat stronger opponents, gain more) and adds a measure of how certain each rating is:

- New players reach their real level in a handful of matches instead of dozens.
- Established players move steadily, so one bad night doesn't wreck a season.
- Players returning from a break become less certain again (one rating period = 7 days), so they can climb back quickly.
- It works for clans too: a team ladder rates the clan as a single competitor.

Each match is rated the moment its result is confirmed (each match is its own rating period, as Lichess does). The first **5 matches** on a ladder are placement matches: the player shows in the standings but holds no rank until placement is done, so nobody can sit at #1 after one lucky win.

Settings live in `src/lib/rating/` (Glicko-2: τ = 0.5, RD between 30 and 350; Elo: K = 40 for the first 10 matches, then 24) and `PLACEMENT_MATCHES` in `src/lib/ladder/results.ts`. The Glicko-2 code is checked against the worked example in Glickman's paper.

## Project layout

```
prisma/
  schema.prisma        data model: users, sessions, games, ladders, ladder entries, clans,
                       matches, tournaments, news
  seed.ts              demo data + match simulation through the real rating code
src/app/               pages: home, games, game, ladder standings, tournaments, news, login, signup
src/components/        UI: header, footer, news slider, game cards, result rows, forms
src/lib/
  rating/              Glicko-2 and Elo (pure functions, unit tested)
  ladder/              applying results to entries, ranking, recordMatchResult, join action
  auth/                password hashing, sessions, validation, signup/login/logout actions
  data/                cached read queries, one file per area
  site.ts              site name and tagline
```

Pages read data through `src/lib/data/*`, which caches results with `"use cache"` and cache tags (`src/lib/data/tags.ts`). Anything that writes calls `updateTag()` for the tags it affects, so pages update immediately after a change.

## What works today

- Home page: title, auto-advancing news slider (pauses on hover/focus, swipeable, respects reduced motion), sign up / log in, supported games, ladder leaders, latest results with rating changes, upcoming tournaments
- Game pages with their ladders and tournaments
- Ladder standings: rank, rating, record, win rate, streak, placement status, recent matches
- Sign up, log in (username or email), log out, and joining solo ladders

## Next steps

- Challenges and match reporting: send/accept a challenge, both sides report, disputes go to staff. `recordMatchResult` in `src/lib/ladder/record.ts` already rates a match and updates both entries in one transaction.
- Clan pages: create a clan, manage the roster, enter team ladders
- Player profiles and match history
- Tournament sign-up, brackets seeded from ladder ratings
- Admin tools: news posts, games and ladders, dispute queue
- Before launch: rate limiting on login and sign-up, email verification and password reset, a production Postgres database
- Paid entry: needs a payment provider and a legal review, since paid-entry prize contests are regulated differently by state and country
