import "server-only";
import { notFound } from "next/navigation";
import { getCurrentUser, type CurrentUser } from "./session";

/**
 * The signed-in admin. Anyone else gets a 404, so the admin area doesn't
 * advertise itself. Call it in every admin page, not just the layout:
 * layouts don't re-run on client-side navigation.
 */
export async function requireStaff(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (user?.role !== "ADMIN") notFound();
  return user;
}
