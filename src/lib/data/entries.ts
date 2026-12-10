/** Prisma `select` and display helpers shared by queries that show ladder entries. */

export const entryIdentitySelect = {
  user: { select: { username: true } },
  clan: { select: { name: true, tag: true } },
} as const;

export interface EntryIdentity {
  user: { username: string } | null;
  clan: { name: string; tag: string } | null;
}

export interface EntryName {
  name: string;
  /** Clan tag, for team entries. */
  tag: string | null;
}

export function entryName(entry: EntryIdentity): EntryName {
  if (entry.clan) return { name: entry.clan.name, tag: entry.clan.tag };
  return { name: entry.user?.username ?? "Unknown", tag: null };
}
