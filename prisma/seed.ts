/**
 * Fills the database with demo data: game series and their titles, ladders
 * with two months of history, teams (some players without accounts yet),
 * seasons that ended in championships, stats and proof screenshots, and the
 * live parts of the site: open and direct challenges, matches waiting on
 * reports, disputes for staff, free agent lists, invites and follows.
 *
 * Matches are played between competitors with a hidden "true skill" and run
 * through the same rating, roster, season and championship code the site
 * uses, so standings, brackets and trophies look like a real ladder that has
 * settled in. Team logos, avatars and proof screenshots are drawn here and
 * stored like uploads.
 *
 *   npm run db:seed        (wipes and reseeds, uploaded images included)
 *
 * Every demo account's password is "password123". Sign in as "demo".
 */
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import sharp from "sharp";
import { PrismaClient } from "../src/generated/prisma/client";
import { hashPassword } from "../src/lib/auth/password";
import { usernameKey } from "../src/lib/auth/validation";
import { clanNameKey } from "../src/lib/clans/validation";
import type { UploadPurpose } from "../src/lib/constants";
import { recalculateLadder, recordMatchResult } from "../src/lib/ladder/record";
import type { MatchResult } from "../src/lib/ladder/results";
import { snapshotRosters } from "../src/lib/matches/roster";
import { eloExpectedScore } from "../src/lib/rating";
import { closeSeason, ensureSeason } from "../src/lib/seasons/service";
import { statTemplate, type StatField } from "../src/lib/stats/templates";
import { eligibleFrom } from "../src/lib/teams/eligibility";
import { formTeams } from "../src/lib/teams/form";
import { prepareImage, recordUpload, stageImages } from "../src/lib/uploads/images";
import { deleteObject } from "../src/lib/uploads/storage";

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
const random = mulberry32(20261211);
const randInt = (min: number, max: number) => min + Math.floor(random() * (max - min + 1));
const uniform = (min: number, max: number) => min + random() * (max - min);
const chance = (p: number) => random() < p;
const pick = <T>(items: readonly T[]): T => items[Math.floor(random() * items.length)];
function shuffle<T>(items: readonly T[]): T[] {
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

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const now = new Date();
const daysAgo = (days: number) => new Date(now.getTime() - days * DAY);
const hours = (n: number) => new Date(now.getTime() + n * HOUR);
const daysFromNow = (days: number, hourUtc = 0) => {
  const date = new Date(now.getTime() + days * DAY);
  date.setUTCHours(hourUtc, 0, 0, 0);
  return date;
};

/** The site opened this long ago; most ladders opened with it. */
const SITE_AGE_DAYS = 64;

// ---------------------------------------------------------------------------
// Catalogue
// ---------------------------------------------------------------------------

interface LadderSeed {
  slug: string;
  name: string;
  teamSize: number;
  draws?: boolean;
  /** 30-day ladders have two finished seasons, each with a championship. */
  seasonDays?: 30 | 60 | 90;
  /** When the ladder opened, if after the site did. */
  openedDaysAgo?: number;
  championshipSize?: number;
  requireProof?: boolean;
  /** Shooter ladders: kills per player per map, for believable stat lines. */
  pace?: number;
}

interface TitleSeed {
  slug: string;
  name: string;
  shortName: string;
  publisher: string;
  platforms: string;
  accentColor: string;
  ladders: LadderSeed[];
}

interface TeamSeed {
  name: string;
  tag: string;
  logo?: boolean;
}

interface SeriesSeed {
  slug: string;
  name: string;
  statTemplate: string;
  positions: string[];
  title: TitleSeed;
  /** Teams with a full roster for the series' biggest ladder. */
  teams: TeamSeed[];
  /** Small teams that only play the smallest team ladder. */
  duos?: TeamSeed[];
}

const SERIES: SeriesSeed[] = [
  {
    slug: "call-of-duty",
    name: "Call of Duty",
    statTemplate: "shooter",
    positions: ["Slayer", "Objective", "Flex", "Anchor"],
    title: {
      slug: "call-of-duty",
      name: "Call of Duty",
      shortName: "COD",
      publisher: "Activision",
      platforms: "PS5,Xbox,PC",
      accentColor: "#7a9a3a",
      ladders: [
        { slug: "1v1", name: "1v1 Gunfight", teamSize: 1, seasonDays: 30, championshipSize: 16, pace: 7 },
        { slug: "2v2", name: "2v2 Ranked", teamSize: 2, pace: 11 },
        { slug: "4v4", name: "4v4 Hardpoint", teamSize: 4, seasonDays: 30, championshipSize: 8, requireProof: true, pace: 22 },
      ],
    },
    teams: [
      { name: "Void Runners", tag: "VOID", logo: true },
      { name: "Apex Syndicate", tag: "APX", logo: true },
      { name: "Ironworks", tag: "IRON" },
      { name: "Neon Knights", tag: "NEON" },
      { name: "Phantom Unit", tag: "PHU" },
      { name: "Static Shock", tag: "ZAP" },
      { name: "Team Takeover", tag: "TKO" },
      { name: "Crimson Tide Gaming", tag: "CTG" },
      { name: "Frostbite", tag: "FRST" },
      { name: "Overclocked", tag: "OC" },
    ],
    duos: [
      { name: "Copperhead", tag: "CPR" },
      { name: "Jetstream", tag: "JET" },
      { name: "Lynx", tag: "LYNX" },
    ],
  },
  {
    slug: "ea-sports-fc",
    name: "EA Sports FC",
    statTemplate: "soccer",
    positions: ["Attack", "Defense"],
    title: {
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
    teams: [
      { name: "Gold Rush", tag: "GOLD", logo: true },
      { name: "High Tide", tag: "TIDE" },
      { name: "Wildcats", tag: "WILD" },
      { name: "Northwind", tag: "NRTH" },
      { name: "Polar Bears", tag: "POLR" },
      { name: "Thunderbirds", tag: "THND" },
      { name: "Bluebird Esports", tag: "BLUE" },
      { name: "Sandstorm", tag: "SAND" },
    ],
  },
  {
    slug: "rocket-league",
    name: "Rocket League",
    statTemplate: "rocket-league",
    positions: ["Striker", "Playmaker", "Defender"],
    title: {
      slug: "rocket-league",
      name: "Rocket League",
      shortName: "RL",
      publisher: "Psyonix",
      platforms: "PS5,Xbox,PC,Switch",
      accentColor: "#2f7cf6",
      ladders: [
        { slug: "1v1", name: "1v1 Duel", teamSize: 1 },
        { slug: "2v2", name: "2v2 Doubles", teamSize: 2 },
        { slug: "3v3", name: "3v3 Standard", teamSize: 3, seasonDays: 30, championshipSize: 8 },
      ],
    },
    teams: [
      { name: "Night Owls", tag: "NOWL", logo: true },
      { name: "Luna Esports", tag: "LUNA" },
      { name: "Downforce", tag: "DNFC" },
      { name: "Overtime", tag: "OVT" },
      { name: "Hat Trick", tag: "HAT" },
      { name: "Lightspeed", tag: "LSPD" },
      { name: "Riptide", tag: "RIPT" },
      { name: "Kinetic", tag: "KNTC" },
      { name: "Quicksilver", tag: "QSLV" },
      { name: "Redline", tag: "RDLN" },
    ],
    duos: [
      { name: "Afterglow", tag: "AFTR" },
      { name: "Daybreak", tag: "DAWN" },
      { name: "Firefly", tag: "FFLY" },
    ],
  },
  {
    slug: "fortnite",
    name: "Fortnite",
    statTemplate: "battle-royale",
    positions: ["Fragger", "Builder"],
    title: {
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
    teams: [
      { name: "Catalyst", tag: "CTLY" },
      { name: "Driftwood", tag: "DRFT" },
      { name: "Echo Squad", tag: "ECHO" },
      { name: "Indigo Riot", tag: "INDG" },
      { name: "Mirage", tag: "MRGE" },
      { name: "Uprising", tag: "UPRS" },
      { name: "Xenon", tag: "XEN" },
      { name: "Yellowjackets", tag: "YJKT" },
    ],
  },
  {
    slug: "valorant",
    name: "VALORANT",
    statTemplate: "shooter",
    positions: ["Duelist", "Initiator", "Controller", "Sentinel", "Flex"],
    title: {
      slug: "valorant",
      name: "VALORANT",
      shortName: "VAL",
      publisher: "Riot Games",
      platforms: "PC,PS5,Xbox",
      accentColor: "#f0435a",
      ladders: [
        { slug: "1v1", name: "1v1 Aim Duels", teamSize: 1, pace: 10 },
        { slug: "5v5", name: "5v5 Competitive", teamSize: 5, pace: 16 },
      ],
    },
    teams: [
      { name: "Valkyries", tag: "VLKR", logo: true },
      { name: "Eclipse", tag: "ECLP" },
      { name: "Tempest", tag: "TMPS" },
      { name: "Zenith", tag: "ZNTH" },
      { name: "Nemesis", tag: "NMSS" },
      { name: "Pulse", tag: "PULS" },
      { name: "Jade Dragons", tag: "JADE" },
      { name: "Nightjar", tag: "NJAR" },
    ],
  },
  {
    slug: "counter-strike",
    name: "Counter-Strike",
    statTemplate: "shooter",
    positions: ["Entry", "AWPer", "Support", "Lurker", "IGL"],
    title: {
      slug: "counter-strike-2",
      name: "Counter-Strike 2",
      shortName: "CS2",
      publisher: "Valve",
      platforms: "PC",
      accentColor: "#e9a23b",
      ladders: [
        { slug: "1v1", name: "1v1 Aim Map", teamSize: 1, pace: 12 },
        { slug: "2v2", name: "2v2 Wingman", teamSize: 2, pace: 10 },
        { slug: "5v5", name: "5v5 Competitive", teamSize: 5, pace: 17 },
      ],
    },
    teams: [
      { name: "Atlas Collective", tag: "ATLS", logo: true },
      { name: "Black Lotus", tag: "LOTS" },
      { name: "Crosshair", tag: "XHR" },
      { name: "Hollow Point", tag: "HLLW" },
      { name: "Nightshade", tag: "NSHD" },
      { name: "Spectre", tag: "SPCT" },
      { name: "Vanguard", tag: "VNGD" },
      { name: "Warpath", tag: "WARP" },
    ],
    duos: [
      { name: "Cobalt Crew", tag: "CBLT" },
      { name: "Granite", tag: "GRNT" },
      { name: "Ember Gaming", tag: "EMBR" },
      { name: "Umbra", tag: "UMBR" },
    ],
  },
  {
    slug: "madden-nfl",
    name: "Madden NFL",
    statTemplate: "american-football",
    positions: [],
    title: {
      slug: "madden-nfl",
      name: "Madden NFL",
      shortName: "MAD",
      publisher: "EA Sports",
      platforms: "PS5,Xbox,PC",
      accentColor: "#c2410c",
      ladders: [{ slug: "1v1", name: "1v1 Head-to-Head", teamSize: 1 }],
    },
    teams: [],
  },
  {
    slug: "nba-2k",
    name: "NBA 2K",
    statTemplate: "basketball",
    positions: ["Guard", "Wing", "Big"],
    title: {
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
    teams: [
      { name: "Sixth Man", tag: "SIX" },
      { name: "Clutch Kings", tag: "CLTK" },
      { name: "Glacier Gaming", tag: "GLCR" },
      { name: "Kodiak", tag: "KDK" },
      { name: "Outlaws", tag: "OUTL" },
      { name: "Paper Tigers", tag: "PAPR" },
      { name: "Scarlet Order", tag: "SCAR" },
      { name: "Midnight Mafia", tag: "MDN" },
    ],
  },
  {
    slug: "halo",
    name: "Halo",
    statTemplate: "shooter",
    positions: ["Slayer", "Objective", "Support", "Anchor"],
    title: {
      slug: "halo-infinite",
      name: "Halo Infinite",
      shortName: "HALO",
      publisher: "Xbox Game Studios",
      platforms: "Xbox,PC",
      accentColor: "#0ea5b7",
      ladders: [
        { slug: "1v1", name: "1v1 Slayer", teamSize: 1, pace: 9 },
        { slug: "4v4", name: "4v4 Ranked Arena", teamSize: 4, seasonDays: 60, openedDaysAgo: 40, pace: 13 },
      ],
    },
    teams: [
      { name: "Titan Forge", tag: "TITN", logo: true },
      { name: "Monarchs", tag: "MNRC" },
      { name: "Ironclad", tag: "ICLD" },
      { name: "Bulwark", tag: "BLWK" },
      { name: "Knightfall", tag: "KNFL" },
      { name: "Last Light", tag: "LAST" },
      { name: "Basalt", tag: "BSLT" },
      { name: "Rampage", tag: "RMPG" },
    ],
  },
  {
    slug: "street-fighter",
    name: "Street Fighter",
    statTemplate: "fighting",
    positions: [],
    title: {
      slug: "street-fighter-6",
      name: "Street Fighter 6",
      shortName: "SF6",
      publisher: "Capcom",
      platforms: "PS5,Xbox,PC",
      accentColor: "#d9a514",
      ladders: [{ slug: "1v1", name: "1v1 Ranked", teamSize: 1, seasonDays: 30, championshipSize: 8 }],
    },
    teams: [],
  },
  {
    slug: "tekken",
    name: "Tekken",
    statTemplate: "fighting",
    positions: [],
    title: {
      slug: "tekken-8",
      name: "Tekken 8",
      shortName: "T8",
      publisher: "Bandai Namco",
      platforms: "PS5,Xbox,PC",
      accentColor: "#7c3aed",
      ladders: [{ slug: "1v1", name: "1v1 Ranked", teamSize: 1 }],
    },
    teams: [],
  },
  {
    slug: "rainbow-six",
    name: "Rainbow Six",
    statTemplate: "shooter",
    positions: ["Entry", "Support", "Flex", "Anchor", "Roamer"],
    title: {
      slug: "rainbow-six-siege",
      name: "Rainbow Six Siege",
      shortName: "R6",
      publisher: "Ubisoft",
      platforms: "PS5,Xbox,PC",
      accentColor: "#64748b",
      ladders: [
        { slug: "1v1", name: "1v1 Customs", teamSize: 1, pace: 5 },
        { slug: "5v5", name: "5v5 Ranked", teamSize: 5, seasonDays: 60, openedDaysAgo: 40, pace: 6 },
      ],
    },
    teams: [
      { name: "Blackout", tag: "BLKT", logo: true },
      { name: "Mavericks", tag: "MAVS" },
      { name: "Silverbacks", tag: "SLVR" },
      { name: "Undertow", tag: "UNDR" },
      { name: "Odyssey", tag: "ODSY" },
      { name: "Pinnacle", tag: "PNCL" },
      { name: "Horizon Line", tag: "HRZN" },
      { name: "Gravity Well", tag: "GRAV" },
    ],
  },
];

/** Solo ladders the demo account plays on. */
const DEMO_LADDERS = new Set(["call-of-duty/1v1", "fortnite/1v1", "madden-nfl/1v1", "street-fighter-6/1v1"]);

const NAME_START = [
  "Shadow", "Neon", "Frost", "Venom", "Rogue", "Blaze", "Nova", "Ghost", "Apex", "Static",
  "Turbo", "Lunar", "Crimson", "Iron", "Pixel", "Hyper", "Omega", "Zero", "Volt", "Echo",
];
const NAME_END = [
  "Fox", "Viper", "Reaper", "Wolf", "Hawk", "Storm", "Knight", "Byte", "Ace", "Rush",
  "Pulse", "Strike", "Drift", "Mamba", "Rex",
];

/** In-game names for roster spots without an account. */
const GAMERTAG_BASE = [
  "Kr4ken", "Sh0rtfuse", "Valk", "Mxrcus", "J0lt", "Fl1ckz", "Nyx", "Grimm", "Zephyr", "Kade",
  "Rift", "Talon", "Vex", "Blitz", "Cinder", "Drako", "Frosty", "Havoc", "Jinx", "Kairo",
  "Lux", "Mako", "Orbit", "Pike", "Quill", "Saber", "Tidal", "Wraith", "Yuki", "Zinc",
];
const GAMERTAG_SUFFIX = ["", "", "", "_TTV", "x", "99", "07", "_GG", "zz", "1"];

const COUNTRIES = ["US", "US", "US", "CA", "GB", "MX", "BR", "DE", "FR", "AU"];
const REGIONS: [string, number][] = [
  ["North America", 0.55],
  ["Europe", 0.25],
  ["South America", 0.1],
  ["Oceania", 0.05],
  ["Asia", 0.05],
];

const BIOS = [
  "Objective player first, slayer second.",
  "Grinding ladders after work. Always down for a scrim.",
  "Former 2v2 specialist, now trying everything.",
  "Mic on, tilt off.",
  "I report on time and I bring receipts.",
  "Here for the championships.",
  "Support main. I make my teammates look good.",
  "Weekend warrior. Weeknights too, honestly.",
  "Looking for a team that reviews VODs.",
  "Controller player on every platform.",
];

const TEAM_BLURBS = [
  (series: string) => `${series} team playing most evenings. Scrims welcome: message a captain.`,
  (series: string) => `Competitive ${series} roster. We review VODs every week and we're always looking for subs.`,
  (series: string) => `Weekend warriors who take it seriously. Every ${series} ladder and every championship we can make.`,
  (series: string) => `Started as a group of friends, now chasing a ${series} title.`,
  (series: string) => `Comms-first ${series} team. Respect the opponent, report on time.`,
];

/** Team colors: primary, secondary. */
const PALETTES: [string, string][] = [
  ["#22d3ee", "#0f172a"],
  ["#f97316", "#1c1917"],
  ["#a855f7", "#1e1b4b"],
  ["#ef4444", "#111827"],
  ["#facc15", "#1f2937"],
  ["#10b981", "#022c22"],
  ["#3b82f6", "#0b1120"],
  ["#ec4899", "#2e1065"],
  ["#84cc16", "#1a2e05"],
  ["#f43f5e", "#4c0519"],
  ["#14b8a6", "#134e4a"],
  ["#e5e7eb", "#111827"],
  ["#fb923c", "#431407"],
  ["#06b6d4", "#083344"],
  ["#eab308", "#422006"],
  ["#d946ef", "#3b0764"],
  ["#0ea5e9", "#082f49"],
  ["#f59e0b", "#1c1917"],
  ["#94a3b8", "#0f172a"],
  ["#4ade80", "#14532d"],
];

/** Teams the demo story leans on. */
const SPECIAL_TEAMS: Record<
  string,
  {
    colors: [string, string];
    players: number;
    region: string;
    description: string;
    skillBoost: number;
    placeholders: { gamertag: string; position: string; priority: number }[];
  }
> = {
  VOID: {
    colors: ["#8b5cf6", "#0b0f1a"],
    players: 6,
    region: "North America",
    description: "Hardpoint first, everything else second. We scrim four nights a week and we always report on time.",
    skillBoost: 230,
    placeholders: [{ gamertag: "Kestrel", position: "Slayer", priority: 1.7 }],
  },
  NOWL: {
    colors: ["#38bdf8", "#0b1a2e"],
    players: 4,
    region: "North America",
    description: "Late-night Rocket League. Rotations over flash.",
    skillBoost: 110,
    placeholders: [{ gamertag: "Dem0", position: "Playmaker", priority: 1.5 }],
  },
};

// ---------------------------------------------------------------------------
// Types used while seeding
// ---------------------------------------------------------------------------

interface SeededUser {
  id: string;
  username: string;
  skill: number;
}

interface Member {
  id: string;
  userId: string | null;
  gamertag: string;
  role: "LEADER" | "CAPTAIN" | "MEMBER";
  position: string | null;
  joinedAt: Date;
  eligibleAt: Date;
  /** Higher plays more often. */
  priority: number;
  skill: number;
  coach: boolean;
}

interface Team {
  id: string;
  seed: TeamSeed;
  series: SeriesSeed;
  name: string;
  tag: string;
  createdAt: Date;
  primaryColor: string;
  skill: number;
  leaderId: string;
  captainIds: string[];
  members: Member[];
}

interface Contender {
  entryId: string;
  skill: number;
  /** How often they start a match, relative to others on the ladder. */
  activity: number;
  rating: number;
  user: SeededUser | null;
  team: Team | null;
}

interface Ladder {
  id: string;
  seed: LadderSeed;
  series: SeriesSeed;
  game: TitleSeed;
  openedAt: Date;
  contenders: Contender[];
}

interface Player {
  memberId: string | null;
  userId: string | null;
  gamertag: string;
  skill: number;
}

/** One match's lineups and the stats the game's scoreboard would show. */
interface Scenario {
  ladder: Ladder;
  matchId: string;
  home: Contender;
  away: Contender;
  homePlayers: Player[];
  awayPlayers: Player[];
  values: { home: number[][]; away: number[][] };
  result: MatchResult;
  homeScore: number;
  awayScore: number;
  playedAt: Date;
}

let voidTeamId = "";
const isVoid = (c: Contender) => c.team?.id === voidTeamId;
const nameOf = (c: Contender) => c.team?.name ?? c.user!.username;
/** Who acts for an entry: the player, or the team's leader. */
const managerOf = (c: Contender) => c.user?.id ?? c.team!.leaderId;
/** Who reported for an entry: sometimes a captain. */
const reporterOf = (c: Contender) =>
  c.user?.id ?? (c.team!.captainIds.length > 0 && chance(0.35) ? pick(c.team!.captainIds) : c.team!.leaderId);

// ---------------------------------------------------------------------------
// Reset
// ---------------------------------------------------------------------------

async function reset() {
  // Stored image files first, while their rows still say where they are.
  const uploads = await db.upload.findMany({ select: { key: true } });
  for (const { key } of uploads) await deleteObject(key);

  // Children first, so foreign keys never block a delete.
  await db.disputeMessage.deleteMany();
  await db.dispute.deleteMany();
  await db.matchReport.deleteMany();
  await db.matchProof.deleteMany();
  await db.matchPlayerStat.deleteMany();
  await db.matchRosterSlot.deleteMany();
  await db.challenge.deleteMany();
  await db.award.deleteMany();
  await db.match.deleteMany();
  await db.tournamentEntry.deleteMany();
  await db.tournament.deleteMany();
  await db.seasonResult.deleteMany();
  await db.season.deleteMany();
  await db.teamSearch.deleteMany();
  await db.clanInvite.deleteMany();
  await db.clanFollow.deleteMany();
  await db.ladderEntry.deleteMany();
  await db.ladder.deleteMany();
  await db.game.deleteMany();
  await db.clanMember.deleteMany();
  await db.clan.deleteMany();
  await db.gameSeries.deleteMany();
  await db.upload.deleteMany();
  await db.newsPost.deleteMany();
  await db.session.deleteMany();
  await db.user.deleteMany();
}

// ---------------------------------------------------------------------------
// Players, games and teams
// ---------------------------------------------------------------------------

async function seedUsers(): Promise<SeededUser[]> {
  const passwordHash = await hashPassword("password123");
  const names = new Set<string>(["demo"]);
  while (names.size < 150) {
    const base = `${pick(NAME_START)}${pick(NAME_END)}`;
    names.add(random() < 0.4 ? `${base}${randInt(1, 99)}` : base);
  }
  const ordered = [...names];
  const created = await db.user.createManyAndReturn({
    data: ordered.map((username) => ({
      username,
      usernameKey: usernameKey(username),
      email: `${usernameKey(username)}@example.com`,
      passwordHash,
      role: username === "demo" ? "ADMIN" : "USER",
      country: pick(COUNTRIES),
      bio:
        username === "demo"
          ? "Running Void Runners on the Call of Duty ladders. Staff on the side."
          : chance(0.45)
            ? pick(BIOS)
            : null,
      createdAt: daysAgo(uniform(96, 140)),
    })),
    select: { id: true, username: true },
  });
  const byName = new Map(created.map((u) => [u.username, u]));
  // Hidden skill drives simulated results. The demo account is good, not elite.
  return ordered.map((username, i) => ({ ...byName.get(username)!, skill: i === 0 ? 1650 : gaussian(1500, 210) }));
}

async function seedCatalogue(): Promise<{ ladders: Ladder[]; seriesIds: Map<string, string> }> {
  const ladders: Ladder[] = [];
  const seriesIds = new Map<string, string>();
  for (const [sortOrder, series] of SERIES.entries()) {
    const created = await db.gameSeries.create({
      data: {
        slug: series.slug,
        name: series.name,
        statTemplate: series.statTemplate,
        positions: series.positions.join(","),
        sortOrder,
        createdAt: daysAgo(SITE_AGE_DAYS + 5),
      },
      select: { id: true },
    });
    seriesIds.set(series.slug, created.id);

    const { title } = series;
    const game = await db.game.create({
      data: {
        seriesId: created.id,
        slug: title.slug,
        name: title.name,
        shortName: title.shortName,
        publisher: title.publisher,
        platforms: title.platforms,
        accentColor: title.accentColor,
        sortOrder,
        createdAt: daysAgo(SITE_AGE_DAYS + 5),
      },
      select: { id: true },
    });

    for (const seed of title.ladders) {
      const openedAt = daysAgo(seed.openedDaysAgo ?? SITE_AGE_DAYS);
      const solo = seed.teamSize === 1;
      const ladder = await db.ladder.create({
        data: {
          gameId: game.id,
          slug: seed.slug,
          name: seed.name,
          teamSize: seed.teamSize,
          rosterSize: seed.teamSize,
          allowDraws: Boolean(seed.draws),
          requireProof: Boolean(seed.requireProof),
          ratingSystem: "ELO",
          seasonLengthDays: seed.seasonDays ?? 90,
          championshipSize: seed.championshipSize ?? null,
          createdAt: openedAt,
          description: solo
            ? `Open ${title.name} ladder for solo players. Challenge anyone, report the result with your stats, climb the standings.`
            : `${seed.teamSize}v${seed.teamSize} ${title.name} ladder for teams. Any ${series.name} team can enter with at least ${seed.teamSize} players cleared to play.`,
          rules:
            "Series length is agreed in the challenge. After the match, both sides report the result with each player's stats and a screenshot of the final scoreboard; if the reports disagree, staff review it. Players added to a team wait 24 hours before they can play, except in a new team's first 48 hours.",
        },
        select: { id: true },
      });
      await ensureSeason(db, ladder.id, openedAt);
      ladders.push({ id: ladder.id, seed, series, game: title, openedAt, contenders: [] });
    }
  }
  return { ladders, seriesIds };
}

function weightedRegion(): string {
  let roll = random();
  for (const [region, weight] of REGIONS) {
    if (roll < weight) return region;
    roll -= weight;
  }
  return REGIONS[0][0];
}

function placeholderTag(used: Set<string>): string {
  for (;;) {
    const tag = `${pick(GAMERTAG_BASE)}${pick(GAMERTAG_SUFFIX)}`;
    if (!used.has(tag.toLowerCase())) return tag;
  }
}

async function createTeam(
  series: SeriesSeed,
  seriesId: string,
  seed: TeamSeed,
  players: number,
  pool: SeededUser[],
  demo: SeededUser,
  palette: [string, string],
): Promise<Team> {
  const special = SPECIAL_TEAMS[seed.tag];
  const biggest = Math.max(...series.title.ladders.map((l) => l.teamSize));
  const createdAt = daysAgo(uniform(72, 95));
  const latestJoin = daysAgo(66).getTime();
  const size = special?.players ?? players;
  const take = () => pool.pop()!;

  type Draft = { user: SeededUser | null; gamertag: string; role: Member["role"]; priority: number; position?: string; coach?: boolean };
  const drafts: Draft[] = [];
  const leader = seed.tag === "VOID" ? demo : take();
  drafts.push({ user: leader, gamertag: leader.username, role: "LEADER", priority: 2, position: seed.tag === "VOID" ? "Objective" : undefined });
  if (size >= 3 || chance(0.4)) {
    const captain = take();
    drafts.push({ user: captain, gamertag: captain.username, role: "CAPTAIN", priority: 1.8 });
  }
  for (const p of special?.placeholders ?? []) {
    drafts.push({ user: null, gamertag: p.gamertag, role: "MEMBER", priority: p.priority, position: p.position });
  }
  const used = new Set(drafts.map((d) => d.gamertag.toLowerCase()));
  while (drafts.length < size) {
    if (chance(0.22)) {
      const gamertag = placeholderTag(used);
      drafts.push({ user: null, gamertag, role: "MEMBER", priority: gaussian(1, 0.4) });
    } else {
      const user = take();
      drafts.push({ user, gamertag: user.username, role: "MEMBER", priority: gaussian(1, 0.4) });
    }
    used.add(drafts[drafts.length - 1].gamertag.toLowerCase());
  }
  if (size >= 5 && chance(0.35)) {
    const user = chance(0.5) ? take() : null;
    drafts.push({ user, gamertag: user?.username ?? placeholderTag(used), role: "MEMBER", priority: -5, position: "Coach", coach: true });
  }

  // Positions for anyone without one, in a shuffled order of the series' positions.
  const free = shuffle(series.positions.filter((p) => !drafts.some((d) => d.position === p)));
  for (const draft of drafts) {
    if (draft.position || series.positions.length === 0) continue;
    draft.position = free.shift() ?? (chance(0.5) ? "Flex" : "Sub");
  }

  const timed = drafts.map((draft, index) => {
    let joinedAt = new Date(createdAt.getTime() + uniform(0, 30) * HOUR);
    // Some players joined after the first two days, so they waited a day to play.
    if (index > 1 && chance(0.3)) {
      const later = Math.min(createdAt.getTime() + uniform(3, 12) * DAY, latestJoin - uniform(0, 1) * DAY);
      if (later > createdAt.getTime() + 49 * HOUR) joinedAt = new Date(later);
    }
    // Some subs signed mid-season: they're only on rosters of matches made after they joined.
    if (index >= biggest && !draft.coach && chance(0.45)) joinedAt = daysAgo(uniform(6, 50));
    return { ...draft, joinedAt, eligibleAt: eligibleFrom(joinedAt, createdAt) };
  });

  const [primaryColor, secondaryColor] = special?.colors ?? palette;
  const clan = await db.clan.create({
    data: {
      seriesId,
      name: seed.name,
      nameKey: clanNameKey(seed.name),
      tag: seed.tag,
      ownerId: leader.id,
      description: special?.description ?? pick(TEAM_BLURBS)(series.name),
      region: special?.region ?? weightedRegion(),
      primaryColor,
      secondaryColor,
      createdAt,
      members: {
        create: timed.map((d) => ({
          userId: d.user?.id ?? null,
          gamertag: d.gamertag,
          role: d.role,
          position: d.position ?? null,
          joinedAt: d.joinedAt,
          eligibleAt: d.eligibleAt,
        })),
      },
    },
    select: { id: true, members: { select: { id: true, gamertag: true } } },
  });
  const ids = new Map(clan.members.map((m) => [m.gamertag, m.id]));
  const members: Member[] = timed.map((d) => ({
    id: ids.get(d.gamertag)!,
    userId: d.user?.id ?? null,
    gamertag: d.gamertag,
    role: d.role,
    position: d.position ?? null,
    joinedAt: d.joinedAt,
    eligibleAt: d.eligibleAt,
    priority: d.priority,
    skill: d.user?.skill ?? gaussian(1500, 180),
    coach: Boolean(d.coach),
  }));
  const best = members
    .filter((m) => !m.coach)
    .map((m) => m.skill)
    .sort((a, b) => b - a)
    .slice(0, biggest);
  const skill = best.reduce((sum, s) => sum + s, 0) / best.length + gaussian(0, 45) + (special?.skillBoost ?? 0);

  return {
    id: clan.id,
    seed,
    series,
    name: seed.name,
    tag: seed.tag,
    createdAt,
    primaryColor,
    skill,
    leaderId: leader.id,
    captainIds: members.filter((m) => m.role === "CAPTAIN" && m.userId).map((m) => m.userId!),
    members,
  };
}

async function seedTeams(users: SeededUser[], seriesIds: Map<string, string>): Promise<Map<string, Team[]>> {
  const [demo] = users;
  const bySeries = new Map<string, Team[]>();
  const palettes = shuffle(PALETTES);
  let next = 0;
  for (const series of SERIES) {
    const teamLadders = series.title.ladders.filter((l) => l.teamSize > 1);
    if (teamLadders.length === 0) continue;
    const biggest = Math.max(...teamLadders.map((l) => l.teamSize));
    const smallest = Math.min(...teamLadders.map((l) => l.teamSize));
    // One team per player in a series, so nobody plays against themselves.
    const pool = shuffle(users.slice(1));
    const plans = [
      ...series.teams.map((seed) => ({ seed, players: biggest + randInt(0, biggest >= 4 ? 2 : 1) })),
      ...(series.duos ?? []).map((seed) => ({ seed, players: smallest + randInt(0, 1) })),
    ];
    const teams: Team[] = [];
    for (const plan of plans) {
      const team = await createTeam(series, seriesIds.get(series.slug)!, plan.seed, plan.players, pool, demo, palettes[next++ % palettes.length]);
      teams.push(team);
      if (team.tag === "VOID") voidTeamId = team.id;
    }
    bySeries.set(series.slug, teams);
  }
  return bySeries;
}

/** Some players are on every night, others now and then. */
const activity = () => Math.exp(gaussian(0, 0.4));

async function enterLadders(ladders: Ladder[], users: SeededUser[], teamsBySeries: Map<string, Team[]>) {
  const [demo] = users;
  for (const ladder of ladders) {
    const entryTime = () => new Date(ladder.openedAt.getTime() + uniform(0, 4) * DAY);
    if (ladder.seed.teamSize === 1) {
      const count = ladder.seed.seasonDays === 30 ? randInt(28, 34) : randInt(18, 30);
      const players = shuffle(users.slice(1)).slice(0, count);
      if (DEMO_LADDERS.has(`${ladder.game.slug}/${ladder.seed.slug}`)) players.push(demo);
      const created = await db.ladderEntry.createManyAndReturn({
        data: players.map((p) => ({ ladderId: ladder.id, userId: p.id, createdAt: entryTime() })),
        select: { id: true, userId: true, rating: true },
      });
      const byUser = new Map(players.map((p) => [p.id, p]));
      for (const entry of created) {
        const user = byUser.get(entry.userId!)!;
        ladder.contenders.push({ entryId: entry.id, skill: user.skill, activity: activity(), rating: entry.rating, user, team: null });
      }
      continue;
    }

    const sizes = ladder.series.title.ladders.filter((l) => l.teamSize > 1).map((l) => l.teamSize);
    for (const team of teamsBySeries.get(ladder.series.slug) ?? []) {
      const players = team.members.filter((m) => !m.coach).length;
      if (players < ladder.seed.teamSize) continue;
      const biggestPlayable = Math.max(...sizes.filter((s) => s <= players));
      if (!(team.id === voidTeamId || biggestPlayable === ladder.seed.teamSize || chance(0.55))) continue;
      const entry = await db.ladderEntry.create({
        data: { ladderId: ladder.id, clanId: team.id, createdAt: entryTime() },
        select: { id: true, rating: true },
      });
      ladder.contenders.push({ entryId: entry.id, skill: team.skill, activity: activity(), rating: entry.rating, user: null, team });
    }
  }
}

// ---------------------------------------------------------------------------
// Stats
// ---------------------------------------------------------------------------

/**
 * Who plays for a side: the player on solo ladders, else the team's likeliest
 * starters among those on the match's roster (joined before it was made) and
 * cleared to play by its start.
 */
function lineup(c: Contender, madeAt: Date, startsAt: Date, teamSize: number): Player[] {
  if (c.user) return [{ memberId: null, userId: c.user.id, gamertag: c.user.username, skill: c.user.skill }];
  return c.team!.members
    .filter((m) => !m.coach && m.joinedAt.getTime() <= madeAt.getTime() && m.eligibleAt.getTime() <= startsAt.getTime())
    .map((m) => ({ m, key: m.priority + gaussian(0, 0.45) }))
    .sort((a, b) => b.key - a.key)
    .slice(0, teamSize)
    .map(({ m }) => ({ memberId: m.id, userId: m.userId, gamertag: m.gamertag, skill: m.skill }));
}

function weights(players: Player[], inverse = false): number[] {
  return players.map((p) => {
    const strength = Math.max(0.35, 1 + (p.skill - 1500) / 900);
    return (inverse ? 1 / strength : strength) * Math.exp(gaussian(0, 0.3));
  });
}

/** Shares a whole-number total out by weight. */
function split(total: number, w: number[]): number[] {
  const sum = w.reduce((a, b) => a + b, 0);
  const raw = w.map((x) => (total * x) / sum);
  const out = raw.map(Math.floor);
  let left = total - out.reduce((a, b) => a + b, 0);
  const order = raw.map((r, i) => [r - Math.floor(r), i] as const).sort((a, b) => b[0] - a[0]);
  for (const [, i] of order) {
    if (left <= 0) break;
    out[i]++;
    left--;
  }
  return out;
}

/** Rows per player from columns per stat. */
function rows(columns: number[][]): number[][] {
  return columns[0].map((_, i) => columns.map((column) => column[i]));
}

/** Which side won each game of a series: a 2-1 home win is HOME, AWAY, HOME in some order. */
function gameWinners(homeGames: number, awayGames: number): ("HOME" | "AWAY")[] {
  return shuffle([...Array<"HOME">(homeGames).fill("HOME"), ...Array<"AWAY">(awayGames).fill("AWAY")]);
}

/**
 * Stat lines for both sides, in the order of the series' stat template, that
 * agree with the result: winners score more, one side's kills are the other's
 * deaths, and so on.
 */
function statValues(
  templateId: string,
  pace: number,
  teamSize: number,
  home: Player[],
  away: Player[],
  result: MatchResult,
  homeGames: number,
  awayGames: number,
): { home: number[][]; away: number[][] } {
  const games = gameWinners(homeGames, awayGames);
  const n = Math.max(1, games.length);
  const winner = result === "DRAW" ? null : result;
  const wHome = weights(home);
  const wAway = weights(away);
  const iHome = weights(home, true);
  const iAway = weights(away, true);

  switch (templateId) {
    case "shooter": {
      const factor = (side: "HOME" | "AWAY") =>
        winner === null ? uniform(0.92, 1.05) : winner === side ? uniform(1.0, 1.15) : uniform(0.74, 0.95);
      const base = pace * teamSize * n;
      const homeKills = Math.round(base * factor("HOME"));
      const awayKills = Math.round(base * factor("AWAY"));
      const hk = split(homeKills, wHome);
      const ak = split(awayKills, wAway);
      const hd = split(awayKills, iHome);
      const ad = split(homeKills, iAway);
      const assists = (kills: number[]) => kills.map((k) => Math.round(k * uniform(0.25, 0.6)));
      return { home: rows([hk, hd, assists(hk)]), away: rows([ak, ad, assists(ak)]) };
    }
    case "rocket-league":
    case "soccer": {
      const rl = templateId === "rocket-league";
      let hg = 0;
      let ag = 0;
      for (const game of games) {
        const w = randInt(1, rl ? 5 : 4);
        const l = randInt(0, w - 1);
        if (game === "HOME") {
          hg += w;
          ag += l;
        } else {
          ag += w;
          hg += l;
        }
      }
      const hG = split(hg, wHome);
      const aG = split(ag, wAway);
      const hA = split(Math.round(hg * uniform(0.35, 0.7)), wHome);
      const aA = split(Math.round(ag * uniform(0.35, 0.7)), wAway);
      const shots = (goals: number[]) => goals.map((g) => g + randInt(1, (rl ? 2 : 3) * n + 1));
      if (!rl) return { home: rows([hG, hA, shots(hG)]), away: rows([aG, aA, shots(aG)]) };
      const saves = (players: Player[]) => players.map(() => randInt(0, 2 * n));
      return { home: rows([hG, hA, saves(home), shots(hG)]), away: rows([aG, aA, saves(away), shots(aG)]) };
    }
    case "basketball": {
      let hp = 0;
      let ap = 0;
      for (const game of games) {
        const w = teamSize === 1 ? randInt(78, 104) : 21;
        const l = teamSize === 1 ? w - randInt(2, 18) : randInt(9, 19);
        if (game === "HOME") {
          hp += w;
          ap += l;
        } else {
          ap += w;
          hp += l;
        }
      }
      const rebounds = () => Math.round(n * (teamSize === 1 ? uniform(32, 45) : uniform(4, 6) * teamSize));
      const assists = () => Math.round(n * (teamSize === 1 ? uniform(14, 26) : uniform(2, 4) * teamSize));
      return {
        home: rows([split(hp, wHome), split(rebounds(), wHome), split(assists(), wHome)]),
        away: rows([split(ap, wAway), split(rebounds(), wAway), split(assists(), wAway)]),
      };
    }
    case "fighting": {
      let hw = 0;
      let aw = 0;
      let hPerfect = 0;
      let aPerfect = 0;
      for (const game of games) {
        const loserRounds = randInt(0, 1);
        if (game === "HOME") {
          hw += 2;
          aw += loserRounds;
          if (loserRounds === 0 && chance(0.35)) hPerfect++;
        } else {
          aw += 2;
          hw += loserRounds;
          if (loserRounds === 0 && chance(0.35)) aPerfect++;
        }
      }
      return { home: home.map(() => [hw, aw, hPerfect]), away: away.map(() => [aw, hw, aPerfect]) };
    }
    case "american-football": {
      const h = [0, 0, 0, 0];
      const a = [0, 0, 0, 0];
      for (const game of games) {
        const winTd = randInt(3, 5);
        const loseTd = randInt(1, winTd - 1);
        const [ours, theirs] = game === "HOME" ? [h, a] : [a, h];
        ours[2] += winTd;
        theirs[2] += loseTd;
        ours[3] += randInt(0, 1);
        theirs[3] += randInt(1, 3);
        for (const side of [h, a]) {
          side[0] += Math.round(Math.max(90, gaussian(255, 60)));
          side[1] += Math.round(Math.max(20, gaussian(105, 35)));
        }
      }
      return { home: home.map(() => [...h]), away: away.map(() => [...a]) };
    }
    case "battle-royale": {
      let he = 0;
      let ae = 0;
      for (const game of games) {
        const w = randInt(4, 8) * teamSize;
        const l = randInt(1, w - 1);
        if (game === "HOME") {
          he += w;
          ae += l;
        } else {
          ae += w;
          he += l;
        }
      }
      const hE = split(he, wHome);
      const aE = split(ae, wAway);
      const damage = (elims: number[]) => elims.map((e) => Math.round(e * uniform(115, 170) + randInt(0, 300)));
      return { home: rows([hE, split(ae, iHome), damage(hE)]), away: rows([aE, split(he, iAway), damage(aE)]) };
    }
    default:
      return { home: home.map(() => []), away: away.map(() => []) };
  }
}

function fieldsOf(ladder: Ladder): StatField[] {
  return statTemplate(ladder.series.statTemplate).fields;
}

function scenario(
  ladder: Ladder,
  matchId: string,
  home: Contender,
  away: Contender,
  when: { madeAt: Date; startsAt: Date },
  result: MatchResult,
  homeScore: number,
  awayScore: number,
  playedAt: Date,
  /** Games won by each side, when the score isn't a series score (e.g. 28-21 in Madden). */
  games?: [number, number],
): Scenario {
  const homePlayers = lineup(home, when.madeAt, when.startsAt, ladder.seed.teamSize);
  const awayPlayers = lineup(away, when.madeAt, when.startsAt, ladder.seed.teamSize);
  const [homeGames, awayGames] = games ?? [homeScore, awayScore];
  const values = statValues(
    ladder.series.statTemplate,
    ladder.seed.pace ?? 10,
    ladder.seed.teamSize,
    homePlayers,
    awayPlayers,
    result,
    homeGames,
    awayGames,
  );
  return { ladder, matchId, home, away, homePlayers, awayPlayers, values, result, homeScore, awayScore, playedAt };
}

/** Saves one side's lineup, with or without its stats. */
async function storeSide(sc: Scenario, side: "HOME" | "AWAY", withStats: boolean, submittedById: string, createdAt: Date) {
  const contender = side === "HOME" ? sc.home : sc.away;
  const players = side === "HOME" ? sc.homePlayers : sc.awayPlayers;
  const values = side === "HOME" ? sc.values.home : sc.values.away;
  const fields = fieldsOf(sc.ladder);
  const stats = withStats && fields.length > 0;
  await db.matchPlayerStat.createMany({
    data: players.map((p, i) => {
      const cols: Record<"stat1" | "stat2" | "stat3" | "stat4", number | null> = { stat1: null, stat2: null, stat3: null, stat4: null };
      if (stats) {
        for (const [k, field] of fields.entries()) cols[field.slot] = Math.max(0, Math.min(field.max, values[i]?.[k] ?? 0));
      }
      return {
        matchId: sc.matchId,
        entryId: contender.entryId,
        memberId: p.memberId,
        userId: p.userId,
        gamertag: p.gamertag,
        hasStats: stats,
        ...cols,
        submittedById,
        createdAt,
      };
    }),
  });
}

/** Most sides enter their stats; some name a lineup without them; a few do neither. */
async function storeStats(sc: Scenario, statChance: number) {
  for (const side of ["HOME", "AWAY"] as const) {
    const contender = side === "HOME" ? sc.home : sc.away;
    const createdAt = new Date(sc.playedAt.getTime() + randInt(5, 50) * MINUTE);
    if (isVoid(contender) || chance(statChance)) await storeSide(sc, side, true, reporterOf(contender), createdAt);
    else if (chance(0.25)) await storeSide(sc, side, false, reporterOf(contender), createdAt);
  }
}

// ---------------------------------------------------------------------------
// Images: proof screenshots, team logos, avatars
// ---------------------------------------------------------------------------

const FONT = "Inter, 'DejaVu Sans', Arial, sans-serif";
const MAX_PROOF_IMAGES = 60;
let proofImages = 0;

function esc(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

async function storeImage(svg: string, purpose: UploadPurpose, uploadedById: string | null): Promise<string> {
  const png = await sharp(Buffer.from(svg)).png().toBuffer();
  const prepared = await prepareImage(png, purpose);
  if (!prepared.ok) throw new Error(prepared.error);
  const [staged] = await stageImages([prepared.image]);
  return recordUpload(db, staged, uploadedById);
}

interface BoardSide {
  name: string;
  color: string;
  score: number;
  won: boolean;
  rows: { gamertag: string; values: number[] }[];
}

/** A made-up end-of-match scoreboard, the kind of screenshot players attach as proof. */
function scoreboardSvg(s: { title: string; accent: string; fields: string[]; home: BoardSide; away: BoardSide; footer: string }): string {
  const W = 1280;
  const H = 720;
  const table = (x: number, side: BoardSide) => {
    const col = 82;
    const nameWidth = 560 - col * s.fields.length;
    let out = `<rect x="${x}" y="292" width="560" height="44" rx="8" fill="#ffffff" fill-opacity="0.06"/>`;
    out += `<text x="${x + 18}" y="320" class="h">PLAYER</text>`;
    s.fields.forEach((field, i) => {
      out += `<text x="${x + nameWidth + col * (i + 1) - 16}" y="320" class="h" text-anchor="end">${esc(field)}</text>`;
    });
    side.rows.forEach((row, r) => {
      const y = 344 + r * 52;
      out += `<rect x="${x}" y="${y}" width="560" height="46" rx="8" fill="${r % 2 ? "#ffffff" : side.color}" fill-opacity="${r % 2 ? 0.035 : 0.12}"/>`;
      out += `<text x="${x + 18}" y="${y + 30}" class="p">${esc(row.gamertag)}</text>`;
      row.values.forEach((value, i) => {
        out += `<text x="${x + nameWidth + col * (i + 1) - 16}" y="${y + 30}" class="v" text-anchor="end">${value}</text>`;
      });
    });
    return out;
  };
  const verdict = (me: BoardSide, them: BoardSide) => (me.won ? "VICTORY" : them.won ? "DEFEAT" : "DRAW");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0d1422"/><stop offset="1" stop-color="#05080d"/></linearGradient>
    <radialGradient id="glow" cx="0.12" cy="0" r="0.9"><stop offset="0" stop-color="${s.accent}" stop-opacity="0.38"/><stop offset="1" stop-color="${s.accent}" stop-opacity="0"/></radialGradient>
    <style>
      text { font-family: ${FONT}; fill: #e5e7eb; }
      .h { font-size: 15px; font-weight: 700; letter-spacing: 2px; fill: #94a3b8; }
      .p { font-size: 21px; font-weight: 600; }
      .v { font-size: 21px; font-weight: 600; font-family: 'DejaVu Sans Mono', monospace; }
      .t { font-size: 18px; font-weight: 700; letter-spacing: 4px; fill: #cbd5e1; }
      .n { font-size: 36px; font-weight: 800; fill: #ffffff; }
      .s { font-size: 100px; font-weight: 800; fill: #ffffff; }
      .f { font-size: 15px; fill: #64748b; }
    </style>
  </defs>
  <rect width="${W}" height="${H}" fill="url(#bg)"/>
  <rect width="${W}" height="${H}" fill="url(#glow)"/>
  <rect width="${W}" height="64" fill="#000000" fill-opacity="0.35"/>
  <text x="40" y="41" class="t">${esc(s.title.toUpperCase())}</text>
  <rect x="${W - 254}" y="15" width="214" height="34" rx="17" fill="${s.accent}" fill-opacity="0.3"/>
  <text x="${W - 147}" y="38" class="t" text-anchor="middle" style="font-size:15px">MATCH COMPLETE</text>
  <text x="${W / 2 - 160}" y="178" class="n" text-anchor="end">${esc(s.home.name)}</text>
  <rect x="${W / 2 - 360}" y="194" width="200" height="6" rx="3" fill="${s.home.color}"/>
  <text x="${W / 2 - 160}" y="232" class="h" text-anchor="end">${verdict(s.home, s.away)}</text>
  <text x="${W / 2}" y="214" class="s" text-anchor="middle">${s.home.score} – ${s.away.score}</text>
  <text x="${W / 2 + 160}" y="178" class="n">${esc(s.away.name)}</text>
  <rect x="${W / 2 + 160}" y="194" width="200" height="6" rx="3" fill="${s.away.color}"/>
  <text x="${W / 2 + 160}" y="232" class="h">${verdict(s.away, s.home)}</text>
  ${table(60, s.home)}
  ${table(660, s.away)}
  <text x="40" y="${H - 24}" class="f">${esc(s.footer)}</text>
</svg>`;
}

function colorOf(c: Contender, ladder: Ladder): string {
  return c.team?.primaryColor ?? ladder.game.accentColor;
}

/** A scoreboard screenshot from one side, as proof of the result and the stats. */
async function addImageProof(sc: Scenario, side: "HOME" | "AWAY", createdAt: Date, options: { ringer?: string } = {}) {
  const contender = side === "HOME" ? sc.home : sc.away;
  const submittedById = reporterOf(contender);
  if (proofImages >= MAX_PROOF_IMAGES) return addLinkProof(sc, side, createdAt);
  proofImages++;
  const fields = fieldsOf(sc.ladder);
  const board = (c: Contender, players: Player[], values: number[][], score: number, won: boolean): BoardSide => ({
    name: nameOf(c),
    color: colorOf(c, sc.ladder),
    score,
    won,
    rows: players.map((p, i) => ({ gamertag: p.gamertag, values: values[i] ?? [] })),
  });
  const home = board(sc.home, sc.homePlayers, sc.values.home, sc.homeScore, sc.result === "HOME");
  const away = board(sc.away, sc.awayPlayers, sc.values.away, sc.awayScore, sc.result === "AWAY");
  // The screenshot shows who really played: a player who wasn't on the roster for the match.
  if (options.ringer) {
    const target = side === "HOME" ? away : home;
    target.rows[target.rows.length - 1].gamertag = options.ringer;
  }
  const date = sc.playedAt.toISOString().slice(0, 16).replace("T", " ");
  const svg = scoreboardSvg({
    title: `${sc.ladder.game.shortName} · ${sc.ladder.seed.name}`,
    accent: sc.ladder.game.accentColor,
    fields: fields.map((f) => f.short),
    home,
    away,
    footer: `${sc.ladder.game.name} · ${date} UTC · lobby ${sc.matchId.slice(-6).toUpperCase()}`,
  });
  const uploadId = await storeImage(svg, "PROOF", submittedById);
  await db.matchProof.create({ data: { matchId: sc.matchId, entryId: contender.entryId, uploadId, submittedById, createdAt } });
}

async function addLinkProof(sc: Scenario, side: "HOME" | "AWAY", createdAt: Date) {
  const contender = side === "HOME" ? sc.home : sc.away;
  await db.matchProof.create({
    data: {
      matchId: sc.matchId,
      entryId: contender.entryId,
      url: `https://example.com/clips/${sc.ladder.game.slug}-${sc.ladder.seed.slug}-${sc.matchId.slice(-8)}`,
      submittedById: reporterOf(contender),
      createdAt,
    },
  });
}

const EMBLEMS = [
  "M55 8 L25 55 H47 L40 92 L75 40 H53 Z",
  "M10 40 L50 15 L90 40 L90 56 L50 31 L10 56 Z M10 68 L50 43 L90 68 L90 84 L50 59 L10 84 Z",
  "M50 6 L61 38 L95 38 L67 58 L78 92 L50 71 L22 92 L33 58 L5 38 L39 38 Z",
  "M62 8 A42 42 0 1 0 92 72 A34 34 0 1 1 62 8 Z",
  "M12 76 L18 30 L35 52 L50 20 L65 52 L82 30 L88 76 Z",
  "M50 8 L90 50 L50 92 L10 50 Z M50 28 L72 50 L50 72 L28 50 Z",
  "M50 6 L92 30 L92 70 L50 94 L8 70 L8 30 Z M50 26 L74 40 L74 60 L50 74 L26 60 L26 40 Z",
  "M20 20 H80 L50 50 L80 80 H20 L50 50 Z",
];

/** A round badge in the team's colors with an emblem and its tag. */
function logoSvg(primary: string, secondary: string, tag: string, emblem: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${primary}"/><stop offset="1" stop-color="${secondary}"/></linearGradient></defs>
  <rect width="512" height="512" fill="#07090e"/>
  <circle cx="256" cy="256" r="232" fill="${secondary}"/>
  <circle cx="256" cy="256" r="208" fill="url(#g)"/>
  <circle cx="256" cy="256" r="208" fill="none" stroke="#ffffff" stroke-opacity="0.25" stroke-width="6"/>
  <g transform="translate(146 92) scale(2.2)"><path d="${emblem}" fill="#ffffff" fill-rule="evenodd"/></g>
  <text x="256" y="420" text-anchor="middle" font-family="${FONT}" font-size="62" font-weight="800" fill="#ffffff" letter-spacing="6">${esc(tag)}</text>
</svg>`;
}

/** A symmetric pixel pattern made from the name, like an identicon. */
function avatarSvg(name: string): string {
  let hash = 7;
  for (const ch of name) hash = (Math.imul(hash, 31) + ch.charCodeAt(0)) | 0;
  const rnd = mulberry32(hash);
  const hue = Math.floor(rnd() * 360);
  const cells: string[] = [];
  for (let y = 0; y < 5; y++) {
    for (let x = 0; x < 3; x++) {
      if (rnd() < 0.5) continue;
      for (const cx of new Set([x, 4 - x])) cells.push(`<rect x="${28 + cx * 40}" y="${28 + y * 40}" width="40" height="40" rx="6"/>`);
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 256 256">
  <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${(hue + 200) % 360}, 45%, 18%)"/><stop offset="1" stop-color="hsl(${(hue + 240) % 360}, 50%, 8%)"/></linearGradient></defs>
  <rect width="256" height="256" fill="url(#g)"/>
  <g fill="hsl(${hue}, 85%, 62%)">${cells.join("")}</g>
</svg>`;
}

async function seedImages(users: SeededUser[], teamsBySeries: Map<string, Team[]>) {
  const teams = [...teamsBySeries.values()].flat();
  for (const [i, team] of teams.filter((t) => t.seed.logo).entries()) {
    const clan = await db.clan.findUniqueOrThrow({ where: { id: team.id }, select: { secondaryColor: true } });
    const logoId = await storeImage(logoSvg(team.primaryColor, clan.secondaryColor, team.tag, EMBLEMS[i % EMBLEMS.length]), "TEAM_LOGO", team.leaderId);
    await db.clan.update({ where: { id: team.id }, data: { logoId } });
  }
  const leaders = new Set(teams.filter((t) => t.seed.logo).map((t) => t.leaderId));
  const withAvatars = [users[0], ...users.filter((u) => leaders.has(u.id) && u.id !== users[0].id), ...shuffle(users.slice(1)).slice(0, 10)];
  const done = new Set<string>();
  for (const user of withAvatars) {
    if (done.has(user.id)) continue;
    done.add(user.id);
    const avatarId = await storeImage(avatarSvg(user.username), "AVATAR", user.id);
    await db.user.update({ where: { id: user.id }, data: { avatarId } });
  }
}

// ---------------------------------------------------------------------------
// Ladder history, seasons and championships
// ---------------------------------------------------------------------------

function statChanceFor(ladder: Ladder): number {
  if (ladder.seed.seasonDays === 30) return 0.9;
  return ladder.seed.teamSize > 1 ? 0.75 : 0.45;
}

function seriesScore(result: MatchResult): [number, number] {
  const loserGames = randInt(0, 1);
  if (result === "DRAW") return [1, 1];
  return result === "HOME" ? [2, loserGames] : [loserGames, 2];
}

async function playLadderMatch(ladder: Ladder, home: Contender, away: Contender, playedAt: Date) {
  const result: MatchResult =
    ladder.seed.draws && chance(0.14) ? "DRAW" : chance(eloExpectedScore(home.skill, away.skill)) ? "HOME" : "AWAY";
  const [homeScore, awayScore] = seriesScore(result);
  const madeAt = new Date(playedAt.getTime() - randInt(1, 48) * HOUR);
  const match = await db.match.create({
    data: {
      ladderId: ladder.id,
      homeEntryId: home.entryId,
      awayEntryId: away.entryId,
      status: "SCHEDULED",
      bestOf: 3,
      scheduledAt: playedAt,
      createdAt: madeAt,
    },
    select: { id: true },
  });
  await snapshotRosters(db, match.id);
  const completed = await recordMatchResult(db, { matchId: match.id, result, homeScore, awayScore, playedAt });
  home.rating = completed.homeRatingAfter ?? home.rating;
  away.rating = completed.awayRatingAfter ?? away.rating;

  const sc = scenario(ladder, match.id, home, away, { madeAt, startsAt: playedAt }, result, homeScore, awayScore, playedAt);
  await storeStats(sc, statChanceFor(ladder));

  const age = now.getTime() - playedAt.getTime();
  const winnerSide = result === "AWAY" ? "AWAY" : "HOME";
  const loserSide = winnerSide === "HOME" ? "AWAY" : "HOME";
  const proofAt = new Date(playedAt.getTime() + randInt(10, 40) * MINUTE);
  if ((isVoid(home) || isVoid(away)) && age < 21 * DAY) {
    await addImageProof(sc, winnerSide, proofAt);
    if (chance(0.4)) await addLinkProof(sc, loserSide, proofAt);
  } else if (ladder.seed.requireProof && age < 12 * DAY) {
    await addImageProof(sc, winnerSide, proofAt);
  } else if (age < 14 * DAY && chance(0.08)) {
    await addLinkProof(sc, winnerSide, proofAt);
  }
}

/**
 * Closes a ladder's season at `at` with the site's own code, then plays its
 * championship. A live championship stops in the second round, with one
 * match left to play (the demo team's, if it got that far).
 */
async function closeSeasonAndPlay(ladder: Ladder, close: { at: Date; live: boolean }) {
  const season = await db.season.findFirst({
    where: { ladderId: ladder.id, closedAt: null },
    orderBy: { number: "desc" },
    select: { id: true },
  });
  if (!season) return;
  const closed = await db.$transaction((tx) => closeSeason(tx, season.id, close.at), { timeout: 60_000 });
  if (!closed?.championship) return;
  const tournament = await db.tournament.findUniqueOrThrow({ where: { slug: closed.championship }, select: { id: true } });

  const byEntry = new Map(ladder.contenders.map((c) => [c.entryId, c]));
  const favourVoid = ladder.game.slug === "call-of-duty" && ladder.seed.slug === "4v4";
  const images = favourVoid || (ladder.game.slug === "rocket-league" && ladder.seed.slug === "3v3");
  for (let round = 1; ; round++) {
    const open = await db.match.findMany({
      where: { tournamentId: tournament.id, round, status: "SCHEDULED" },
      orderBy: { bracketSlot: "asc" },
      select: { id: true, createdAt: true, scheduledAt: true, homeEntryId: true, awayEntryId: true },
    });
    if (open.length === 0) break;
    let keepOpen: string | null = null;
    if (close.live && round === 2) {
      const mine = open.find((m) => isVoid(byEntry.get(m.homeEntryId)!) || isVoid(byEntry.get(m.awayEntryId)!));
      keepOpen = (mine ?? open[open.length - 1]).id;
    }
    for (const m of open) {
      if (m.id === keepOpen || !m.scheduledAt) continue;
      const playedAt = new Date(m.scheduledAt.getTime() + uniform(1, 6) * HOUR);
      if (playedAt.getTime() > now.getTime() - HOUR) continue;
      const home = byEntry.get(m.homeEntryId)!;
      const away = byEntry.get(m.awayEntryId)!;
      let result: MatchResult = chance(eloExpectedScore(home.skill, away.skill)) ? "HOME" : "AWAY";
      if (favourVoid && isVoid(home)) result = "HOME";
      if (favourVoid && isVoid(away)) result = "AWAY";
      const [homeScore, awayScore] = seriesScore(result);
      await recordMatchResult(db, { matchId: m.id, result, homeScore, awayScore, playedAt });
      const when = { madeAt: m.createdAt, startsAt: m.scheduledAt };
      const sc = scenario(ladder, m.id, home, away, when, result, homeScore, awayScore, playedAt);
      await storeStats(sc, 0.95);
      const proofAt = new Date(playedAt.getTime() + randInt(10, 40) * MINUTE);
      if (images) await addImageProof(sc, result === "HOME" ? "HOME" : "AWAY", proofAt);
      else await addLinkProof(sc, result === "HOME" ? "HOME" : "AWAY", proofAt);
    }
    if (close.live && round >= 2) break;
  }
}

function weightedPick<T>(items: readonly T[], weight: (item: T) => number): T {
  const total = items.reduce((sum, item) => sum + weight(item), 0);
  let roll = random() * total;
  for (const item of items) {
    roll -= weight(item);
    if (roll < 0) return item;
  }
  return items[items.length - 1];
}

/** Plays a ladder's history in time order, closing seasons as their end dates pass. */
async function simulateLadder(ladder: Ladder, demoId: string) {
  if (ladder.contenders.length < 2) return;
  // The demo account (or its team) plays regularly, so it's ranked when each season closes.
  const regular = ladder.contenders.find((c) => isVoid(c) || c.user?.id === demoId);
  const every = Math.max(6, Math.round(ladder.contenders.length / 2));
  const featured = ladder.seed.seasonDays === 30;
  const ageDays = (now.getTime() - ladder.openedAt.getTime()) / DAY;
  const perContender = featured ? 8 : randInt(5, 7);
  const count = Math.round(
    ladder.contenders.length * perContender * Math.min(1, ageDays / SITE_AGE_DAYS + 0.15) * (ladder.seed.teamSize === 1 ? 0.8 : 1),
  );
  const start = ladder.openedAt.getTime() + DAY;
  const end = now.getTime() - 4 * HOUR;
  const times = Array.from({ length: count }, () => start + random() * (end - start)).sort((a, b) => a - b);
  const closes = featured
    ? [
        { at: new Date(ladder.openedAt.getTime() + 30 * DAY), live: false },
        { at: new Date(ladder.openedAt.getTime() + 60 * DAY), live: true },
      ]
    : [];

  for (const [i, time] of times.entries()) {
    while (closes.length > 0 && closes[0].at.getTime() <= time) await closeSeasonAndPlay(ladder, closes.shift()!);
    const home = regular && i % every === 0 ? regular : weightedPick(ladder.contenders, (c) => c.activity);
    // Ladder players mostly challenge people near their own rating.
    const nearby = ladder.contenders
      .filter((c) => c !== home)
      .sort((a, b) => Math.abs(a.rating - home.rating) - Math.abs(b.rating - home.rating))
      .slice(0, 6);
    await playLadderMatch(ladder, home, pick(nearby), new Date(time));
  }
  for (const close of closes) if (close.at.getTime() <= now.getTime()) await closeSeasonAndPlay(ladder, close);
}

/** A couple of recent sign-ups on each solo ladder, still in their placement matches. */
async function addNewcomers(ladders: Ladder[], users: SeededUser[]) {
  for (const ladder of ladders.filter((l) => l.seed.teamSize === 1)) {
    const entered = new Set(ladder.contenders.map((c) => c.user!.id));
    const regulars = [...ladder.contenders];
    for (const user of shuffle(users.slice(1).filter((u) => !entered.has(u.id))).slice(0, 2)) {
      const entry = await db.ladderEntry.create({
        data: { ladderId: ladder.id, userId: user.id, createdAt: daysAgo(3) },
        select: { id: true, rating: true },
      });
      const newcomer: Contender = { entryId: entry.id, skill: user.skill, activity: 1, rating: entry.rating, user, team: null };
      for (let i = randInt(1, 3); i > 0; i--) {
        await playLadderMatch(ladder, newcomer, pick(regulars), new Date(now.getTime() - (i * 0.7 + random() * 0.2) * DAY));
      }
      ladder.contenders.push(newcomer);
    }
  }
}

// ---------------------------------------------------------------------------
// Open tournaments and news
// ---------------------------------------------------------------------------

async function seedTournaments(users: SeededUser[], teamsBySeries: Map<string, Team[]>) {
  const games = await db.game.findMany({ select: { id: true, slug: true } });
  const gameId = (slug: string) => games.find((g) => g.slug === slug)!.id;
  const seriesOf = (slug: string) => SERIES.find((s) => s.title.slug === slug)!.slug;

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
      slug: "tekken-8-monthly-december",
      name: "Tekken 8 Monthly",
      game: "tekken-8",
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
      prizeDescription: "Top 8 teams from the 5v5 ladder",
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
      const teams = (teamsBySeries.get(seriesOf(t.game)) ?? []).filter((team) => team.members.filter((m) => !m.coach).length >= t.teamSize);
      for (const team of shuffle(teams).slice(0, Math.min(signups, teams.length))) {
        await db.tournamentEntry.create({ data: { tournamentId: created.id, clanId: team.id } });
      }
    }
  }
}

async function seedNews(authorId: string) {
  const posts = [
    {
      slug: "team-profiles-stats-and-proof",
      title: "New: team profiles, player stats and proof uploads",
      category: "UPDATE",
      publishedAt: hours(-20),
      excerpt:
        "Every team now has a profile with its roster, stats and trophies. Report each player's stats with your result, and attach a screenshot so anyone can check it.",
      body: [
        "Team pages got a full makeover: roster cards for every player with their stats, your schedule and results, a play style breakdown against the rest of the series, standings and a trophy case. Player profiles show stats for every series you play, your trophies, and a title of your choice under your name.",
        "When you report a result you can now enter each player's stats (kills, goals, rounds, whatever your game counts) and attach screenshots or clip links as proof. Only the two teams and staff can see the proof. Some ladders require it.",
        "You can add players to your roster by name, no account needed. When they sign up, invite them to claim their spot and their stats and trophies come with it.",
        "To stop teams bringing in ringers for one match, players added to a team wait 24 hours before they can play. New teams get a 48-hour window where anyone they add can play straight away. Every match keeps a copy of both rosters as they were, so you can always see who was eligible.",
        "And \"Looking for a team\" is now called Free agents.",
      ],
    },
    {
      slug: "championships-are-here",
      title: "Season 2 championships are underway",
      category: "ANNOUNCEMENT",
      publishedAt: daysAgo(4),
      excerpt:
        "Ladders don't reset. Instead, the top of each ladder plays for a title at the end of every season. Everyone who qualifies earns a trophy, and champions get a gold frame and a star on their crest.",
      body: [
        "Season 2 has ended on our 30-day ladders, and four championships are on: Call of Duty 1v1 Gunfight and 4v4 Hardpoint, Rocket League 3v3 Standard, and Street Fighter 6. Void Runners are back to defend their 4v4 Hardpoint title.",
        "Every ladder runs in seasons of 30, 60 or 90 days. When a season ends, the top of the standings is seeded into a single-elimination championship: the bigger the ladder, the bigger the bracket, up to 32.",
        "Ratings never reset. Your rating, record and history carry straight into the next season, so the ladder always means something.",
        "Rounds are played every two days, best of three, no draws, and they don't touch anyone's rating. Report championship matches like any other: score, stats and proof.",
        "Everyone who qualifies earns a trophy, for the team and for every player on its roster. Go further and it upgrades: quarterfinalist, semifinalist, runner-up, champion. Champions get a gold avatar frame and a star on the team crest.",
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
        "Entry is free. Register your team's duo from the tournament page before the bracket fills. Seeding is based on 2v2 ladder ratings, so get some ladder matches in first.",
      ],
    },
    {
      slug: "how-ladder-ratings-work",
      title: "How ladder ratings work",
      category: "LADDER",
      publishedAt: daysAgo(9),
      excerpt: "Every ladder uses Elo, the rating system chess made famous. Here's how it moves, and what placement matches are for.",
      body: [
        "Every ladder starts you at 1500. Win and you go up, lose and you go down. How much depends on who you play: beating someone rated above you is worth more than beating someone below you, and losing to them costs less.",
        "Your first ten matches on a ladder move your rating faster, so you reach your real level quickly. After that, each match moves it less, so one bad night doesn't wreck your standing.",
        "Your first five matches are placement matches. You show up in the standings straight away, but you don't hold a rank until placement is done. That stops anyone parking at #1 after one lucky win.",
        "Ratings carry on from season to season. At the end of each season, the top of the standings plays a championship, and your rating carries straight into the next one.",
      ],
    },
    {
      slug: "challenges-free-agents-and-disputes",
      title: "New: anonymous challenges, free agents and disputes",
      category: "UPDATE",
      publishedAt: daysAgo(26),
      excerpt:
        "Post a challenge and only your skill level shows. No team? Free agents get matched into one. And staff now settle disputed matches.",
      body: [
        "Every ladder now has a Matchfinder. Post an open challenge with a time and your game settings, and other players see only your skill level from 1 to 10, never your name. Your name appears once someone accepts. You can still challenge a player or team directly from the standings, and they can accept or decline.",
        "After a match, both sides report the result. If one side reports a loss, the match counts right away. If one side claims a win, the other has 24 hours to confirm or dispute it.",
        "No team? Every team ladder has a free agent list. Add yourself, then tick 'willing to lead' or 'auto-join'. As soon as there's a leader and enough players, we create the team, enter it in the ladder, and put you on it. Teams can also invite players straight from the list.",
        "If something goes wrong, open a dispute from the match page with your proof. Staff review the evidence and award the win, call a draw, or void the match.",
      ],
    },
    {
      slug: "we-are-live",
      title: "We're live: 12 games, all free",
      category: "ANNOUNCEMENT",
      publishedAt: daysAgo(SITE_AGE_DAYS - 1),
      excerpt:
        "Ladders are open for Call of Duty, Rocket League, EA Sports FC, VALORANT and more. Sign up, join a ladder and start climbing.",
      body: [
        "We're officially live. Every ladder is free to join, and you can play on as many as you like.",
        "Solo ladders take players; team ladders take teams. Challenge anyone on your ladder, play the match, and both sides report the result. Your rating updates the moment the result is confirmed.",
        "Have feedback? We're building this with the community, so tell us what you want to see next.",
      ],
    },
  ];

  for (const [i, post] of posts.entries()) {
    await db.newsPost.create({
      data: { ...post, body: post.body.join("\n\n"), featured: i < 5, authorId },
    });
  }
}

// ---------------------------------------------------------------------------
// Live activity: challenges, matches in flight, disputes, free agents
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

async function seedActivity(users: SeededUser[], ladders: Ladder[], teamsBySeries: Map<string, Team[]>) {
  const [demo] = users;
  const allTeams = [...teamsBySeries.values()].flat();
  const voidTeam = allTeams.find((t) => t.id === voidTeamId)!;
  const ladder = (game: string, slug: string) => ladders.find((l) => l.game.slug === game && l.seed.slug === slug)!;
  const entryOfUser = (l: Ladder, userId: string) => l.contenders.find((c) => c.user?.id === userId)!;
  const entryOfTeam = (l: Ladder, team: Team) => l.contenders.find((c) => c.team?.id === team.id)!;
  /** Entries that don't involve the demo account, so demo can play staff on them. */
  const others = (l: Ladder) => l.contenders.filter((c) => c.user?.id !== demo.id && !isVoid(c));
  const twoOthers = (l: Ladder) => {
    const [home, away] = shuffle(others(l));
    return { home, away };
  };

  /** A match set up by an accepted challenge, with both rosters recorded. */
  async function acceptedMatch(
    l: Ladder,
    home: Contender,
    away: Contender,
    scheduledAt: Date,
    options: { kind?: string; bestOf?: number; notes?: string | null; createdAt?: Date } = {},
  ) {
    const createdAt =
      options.createdAt ??
      new Date(Math.min(scheduledAt.getTime() - randInt(6, 30) * HOUR, now.getTime() - randInt(1, 6) * HOUR));
    const match = await db.match.create({
      data: {
        ladderId: l.id,
        homeEntryId: home.entryId,
        awayEntryId: away.entryId,
        status: "SCHEDULED",
        scheduledAt,
        bestOf: options.bestOf ?? 3,
        createdAt,
      },
      select: { id: true, scheduledAt: true },
    });
    await db.challenge.create({
      data: {
        ladderId: l.id,
        kind: options.kind ?? "OPEN",
        status: "ACCEPTED",
        challengerEntryId: home.entryId,
        opponentEntryId: away.entryId,
        scheduledAt,
        bestOf: options.bestOf ?? 3,
        notes: options.notes ?? null,
        createdById: managerOf(home),
        respondedById: managerOf(away),
        respondedAt: createdAt,
        matchId: match.id,
        createdAt: new Date(createdAt.getTime() - 2 * HOUR),
      },
    });
    await snapshotRosters(db, match.id);
    return { id: match.id, createdAt, scheduledAt };
  }

  /** One side's report of a match: the claim, plus its lineup and stats as the game showed them. */
  async function report(
    l: Ladder,
    match: { id: string; createdAt: Date; scheduledAt: Date },
    home: Contender,
    away: Contender,
    side: "HOME" | "AWAY",
    outcome: "WIN" | "LOSS" | "DRAW",
    ours: number,
    theirs: number,
    createdAt: Date,
    options: { stats?: boolean; proof?: "image" | "link"; games?: [number, number]; scenario?: Scenario } = {},
  ): Promise<Scenario> {
    const me = side === "HOME" ? home : away;
    await db.matchReport.create({
      data: { matchId: match.id, entryId: me.entryId, userId: managerOf(me), outcome, ourScore: ours, theirScore: theirs, createdAt },
    });
    const homeWins = (side === "HOME") === (outcome === "WIN");
    const result: MatchResult = outcome === "DRAW" ? "DRAW" : homeWins ? "HOME" : "AWAY";
    const [homeScore, awayScore] = side === "HOME" ? [ours, theirs] : [theirs, ours];
    const games = options.games && (side === "HOME" ? options.games : ([options.games[1], options.games[0]] as [number, number]));
    const sc =
      options.scenario ??
      scenario(l, match.id, home, away, { madeAt: match.createdAt, startsAt: match.scheduledAt }, result, homeScore, awayScore, createdAt, games);
    if (options.stats) await storeSide(sc, side, true, managerOf(me), createdAt);
    if (options.proof === "image") await addImageProof(sc, side, createdAt);
    if (options.proof === "link") await addLinkProof(sc, side, createdAt);
    return sc;
  }

  const cod = ladder("call-of-duty", "1v1");
  const cod2 = ladder("call-of-duty", "2v2");
  const cod4 = ladder("call-of-duty", "4v4");
  const fortnite = ladder("fortnite", "1v1");
  const madden = ladder("madden-nfl", "1v1");
  const sf6 = ladder("street-fighter-6", "1v1");
  const demoCod = entryOfUser(cod, demo.id);
  const demoFortnite = entryOfUser(fortnite, demo.id);
  const demoMadden = entryOfUser(madden, demo.id);
  const demoSf6 = entryOfUser(sf6, demo.id);
  const voidCod2 = entryOfTeam(cod2, voidTeam);
  const voidCod4 = entryOfTeam(cod4, voidTeam);

  // The demo account's matches in flight, one at each step.
  await acceptedMatch(sf6, demoSf6, pick(others(sf6)), hours(20), { notes: "FT3, ranked rules." });
  const codRival = pick(others(cod));
  const confirmMe = await acceptedMatch(cod, codRival, demoCod, hours(-3), { notes: "Gunfight, any map." });
  await report(cod, confirmMe, codRival, demoCod, "HOME", "WIN", 2, 1, hours(-1), { stats: true, proof: "image" });
  const maddenRival = pick(others(madden));
  const finalizeMe = await acceptedMatch(madden, demoMadden, maddenRival, hours(-33), { kind: "DIRECT", bestOf: 1 });
  await report(madden, finalizeMe, demoMadden, maddenRival, "HOME", "WIN", 28, 21, hours(-30), { stats: true, proof: "link", games: [1, 0] });
  await acceptedMatch(fortnite, pick(others(fortnite)), demoFortnite, hours(-2), { kind: "DIRECT" });

  // Void Runners' 2v2 match: the other side claims a win with stats and a screenshot; demo can confirm or dispute.
  const duoRival = pick(others(cod2));
  const voidConfirm = await acceptedMatch(cod2, duoRival, voidCod2, hours(-5), { notes: "Best of 3: Search and Destroy, then Hardpoint." });
  await report(cod2, voidConfirm, duoRival, voidCod2, "HOME", "WIN", 2, 0, hours(-3), { stats: true, proof: "image" });

  // Disputes waiting on staff. None involve the demo account, so demo can rule on them.
  const rl = ladder("rocket-league", "3v3");
  const conflict = twoOthers(rl);
  const conflictMatch = await acceptedMatch(rl, conflict.home, conflict.away, hours(-6), { bestOf: 5 });
  await report(rl, conflictMatch, conflict.home, conflict.away, "HOME", "WIN", 3, 2, hours(-5), { stats: true, proof: "image" });
  await report(rl, conflictMatch, conflict.home, conflict.away, "AWAY", "WIN", 3, 1, hours(-4.5), { stats: true, proof: "image" });
  await db.match.update({ where: { id: conflictMatch.id }, data: { status: "DISPUTED" } });
  await db.dispute.create({
    data: {
      matchId: conflictMatch.id,
      reason: "CONFLICTING_REPORTS",
      openedById: managerOf(conflict.away),
      openedByEntryId: conflict.away.entryId,
      createdAt: hours(-4.5),
      messages: {
        create: [
          {
            authorId: managerOf(conflict.home),
            side: "HOME",
            body: "We won game 5 in overtime. Final scoreboard is attached, and here's the clip.",
            evidenceUrl: "https://example.com/clips/rl-3v3-game5-overtime",
            createdAt: hours(-4.3),
          },
          {
            authorId: managerOf(conflict.away),
            side: "AWAY",
            body: "Their third player disconnected in game 4 and they forfeited the rest. We were 2-1 up, so it's 3-1 to us. Our screenshot is attached.",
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
      openedByEntryId: noShow.home.entryId,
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
  const wrongScenario = await report(cs, wrongMatch, wrong.home, wrong.away, "AWAY", "WIN", 2, 1, hours(-20), { stats: true, proof: "image" });
  await report(cs, wrongMatch, wrong.home, wrong.away, "HOME", "LOSS", 1, 2, hours(-19.5), { stats: true, scenario: wrongScenario });
  await recordMatchResult(db, { matchId: wrongMatch.id, result: "AWAY", homeScore: 1, awayScore: 2, playedAt: hours(-19.5) });
  await db.dispute.create({
    data: {
      matchId: wrongMatch.id,
      reason: "CHEATING",
      openedById: managerOf(wrong.home),
      openedByEntryId: wrong.home.entryId,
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

  // A win claimed with a player who wasn't on the roster when the match was made.
  const val5 = ladder("valorant", "5v5");
  const ringer = twoOthers(val5);
  const ringerMatch = await acceptedMatch(val5, ringer.home, ringer.away, hours(-10));
  const ringerScenario = await report(val5, ringerMatch, ringer.home, ringer.away, "AWAY", "WIN", 2, 1, hours(-8), { stats: true, proof: "link" });
  await addImageProof(ringerScenario, "HOME", hours(-7), { ringer: "Merc" });
  await db.match.update({ where: { id: ringerMatch.id }, data: { status: "DISPUTED" } });
  await db.dispute.create({
    data: {
      matchId: ringerMatch.id,
      reason: "INELIGIBLE_PLAYER",
      openedById: managerOf(ringer.home),
      openedByEntryId: ringer.home.entryId,
      createdAt: hours(-7),
      messages: {
        create: [
          {
            authorId: managerOf(ringer.home),
            side: "HOME",
            body: "Their scoreboard has \"Merc\" playing all of map 3, but their report lists someone else. Merc isn't on their roster for this match: he was added this morning, after the match was made. Screenshot attached.",
            createdAt: hours(-7),
          },
          {
            authorId: managerOf(ringer.away),
            side: "AWAY",
            body: "Merc is our sub and he's on the roster now. Our listed five played maps 1 and 2.",
            createdAt: hours(-6),
          },
        ],
      },
    },
  });

  // Rulings staff have already made.
  const val = ladder("valorant", "1v1");
  const upheld = twoOthers(val);
  const upheldMatch = await acceptedMatch(val, upheld.home, upheld.away, hours(-80));
  await report(val, upheldMatch, upheld.home, upheld.away, "HOME", "LOSS", 0, 2, hours(-78), { stats: true });
  await recordMatchResult(db, { matchId: upheldMatch.id, result: "AWAY", homeScore: 0, awayScore: 2, playedAt: hours(-78) });
  const ruling = "Reviewed both clips. The flicks are fast but consistent with the player's history; no evidence of cheating. Result stands.";
  await db.dispute.create({
    data: {
      matchId: upheldMatch.id,
      reason: "CHEATING",
      openedById: managerOf(upheld.home),
      openedByEntryId: upheld.home.entryId,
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
      openedByEntryId: voided.home.entryId,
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
  await report(nba, silentMatch, silent.home, silent.away, "HOME", "WIN", 88, 79, hours(-38), { stats: true, games: [1, 0] });

  // Roster changes since those matches were made. They aren't on those matches' rosters.
  async function addMember(team: Team, gamertag: string, position: string, joinedAt: Date, user: SeededUser | null = null) {
    const eligibleAt = eligibleFrom(joinedAt, team.createdAt);
    const member = await db.clanMember.create({
      data: { clanId: team.id, userId: user?.id ?? null, gamertag, position, joinedAt, eligibleAt },
      select: { id: true },
    });
    team.members.push({
      id: member.id,
      userId: user?.id ?? null,
      gamertag,
      role: "MEMBER",
      position,
      joinedAt,
      eligibleAt,
      priority: 0.5,
      skill: user?.skill ?? 1500,
      coach: false,
    });
  }
  const onTeamIn = (series: string) =>
    new Set((teamsBySeries.get(series) ?? []).flatMap((t) => t.members.flatMap((m) => (m.userId ? [m.userId] : []))));
  await addMember(voidTeam, "Rook", "Flex", hours(-6));
  // A match made after Rook joined: he's on its roster, but can't play until his 24 hours are up.
  const tonight = pick(others(cod4));
  await acceptedMatch(cod4, tonight, voidCod4, hours(9), {
    createdAt: hours(-2),
    bestOf: 5,
    notes: "Hardpoint, Search and Destroy, Control. Respawn maps from the comp pool.",
  });
  await addMember(ringer.away.team!, "Merc", "Flex", hours(-12));
  const codFree = shuffle(users.slice(1).filter((u) => !onTeamIn("call-of-duty").has(u.id)));
  const joiner = codFree.pop()!;
  await addMember(entryOfTeam(cod4, allTeams.find((t) => t.tag === "APX")!).team!, joiner.username, "Flex", hours(-30), joiner);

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
          challengerEntryId: entry.entryId,
          scheduledAt: hours(randInt(2, 72)),
          bestOf: pick([1, 3, 3, 5]),
          notes: pick(CHALLENGE_NOTES),
          createdById: managerOf(entry),
          createdAt: hours(-randInt(1, 20)),
        },
      });
    }
  }

  // The demo account's own open challenge, and direct challenges in both directions.
  await db.challenge.create({
    data: {
      ladderId: cod.id,
      kind: "OPEN",
      challengerEntryId: demoCod.entryId,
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
      challengerEntryId: fortniteRival.entryId,
      opponentEntryId: demoFortnite.entryId,
      scheduledAt: hours(30),
      bestOf: 3,
      notes: "Build fights, first to 5 each round. Rematch from last week?",
      createdById: managerOf(fortniteRival),
      createdAt: hours(-3),
    },
  });
  const maddenTarget = pick(others(madden).filter((c) => c !== maddenRival));
  await db.challenge.create({
    data: {
      ladderId: madden.id,
      kind: "DIRECT",
      challengerEntryId: demoMadden.entryId,
      opponentEntryId: maddenTarget.entryId,
      scheduledAt: hours(44),
      bestOf: 1,
      notes: "4-minute quarters, competitive settings.",
      createdById: demo.id,
      createdAt: hours(-1),
    },
  });
  const callout = pick(others(cod4).filter((c) => c !== tonight));
  await db.challenge.create({
    data: {
      ladderId: cod4.id,
      kind: "DIRECT",
      challengerEntryId: callout.entryId,
      opponentEntryId: voidCod4.entryId,
      scheduledAt: hours(50),
      bestOf: 5,
      notes: "Saturday night, full rosters. Winner takes bragging rights.",
      createdById: managerOf(callout),
      createdAt: hours(-5),
    },
  });

  // Free agent lists, from players without a team in that series.
  const lists: { game: string; slug: string; series: string; posts: { lead?: boolean; auto?: boolean; note?: string }[] }[] = [
    {
      game: "call-of-duty",
      slug: "4v4",
      series: "call-of-duty",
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
      series: "rocket-league",
      posts: [{ auto: true, note: "Champ 2, happy to rotate third man." }, { auto: true }],
    },
    {
      game: "valorant",
      slug: "5v5",
      series: "valorant",
      posts: [
        { lead: true, note: "Immortal IGL, want a team that reviews VODs." },
        { auto: true, note: "Controller main." },
        { note: "Duelist, weekends only." },
      ],
    },
    {
      // A full list: the free agent list turns it into a team straight away.
      game: "halo-infinite",
      slug: "4v4",
      series: "halo",
      posts: [
        { lead: true, auto: true, note: "Former Halo 5 competitive player, happy to lead." },
        { auto: true, note: "Objective player, any role." },
        { auto: true },
        { auto: true, note: "Slayer, on every night after 8 ET." },
      ],
    },
  ];
  const listed: Record<string, SeededUser[]> = {};
  for (const list of lists) {
    const target = ladder(list.game, list.slug);
    const free = shuffle(users.slice(1).filter((u) => !onTeamIn(list.series).has(u.id) && u.id !== joiner.id));
    listed[list.game] = [];
    for (const [i, post] of list.posts.entries()) {
      const user = free.pop()!;
      listed[list.game].push(user);
      await db.teamSearch.create({
        data: {
          ladderId: target.id,
          userId: user.id,
          willingToLead: Boolean(post.lead),
          autoJoin: Boolean(post.auto),
          note: post.note ?? null,
          createdAt: hours(-48 + i * 6),
        },
      });
    }
    await db.$transaction((tx) => formTeams(tx, target.id, random));
  }

  // Invites: a Rocket League team asks demo to claim the roster spot they've been playing under,
  // and Void Runners asks a free agent to claim the Kestrel spot.
  const owls = allTeams.find((t) => t.tag === "NOWL")!;
  await db.clanInvite.create({
    data: {
      clanId: owls.id,
      userId: demo.id,
      invitedById: owls.leaderId,
      memberId: owls.members.find((m) => m.gamertag === "Dem0")!.id,
      createdAt: hours(-8),
    },
  });
  await db.clanInvite.create({
    data: {
      clanId: voidTeam.id,
      userId: listed["call-of-duty"][3].id,
      invitedById: demo.id,
      memberId: voidTeam.members.find((m) => m.gamertag === "Kestrel")!.id,
      createdAt: hours(-26),
    },
  });
}

/** Follows, featured titles: the social side of profiles. */
async function seedFollowsAndPerks(users: SeededUser[], teamsBySeries: Map<string, Team[]>) {
  const [demo] = users;
  const teams = [...teamsBySeries.values()].flat();
  const follows = new Map<string, { userId: string; clanId: string; createdAt: Date }>();
  for (const team of teams) {
    const count = Math.max(0, Math.round(gaussian(team.skill > 1600 ? 16 : 6, 4)));
    for (const user of shuffle(users.slice(1)).slice(0, count)) {
      follows.set(`${user.id}:${team.id}`, { userId: user.id, clanId: team.id, createdAt: daysAgo(uniform(1, 60)) });
    }
  }
  for (const tag of ["NOWL", "APX", "VLKR"]) {
    const team = teams.find((t) => t.tag === tag)!;
    follows.set(`${demo.id}:${team.id}`, { userId: demo.id, clanId: team.id, createdAt: daysAgo(uniform(2, 30)) });
  }
  await db.clanFollow.createMany({ data: [...follows.values()] });

  // Players show their best trophy under their name. Demo shows the Void Runners title.
  const trophies = await db.award.findMany({
    where: { scope: "PLAYER", userId: { not: null } },
    orderBy: { createdAt: "asc" },
    select: { id: true, kind: true, userId: true },
  });
  const rank = (kind: string) => ["QUALIFIER", "QUARTERFINALIST", "SEMIFINALIST", "RUNNER_UP", "CHAMPION"].indexOf(kind);
  const best = new Map<string, { id: string; kind: string }>();
  for (const t of trophies) {
    const current = best.get(t.userId!);
    if (!current || rank(t.kind) > rank(current.kind)) best.set(t.userId!, t);
  }
  for (const [userId, trophy] of best) {
    if (userId !== demo.id && (rank(trophy.kind) < rank("SEMIFINALIST") || chance(0.4))) continue;
    await db.user.update({ where: { id: userId }, data: { featuredAwardId: trophy.id } });
  }
}

/**
 * Replays every ladder from its match history, so the stored ratings match
 * what staff tools compute later.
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
  const { ladders, seriesIds } = await seedCatalogue();
  const teamsBySeries = await seedTeams(users, seriesIds);
  await seedImages(users, teamsBySeries);
  await enterLadders(ladders, users, teamsBySeries);
  for (const ladder of ladders) await simulateLadder(ladder, users[0].id);
  await addNewcomers(ladders, users);
  await seedTournaments(users, teamsBySeries);
  await seedNews(users[0].id);
  await seedActivity(users, ladders, teamsBySeries);
  await settleRatings();
  await seedFollowsAndPerks(users, teamsBySeries);

  const [matches, entries, teams, championships, awards, stats, proofs] = await Promise.all([
    db.match.count(),
    db.ladderEntry.count(),
    db.clan.count(),
    db.tournament.count({ where: { kind: "CHAMPIONSHIP" } }),
    db.award.count(),
    db.matchPlayerStat.count(),
    db.matchProof.count(),
  ]);
  console.log(
    `Seeded ${users.length} players, ${teams} teams, ${SERIES.length} games, ${entries} ladder entries, ${matches} matches, ${stats} stat lines, ${proofs} proofs (${proofImages} screenshots), ${championships} championships and ${awards} trophies in ${((Date.now() - started) / 1000).toFixed(1)}s.`,
  );
  console.log('Sign in as "demo" with password "password123".');
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
