-- CreateTable
CREATE TABLE "GameSeries" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "statTemplate" TEXT NOT NULL DEFAULT 'generic',
    "positions" TEXT NOT NULL DEFAULT '',
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Each existing game becomes the first title of its own series.
INSERT INTO "GameSeries" ("id", "slug", "name", "sortOrder", "createdAt")
SELECT 'ser_' || "id", "slug", "name", "sortOrder", "createdAt" FROM "Game";

-- CreateTable
CREATE TABLE "ClanFollow" (
    "userId" TEXT NOT NULL,
    "clanId" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,

    PRIMARY KEY ("userId", "clanId"),
    CONSTRAINT "ClanFollow_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ClanFollow_clanId_fkey" FOREIGN KEY ("clanId") REFERENCES "Clan" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Upload" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "key" TEXT NOT NULL,
    "contentType" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "width" INTEGER NOT NULL,
    "height" INTEGER NOT NULL,
    "purpose" TEXT NOT NULL,
    "uploadedById" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Upload_uploadedById_fkey" FOREIGN KEY ("uploadedById") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "MatchProof" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "matchId" TEXT NOT NULL,
    "entryId" TEXT NOT NULL,
    "uploadId" TEXT,
    "url" TEXT,
    "submittedById" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "MatchProof_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "Match" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "MatchProof_entryId_fkey" FOREIGN KEY ("entryId") REFERENCES "LadderEntry" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "MatchProof_uploadId_fkey" FOREIGN KEY ("uploadId") REFERENCES "Upload" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "MatchProof_submittedById_fkey" FOREIGN KEY ("submittedById") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "MatchRosterSlot" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "matchId" TEXT NOT NULL,
    "entryId" TEXT NOT NULL,
    "memberId" TEXT,
    "userId" TEXT,
    "gamertag" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "position" TEXT,
    "joinedAt" DATETIME NOT NULL,
    "eligibleAt" DATETIME NOT NULL,
    "eligible" BOOLEAN NOT NULL,
    CONSTRAINT "MatchRosterSlot_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "Match" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "MatchRosterSlot_entryId_fkey" FOREIGN KEY ("entryId") REFERENCES "LadderEntry" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "MatchRosterSlot_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "ClanMember" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "MatchRosterSlot_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "MatchPlayerStat" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "matchId" TEXT NOT NULL,
    "entryId" TEXT NOT NULL,
    "memberId" TEXT,
    "userId" TEXT,
    "gamertag" TEXT NOT NULL,
    "hasStats" BOOLEAN NOT NULL DEFAULT false,
    "stat1" INTEGER,
    "stat2" INTEGER,
    "stat3" INTEGER,
    "stat4" INTEGER,
    "submittedById" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "MatchPlayerStat_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "Match" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "MatchPlayerStat_entryId_fkey" FOREIGN KEY ("entryId") REFERENCES "LadderEntry" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "MatchPlayerStat_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "ClanMember" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "MatchPlayerStat_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "MatchPlayerStat_submittedById_fkey" FOREIGN KEY ("submittedById") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Season" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "ladderId" TEXT NOT NULL,
    "number" INTEGER NOT NULL,
    "startsAt" DATETIME NOT NULL,
    "endsAt" DATETIME NOT NULL,
    "closedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Season_ladderId_fkey" FOREIGN KEY ("ladderId") REFERENCES "Ladder" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "SeasonResult" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "seasonId" TEXT NOT NULL,
    "entryId" TEXT NOT NULL,
    "rank" INTEGER NOT NULL,
    "rating" REAL NOT NULL,
    "wins" INTEGER NOT NULL,
    "losses" INTEGER NOT NULL,
    "draws" INTEGER NOT NULL,
    "qualified" BOOLEAN NOT NULL DEFAULT false,
    CONSTRAINT "SeasonResult_seasonId_fkey" FOREIGN KEY ("seasonId") REFERENCES "Season" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "SeasonResult_entryId_fkey" FOREIGN KEY ("entryId") REFERENCES "LadderEntry" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Award" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "kind" TEXT NOT NULL,
    "scope" TEXT NOT NULL,
    "tournamentId" TEXT NOT NULL,
    "ladderEntryId" TEXT NOT NULL,
    "clanId" TEXT,
    "userId" TEXT,
    "memberId" TEXT,
    "gamertag" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Award_tournamentId_fkey" FOREIGN KEY ("tournamentId") REFERENCES "Tournament" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Award_ladderEntryId_fkey" FOREIGN KEY ("ladderEntryId") REFERENCES "LadderEntry" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Award_clanId_fkey" FOREIGN KEY ("clanId") REFERENCES "Clan" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Award_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Award_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "ClanMember" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Clan" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "seriesId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "nameKey" TEXT NOT NULL,
    "tag" TEXT NOT NULL,
    "description" TEXT,
    "region" TEXT,
    "primaryColor" TEXT NOT NULL DEFAULT '#f97316',
    "secondaryColor" TEXT NOT NULL DEFAULT '#1f2937',
    "logoId" TEXT,
    "ownerId" TEXT NOT NULL,
    "autoFormed" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Clan_seriesId_fkey" FOREIGN KEY ("seriesId") REFERENCES "GameSeries" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Clan_logoId_fkey" FOREIGN KEY ("logoId") REFERENCES "Upload" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Clan_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
-- Teams belong to the series of the first ladder they entered.
INSERT INTO "new_Clan" ("autoFormed", "createdAt", "description", "id", "name", "nameKey", "ownerId", "tag", "seriesId")
SELECT "autoFormed", "createdAt", "description", "id", "name", "nameKey", "ownerId", "tag",
  COALESCE(
    (SELECT 'ser_' || l."gameId" FROM "LadderEntry" e JOIN "Ladder" l ON l."id" = e."ladderId"
      WHERE e."clanId" = "Clan"."id" ORDER BY e."createdAt" LIMIT 1),
    (SELECT "id" FROM "GameSeries" ORDER BY "sortOrder" LIMIT 1)
  )
FROM "Clan";
DROP TABLE "Clan";
ALTER TABLE "new_Clan" RENAME TO "Clan";
CREATE UNIQUE INDEX "Clan_logoId_key" ON "Clan"("logoId");
CREATE UNIQUE INDEX "Clan_seriesId_nameKey_key" ON "Clan"("seriesId", "nameKey");
CREATE UNIQUE INDEX "Clan_seriesId_tag_key" ON "Clan"("seriesId", "tag");
CREATE TABLE "new_ClanInvite" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "clanId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "invitedById" TEXT NOT NULL,
    "memberId" TEXT,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "respondedAt" DATETIME,
    CONSTRAINT "ClanInvite_clanId_fkey" FOREIGN KEY ("clanId") REFERENCES "Clan" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ClanInvite_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ClanInvite_invitedById_fkey" FOREIGN KEY ("invitedById") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ClanInvite_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "ClanMember" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_ClanInvite" ("clanId", "createdAt", "id", "invitedById", "respondedAt", "status", "userId") SELECT "clanId", "createdAt", "id", "invitedById", "respondedAt", "status", "userId" FROM "ClanInvite";
DROP TABLE "ClanInvite";
ALTER TABLE "new_ClanInvite" RENAME TO "ClanInvite";
CREATE INDEX "ClanInvite_userId_status_idx" ON "ClanInvite"("userId", "status");
CREATE INDEX "ClanInvite_clanId_status_idx" ON "ClanInvite"("clanId", "status");
CREATE TABLE "new_ClanMember" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "clanId" TEXT NOT NULL,
    "userId" TEXT,
    "gamertag" TEXT NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'MEMBER',
    "position" TEXT,
    "joinedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "eligibleAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ClanMember_clanId_fkey" FOREIGN KEY ("clanId") REFERENCES "Clan" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ClanMember_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_ClanMember" ("id", "clanId", "joinedAt", "role", "userId", "gamertag", "eligibleAt")
SELECT lower(hex(randomblob(12))), "clanId", "joinedAt", "role", "userId",
  (SELECT "username" FROM "User" WHERE "User"."id" = "ClanMember"."userId"), "joinedAt"
FROM "ClanMember";
DROP TABLE "ClanMember";
ALTER TABLE "new_ClanMember" RENAME TO "ClanMember";
CREATE INDEX "ClanMember_userId_idx" ON "ClanMember"("userId");
CREATE UNIQUE INDEX "ClanMember_clanId_userId_key" ON "ClanMember"("clanId", "userId");
CREATE TABLE "new_Game" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "slug" TEXT NOT NULL,
    "seriesId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "shortName" TEXT NOT NULL,
    "publisher" TEXT,
    "platforms" TEXT NOT NULL,
    "accentColor" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "releasedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Game_seriesId_fkey" FOREIGN KEY ("seriesId") REFERENCES "GameSeries" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_Game" ("seriesId", "accentColor", "active", "createdAt", "id", "name", "platforms", "publisher", "shortName", "slug", "sortOrder") SELECT 'ser_' || "id", "accentColor", "active", "createdAt", "id", "name", "platforms", "publisher", "shortName", "slug", "sortOrder" FROM "Game";
DROP TABLE "Game";
ALTER TABLE "new_Game" RENAME TO "Game";
CREATE UNIQUE INDEX "Game_slug_key" ON "Game"("slug");
CREATE INDEX "Game_seriesId_idx" ON "Game"("seriesId");
CREATE TABLE "new_Ladder" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "gameId" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "teamSize" INTEGER NOT NULL DEFAULT 1,
    "platform" TEXT,
    "ratingSystem" TEXT NOT NULL DEFAULT 'ELO',
    "rosterSize" INTEGER NOT NULL DEFAULT 1,
    "allowDraws" BOOLEAN NOT NULL DEFAULT false,
    "requireProof" BOOLEAN NOT NULL DEFAULT false,
    "seasonLengthDays" INTEGER NOT NULL DEFAULT 60,
    "championshipSize" INTEGER,
    "description" TEXT,
    "rules" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Ladder_gameId_fkey" FOREIGN KEY ("gameId") REFERENCES "Game" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
-- Every ladder goes back to Elo. Run `npm run db:replay` to re-rate kept match history.
INSERT INTO "new_Ladder" ("active", "allowDraws", "createdAt", "description", "gameId", "id", "name", "platform", "ratingSystem", "rosterSize", "rules", "slug", "teamSize") SELECT "active", "allowDraws", "createdAt", "description", "gameId", "id", "name", "platform", 'ELO', "rosterSize", "rules", "slug", "teamSize" FROM "Ladder";
DROP TABLE "Ladder";
ALTER TABLE "new_Ladder" RENAME TO "Ladder";
CREATE UNIQUE INDEX "Ladder_gameId_slug_key" ON "Ladder"("gameId", "slug");
CREATE TABLE "new_Match" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "ladderId" TEXT NOT NULL,
    "homeEntryId" TEXT NOT NULL,
    "awayEntryId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'SCHEDULED',
    "scheduledAt" DATETIME,
    "bestOf" INTEGER NOT NULL DEFAULT 1,
    "homeScore" INTEGER,
    "awayScore" INTEGER,
    "result" TEXT,
    "homeRatingBefore" REAL,
    "homeRatingAfter" REAL,
    "awayRatingBefore" REAL,
    "awayRatingAfter" REAL,
    "completedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "settledById" TEXT,
    "settledAt" DATETIME,
    "settlementNote" TEXT,
    "tournamentId" TEXT,
    "round" INTEGER,
    "bracketSlot" INTEGER,
    CONSTRAINT "Match_ladderId_fkey" FOREIGN KEY ("ladderId") REFERENCES "Ladder" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Match_homeEntryId_fkey" FOREIGN KEY ("homeEntryId") REFERENCES "LadderEntry" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Match_awayEntryId_fkey" FOREIGN KEY ("awayEntryId") REFERENCES "LadderEntry" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Match_settledById_fkey" FOREIGN KEY ("settledById") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Match_tournamentId_fkey" FOREIGN KEY ("tournamentId") REFERENCES "Tournament" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_Match" ("awayEntryId", "awayRatingAfter", "awayRatingBefore", "awayScore", "bestOf", "completedAt", "createdAt", "homeEntryId", "homeRatingAfter", "homeRatingBefore", "homeScore", "id", "ladderId", "result", "scheduledAt", "settledAt", "settledById", "settlementNote", "status") SELECT "awayEntryId", "awayRatingAfter", "awayRatingBefore", "awayScore", "bestOf", "completedAt", "createdAt", "homeEntryId", "homeRatingAfter", "homeRatingBefore", "homeScore", "id", "ladderId", "result", "scheduledAt", "settledAt", "settledById", "settlementNote", "status" FROM "Match";
DROP TABLE "Match";
ALTER TABLE "new_Match" RENAME TO "Match";
CREATE INDEX "Match_ladderId_completedAt_idx" ON "Match"("ladderId", "completedAt");
CREATE INDEX "Match_status_completedAt_idx" ON "Match"("status", "completedAt");
CREATE INDEX "Match_homeEntryId_status_idx" ON "Match"("homeEntryId", "status");
CREATE INDEX "Match_awayEntryId_status_idx" ON "Match"("awayEntryId", "status");
CREATE UNIQUE INDEX "Match_tournamentId_round_bracketSlot_key" ON "Match"("tournamentId", "round", "bracketSlot");
CREATE TABLE "new_Tournament" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "slug" TEXT NOT NULL,
    "gameId" TEXT NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'OPEN',
    "ladderId" TEXT,
    "seasonId" TEXT,
    "bracketSize" INTEGER,
    "completedAt" DATETIME,
    "name" TEXT NOT NULL,
    "format" TEXT NOT NULL DEFAULT 'SINGLE_ELIMINATION',
    "teamSize" INTEGER NOT NULL DEFAULT 1,
    "platform" TEXT,
    "maxEntrants" INTEGER NOT NULL DEFAULT 32,
    "entryFeeCents" INTEGER NOT NULL DEFAULT 0,
    "prizePoolCents" INTEGER NOT NULL DEFAULT 0,
    "prizeDescription" TEXT,
    "status" TEXT NOT NULL DEFAULT 'UPCOMING',
    "startsAt" DATETIME NOT NULL,
    "description" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Tournament_gameId_fkey" FOREIGN KEY ("gameId") REFERENCES "Game" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Tournament_ladderId_fkey" FOREIGN KEY ("ladderId") REFERENCES "Ladder" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Tournament_seasonId_fkey" FOREIGN KEY ("seasonId") REFERENCES "Season" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_Tournament" ("createdAt", "description", "entryFeeCents", "format", "gameId", "id", "maxEntrants", "name", "platform", "prizeDescription", "prizePoolCents", "slug", "startsAt", "status", "teamSize") SELECT "createdAt", "description", "entryFeeCents", "format", "gameId", "id", "maxEntrants", "name", "platform", "prizeDescription", "prizePoolCents", "slug", "startsAt", "status", "teamSize" FROM "Tournament";
DROP TABLE "Tournament";
ALTER TABLE "new_Tournament" RENAME TO "Tournament";
CREATE UNIQUE INDEX "Tournament_slug_key" ON "Tournament"("slug");
CREATE UNIQUE INDEX "Tournament_seasonId_key" ON "Tournament"("seasonId");
CREATE INDEX "Tournament_status_startsAt_idx" ON "Tournament"("status", "startsAt");
CREATE TABLE "new_TournamentEntry" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "tournamentId" TEXT NOT NULL,
    "userId" TEXT,
    "clanId" TEXT,
    "ladderEntryId" TEXT,
    "seed" INTEGER,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "TournamentEntry_tournamentId_fkey" FOREIGN KEY ("tournamentId") REFERENCES "Tournament" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "TournamentEntry_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "TournamentEntry_clanId_fkey" FOREIGN KEY ("clanId") REFERENCES "Clan" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "TournamentEntry_ladderEntryId_fkey" FOREIGN KEY ("ladderEntryId") REFERENCES "LadderEntry" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_TournamentEntry" ("clanId", "createdAt", "id", "seed", "tournamentId", "userId") SELECT "clanId", "createdAt", "id", "seed", "tournamentId", "userId" FROM "TournamentEntry";
DROP TABLE "TournamentEntry";
ALTER TABLE "new_TournamentEntry" RENAME TO "TournamentEntry";
CREATE UNIQUE INDEX "TournamentEntry_tournamentId_userId_key" ON "TournamentEntry"("tournamentId", "userId");
CREATE UNIQUE INDEX "TournamentEntry_tournamentId_clanId_key" ON "TournamentEntry"("tournamentId", "clanId");
CREATE UNIQUE INDEX "TournamentEntry_tournamentId_ladderEntryId_key" ON "TournamentEntry"("tournamentId", "ladderEntryId");
CREATE TABLE "new_User" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "username" TEXT NOT NULL,
    "usernameKey" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'USER',
    "country" TEXT,
    "bio" TEXT,
    "avatarId" TEXT,
    "featuredAwardId" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "User_avatarId_fkey" FOREIGN KEY ("avatarId") REFERENCES "Upload" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "User_featuredAwardId_fkey" FOREIGN KEY ("featuredAwardId") REFERENCES "Award" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_User" ("bio", "country", "createdAt", "email", "id", "passwordHash", "role", "updatedAt", "username", "usernameKey") SELECT "bio", "country", "createdAt", "email", "id", "passwordHash", "role", "updatedAt", "username", "usernameKey" FROM "User";
DROP TABLE "User";
ALTER TABLE "new_User" RENAME TO "User";
CREATE UNIQUE INDEX "User_username_key" ON "User"("username");
CREATE UNIQUE INDEX "User_usernameKey_key" ON "User"("usernameKey");
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");
CREATE UNIQUE INDEX "User_avatarId_key" ON "User"("avatarId");
CREATE UNIQUE INDEX "User_featuredAwardId_key" ON "User"("featuredAwardId");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- Every ladder starts its first season now.
INSERT INTO "Season" ("id", "ladderId", "number", "startsAt", "endsAt", "createdAt")
SELECT lower(hex(randomblob(12))), "id", 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '+60 days'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now') FROM "Ladder";

-- CreateIndex
CREATE UNIQUE INDEX "GameSeries_slug_key" ON "GameSeries"("slug");

-- CreateIndex
CREATE INDEX "ClanFollow_clanId_idx" ON "ClanFollow"("clanId");

-- CreateIndex
CREATE UNIQUE INDEX "Upload_key_key" ON "Upload"("key");

-- CreateIndex
CREATE UNIQUE INDEX "MatchProof_uploadId_key" ON "MatchProof"("uploadId");

-- CreateIndex
CREATE INDEX "MatchProof_matchId_idx" ON "MatchProof"("matchId");

-- CreateIndex
CREATE INDEX "MatchRosterSlot_matchId_entryId_idx" ON "MatchRosterSlot"("matchId", "entryId");

-- CreateIndex
CREATE INDEX "MatchPlayerStat_matchId_entryId_idx" ON "MatchPlayerStat"("matchId", "entryId");

-- CreateIndex
CREATE INDEX "MatchPlayerStat_memberId_idx" ON "MatchPlayerStat"("memberId");

-- CreateIndex
CREATE INDEX "MatchPlayerStat_userId_idx" ON "MatchPlayerStat"("userId");

-- CreateIndex
CREATE INDEX "Season_closedAt_endsAt_idx" ON "Season"("closedAt", "endsAt");

-- CreateIndex
CREATE UNIQUE INDEX "Season_ladderId_number_key" ON "Season"("ladderId", "number");

-- CreateIndex
CREATE INDEX "SeasonResult_entryId_idx" ON "SeasonResult"("entryId");

-- CreateIndex
CREATE UNIQUE INDEX "SeasonResult_seasonId_entryId_key" ON "SeasonResult"("seasonId", "entryId");

-- CreateIndex
CREATE INDEX "Award_tournamentId_ladderEntryId_idx" ON "Award"("tournamentId", "ladderEntryId");

-- CreateIndex
CREATE INDEX "Award_clanId_idx" ON "Award"("clanId");

-- CreateIndex
CREATE INDEX "Award_userId_idx" ON "Award"("userId");

-- CreateIndex
CREATE INDEX "Award_memberId_idx" ON "Award"("memberId");

