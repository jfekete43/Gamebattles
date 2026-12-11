import type { Metadata } from "next";
import { Suspense } from "react";
import { ActionButton } from "@/components/action-button";
import { ListSkeleton } from "@/components/skeletons";
import { buttonClass, Container, EmptyState, Panel } from "@/components/ui";
import { setUserRole } from "@/lib/admin/actions";
import { requireStaff } from "@/lib/auth/staff";
import { getUsersForAdmin } from "@/lib/data/admin";
import { formatDate } from "@/lib/format";

export const metadata: Metadata = { title: "Staff" };

export default function AdminUsersPage({ searchParams }: PageProps<"/admin/users">) {
  return (
    <Container className="py-10">
      <Suspense fallback={<ListSkeleton rows={5} />}>
        <Users searchParams={searchParams} />
      </Suspense>
    </Container>
  );
}

async function Users({ searchParams }: Pick<PageProps<"/admin/users">, "searchParams">) {
  const me = await requireStaff();
  const { q } = await searchParams;
  const query = typeof q === "string" ? q : "";
  const users = await getUsersForAdmin(query);

  return (
    <Panel title={query ? `Players matching "${query}"` : "Staff"}>
      <form className="flex gap-2 border-b border-ink-800 px-5 py-4" role="search">
        <label htmlFor="user-search" className="sr-only">
          Search players
        </label>
        <input
          id="user-search"
          name="q"
          defaultValue={query}
          placeholder="Search players by username"
          className="h-9 min-w-0 flex-1 rounded-lg border border-ink-600 bg-ink-950 px-3 text-sm text-white placeholder:text-ink-500"
        />
        <button type="submit" className={buttonClass("secondary", "sm")}>
          Search
        </button>
      </form>
      {users.length > 0 ? (
        <ul className="divide-y divide-ink-800">
          {users.map((user) => (
            <li key={user.id} className="flex items-center gap-3 px-5 py-3">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-white">
                  {user.username}
                  {user.role === "ADMIN" && <span className="ml-2 rounded bg-brand-500/15 px-1.5 py-0.5 text-[11px] text-brand-300">Staff</span>}
                </p>
                <p className="text-xs text-ink-500">Joined {formatDate(user.createdAt)}</p>
              </div>
              {user.id !== me.id && (
                <ActionButton
                  action={setUserRole}
                  fields={{ userId: user.id, role: user.role === "ADMIN" ? "USER" : "ADMIN" }}
                  variant={user.role === "ADMIN" ? "danger" : "secondary"}
                  size="xs"
                  confirm={user.role === "ADMIN" ? `Remove staff access from ${user.username}?` : `Give ${user.username} staff access?`}
                >
                  {user.role === "ADMIN" ? "Remove staff" : "Make staff"}
                </ActionButton>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState>No players found.</EmptyState>
      )}
    </Panel>
  );
}
