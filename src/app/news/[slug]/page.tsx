import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Container } from "@/components/ui";
import { getNewsArticle } from "@/lib/data/news";
import { formatDate, NEWS_CATEGORY_LABELS } from "@/lib/format";

type Props = PageProps<"/news/[slug]">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const article = await getNewsArticle((await params).slug);
  return article ? { title: article.title, description: article.excerpt } : {};
}

export default function NewsArticlePage({ params }: Props) {
  return (
    <Container className="max-w-3xl py-12">
      <Link href="/news" className="text-sm text-ink-400 hover:text-white">
        ← All news
      </Link>
      <Suspense fallback={<div aria-hidden className="mt-8 h-64 animate-pulse rounded-2xl bg-ink-900" />}>
        <Article params={params} />
      </Suspense>
    </Container>
  );
}

async function Article({ params }: Pick<Props, "params">) {
  const article = await getNewsArticle((await params).slug);
  if (!article) notFound();

  return (
    <article className="mt-6">
      <p className="text-xs font-semibold tracking-[0.14em] text-brand-400 uppercase">
        {NEWS_CATEGORY_LABELS[article.category] ?? article.category}
      </p>
      <h1 className="mt-2 font-display text-3xl leading-tight font-bold text-white sm:text-4xl">{article.title}</h1>
      <p className="mt-3 text-sm text-ink-400">
        {formatDate(article.publishedAt)}
        {article.author && <> · by {article.author}</>}
      </p>
      <p className="mt-8 text-lg leading-8 text-ink-200">{article.excerpt}</p>
      <div className="mt-6 space-y-5 leading-7 text-ink-300">
        {article.body.split(/\n{2,}/).map((paragraph, i) => (
          <p key={i}>{paragraph}</p>
        ))}
      </div>
    </article>
  );
}
