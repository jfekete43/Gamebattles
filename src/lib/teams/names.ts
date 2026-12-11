/**
 * Names for clans the team finder creates. The new team can rename itself
 * afterwards; these only need to be free and inoffensive.
 */

const ADJECTIVES = [
  "Crimson", "Silent", "Rapid", "Iron", "Neon", "Shadow", "Frozen", "Golden", "Rogue", "Phantom",
  "Savage", "Atomic", "Lunar", "Solar", "Electric", "Hidden", "Wild", "Midnight", "Static", "Royal",
  "Turbo", "Cobalt", "Scarlet", "Arctic", "Feral", "Stealth", "Blazing", "Hollow", "Rising", "Steel",
];

const NOUNS = [
  "Wolves", "Ravens", "Vipers", "Titans", "Hornets", "Comets", "Reapers", "Knights", "Falcons", "Cobras",
  "Spartans", "Phoenix", "Sentinels", "Raiders", "Hunters", "Jackals", "Mavericks", "Outlaws", "Rangers", "Specters",
  "Panthers", "Storm", "Legion", "Pilots", "Nomads", "Bandits", "Wardens", "Drifters", "Strikers", "Tempest",
];

export interface ClanNameCandidate {
  name: string;
  tag: string;
}

/**
 * `count` name ideas, best first: plain two-word names, then numbered ones,
 * which are almost never taken. `random` returns numbers in [0, 1), like
 * Math.random. Tags are the two initials plus two digits, e.g. "CW07".
 */
export function clanNameCandidates(random: () => number = Math.random, count = 24): ClanNameCandidate[] {
  const pick = (list: string[]) => list[Math.floor(random() * list.length)];
  const candidates: ClanNameCandidate[] = [];

  for (let i = 0; i < count; i++) {
    const adjective = pick(ADJECTIVES);
    const noun = pick(NOUNS);
    const digits = String(Math.floor(random() * 100)).padStart(2, "0");
    candidates.push({
      name: i < count / 2 ? `${adjective} ${noun}` : `${adjective} ${noun} ${digits}`,
      tag: `${adjective[0]}${noun[0]}${digits}`,
    });
  }
  return candidates;
}
