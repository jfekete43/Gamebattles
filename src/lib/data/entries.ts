/** Prisma `select` and display helpers shared by queries that show ladder entries. */
import { playerPath, teamPath } from "@/lib/teams/paths";
import { mediaUrl } from "@/lib/uploads/urls";

export const entryIdentitySelect = {
  user: { select: { username: true, avatarId: true } },
  clan: {
    select: {
      name: true,
      tag: true,
      primaryColor: true,
      secondaryColor: true,
      logoId: true,
      series: { select: { slug: true } },
    },
  },
} as const;

export interface EntryIdentity {
  user: { username: string; avatarId: string | null } | null;
  clan: {
    name: string;
    tag: string;
    primaryColor: string;
    secondaryColor: string;
    logoId: string | null;
    series: { slug: string };
  } | null;
}

/** How a team shows up next to its name: colors and logo for its crest. */
export interface CrestInfo {
  tag: string;
  primaryColor: string;
  secondaryColor: string;
  logoUrl: string | null;
}

export interface EntryName {
  name: string;
  /** Team tag, for team entries. */
  tag: string | null;
  /** The team's or player's page. */
  href: string | null;
  crest: CrestInfo | null;
  avatarUrl: string | null;
}

export function entryName(entry: EntryIdentity): EntryName {
  if (entry.clan) {
    return {
      name: entry.clan.name,
      tag: entry.clan.tag,
      href: teamPath(entry.clan),
      crest: {
        tag: entry.clan.tag,
        primaryColor: entry.clan.primaryColor,
        secondaryColor: entry.clan.secondaryColor,
        logoUrl: entry.clan.logoId ? mediaUrl(entry.clan.logoId) : null,
      },
      avatarUrl: null,
    };
  }
  const username = entry.user?.username ?? "Unknown";
  return {
    name: username,
    tag: null,
    href: entry.user ? playerPath(username) : null,
    crest: null,
    avatarUrl: entry.user?.avatarId ? mediaUrl(entry.user.avatarId) : null,
  };
}
