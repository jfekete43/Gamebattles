/** Team pages live under their series, since tags are only unique within one: /teams/call-of-duty/VOID. */
export function teamPath(team: { tag: string; series: { slug: string } }): string {
  return `/teams/${team.series.slug}/${team.tag}`;
}

export function teamManagePath(team: { tag: string; series: { slug: string } }): string {
  return `${teamPath(team)}/manage`;
}

export function playerPath(username: string): string {
  return `/players/${encodeURIComponent(username)}`;
}
