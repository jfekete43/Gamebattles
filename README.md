# GameBattles (working title)

A competitive gaming ladder platform. Players and teams join ladders for the games they play, challenge each other and climb Elo-rated standings. Ladders run in seasons, and each season ends in a championship for the top of the standings, with trophies and profile perks for every team and player who makes it. Teams and players have profile pages with rosters, stats, schedules and trophies. Tournaments and news sit alongside the ladders.

Everything is free to start. Tournaments already store entry fees and prize pools, so paid entry can be added later (see [Revenue ideas](#revenue-ideas-later)).

"GameBattles" is a placeholder and another company's trademark. The name lives in one place, `src/lib/site.ts`, so renaming the site is a one-line change.

## Getting started

Requires Node.js 22 or newer.

```bash
npm install          # also generates the Prisma client
npm run db:setup     # creates prisma/dev.db, applies migrations, seeds demo data
npm run dev          # http://localhost:3000
```

The seed simulates about two months of play:

- 150 players and 87 teams.
- 12 games with 24 ladders.
- About 2,300 matches, with player stats and screenshot proof.
- Two finished seasons and their championships.
- Open tournaments and news posts.

Every demo account's password is `password123`. Sign in as **demo**, an admin and the leader of Void Runners (Call of Duty). There's plenty to click through:

- **Void Runners** won the Season 1 4v4 Hardpoint championship. They're now in the Season 2 semifinal, which is waiting for a result. demo also has a Street Fighter 6 semifinal open.
- **Rook** was added to Void Runners a few hours ago, without an account. So Rook shows as not eligible for the team's next match, against Frostbite.
- **Night Owls** have invited demo to take over Dem0, a player on their roster without an account. Accepting brings over Dem0's stats and trophies.
- **The admin queue** has disputes to settle, including one about a ringer, with screenshot proof.

Run `npm run db:seed` any time to wipe the database and reseed it.

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build` / `npm start` | Production build and server (the build reads the database, so set it up first) |
| `npm test` | Unit tests (Vitest) |
| `npm run lint` / `npm run typecheck` | ESLint / TypeScript |
| `npm run db:migrate` | Create and apply a migration after editing `prisma/schema.prisma` |
| `npm run db:replay` | Re-rate every ladder from its match history |

**Upgrading a database from an earlier version.** You can keep your data instead of reseeding:

1. Run `npx prisma migrate deploy`. The migration:
   - turns each game into the first title of its own series;
   - moves every team to that series;
   - gives every roster spot a gamertag;
   - opens Season 1 on every ladder;
   - switches every ladder to Elo.
2. Run `npm run db:replay` to recompute ratings under Elo.

### Settings

Everything is optional for local development. See `.env.example`.

| Variable | Default | What it's for |
| --- | --- | --- |
| `DATABASE_URL` | `file:./prisma/dev.db` | The SQLite file |
| `UPLOAD_DIR` | `storage/uploads` | Where uploaded images are kept |
| `CRON_SECRET` | unset | Enables `/api/cron/seasons`; see [Seasons and championships](#seasons-and-championships) |

## Stack

- **Next.js 16** (App Router, React 19, Cache Components) with **TypeScript** and **Tailwind CSS 4**.
- **Prisma 7** with **SQLite** for local development. To move to Postgres:
  1. Change the provider in `prisma/schema.prisma`.
  2. Swap the driver adapter in `src/lib/db.ts` (and the seed) for `@prisma/adapter-pg`.
  3. Create a fresh migration.
- **sharp** for image uploads.
- Email/password accounts built in: scrypt password hashes, and server-side sessions stored as a SHA-256 of an httpOnly cookie token.

## Ratings

Ladders use **Elo** by default: everyone starts at 1500, and beating a stronger opponent moves you further. New players move faster: K = 40 for their first 10 matches, then 24.

**Glicko-2** is still available per ladder. It also tracks how certain each rating is. That makes new players settle in fewer matches, and lets players who come back from a break climb back quickly. Staff pick the system for each ladder on the admin Ladders page. Switching re-rates that ladder from its full match history.

How rating works:

- **When a match is rated:** the moment its result is confirmed.
- **When staff overturn or void a result:** the whole ladder is replayed, so every later rating is correct.
- **Placement:** the first **5 matches** on a ladder are placement matches. The player shows in the standings but holds no rank until placement is done, so nobody can sit at #1 after one lucky win.
- **Team ladders:** a team is rated as a single competitor.
- **Championship matches:** unrated.

Settings live in `src/lib/rating/` and `PLACEMENT_MATCHES` in `src/lib/ladder/results.ts`. Glicko-2 uses τ = 0.5 and keeps RD between 30 and 350. The Glicko-2 code is checked against the worked example in Glickman's paper.

## Teams

A team belongs to a **game series** (Call of Duty, Rocket League and so on), not to a single title. It can enter any team ladder in that series. When a new title comes out, staff add it to the series, and the team carries on with its roster, history, followers and trophies.

- **Names and tags** are unique within a series, so the same tag can exist in two series.
- **Team pages** live at `/teams/<series>/<TAG>`. They show:
  - roster cards, each with the player's position, headline stats and join date;
  - record, titles and best rank;
  - play-style bars and per-match averages;
  - recent finishes and the trophy case;
  - schedule and results;
  - standings, and the team's ladders.
- **Following:** anyone signed in can follow a team. Followed teams show on the dashboard.
- **Managing a team:** this happens at `/teams/<series>/<TAG>/manage`.
  - **Leaders and captains** can add players, set positions, invite accounts, remove players and enter ladders.
  - **Only the leader** can edit the name, tag, colors, logo and description, promote captains and hand over leadership.

**Players don't need an account.** The leader adds a player by gamertag, with an optional position. The spot shows "No account yet", and its stats and trophies build up like anyone else's.

When the player signs up, the leader or a captain invites their account to claim the spot. Accepting links the account to the spot and keeps everything it earned: stats, trophies and eligibility. Leaders and captains need accounts, because they post challenges and report results.

**Player profiles** live at `/players/<username>`. They show:

- an avatar, framed by the player's best finish;
- a featured title they choose from their trophies, and a bio;
- their teams and ladders;
- per-game stats, trophies and recent matches.

### Roster eligibility

- **New teams:** anyone added in a team's first **48 hours** can play straight away.
- **After that:** a newly added player waits **24 hours** before they can play. That stops teams from bringing in a player just for one match.
- **Roster snapshots:** when a match is made, both rosters are saved as they stood, with each player's cleared-to-play time and whether they were cleared by the start time. The match page shows the snapshot to everyone.
- **Lineups:** a side can pick its lineup only from players who were eligible. If an ineligible player took part anyway, the other side can dispute for that reason.
- **Challenges:** posting or accepting one needs enough eligible players for a match (the ladder's team size) and a full roster (its roster size).
- **Teams formed from free agents** can play straight away.

## Challenges and matches

Every ladder has a **Matchfinder** tab, and `/matchfinder` lists open challenges across all ladders.

- **Open challenges** are anonymous. The board shows only:
  - the poster's skill level (1–10, from their rating; new players show as "in placement");
  - the start time and series length;
  - any game settings.

  The poster's name appears once someone accepts.
- **Direct challenges** go to one player or team, who can accept or decline. The "Challenge" button on each standings row starts one.
- **Limits:**
  - challenges can be accepted until 15 minutes after their start time;
  - they can be set up to 14 days ahead;
  - each player or team can have 3 waiting at once.

  Accepting creates the match and snapshots both rosters.

After the start time, each side reports how it went:

- A side that reports a **loss** ends the match straight away.
- A side that reports a **win** (or a draw, on ladders that allow draws) waits for the other side to **confirm**. If they don't answer within 24 hours, the reporter can finalize it.
- If the reports disagree, or a side disputes the claim, the match goes to **staff**.
- A completed match can still be disputed for 72 hours. Its result stands until staff rule.

Each side adds its **lineup, stats and proof** with its report or confirmation, or later from the match page while it waits.

In a dispute, both sides post statements with screenshots or links. Only the two sides and staff can read them. Dispute reasons include no-shows, cheating, wrong results, an ineligible player and wrong stats.

On team ladders, the team's leader and captains post, accept, report and dispute. Any member can add a statement.

### Stats

Each series has a **stat sheet**, picked by staff when they add the series:

- Shooter: kills, deaths, assists
- Rocket League: goals, assists, saves, shots
- Football/soccer: goals, assists, shots
- American football: passing yards, rushing yards, touchdowns, turnovers
- Basketball: points, rebounds, assists
- Fighting games: rounds won, rounds lost, perfects
- Battle royale: eliminations, deaths, damage

How stats work:

- **Optional:** each side enters stats for its own players. If a side adds them, it fills every box for everyone who played.
- **Deadline:** stats can be added until the 72-hour dispute window closes.
- **Where they show:** stats feed player profiles and team pages:
  - per-match averages;
  - the series' headline ratio (K/D, shot %);
  - play-style bars, where the middle mark is the series average.
- **Wrong stats:** they can be disputed, and staff can clear a side's stats.

### Proof

- **What can carry proof:** report, confirm, lineup and dispute forms.
- **What it can be:**
  - screenshots: pick, drop or paste them, up to 4 at a time;
  - up to 3 clip or VOD links.
- **Image handling:**
  - the browser shrinks images before sending them;
  - the server re-encodes every image to WebP (up to 2048 px for proof, 512 px for logos and avatars) and strips metadata such as a phone's GPS position;
  - each image can be up to 6 MB, and a form submission up to 8 MB.
- **Storage:** images are stored in `storage/uploads` (or `UPLOAD_DIR`) and served from `/media/<id>`.
  - Proof is visible only to the two sides and staff.
  - Logos and avatars are public.
  - To run more than one server, swap the three functions in `src/lib/uploads/storage.ts` for an object store such as S3 or R2.
- **Requiring proof:** a ladder can require it (admin Ladders page). Then any report that claims a win or a draw, or includes stats, needs at least one screenshot or link.

## Seasons and championships

Ladders never reset. They run in seasons of **30, 60 or 90 days**, set per ladder (the default is 60).

When a season ends:

1. **The bracket is drawn.** The final standings are recorded, and the top of them plays a single-elimination championship, seeded by rank (1 v 8, 4 v 5, 2 v 7, 3 v 6).
   - **Size:** left on automatic, about the top third of ranked entries qualify, in a bracket of 4 to 32. Staff can set a size instead.
   - **Small ladders:** a ladder needs at least 8 ranked entries for a championship.
2. **The next season opens** straight away, and ratings carry on.
3. **The rounds are played.**
   - **Schedule:** the first round starts 24 hours after the season closes, and each later round 48 hours after the one before.
   - **Format:** matches are best of 3, unrated, with no draws.
   - **Reporting:** results are reported, confirmed and disputed like ladder matches, with proof and stats. Winners move on as soon as a result is in.
   - **Staff:** they can overturn a result until the next round starts, but can't void a championship match.

Seasons close on schedule when something calls `/api/cron/seasons`. Hourly is plenty:

```bash
curl -X POST -H "Authorization: Bearer $CRON_SECRET" https://your-site/api/cron/seasons
```

The endpoint is off until `CRON_SECRET` is set. Staff can also close a ladder's season by hand from the admin Ladders page.

### Trophies and perks

Every team and player in a championship gets a trophy, which upgrades as they go further: **Qualifier → Quarterfinalist → Semifinalist → Runner-up → Champion**.

- **Team trophies** go on the team page. Each championship adds a star to the team's crest.
- **Player trophies** go on the player's profile and unlock:
  - an avatar frame: gold for a title, silver for a final, bronze for a semifinal, steel for qualifying;
  - a featured title shown under their name, such as "Champion · S1 COD 4v4 Hardpoint".
- **Players without an account** get their trophies when they claim their spot.

## Free agents

Team ladders have a **Free agents** tab, and `/free-agents` lists them all. Players without a team on that ladder add themselves to the list, with two optional boxes:

- **Willing to lead a team**
- **Put me on a new team automatically**

As soon as the list has a willing leader and enough auto-join players to fill a roster, the team is created and entered in the ladder.

- **Order:** players are served in the order they joined the list.
- **Leader:** the willing leader leads the new team, and can rename it and set its colors.
- **Neither box ticked:** those players stay listed so existing teams can invite them.

The roster size is set per ladder on the admin Ladders page. Teams need at least that many players to enter the ladder, and free agents are formed into teams of exactly that size. Old `/find-team` links redirect to the new pages.

## Staff tools

`/admin` is for accounts with the `ADMIN` role:

- **Disputes and matches:**
  - open disputes, oldest first;
  - matches nobody reported or confirmed;
  - recent rulings.
- **Rulings:** from any match page, staff can:
  - award the win to either side, call a draw or void the match;
  - uphold a completed result;
  - clear a side's stats.

  A ruling needs a written reason, which both sides see. Staff can't rule on matches they play in.
- **Ladders and seasons:**
  - rating system (Elo or Glicko-2);
  - roster size, and whether draws are allowed;
  - whether proof is required, and whether the ladder is open;
  - season length and championship size;
  - closing the current season now.
- **Games and series:**
  - add a series, with its stat sheet and suggested positions;
  - add a new title to a series: it can copy the old title's ladders, carry teams and players over at the starting rating, and retire the old title;
  - retire or restore a title.
- **Staff:** give or remove the admin role.

## Project layout

```
prisma/
  schema.prisma        data model: users, game series and titles, ladders and seasons, ladder entries,
                       teams (Clan in code), roster spots, invites, follows, challenges, matches, roster
                       snapshots, player stats, proof, reports, disputes, free agent posts, tournaments,
                       trophies, uploads, news
  seed.ts              demo data: two months of play simulated through the real rating, season and
                       championship code
scripts/
  replay-ratings.ts    re-rates every ladder (npm run db:replay)
storage/uploads/       uploaded images (not in git)
src/app/               pages: home, games, ladders (standings, matchfinder, free agents), matches, teams,
                       players, dashboard, admin, tournaments and brackets, news, login, signup.
                       /media/[id] serves images; /api/cron/seasons closes seasons
src/components/        UI: header, footer, news slider, forms, crests, roster cards, brackets, trophies,
                       image picker
src/lib/
  rating/              Elo and Glicko-2 (pure functions, unit tested)
  ladder/              rating results, replaying a ladder, skill levels, ladder membership
  matches/             report resolution, who can do what and when, lineups, roster snapshots, actions
  challenges/          validation and actions
  teams/               eligibility rules, free agent team formation, generated team names, team links
  clans/               team actions: create, edit, add players, invite, roles, follow, enter ladders
  seasons/             season and bracket rules, closing seasons, advancing championships
  stats/               stat sheets, averages, ratios, play-style scores
  uploads/             image checks and WebP conversion, file storage, media links
  players/             profile actions
  admin/               staff actions: rulings, ladder settings, seasons, series and titles, roles
  auth/                password hashing, sessions, validation, signup/login/logout actions
  data/                read queries, one file per area
  awards.ts            trophy kinds and perks
  constants.ts         statuses, time windows and limits
  site.ts              site name and tagline
```

Teams are called `Clan` in the code and database, from the first version of the site. Everything users see says "team".

Public pages read data through `src/lib/data/*`, which caches results with `"use cache"` and cache tags (`src/lib/data/tags.ts`). Anything that writes calls `updateTag()` for the tags it affects, so pages update immediately after a change. Personal data (dashboards, match pages, the admin queue) is read fresh on every request.

SQLite answers queries synchronously, which would let Next.js bake uncached reads into a page at build time. The database client in `src/lib/db.ts` waits on `io()` before every query, so uncached reads always happen at request time.

## What works today

- **Home page:** title and news slider, sign up / log in, supported games, ladder leaders, latest results, recent champions, upcoming championships and tournaments
- **Game pages** with their ladders and tournaments
- **Ladder standings:** rank, rating, record, win rate, streak, placement status, the current season and when it ends
- **Accounts:** sign up, log in (username or email), log out, join solo ladders
- **Matchfinder:** anonymous open challenges, direct challenges, accept/decline/cancel
- **Match pages:**
  - reporting, confirming and finalizing;
  - lineups, player stats and proof;
  - roster snapshots with eligibility;
  - disputes with statements and evidence.
- **Teams:**
  - profile pages and follows;
  - players without accounts, and invites to claim their spots;
  - the 48-hour formation window and 24-hour wait for new players;
  - roles, logos and colors, and entering any ladder in the series.
- **Player profiles:** stats, trophies, featured title and avatar frame
- **Seasons:** championships seeded from the standings, live brackets, trophies and perks
- **Free agents,** with automatic team formation
- **Dashboard:** everything waiting on you, upcoming matches, your challenges, ladders, teams, championships and followed teams
- **Admin:** disputes and rulings, ladder and season settings, series and titles, staff roles

## Next steps

- **Notifications** (email or push) for new challenges, reports waiting on you, championship matches and staff rulings. Today they show on the dashboard.
- **Sign-up and brackets for open tournaments.** Championships already have both.
- **More admin tools:** news posts, banning players, moderating uploaded images.
- **Before launch:**
  - rate limiting on login and sign-up;
  - email verification and password reset;
  - a production Postgres database;
  - object storage for uploads.

## Revenue ideas (later)

None of this is built yet. These are the directions to look at once there's a player base:

| Idea | What it could be | What's already there |
| --- | --- | --- |
| Premium membership | Extra profile perks, deeper stat history | Perks: frames, featured titles, crest stars |
| Tournament entry | Paid-entry tournaments with prize pools | Tournaments store entry fees and prize pools |
| Sponsorships | Sponsored seasons, championships or ladders | Championships every season |
| Advertising | Ad slots on public pages | Public, cacheable pages |
| Team subscriptions | Team-level perks such as banners, extra roster spots, stat exports | Team pages and rosters |
| Featured placements | Featured teams or tournaments on the home page and matchfinder | Home page sections |
| Merchandise | Team and championship merch | Team crests and colors |

Paid entry needs a payment provider and a legal review, because paid-entry prize contests are regulated differently by state and country.
