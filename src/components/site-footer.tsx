import Link from "next/link";
import { site } from "@/lib/site";
import { LogoMark } from "./logo";
import { Container } from "./ui";

const COLUMNS = [
  {
    title: "Compete",
    links: [
      { href: "/games", label: "Games & ladders" },
      { href: "/tournaments", label: "Tournaments" },
    ],
  },
  {
    title: "Community",
    links: [
      { href: "/news", label: "News" },
      { href: "/news/how-ladder-ratings-work", label: "How ratings work" },
    ],
  },
  {
    title: "Account",
    links: [
      { href: "/signup", label: "Sign up" },
      { href: "/login", label: "Log in" },
    ],
  },
];

export function SiteFooter() {
  return (
    <footer className="mt-24 border-t border-ink-800 bg-ink-900/60">
      <Container className="grid gap-10 py-12 md:grid-cols-[1.5fr_repeat(3,1fr)]">
        <div className="max-w-sm">
          <div className="flex items-center gap-2.5">
            <LogoMark className="size-7" />
            <span className="font-display text-lg font-bold uppercase tracking-wide text-white">{site.name}</span>
          </div>
          <p className="mt-3 text-sm leading-6 text-ink-400">{site.description}</p>
        </div>
        {COLUMNS.map((column) => (
          <div key={column.title}>
            <h2 className="text-xs font-semibold uppercase tracking-[0.16em] text-ink-400">{column.title}</h2>
            <ul className="mt-3 space-y-2">
              {column.links.map((link) => (
                <li key={link.href}>
                  <Link href={link.href} className="text-sm text-ink-200 transition-colors hover:text-white">
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </Container>
      <div className="border-t border-ink-800">
        <Container className="flex flex-col gap-2 py-5 text-xs text-ink-500 sm:flex-row sm:justify-between">
          <p>{site.name} is a working title. Game names belong to their publishers.</p>
          <p>Free to play. Always.</p>
        </Container>
      </div>
    </footer>
  );
}
