import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { db } from "@/lib/db";
import { tags } from "./tags";

export interface NewsSummary {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  category: string;
  publishedAt: Date;
}

export interface NewsArticle extends NewsSummary {
  body: string;
  author: string | null;
}

const summarySelect = {
  id: true,
  slug: true,
  title: true,
  excerpt: true,
  category: true,
  publishedAt: true,
} as const;

/** Posts for the home page slider. */
export async function getFeaturedNews(limit: number): Promise<NewsSummary[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(tags.news);

  return db.newsPost.findMany({
    where: { featured: true },
    orderBy: { publishedAt: "desc" },
    take: limit,
    select: summarySelect,
  });
}

export async function getNews(): Promise<NewsSummary[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(tags.news);

  return db.newsPost.findMany({ orderBy: { publishedAt: "desc" }, select: summarySelect });
}

export async function getNewsArticle(slug: string): Promise<NewsArticle | null> {
  "use cache";
  cacheLife("hours");
  cacheTag(tags.news);

  const post = await db.newsPost.findUnique({
    where: { slug },
    select: { ...summarySelect, body: true, author: { select: { username: true } } },
  });
  if (!post) return null;
  const { author, ...rest } = post;
  return { ...rest, author: author?.username ?? null };
}
