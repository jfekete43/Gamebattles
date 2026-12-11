"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

type NavItem = { href: string; label: string };

/** The nav list itself. With no pathname nothing is highlighted (used as the static fallback). */
export function NavList({ items, pathname }: { items: readonly NavItem[]; pathname: string | null }) {
  return (
    <ul className="flex items-center gap-1 whitespace-nowrap">
      {items.map(({ href, label }) => {
        const active = pathname !== null && (pathname === href || pathname.startsWith(`${href}/`));
        return (
          <li key={href}>
            <Link
              href={href}
              aria-current={active ? "page" : undefined}
              className={`block rounded-md px-3 py-2 text-sm font-medium transition-colors ${
                active ? "text-white" : "text-ink-300 hover:text-white"
              }`}
            >
              {label}
              <span
                aria-hidden
                className={`mx-auto mt-0.5 block h-0.5 rounded-full bg-brand-500 transition-all ${active ? "w-full" : "w-0"}`}
              />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/** Highlights the current section. Reads the URL, so render it inside <Suspense>. */
export function ActiveNavList({ items }: { items: readonly NavItem[] }) {
  return <NavList items={items} pathname={usePathname()} />;
}
