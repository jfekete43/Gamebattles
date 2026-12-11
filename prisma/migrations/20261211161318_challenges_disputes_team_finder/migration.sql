-- CreateTable
CREATE TABLE "Challenge" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "ladderId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "challengerEntryId" TEXT NOT NULL,
    "opponentEntryId" TEXT,
    "scheduledAt" DATETIME NOT NULL,
    "bestOf" INTEGER NOT NULL DEFAULT 3,
    "notes" TEXT,
    "createdById" TEXT NOT NULL,
    "respondedById" TEXT,
    "respondedAt" DATETIME,
    "matchId" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Challenge_ladderId_fkey" FOREIGN KEY ("ladderId") REFERENCES "Ladder" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Challenge_challengerEntryId_fkey" FOREIGN KEY ("challengerEntryId") REFERENCES "LadderEntry" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Challenge_opponentEntryId_fkey" FOREIGN KEY ("opponentEntryId") REFERENCES "LadderEntry" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Challenge_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Challenge_respondedById_fkey" FOREIGN KEY ("respondedById") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Challenge_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "Match" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "MatchReport" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "matchId" TEXT NOT NULL,
    "entryId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "outcome" TEXT NOT NULL,
    "ourScore" INTEGER,
    "theirScore" INTEGER,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "MatchReport_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "Match" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "MatchReport_entryId_fkey" FOREIGN KEY ("entryId") REFERENCES "LadderEntry" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "MatchReport_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Dispute" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "matchId" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "openedById" TEXT NOT NULL,
    "openedByEntryId" TEXT NOT NULL,
    "resolution" TEXT,
    "resolutionNote" TEXT,
    "resolvedById" TEXT,
    "resolvedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Dispute_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "Match" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Dispute_openedById_fkey" FOREIGN KEY ("openedById") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Dispute_openedByEntryId_fkey" FOREIGN KEY ("openedByEntryId") REFERENCES "LadderEntry" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Dispute_resolvedById_fkey" FOREIGN KEY ("resolvedById") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "DisputeMessage" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "disputeId" TEXT NOT NULL,
    "authorId" TEXT NOT NULL,
    "side" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "evidenceUrl" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "DisputeMessage_disputeId_fkey" FOREIGN KEY ("disputeId") REFERENCES "Dispute" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "DisputeMessage_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "TeamSearch" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "ladderId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "willingToLead" BOOLEAN NOT NULL DEFAULT false,
    "autoJoin" BOOLEAN NOT NULL DEFAULT false,
    "note" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "TeamSearch_ladderId_fkey" FOREIGN KEY ("ladderId") REFERENCES "Ladder" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "TeamSearch_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Clan" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "tag" TEXT NOT NULL,
    "description" TEXT,
    "ownerId" TEXT NOT NULL,
    "autoFormed" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Clan_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_Clan" ("createdAt", "description", "id", "name", "ownerId", "tag") SELECT "createdAt", "description", "id", "name", "ownerId", "tag" FROM "Clan";
DROP TABLE "Clan";
ALTER TABLE "new_Clan" RENAME TO "Clan";
CREATE UNIQUE INDEX "Clan_name_key" ON "Clan"("name");
CREATE UNIQUE INDEX "Clan_tag_key" ON "Clan"("tag");
CREATE TABLE "new_Ladder" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "gameId" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "teamSize" INTEGER NOT NULL DEFAULT 1,
    "platform" TEXT,
    "ratingSystem" TEXT NOT NULL DEFAULT 'GLICKO2',
    "rosterSize" INTEGER NOT NULL DEFAULT 1,
    "allowDraws" BOOLEAN NOT NULL DEFAULT false,
    "description" TEXT,
    "rules" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Ladder_gameId_fkey" FOREIGN KEY ("gameId") REFERENCES "Game" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
-- Existing ladders need exactly as many players as the format.
INSERT INTO "new_Ladder" ("active", "createdAt", "description", "gameId", "id", "name", "platform", "ratingSystem", "rules", "slug", "teamSize", "rosterSize") SELECT "active", "createdAt", "description", "gameId", "id", "name", "platform", "ratingSystem", "rules", "slug", "teamSize", "teamSize" FROM "Ladder";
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
    CONSTRAINT "Match_ladderId_fkey" FOREIGN KEY ("ladderId") REFERENCES "Ladder" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Match_homeEntryId_fkey" FOREIGN KEY ("homeEntryId") REFERENCES "LadderEntry" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Match_awayEntryId_fkey" FOREIGN KEY ("awayEntryId") REFERENCES "LadderEntry" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Match_settledById_fkey" FOREIGN KEY ("settledById") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
-- PENDING and ACCEPTED were the old names for a match not yet played.
INSERT INTO "new_Match" ("awayEntryId", "awayRatingAfter", "awayRatingBefore", "awayScore", "bestOf", "completedAt", "createdAt", "homeEntryId", "homeRatingAfter", "homeRatingBefore", "homeScore", "id", "ladderId", "result", "scheduledAt", "status") SELECT "awayEntryId", "awayRatingAfter", "awayRatingBefore", "awayScore", "bestOf", "completedAt", "createdAt", "homeEntryId", "homeRatingAfter", "homeRatingBefore", "homeScore", "id", "ladderId", "result", "scheduledAt", CASE WHEN "status" IN ('PENDING', 'ACCEPTED') THEN 'SCHEDULED' ELSE "status" END FROM "Match";
DROP TABLE "Match";
ALTER TABLE "new_Match" RENAME TO "Match";
CREATE INDEX "Match_ladderId_completedAt_idx" ON "Match"("ladderId", "completedAt");
CREATE INDEX "Match_status_completedAt_idx" ON "Match"("status", "completedAt");
CREATE INDEX "Match_homeEntryId_status_idx" ON "Match"("homeEntryId", "status");
CREATE INDEX "Match_awayEntryId_status_idx" ON "Match"("awayEntryId", "status");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE UNIQUE INDEX "Challenge_matchId_key" ON "Challenge"("matchId");

-- CreateIndex
CREATE INDEX "Challenge_ladderId_status_scheduledAt_idx" ON "Challenge"("ladderId", "status", "scheduledAt");

-- CreateIndex
CREATE INDEX "Challenge_challengerEntryId_status_idx" ON "Challenge"("challengerEntryId", "status");

-- CreateIndex
CREATE INDEX "Challenge_opponentEntryId_status_idx" ON "Challenge"("opponentEntryId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "MatchReport_matchId_entryId_key" ON "MatchReport"("matchId", "entryId");

-- CreateIndex
CREATE UNIQUE INDEX "Dispute_matchId_key" ON "Dispute"("matchId");

-- CreateIndex
CREATE INDEX "Dispute_status_createdAt_idx" ON "Dispute"("status", "createdAt");

-- CreateIndex
CREATE INDEX "DisputeMessage_disputeId_createdAt_idx" ON "DisputeMessage"("disputeId", "createdAt");

-- CreateIndex
CREATE INDEX "TeamSearch_ladderId_createdAt_idx" ON "TeamSearch"("ladderId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "TeamSearch_ladderId_userId_key" ON "TeamSearch"("ladderId", "userId");
