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

The seed creates 90 players, 12 clans, 12 games with 24 ladders, about 2,200 simulated matches, tournaments and news posts, plus live activity to click through: open and direct challenges, matches waiting on a report or a confirmation, disputes in the staff queue, team-finder lists and a clan invite. Every demo account's password is `password123`; sign in as **demo** (an admin, the leader of Void Runners, with a few things waiting on the dashboard).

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

Each match is rated the moment its result is confirmed (each match is its own rating period, as Lichess does). When staff overturn or void a result that was already rated, the whole ladder is replayed from its match history so every later rating is correct. The first **5 matches** on a ladder are placement matches: the player shows in the standings but holds no rank until placement is done, so nobody can sit at #1 after one lucky win.

Settings live in `src/lib/rating/` (Glicko-2: τ = 0.5, RD between 30 and 350; Elo: K = 40 for the first 10 matches, then 24) and `PLACEMENT_MATCHES` in `src/lib/ladder/results.ts`. The Glicko-2 code is checked against the worked example in Glickman's paper.

## Challenges and matches

Every ladder has a **Matchfinder** tab, and `/matchfinder` lists open challenges across all ladders.

- **Open challenges** are anonymous: the board shows only the poster's skill level (1–10, from their rating; new players show as "in placement"), the start time, the series length and any game settings. The poster's name appears once someone accepts.
- **Direct challenges** go to one player or clan, who can accept or decline. The "Challenge" button on each standings row starts one.
- Accepting creates the match. Challenges can be accepted until 15 minutes after their start time, can be set up to 14 days ahead, and each player or clan can have 3 waiting at once.

After the start time, each side reports how it went:

- A side that reports a **loss** ends the match straight away.
- A side that reports a **win** (or a draw, on ladders that allow draws) waits for the other side to **confirm**. If they don't answer within 24 hours, the reporter can finalize it.
- If the reports disagree, or a side disputes the claim, the match goes to **staff**.
- A completed match can still be disputed for 72 hours; its result stands until staff rule.

In a dispute, both sides post statements with optional evidence links (a screenshot or clip uploaded anywhere). Only the two sides and staff can read them.

On clan ladders, the clan's leader and captains post, accept, report and dispute; any member can add a statement.

## Team finder

Team ladders have a **Find a team** tab (and `/find-team` lists them all). Players without a team on that ladder add themselves to the list with two optional boxes:

- **Willing to lead a team**
- **Put me on a new team automatically**

As soon as the list has a willing leader and enough auto-join players to fill a roster, the team is created as a clan led by the willing leader and entered in the ladder. Players are served in the order they joined the list. Players who tick neither box stay listed so existing clans can **invite** them.

The roster size is set per ladder on the admin Ladders page. Clans need at least that many members to enter the ladder, and the team finder forms teams of exactly that size.

## Staff tools

`/admin` is for accounts with the `ADMIN` role:

- **Disputes and matches:** open disputes (oldest first), matches nobody reported or confirmed, and recent rulings.
- **Rulings:** from any match page, staff can award the win to either side, call a draw, void the match, or uphold a completed result. A ruling needs a written reason, which both sides see. Staff can't rule on matches they play in.
- **Ladders:** roster size, whether draws are allowed, and whether the ladder is open.
- **Staff:** give or remove the admin role.

## Project layout

```
prisma/
  schema.prisma        data model: users, sessions, games, ladders, ladder entries, clans, invites,
                       challenges, matches, reports, disputes, team-finder posts, tournaments, news
  seed.ts              demo data + match simulation through the real rating code
src/app/               pages: home, games, ladders (standings, matchfinder, find a team), matches,
                       dashboard, clans, admin, tournaments, news, login, signup
src/components/        UI: header, footer, news slider, forms, challenge and match rows, badges
src/lib/
  rating/              Glicko-2 and Elo (pure functions, unit tested)
  ladder/              rating results, replaying a ladder, skill levels, ladder membership
  matches/             report resolution, who can do what and when, validation, actions
  challenges/          validation and actions
  teams/               team formation, generated team names, actions
  clans/               validation and actions (create, invite, roles, enter ladders)
  admin/               staff actions: rulings, ladder settings, roles
  auth/                password hashing, sessions, validation, signup/login/logout actions
  data/                read queries, one file per area
  constants.ts         statuses and time windows (challenge, confirm and dispute windows)
  site.ts              site name and tagline
```

Public pages read data through `src/lib/data/*`, which caches results with `"use cache"` and cache tags (`src/lib/data/tags.ts`). Anything that writes calls `updateTag()` for the tags it affects, so pages update immediately after a change. Personal data (dashboards, match pages, the admin queue) is read fresh on every request.

SQLite answers queries synchronously, which would let Next.js bake uncached reads into a page at build time. The database client in `src/lib/db.ts` waits on `io()` before every query, so uncached reads always happen at request time.

## What works today

- Home page: title, auto-advancing news slider (pauses on hover/focus, swipeable, respects reduced motion), sign up / log in, supported games, ladder leaders, latest results with rating changes, upcoming tournaments
- Game pages with their ladders and tournaments
- Ladder standings: rank, rating, record, win rate, streak, placement status, recent matches
- Sign up, log in (username or email), log out, and joining solo ladders
- Matchfinder: anonymous open challenges, direct challenges, accept/decline/cancel
- Match pages: reporting, confirming, finalizing, disputes with statements and evidence links
- Team finder with automatic team formation
- Clans: create, edit, invite players (from the team finder list or by username), promote/demote, transfer leadership, remove members, leave, enter team ladders
- Dashboard: everything waiting on you, upcoming matches, your challenges, ladders and clans
- Admin: dispute queue, stale matches, rulings, ladder settings, staff roles

## Next steps

- Notifications (email or push) for new challenges, reports waiting on you, and staff rulings; today they show on the dashboard
- Evidence uploads stored by the site, instead of links
- Player profiles and match history
- Tournament sign-up, brackets seeded from ladder ratings
- More admin tools: news posts, games and ladders, banning players
- Before launch: rate limiting on login and sign-up, email verification and password reset, a production Postgres database
- Paid entry: needs a payment provider and a legal review, since paid-entry prize contests are regulated differently by state and country
