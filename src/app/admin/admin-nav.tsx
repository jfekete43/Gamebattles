"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";

const ITEMS = [
  { href: "/admin", label: "Disputes & matches" },
  { href: "/admin/ladders", label: "Ladders & seasons" },
  { href: "/admin/games", label: "Games & series" },
  { href: "/admin/users", label: "Staff" },
];

function Tabs({ pathname }: { pathname: string | null }) {
  return (
    <nav aria-label="Admin sections" className="-mb-px mt-6 flex gap-1 overflow-x-auto">
      {ITEMS.map(({ href, label }) => {
        const active = pathname === href;
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={`border-b-2 px-4 py-3 text-sm font-semibold whitespace-nowrap transition-colors ${
              active ? "border-brand-500 text-white" : "border-transparent text-ink-400 hover:text-white"
            }`}
          >
            {label}
          </Link>
        );
      })}
    </nav>
  );
}

function ActiveTabs() {
  return <Tabs pathname={usePathname()} />;
}

export function AdminNav() {
  return (
    <Suspense fallback={<Tabs pathname={null} />}>
      <ActiveTabs />
    </Suspense>
  );
}
