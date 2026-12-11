import Link from "next/link";
import { getCurrentUser } from "@/lib/auth/session";
import { countActionItems } from "@/lib/data/dashboard";
import { requestTime } from "@/lib/time";
import { CountBubble } from "./badges";
import { ButtonLink } from "./ui";
import { UserMenu } from "./user-menu";

export async function UserNav() {
  const user = await getCurrentUser();

  if (!user) {
    return (
      <>
        <ButtonLink href="/login" variant="ghost" size="sm">
          Log in
        </ButtonLink>
        <ButtonLink href="/signup" size="sm">
          Sign up
        </ButtonLink>
      </>
    );
  }

  const count = await countActionItems(user.id, await requestTime());
  return (
    <>
      {user.role === "ADMIN" && (
        <Link href="/admin" className="hidden rounded-md px-3 py-2 text-sm font-medium text-ink-300 hover:text-white md:block">
          Admin
        </Link>
      )}
      <Link
        href="/dashboard"
        className="hidden items-center gap-1.5 rounded-md px-3 py-2 text-sm font-medium text-ink-200 hover:text-white sm:flex"
      >
        Dashboard
        <CountBubble count={count} label={`${count} waiting on you`} />
      </Link>
      <UserMenu username={user.username} isAdmin={user.role === "ADMIN"} count={count} />
    </>
  );
}

/** Same footprint as the signed-out buttons, so the header doesn't jump. */
export function UserNavFallback() {
  return (
    <div aria-hidden className="flex items-center gap-2">
      <span className="h-9 w-16 rounded-lg bg-ink-800/60" />
      <span className="h-9 w-20 rounded-lg bg-ink-800" />
    </div>
  );
}
