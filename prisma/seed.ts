/**
 * Fills the database with demo data: games, ladders, players, clans,
 * tournaments, news, and a couple of months of simulated ladder matches.
 *
 * Matches are played between competitors with a hidden "true skill" and run
 * through the same rating code the site uses, so the standings look like a
 * real ladder that has settled in.
 *
 *   npm run db:seed        (wipes and reseeds)
 *
 * Every demo account's password is "password123". Sign in as "demo".
 */
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { PrismaClient } from "../src/generated/prisma/client";
import { hashPassword } from "../src/lib/auth/password";
import { usernameKey } from "../src/lib/auth/validation";
import { recordMatchResult } from "../src/lib/ladder/record";
import type { MatchResult } from "../src/lib/ladder/results";
import { eloExpectedScore } from "../src/lib/rating";

const db = new PrismaClient({
  adapter: new PrismaBetterSqlite3({ url: process.env.DATABASE_URL ?? "file:./prisma/dev.db" }),
});

// Deterministic randomness, so every seed produces the same site.
function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const random = mulberry32(20261210);
const randInt = (min: number, max: number) => min + Math.floor(random() * (max - min + 1));
const pick = <T>(items: readonly T[]): T => items[Math.floor(random() * items.length)];
function shuffle<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}
/** Normally distributed number (Box–Muller). */
function gaussian(mean: number, sd: number) {
  const u = 1 - random();
  const v = random();
  return mean + sd * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

const DAY = 24 * 60 * 60 * 1000;
const now = new Date();
const daysAgo = (days: number) => new Date(now.getTime() - days * DAY);
const daysFromNow = (days: number, hourUtc = 0) => {
  const date = new Date(now.getTime() + days * DAY);
  date.setUTCHours(hourUtc, 0, 0, 0);
  return date;
};

// ---------------------------------------------------------------------------
// Catalogue
// ---------------------------------------------------------------------------

interface LadderSeed {
  slug: string;
  name: string;
  teamSize: number;
  ratingSystem?: "GLICKO2" | "ELO";
  draws?: boolean;
}

interface GameSeed {
  slug: string;
  name: string;
  shortName: string;
  publisher: string;
  platforms: string;
  accentColor: string;
  ladders: LadderSeed[];
}

const GAMES: GameSeed[] = [
  {
    slug: "call-of-duty",
    name: "Call of Duty",
    shortName: "COD",
    publisher: "Activision",
    platforms: "PS5,Xbox,PC",
    accentColor: "#7a9a3a",
    ladders: [
      { slug: "1v1", name: "1v1 Gunfight", teamSize: 1 },
      { slug: "2v2", name: "2v2 Ranked", teamSize: 2 },
      { slug: "4v4", name: "4v4 Hardpoint", teamSize: 4 },
    ],
  },
  {
    slug: "ea-sports-fc",
    name: "EA Sports FC",
    shortName: "FC",
    publisher: "EA Sports",
    platforms: "PS5,Xbox,PC,Switch",
    accentColor: "#10b981",
    ladders: [
      { slug: "1v1", name: "1v1 Ranked", teamSize: 1, draws: true },
      { slug: "2v2", name: "2v2 Co-op", teamSize: 2, draws: true },
    ],
  },
  {
    slug: "rocket-league",
    name: "Rocket League",
    shortName: "RL",
    publisher: "Psyonix",
    platforms: "PS5,Xbox,PC,Switch",
    accentColor: "#2f7cf6",
    ladders: [
      { slug: "1v1", name: "1v1 Duel", teamSize: 1 },
      { slug: "2v2", name: "2v2 Doubles", teamSize: 2 },
      { slug: "3v3", name: "3v3 Standard", teamSize: 3 },
    ],
  },
  {
    slug: "fortnite",
    name: "Fortnite",
    shortName: "FN",
    publisher: "Epic Games",
    platforms: "PS5,Xbox,PC,Switch,Mobile",
    accentColor: "#9b5cf6",
    ladders: [
      { slug: "1v1", name: "1v1 Build Fights", teamSize: 1 },
      { slug: "2v2", name: "2v2 Box Fights", teamSize: 2 },
    ],
  },
  {
    slug: "valorant",
    name: "VALORANT",
    shortName: "VAL",
    publisher: "Riot Games",
    platforms: "PC,PS5,Xbox",
    accentColor: "#f0435a",
    ladders: [
      { slug: "1v1", name: "1v1 Aim Duels", teamSize: 1 },
      { slug: "5v5", name: "5v5 Competitive", teamSize: 5 },
    ],
  },
  {
    slug: "counter-strike-2",
    name: "Counter-Strike 2",
    shortName: "CS2",
    publisher: "Valve",
    platforms: "PC",
    accentColor: "#e9a23b",
    ladders: [
      { slug: "1v1", name: "1v1 Aim Map", teamSize: 1 },
      { slug: "2v2", name: "2v2 Wingman", teamSize: 2 },
      { slug: "5v5", name: "5v5 Competitive", teamSize: 5 },
    ],
  },
  {
    slug: "madden-nfl",
    name: "Madden NFL",
    shortName: "MAD",
    publisher: "EA Sports",
    platforms: "PS5,Xbox,PC",
    accentColor: "#c2410c",
    // One ladder on classic Elo, to compare against Glicko-2.
    ladders: [{ slug: "1v1", name: "1v1 Head-to-Head", teamSize: 1, ratingSystem: "ELO" }],
  },
  {
    slug: "nba-2k",
    name: "NBA 2K",
    shortName: "2K",
    publisher: "2K",
    platforms: "PS5,Xbox,PC,Switch",
    accentColor: "#f97316",
    ladders: [
      { slug: "1v1", name: "1v1 Play Now", teamSize: 1 },
      { slug: "3v3", name: "3v3 Park", teamSize: 3 },
    ],
  },
  {
    slug: "halo-infinite",
    name: "Halo Infinite",
    shortName: "HALO",
    publisher: "Xbox Game Studios",
    platforms: "Xbox,PC",
    accentColor: "#0ea5b7",
    ladders: [
      { slug: "1v1", name: "1v1 Slayer", teamSize: 1 },
      { slug: "4v4", name: "4v4 Ranked Arena", teamSize: 4 },
    ],
  },
  {
    slug: "street-fighter-6",
    name: "Street Fighter 6",
    shortName: "SF6",
    publisher: "Capcom",
    platforms: "PS5,Xbox,PC",
    accentColor: "#d9a514",
    ladders: [{ slug: "1v1", name: "1v1 Ranked", teamSize: 1 }],
  },
  {
    slug: "tekken-8",
    name: "Tekken 8",
    shortName: "T8",
    publisher: "Bandai Namco",
    platforms: "PS5,Xbox,PC",
    accentColor: "#7c3aed",
    ladders: [{ slug: "1v1", name: "1v1 Ranked", teamSize: 1 }],
  },
  {
    slug: "rainbow-six-siege",
    name: "Rainbow Six Siege",
    shortName: "R6",
    publisher: "Ubisoft",
    platforms: "PS5,Xbox,PC",
    accentColor: "#64748b",
    ladders: [
      { slug: "1v1", name: "1v1 Customs", teamSize: 1 },
      { slug: "5v5", name: "5v5 Ranked", teamSize: 5 },
    ],
  },
];

const NAME_START = [
  "Shadow", "Neon", "Frost", "Venom", "Rogue", "Blaze", "Nova", "Ghost", "Apex", "Static",
  "Turbo", "Lunar", "Crimson", "Iron", "Pixel", "Hyper", "Omega", "Zero", "Volt", "Echo",
];
const NAME_END = [
  "Fox", "Viper", "Reaper", "Wolf", "Hawk", "Storm", "Knight", "Byte", "Ace", "Rush",
  "Pulse", "Strike", "Drift", "Mamba", "Rex",
];

const CLANS = [
  { name: "Void Runners", tag: "VOID" },
  { name: "Night Owls", tag: "NOWL" },
  { name: "Apex Syndicate", tag: "APX" },
  { name: "Crimson Tide Gaming", tag: "CTG" },
  { name: "Lunar Legion", tag: "LUNA" },
  { name: "Static Shock", tag: "ZAP" },
  { name: "Iron Wolves", tag: "IRON" },
  { name: "Neon Knights", tag: "NEON" },
  { name: "Phantom Unit", tag: "PHU" },
  { name: "Frostbite", tag: "FRST" },
  { name: "Overclocked", tag: "OC" },
  { name: "Team Takeover", tag: "TKO" },
];

const COUNTRIES = ["US", "US", "US", "CA", "GB", "MX", "BR", "DE", "FR", "AU"];

// ---------------------------------------------------------------------------

async function reset() {
  // Children first, so foreign keys never block a delete.
  await db.match.deleteMany();
  await db.tournamentEntry.deleteMany();
  await db.tournament.deleteMany();
  await db.ladderEntry.deleteMany();
  await db.ladder.deleteMany();
  await db.game.deleteMany();
  await db.clanMember.deleteMany();
  await db.clan.deleteMany();
  await db.newsPost.deleteMany();
  await db.session.deleteMany();
  await db.user.deleteMany();
}

async function seedUsers() {
  const passwordHash = await hashPassword("password123");
  const names = new Set<string>(["demo"]);
  while (names.size < 90) {
    const base = `${pick(NAME_START)}${pick(NAME_END)}`;
    names.add(random() < 0.4 ? `${base}${randInt(1, 99)}` : base);
  }

  const users = [];
  for (const [i, username] of [...names].entries()) {
    const user = await db.user.create({
      data: {
        username,
        usernameKey: usernameKey(username),
        email: `${usernameKey(username)}@example.com`,
        passwordHash,
        role: username === "demo" ? "ADMIN" : "USER",
        country: pick(COUNTRIES),
        createdAt: daysAgo(randInt(70, 120)),
      },
    });
    // Hidden skill drives simulated results. The demo account is decent but not elite.
    users.push({ ...user, skill: i === 0 ? 1620 : gaussian(1500, 220) });
  }
  return users;
}

type SeededUser = Awaited<ReturnType<typeof seedUsers>>[number];

async function seedClans(users: SeededUser[]) {
  const pool = shuffle(users.slice(1));
  const clans = [];
  for (const [i, { name, tag }] of CLANS.entries()) {
    const members = pool.slice(i * 6, i * 6 + randInt(4, 6));
    if (i === 0) members.unshift(users[0]); // demo belongs to Void Runners
    const [owner] = members;
    const clan = await db.clan.create({
      data: {
        name,
        tag,
        ownerId: owner.id,
        description: `${name} — recruiting competitive players.`,
        createdAt: daysAgo(randInt(65, 100)),
        members: {
          create: members.map((m, index) => ({
            userId: m.id,
            role: index === 0 ? "LEADER" : index === 1 ? "CAPTAIN" : "MEMBER",
          })),
        },
      },
    });
    const skill = members.reduce((sum, m) => sum + m.skill, 0) / members.length + gaussian(0, 60);
    clans.push({ ...clan, skill });
  }
  return clans;
}

type SeededClan = Awaited<ReturnType<typeof seedClans>>[number];

interface Contender {
  entryId: string;
  skill: number;
  rating: number;
}

async function playMatch(ladderId: string, home: Contender, away: Contender, allowDraws: boolean, time: number) {
  const homeWinChance = eloExpectedScore(home.skill, away.skill);
  let result: MatchResult;
  if (allowDraws && random() < 0.14) result = "DRAW";
  else result = random() < homeWinChance ? "HOME" : "AWAY";

  const loserMaps = randInt(0, 1);
  const scores =
    result === "DRAW"
      ? { homeScore: 1, awayScore: 1 }
      : result === "HOME"
        ? { homeScore: 2, awayScore: loserMaps }
        : { homeScore: loserMaps, awayScore: 2 };

  const playedAt = new Date(time);
  const match = await db.match.create({
    data: {
      ladderId,
      homeEntryId: home.entryId,
      awayEntryId: away.entryId,
      status: "ACCEPTED",
      bestOf: 3,
      scheduledAt: playedAt,
      createdAt: new Date(time - randInt(1, 48) * 60 * 60 * 1000),
    },
  });
  const completed = await recordMatchResult(db, { matchId: match.id, result, ...scores, playedAt });
  home.rating = completed.homeRatingAfter ?? home.rating;
  away.rating = completed.awayRatingAfter ?? away.rating;
}

/** Simulates `count` ladder matches over the last 60 days. */
async function simulateLadder(ladderId: string, contenders: Contender[], count: number, allowDraws: boolean) {
  const times = Array.from({ length: count }, () => now.getTime() - random() * 60 * DAY).sort((a, b) => a - b);
  for (const time of times) {
    const home = pick(contenders);
    // Ladder players mostly challenge people near their own rating.
    const nearby = contenders
      .filter((c) => c !== home)
      .sort((a, b) => Math.abs(a.rating - home.rating) - Math.abs(b.rating - home.rating))
      .slice(0, 6);
    await playMatch(ladderId, home, pick(nearby), allowDraws, time);
  }
}

async function seedGames(users: SeededUser[], clans: SeededClan[]) {
  const [demo] = users;
  for (const [sortOrder, game] of GAMES.entries()) {
    const created = await db.game.create({
      data: {
        slug: game.slug,
        name: game.name,
        shortName: game.shortName,
        publisher: game.publisher,
        platforms: game.platforms,
        accentColor: game.accentColor,
        sortOrder,
      },
    });

    for (const ladderSeed of game.ladders) {
      const solo = ladderSeed.teamSize === 1;
      const ladder = await db.ladder.create({
        data: {
          gameId: created.id,
          slug: ladderSeed.slug,
          name: ladderSeed.name,
          teamSize: ladderSeed.teamSize,
          ratingSystem: ladderSeed.ratingSystem ?? "GLICKO2",
          description: solo
            ? `Open ${game.name} ladder for solo players. Challenge anyone, report the result, climb the standings.`
            : `${ladderSeed.teamSize}v${ladderSeed.teamSize} ${game.name} ladder for clans. Bring a full roster and play best-of-three series.`,
          rules:
            "Best of three. Both sides report the result after the match; if the reports disagree, the match goes to a dispute for staff review.",
        },
      });

      const contenders: Contender[] = [];
      const enteredUsers = new Set<string>();
      if (solo) {
        const players = shuffle(users.slice(1)).slice(0, randInt(18, 34));
        if (sortOrder % 3 === 0 && ladderSeed.slug === "1v1") players.push(demo);
        for (const player of players) {
          const entry = await db.ladderEntry.create({
            data: { ladderId: ladder.id, userId: player.id, createdAt: daysAgo(randInt(60, 70)) },
          });
          enteredUsers.add(player.id);
          contenders.push({ entryId: entry.id, skill: player.skill, rating: entry.rating });
        }
      } else {
        for (const clan of shuffle(clans).slice(0, randInt(7, 11))) {
          const entry = await db.ladderEntry.create({
            data: { ladderId: ladder.id, clanId: clan.id, createdAt: daysAgo(randInt(60, 70)) },
          });
          contenders.push({ entryId: entry.id, skill: clan.skill, rating: entry.rating });
        }
      }

      const matchCount = contenders.length * (solo ? randInt(4, 6) : randInt(5, 7));
      const allowDraws = Boolean(ladderSeed.draws);
      await simulateLadder(ladder.id, contenders, matchCount, allowDraws);

      // A couple of recent sign-ups who are still in their placement matches.
      if (solo) {
        const newcomers = shuffle(users.slice(1).filter((u) => !enteredUsers.has(u.id))).slice(0, 2);
        for (const player of newcomers) {
          const entry = await db.ladderEntry.create({
            data: { ladderId: ladder.id, userId: player.id, createdAt: daysAgo(3) },
          });
          const newcomer = { entryId: entry.id, skill: player.skill, rating: entry.rating };
          for (let i = randInt(1, 3); i > 0; i--) {
            await playMatch(ladder.id, newcomer, pick(contenders), allowDraws, now.getTime() - i * 0.7 * DAY);
          }
        }
      }
    }
  }
}

async function seedTournaments(users: SeededUser[], clans: SeededClan[]) {
  const games = await db.game.findMany({ select: { id: true, slug: true } });
  const gameId = (slug: string) => games.find((g) => g.slug === slug)!.id;

  const tournaments = [
    {
      slug: "rocket-league-2v2-winter-cup",
      name: "Rocket League 2v2 Winter Cup",
      game: "rocket-league",
      teamSize: 2,
      maxEntrants: 16,
      startsAt: daysFromNow(3, 19),
      status: "REGISTRATION",
      prizePoolCents: 10000,
      prizeDescription: "Split 70/30 between the finalists",
    },
    {
      slug: "cod-4v4-open-1",
      name: "Call of Duty 4v4 Open #1",
      game: "call-of-duty",
      teamSize: 4,
      maxEntrants: 32,
      startsAt: daysFromNow(6, 20),
      status: "REGISTRATION",
      prizeDescription: "Champions get a featured spot on the home page",
    },
    {
      slug: "fc-1v1-showdown",
      name: "EA Sports FC 1v1 Showdown",
      game: "ea-sports-fc",
      teamSize: 1,
      maxEntrants: 64,
      startsAt: daysFromNow(8, 18),
      status: "REGISTRATION",
      prizePoolCents: 5000,
      prizeDescription: "$50 to the winner",
    },
    {
      slug: "sf6-monthly-december",
      name: "Street Fighter 6 Monthly",
      game: "street-fighter-6",
      teamSize: 1,
      maxEntrants: 32,
      startsAt: daysFromNow(10, 1),
      status: "UPCOMING",
      format: "DOUBLE_ELIMINATION",
      prizeDescription: "Bragging rights and a champion badge",
    },
    {
      slug: "valorant-5v5-invitational",
      name: "VALORANT 5v5 Invitational",
      game: "valorant",
      teamSize: 5,
      maxEntrants: 8,
      startsAt: daysFromNow(14, 20),
      status: "UPCOMING",
      format: "DOUBLE_ELIMINATION",
      prizeDescription: "Top 8 clans from the 5v5 ladder",
    },
    {
      slug: "madden-sunday-night-1v1",
      name: "Madden Sunday Night 1v1",
      game: "madden-nfl",
      teamSize: 1,
      maxEntrants: 32,
      startsAt: daysFromNow(17, 0),
      status: "UPCOMING",
      prizeDescription: "Champion badge",
    },
  ];

  for (const t of tournaments) {
    const created = await db.tournament.create({
      data: {
        slug: t.slug,
        name: t.name,
        gameId: gameId(t.game),
        teamSize: t.teamSize,
        maxEntrants: t.maxEntrants,
        startsAt: t.startsAt,
        status: t.status,
        format: t.format ?? "SINGLE_ELIMINATION",
        entryFeeCents: 0,
        prizePoolCents: t.prizePoolCents ?? 0,
        prizeDescription: t.prizeDescription,
        description: `${t.name}. Free to enter. Check in 30 minutes before the start; brackets are seeded from ladder ratings.`,
      },
    });

    if (t.status !== "REGISTRATION") continue;
    const signups = Math.floor(t.maxEntrants * (0.3 + random() * 0.5));
    if (t.teamSize === 1) {
      for (const user of shuffle(users).slice(0, signups)) {
        await db.tournamentEntry.create({ data: { tournamentId: created.id, userId: user.id } });
      }
    } else {
      for (const clan of shuffle(clans).slice(0, Math.min(signups, clans.length))) {
        await db.tournamentEntry.create({ data: { tournamentId: created.id, clanId: clan.id } });
      }
    }
  }
}

async function seedNews(authorId: string) {
  const posts = [
    {
      slug: "season-one-is-live",
      title: "Season 1 is live: 12 games, 24 ladders, all free",
      category: "ANNOUNCEMENT",
      publishedAt: daysAgo(1),
      excerpt:
        "Ladders are open for Call of Duty, Rocket League, EA Sports FC, VALORANT and more. Sign up, join a ladder and start climbing.",
      body: [
        "Season 1 is officially live. Every ladder is free to join, and you can play on as many as you like.",
        "Solo ladders take players; team ladders take clans. Challenge anyone on your ladder, play the match, and both sides report the result. Your rating updates the moment the result is confirmed.",
        "Have feedback? We're building this with the community, so tell us what you want to see next.",
      ],
    },
    {
      slug: "rocket-league-winter-cup",
      title: "Rocket League 2v2 Winter Cup: $100 pool, free entry",
      category: "TOURNAMENT",
      publishedAt: daysAgo(2),
      excerpt: "Sixteen teams, single elimination, best-of-five finals. Registration is open now and closes when the bracket fills.",
      body: [
        "Our first prize tournament is a 2v2 Rocket League cup with a $100 prize pool, split 70/30 between the finalists.",
        "Entry is free. Register your clan's duo from the tournament page before the bracket fills. Seeding is based on 2v2 ladder ratings, so get some ladder matches in first.",
      ],
    },
    {
      slug: "how-ladder-ratings-work",
      title: "How ladder ratings work",
      category: "LADDER",
      publishedAt: daysAgo(4),
      excerpt:
        "We rank with Glicko-2, an upgrade to Elo that knows how sure it is about your rating. Here's what that means for you.",
      body: [
        "Every ladder starts you at 1500. Win and you go up, lose and you go down, and beating a stronger opponent is worth more than beating a weaker one. That's the Elo idea, and we keep it.",
        "On top of that, Glicko-2 tracks how confident it is in your rating. New players move fast, so you reach your real level in a handful of matches instead of dozens. Established players move more steadily, so one bad night doesn't wreck a season.",
        "Take a long break and your rating becomes less certain again, so you can climb back quickly when you return.",
        "Your first five matches on a ladder are placement matches. You'll appear in the standings straight away, but you won't hold a rank until placement is done. That stops anyone from parking at #1 after one lucky win.",
      ],
    },
    {
      slug: "fighting-game-ladders",
      title: "Fighting game ladders: Street Fighter 6 and Tekken 8",
      category: "LADDER",
      publishedAt: daysAgo(6),
      excerpt: "Two new 1v1 ladders for the fighting game crowd, plus a double-elimination SF6 monthly.",
      body: [
        "Street Fighter 6 and Tekken 8 now have 1v1 ladders. Matches are first to two games by default.",
        "The Street Fighter 6 Monthly is double elimination, so a single bad set won't knock you out.",
      ],
    },
    {
      slug: "coming-soon-challenges-and-clans",
      title: "Coming soon: challenges, clan pages and match reporting",
      category: "UPDATE",
      publishedAt: daysAgo(9),
      excerpt: "What we're building next: challenge anyone on a ladder, clan rosters, and disputes reviewed by staff.",
      body: [
        "Next up: sending and accepting challenges from the ladder page, reporting results from both sides, and a dispute queue when reports disagree.",
        "Clan pages are coming too, with rosters, captains and clan ladder records.",
      ],
    },
  ];

  for (const post of posts) {
    await db.newsPost.create({
      data: { ...post, body: post.body.join("\n\n"), featured: true, authorId },
    });
  }
}

async function main() {
  const started = Date.now();
  await reset();
  const users = await seedUsers();
  const clans = await seedClans(users);
  await seedGames(users, clans);
  await seedTournaments(users, clans);
  await seedNews(users[0].id);

  const [matches, entries] = await Promise.all([db.match.count(), db.ladderEntry.count()]);
  console.log(
    `Seeded ${users.length} players, ${clans.length} clans, ${GAMES.length} games, ${entries} ladder entries and ${matches} matches in ${((Date.now() - started) / 1000).toFixed(1)}s.`,
  );
  console.log('Sign in as "demo" with password "password123".');
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
