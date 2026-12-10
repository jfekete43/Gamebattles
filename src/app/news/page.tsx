import type { Metadata } from "next";
import Link from "next/link";
import { Container, SectionHeading } from "@/components/ui";
import { getNews } from "@/lib/data/news";
import { formatDate, NEWS_CATEGORY_LABELS } from "@/lib/format";

export const metadata: Metadata = { title: "News" };

export default async function NewsPage() {
  const posts = await getNews();
  return (
    <Container className="max-w-4xl py-12">
      <SectionHeading eyebrow="Latest" title="News" />
      <ul className="divide-y divide-ink-800 rounded-2xl border border-ink-700 bg-ink-900">
        {posts.map((post) => (
          <li key={post.id}>
            <Link href={`/news/${post.slug}`} className="group block px-6 py-5 transition-colors hover:bg-ink-850">
              <p className="text-xs font-semibold tracking-[0.14em] text-brand-400 uppercase">
                {NEWS_CATEGORY_LABELS[post.category] ?? post.category}
                <span className="ml-3 font-normal tracking-normal text-ink-500 normal-case">
                  {formatDate(post.publishedAt)}
                </span>
              </p>
              <h2 className="mt-1.5 font-display text-xl font-semibold text-white group-hover:text-brand-300">
                {post.title}
              </h2>
              <p className="mt-1 text-sm leading-6 text-ink-400">{post.excerpt}</p>
            </Link>
          </li>
        ))}
      </ul>
    </Container>
  );
}
