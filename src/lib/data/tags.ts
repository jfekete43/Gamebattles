/** Cache tags for `use cache` data. Mutations call updateTag() with these. */
export const tags = {
  games: "games",
  news: "news",
  tournaments: "tournaments",
  stats: "stats",
  results: "results",
  ladder: (ladderId: string) => `ladder:${ladderId}`,
};
