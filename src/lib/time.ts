import "server-only";
import { io } from "next/cache";

/**
 * The current time, for server components. Next.js needs to know a clock read
 * belongs to the request rather than a prerender, so call this instead of
 * `new Date()` in render.
 */
export async function requestTime(): Promise<Date> {
  await io();
  return new Date();
}
