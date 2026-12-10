import { logout } from "@/lib/auth/actions";
import { getCurrentUser } from "@/lib/auth/session";
import { ButtonLink, buttonClass } from "./ui";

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

  return (
    <>
      <span className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm font-medium text-ink-100">
        <span
          aria-hidden
          className="flex size-7 items-center justify-center rounded-full bg-gradient-to-br from-brand-400 to-brand-700 font-display text-sm font-bold text-ink-950"
        >
          {user.username.charAt(0).toUpperCase()}
        </span>
        <span className="hidden sm:inline">{user.username}</span>
      </span>
      <form action={logout}>
        <button type="submit" className={buttonClass("ghost", "sm")}>
          Log out
        </button>
      </form>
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
