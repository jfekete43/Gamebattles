/**
 * Fills the database with demo data: games, ladders, players, clans,
 * tournaments, news, a couple of months of simulated ladder matches, and the
 * live parts of the site: open and direct challenges, matches waiting on
 * reports, disputes for staff, and team finder lists.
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
import { recalculateLadder, recordMatchResult } from "../src/lib/ladder/record";
import { formTeams } from "../src/lib/teams/form";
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
  await db.disputeMessage.deleteMany();
  await db.dispute.deleteMany();
  await db.matchReport.deleteMany();
  await db.challenge.deleteMany();
  await db.teamSearch.deleteMany();
  await db.clanInvite.deleteMany();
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
        nameKey: name.toLowerCase(),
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
    clans.push({ ...clan, skill, memberIds: members.map((m) => m.id), leaderId: owner.id });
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
      status: "SCHEDULED",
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
          rosterSize: ladderSeed.teamSize,
          allowDraws: Boolean(ladderSeed.draws),
          ratingSystem: ladderSeed.ratingSystem ?? "GLICKO2",
          description: solo
            ? `Open ${game.name} ladder for solo players. Challenge anyone, report the result, climb the standings.`
            : `${ladderSeed.teamSize}v${ladderSeed.teamSize} ${game.name} ladder for clans. Bring a full roster and play best-of-three series.`,
          rules:
            "Series length is agreed in the challenge. Both sides report the result after the match; if the reports disagree, the match goes to staff for review. Disputes need evidence: a screenshot or clip of the final score.",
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
        const eligible = clans.filter((clan) => clan.memberIds.length >= ladderSeed.teamSize);
        for (const clan of shuffle(eligible).slice(0, randInt(7, 11))) {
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
            const time = now.getTime() - (i * 0.7 + random() * 0.2) * DAY;
            await playMatch(ladder.id, newcomer, pick(contenders), allowDraws, time);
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
      slug: "challenges-and-team-finder-are-live",
      title: "New: anonymous challenges, the team finder and disputes",
      category: "UPDATE",
      publishedAt: new Date(now.getTime() - 6 * 60 * 60 * 1000),
      excerpt:
        "Post a challenge and only your skill level shows. No team? The team finder builds one for you. And staff now settle disputed matches.",
      body: [
        "Every ladder now has a Matchfinder. Post an open challenge with a time and your game settings, and other players see only your skill level from 1 to 10, never your name. Your name appears once someone accepts. You can still challenge a player or clan directly from the standings, and they can accept or decline.",
        "After a match, both sides report the result. If one side reports a loss, the match counts right away. If one side claims a win, the other has 24 hours to confirm or dispute it.",
        "Looking for a clan? Every team ladder has a team finder. Add yourself, then tick 'willing to lead' or 'auto-join'. As soon as there's a leader and enough players, we create the team, enter it in the ladder, and put you on it. Clans can also invite players straight from the list.",
        "If something goes wrong, open a dispute from the match page and attach a link to a screenshot or clip. Staff review the evidence and award the win, call a draw, or void the match.",
      ],
    },
  ];

  for (const post of posts) {
    await db.newsPost.create({
      data: { ...post, body: post.body.join("\n\n"), featured: true, authorId },
    });
  }
}


// ---------------------------------------------------------------------------
// Live activity: challenges, matches in flight, disputes, team finder lists
// ---------------------------------------------------------------------------

const CHALLENGE_NOTES = [
  "All maps, standard settings.",
  "Looking for a sweaty one. Comp rules.",
  "First to 3 on each map.",
  "Chill games, no mic needed.",
  "Default competitive settings, crossplay on.",
  null,
  null,
];

async function seedActivity(users: SeededUser[], clans: SeededClan[]) {
  const [demo] = users;
  const voidClan = clans[0];
  const ladders = await db.ladder.findMany({
    include: {
      game: { select: { slug: true } },
      entries: { select: { id: true, userId: true, clanId: true } },
    },
  });
  type SeedLadder = (typeof ladders)[number];
  type SeedEntry = SeedLadder["entries"][number];

  const ladder = (game: string, slug: string) => ladders.find((l) => l.game.slug === game && l.slug === slug)!;
  const hours = (n: number) => new Date(now.getTime() + n * 60 * 60 * 1000);
  const entryOf = (l: SeedLadder, userId: string) => l.entries.find((e) => e.userId === userId)!;
  /** Who acts for an entry: the player, or the clan's leader. */
  const managerOf = (entry: SeedEntry) => entry.userId ?? clans.find((c) => c.id === entry.clanId)!.leaderId;
  /** Entries that don't involve the demo account, so demo can play staff on them. */
  const others = (l: SeedLadder) => l.entries.filter((e) => e.userId !== demo.id && e.clanId !== voidClan.id);
  const twoOthers = (l: SeedLadder) => {
    const [home, away] = shuffle(others(l));
    return { home, away };
  };

  // Open challenges: the anonymous board.
  const boards: [string, string][] = [
    ["call-of-duty", "1v1"],
    ["call-of-duty", "4v4"],
    ["ea-sports-fc", "1v1"],
    ["rocket-league", "2v2"],
    ["rocket-league", "3v3"],
    ["fortnite", "1v1"],
    ["valorant", "5v5"],
    ["counter-strike-2", "5v5"],
    ["nba-2k", "1v1"],
    ["halo-infinite", "4v4"],
    ["street-fighter-6", "1v1"],
    ["tekken-8", "1v1"],
  ];
  for (const [game, slug] of boards) {
    const target = ladder(game, slug);
    for (const entry of shuffle(others(target)).slice(0, randInt(1, 3))) {
      await db.challenge.create({
        data: {
          ladderId: target.id,
          kind: "OPEN",
          challengerEntryId: entry.id,
          scheduledAt: hours(randInt(2, 72)),
          bestOf: pick([1, 3, 3, 5]),
          notes: pick(CHALLENGE_NOTES),
          createdById: managerOf(entry),
          createdAt: hours(-randInt(1, 20)),
        },
      });
    }
  }

  const cod = ladder("call-of-duty", "1v1");
  const fortnite = ladder("fortnite", "1v1");
  const madden = ladder("madden-nfl", "1v1");
  const sf6 = ladder("street-fighter-6", "1v1");
  const demoCod = entryOf(cod, demo.id);
  const demoFortnite = entryOf(fortnite, demo.id);
  const demoMadden = entryOf(madden, demo.id);
  const demoSf6 = entryOf(sf6, demo.id);

  // The demo account's own open challenge, and direct challenges in both directions.
  await db.challenge.create({
    data: {
      ladderId: cod.id,
      kind: "OPEN",
      challengerEntryId: demoCod.id,
      scheduledAt: hours(26),
      bestOf: 3,
      notes: "Gunfight, all maps. Mic optional.",
      createdById: demo.id,
      createdAt: hours(-2),
    },
  });
  const fortniteRival = pick(others(fortnite));
  await db.challenge.create({
    data: {
      ladderId: fortnite.id,
      kind: "DIRECT",
      challengerEntryId: fortniteRival.id,
      opponentEntryId: demoFortnite.id,
      scheduledAt: hours(30),
      bestOf: 3,
      notes: "Build fights, first to 5 each round. Rematch from last week?",
      createdById: managerOf(fortniteRival),
      createdAt: hours(-3),
    },
  });
  const maddenRival = pick(others(madden));
  await db.challenge.create({
    data: {
      ladderId: madden.id,
      kind: "DIRECT",
      challengerEntryId: demoMadden.id,
      opponentEntryId: maddenRival.id,
      scheduledAt: hours(44),
      bestOf: 1,
      notes: "4-minute quarters, competitive settings.",
      createdById: demo.id,
      createdAt: hours(-1),
    },
  });
  const voidLadder = ladders.find((l) => l.teamSize > 1 && l.entries.some((e) => e.clanId === voidClan.id));
  if (voidLadder) {
    const voidEntry = voidLadder.entries.find((e) => e.clanId === voidClan.id)!;
    const callout = pick(others(voidLadder));
    await db.challenge.create({
      data: {
        ladderId: voidLadder.id,
        kind: "DIRECT",
        challengerEntryId: callout.id,
        opponentEntryId: voidEntry.id,
        scheduledAt: hours(50),
        bestOf: 5,
        notes: "Saturday night, full rosters. Winner takes bragging rights.",
        createdById: managerOf(callout),
        createdAt: hours(-5),
      },
    });
  }

  /** A match set up by an accepted challenge. */
  async function acceptedMatch(
    l: SeedLadder,
    home: SeedEntry,
    away: SeedEntry,
    scheduledAt: Date,
    options: { kind?: string; bestOf?: number; notes?: string | null } = {},
  ) {
    const createdAt = new Date(scheduledAt.getTime() - randInt(6, 30) * 60 * 60 * 1000);
    const match = await db.match.create({
      data: {
        ladderId: l.id,
        homeEntryId: home.id,
        awayEntryId: away.id,
        status: "SCHEDULED",
        scheduledAt,
        bestOf: options.bestOf ?? 3,
        createdAt,
      },
    });
    await db.challenge.create({
      data: {
        ladderId: l.id,
        kind: options.kind ?? "OPEN",
        status: "ACCEPTED",
        challengerEntryId: home.id,
        opponentEntryId: away.id,
        scheduledAt,
        bestOf: options.bestOf ?? 3,
        notes: options.notes ?? null,
        createdById: managerOf(home),
        respondedById: managerOf(away),
        respondedAt: createdAt,
        matchId: match.id,
        createdAt: new Date(createdAt.getTime() - 2 * 60 * 60 * 1000),
      },
    });
    return match;
  }

  async function report(matchId: string, entry: SeedEntry, outcome: string, scores: [number, number] | null, createdAt: Date) {
    await db.matchReport.create({
      data: {
        matchId,
        entryId: entry.id,
        userId: managerOf(entry),
        outcome,
        ourScore: scores?.[0] ?? null,
        theirScore: scores?.[1] ?? null,
        createdAt,
      },
    });
  }

  // The demo account's matches in flight, one at each step.
  await acceptedMatch(sf6, demoSf6, pick(others(sf6)), hours(20), { notes: "FT3, ranked rules." });
  const codRival = pick(others(cod));
  const confirmMe = await acceptedMatch(cod, codRival, demoCod, hours(-3), { notes: "Gunfight, any map." });
  await report(confirmMe.id, codRival, "WIN", [2, 1], hours(-1));
  const finalizeMe = await acceptedMatch(madden, demoMadden, pick(others(madden)), hours(-33), { kind: "DIRECT", bestOf: 1 });
  await report(finalizeMe.id, demoMadden, "WIN", [28, 21], hours(-30));
  await acceptedMatch(fortnite, pick(others(fortnite)), demoFortnite, hours(-2), { kind: "DIRECT" });

  // Disputes waiting on staff. None involve the demo account, so demo can rule on them.
  const rl = ladder("rocket-league", "3v3");
  const conflict = twoOthers(rl);
  const conflictMatch = await acceptedMatch(rl, conflict.home, conflict.away, hours(-6), { bestOf: 5 });
  await report(conflictMatch.id, conflict.home, "WIN", [3, 2], hours(-5));
  await report(conflictMatch.id, conflict.away, "WIN", [3, 1], hours(-4.5));
  await db.match.update({ where: { id: conflictMatch.id }, data: { status: "DISPUTED" } });
  await db.dispute.create({
    data: {
      matchId: conflictMatch.id,
      reason: "CONFLICTING_REPORTS",
      openedById: managerOf(conflict.away),
      openedByEntryId: conflict.away.id,
      createdAt: hours(-4.5),
      messages: {
        create: [
          {
            authorId: managerOf(conflict.home),
            side: "HOME",
            body: "We won game 5 in overtime. Final scoreboard is in the clip.",
            evidenceUrl: "https://example.com/clips/rl-3v3-game5-overtime",
            createdAt: hours(-4.3),
          },
          {
            authorId: managerOf(conflict.away),
            side: "AWAY",
            body: "Their third player disconnected in game 4 and they forfeited the rest. We were 2-1 up, so it's 3-1 to us.",
            evidenceUrl: "https://example.com/screenshots/rl-3v3-disconnect.png",
            createdAt: hours(-4),
          },
        ],
      },
    },
  });

  const fc = ladder("ea-sports-fc", "1v1");
  const noShow = twoOthers(fc);
  const noShowMatch = await acceptedMatch(fc, noShow.home, noShow.away, hours(-26), { bestOf: 1 });
  await db.match.update({ where: { id: noShowMatch.id }, data: { status: "DISPUTED" } });
  await db.dispute.create({
    data: {
      matchId: noShowMatch.id,
      reason: "NO_SHOW",
      openedById: managerOf(noShow.home),
      openedByEntryId: noShow.home.id,
      createdAt: hours(-25),
      messages: {
        create: {
          authorId: managerOf(noShow.home),
          side: "HOME",
          body: "Waited 25 minutes in the lobby and sent two invites. Opponent never showed.",
          evidenceUrl: "https://example.com/screenshots/fc-lobby-timer.png",
          createdAt: hours(-25),
        },
      },
    },
  });

  // A completed result that one side says is wrong; it stands until staff rule.
  const cs = ladder("counter-strike-2", "5v5");
  const wrong = twoOthers(cs);
  const wrongMatch = await acceptedMatch(cs, wrong.home, wrong.away, hours(-22));
  await report(wrongMatch.id, wrong.away, "WIN", [2, 1], hours(-20));
  await report(wrongMatch.id, wrong.home, "LOSS", [1, 2], hours(-19.5));
  await recordMatchResult(db, { matchId: wrongMatch.id, result: "AWAY", homeScore: 1, awayScore: 2, playedAt: hours(-19.5) });
  await db.dispute.create({
    data: {
      matchId: wrongMatch.id,
      reason: "CHEATING",
      openedById: managerOf(wrong.home),
      openedByEntryId: wrong.home.id,
      createdAt: hours(-18),
      messages: {
        create: [
          {
            authorId: managerOf(wrong.home),
            side: "HOME",
            body: "We confirmed the loss, then watched the demo back. Their AWPer is tracking players through smoke all of map 3.",
            evidenceUrl: "https://example.com/clips/cs2-map3-smoke-tracking",
            createdAt: hours(-18),
          },
          {
            authorId: managerOf(wrong.away),
            side: "AWAY",
            body: "That's sound and a pre-aim on a common angle. Happy for staff to review the full demo.",
            createdAt: hours(-15),
          },
        ],
      },
    },
  });

  // Rulings staff have already made.
  const val = ladder("valorant", "1v1");
  const upheld = twoOthers(val);
  const upheldMatch = await acceptedMatch(val, upheld.home, upheld.away, hours(-80));
  await report(upheldMatch.id, upheld.home, "LOSS", [0, 2], hours(-78));
  await recordMatchResult(db, { matchId: upheldMatch.id, result: "AWAY", homeScore: 0, awayScore: 2, playedAt: hours(-78) });
  const ruling = "Reviewed both clips. The flicks are fast but consistent with the player's history; no evidence of cheating. Result stands.";
  await db.dispute.create({
    data: {
      matchId: upheldMatch.id,
      reason: "CHEATING",
      openedById: managerOf(upheld.home),
      openedByEntryId: upheld.home.id,
      status: "RESOLVED",
      resolution: "UPHELD",
      resolutionNote: ruling,
      resolvedById: demo.id,
      resolvedAt: hours(-60),
      createdAt: hours(-76),
      messages: {
        create: {
          authorId: managerOf(upheld.home),
          side: "HOME",
          body: "Some of these flicks look inhuman. Clip of round 9 attached.",
          evidenceUrl: "https://example.com/clips/val-round9",
          createdAt: hours(-76),
        },
      },
    },
  });
  await db.match.update({ where: { id: upheldMatch.id }, data: { settledById: demo.id, settledAt: hours(-60), settlementNote: ruling } });

  const halo = ladder("halo-infinite", "4v4");
  const voided = twoOthers(halo);
  const voidedMatch = await acceptedMatch(halo, voided.home, voided.away, hours(-100));
  const voidNote = "Neither team was ready at the agreed time and both asked to call it off. Voided; no rating change.";
  await db.match.update({
    where: { id: voidedMatch.id },
    data: { status: "VOIDED", settledById: demo.id, settledAt: hours(-90), settlementNote: voidNote },
  });
  await db.dispute.create({
    data: {
      matchId: voidedMatch.id,
      reason: "NO_SHOW",
      openedById: managerOf(voided.home),
      openedByEntryId: voided.home.id,
      status: "RESOLVED",
      resolution: "VOID",
      resolutionNote: voidNote,
      resolvedById: demo.id,
      resolvedAt: hours(-90),
      createdAt: hours(-98),
    },
  });

  // Matches that have stalled: nobody reported, or a claim nobody answered.
  const tekken = ladder("tekken-8", "1v1");
  const stale = twoOthers(tekken);
  await acceptedMatch(tekken, stale.home, stale.away, hours(-75));
  const nba = ladder("nba-2k", "1v1");
  const silent = twoOthers(nba);
  const silentMatch = await acceptedMatch(nba, silent.home, silent.away, hours(-40), { bestOf: 1 });
  await report(silentMatch.id, silent.home, "WIN", [88, 79], hours(-38));

  // Team finder lists, from players who aren't in a clan.
  const inClans = new Set(clans.flatMap((c) => c.memberIds));
  const free = shuffle(users.filter((u) => u.id !== demo.id && !inClans.has(u.id)));
  const lists: { game: string; slug: string; posts: { lead?: boolean; auto?: boolean; note?: string }[] }[] = [
    {
      game: "call-of-duty",
      slug: "4v4",
      posts: [
        { lead: true, auto: true, note: "Hardpoint main, can IGL. On most evenings EST." },
        { auto: true, note: "AR/SMG flex, mic always." },
        { auto: true },
        { note: "Sniper looking for a serious team to join." },
      ],
    },
    {
      game: "rocket-league",
      slug: "3v3",
      posts: [{ auto: true, note: "Champ 2, happy to rotate third man." }, { auto: true }],
    },
    {
      game: "valorant",
      slug: "5v5",
      posts: [
        { lead: true, note: "Immortal IGL, want a team that reviews VODs." },
        { auto: true, note: "Controller main." },
        { note: "Duelist, weekends only." },
      ],
    },
    { game: "halo-infinite", slug: "4v4", posts: [{ auto: true, note: "Objective player, any role." }] },
  ];
  let next = 0;
  for (const list of lists) {
    const target = ladder(list.game, list.slug);
    for (const [i, post] of list.posts.entries()) {
      await db.teamSearch.create({
        data: {
          ladderId: target.id,
          userId: free[next++].id,
          willingToLead: Boolean(post.lead),
          autoJoin: Boolean(post.auto),
          note: post.note ?? null,
          createdAt: hours(-48 + i * 6),
        },
      });
    }
    // None of these lists is complete yet, so this forms nothing; it just double-checks.
    await db.$transaction((tx) => formTeams(tx, target.id));
  }

  // Clan invites in both directions for the demo account.
  await db.clanInvite.create({
    data: { clanId: clans[1].id, userId: demo.id, invitedById: clans[1].leaderId, createdAt: hours(-8) },
  });
  await db.clanInvite.create({
    data: { clanId: voidClan.id, userId: free[next++].id, invitedById: demo.id, createdAt: hours(-26) },
  });
}

/**
 * Replays every ladder from its match history. Seeded matches aren't all
 * recorded in time order, so this lines the stored ratings up with what
 * staff tools will compute later.
 */
async function settleRatings() {
  const ladders = await db.ladder.findMany({ select: { id: true } });
  for (const { id } of ladders) {
    await db.$transaction((tx) => recalculateLadder(tx, id), { timeout: 60_000 });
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
  await seedActivity(users, clans);
  await settleRatings();

  const [matches, entries, challenges, disputes] = await Promise.all([
    db.match.count(),
    db.ladderEntry.count(),
    db.challenge.count({ where: { status: "PENDING" } }),
    db.dispute.count({ where: { status: "OPEN" } }),
  ]);
  console.log(
    `Seeded ${users.length} players, ${clans.length} clans, ${GAMES.length} games, ${entries} ladder entries, ${matches} matches, ${challenges} open challenges and ${disputes} open disputes in ${((Date.now() - started) / 1000).toFixed(1)}s.`,
  );
  console.log('Sign in as "demo" with password "password123".');
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
