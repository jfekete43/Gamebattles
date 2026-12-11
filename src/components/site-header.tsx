import { Suspense } from "react";
import { Logo } from "./logo";
import { ActiveNavList, NavList } from "./nav-links";
import { Container } from "./ui";
import { UserNav, UserNavFallback } from "./user-nav";

export const NAV_ITEMS = [
  { href: "/games", label: "Games" },
  { href: "/matchfinder", label: "Matchfinder" },
  { href: "/teams", label: "Teams" },
  { href: "/free-agents", label: "Free agents" },
  { href: "/tournaments", label: "Tournaments" },
  { href: "/news", label: "News" },
] as const;

function Nav() {
  return (
    <Suspense fallback={<NavList items={NAV_ITEMS} pathname={null} />}>
      <ActiveNavList items={NAV_ITEMS} />
    </Suspense>
  );
}

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-ink-700/80 bg-ink-950/85 backdrop-blur-md">
      <Container className="flex h-16 items-center gap-4 md:gap-8">
        <Logo />
        <nav aria-label="Main" className="hidden lg:block">
          <Nav />
        </nav>
        <div className="ml-auto flex items-center gap-1 sm:gap-2">
          {/* Reads the session cookie, so it streams in after the static header. */}
          <Suspense fallback={<UserNavFallback />}>
            <UserNav />
          </Suspense>
        </div>
      </Container>
      <nav aria-label="Main" className="border-t border-ink-800 lg:hidden">
        <Container className="overflow-x-auto">
          <Nav />
        </Container>
      </nav>
    </header>
  );
}
