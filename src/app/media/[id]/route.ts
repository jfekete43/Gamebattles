import { getCurrentUser } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { findMyEntry } from "@/lib/ladder/membership";
import { getObject } from "@/lib/uploads/storage";
import { PUBLIC_PURPOSES } from "@/lib/uploads/urls";

const NOT_FOUND = () => new Response("Not found", { status: 404, headers: { "Content-Type": "text/plain" } });

/** Proof is visible to the two sides of its match and to staff. */
async function canSeeProof(match: { ladderId: string; homeEntryId: string; awayEntryId: string }): Promise<boolean> {
  const user = await getCurrentUser();
  if (!user) return false;
  if (user.role === "ADMIN") return true;
  const entry = await findMyEntry(match.ladderId, user.id);
  return entry !== null && (entry.id === match.homeEntryId || entry.id === match.awayEntryId);
}

/** Serves an uploaded image. Team logos and avatars are public; proof is checked per viewer. */
export async function GET(_request: Request, ctx: RouteContext<"/media/[id]">) {
  const { id } = await ctx.params;
  const upload = await db.upload.findUnique({
    where: { id },
    select: {
      key: true,
      contentType: true,
      purpose: true,
      proof: { select: { match: { select: { ladderId: true, homeEntryId: true, awayEntryId: true } } } },
    },
  });
  if (!upload) return NOT_FOUND();

  const isPublic = PUBLIC_PURPOSES.includes(upload.purpose);
  if (!isPublic) {
    // Unattached proof (mid-upload) is never served. Answer 404 either way, so ids can't be probed.
    if (!upload.proof || !(await canSeeProof(upload.proof.match))) return NOT_FOUND();
  }

  const data = await getObject(upload.key);
  if (!data) return NOT_FOUND();

  return new Response(new Uint8Array(data), {
    headers: {
      "Content-Type": upload.contentType,
      "Content-Length": String(data.byteLength),
      // Each upload's bytes never change, so public images can be cached for good.
      "Cache-Control": isPublic ? "public, max-age=31536000, immutable" : "private, max-age=3600",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'",
    },
  });
}
