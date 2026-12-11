import { UPLOAD_PURPOSE } from "@/lib/constants";

/** Team logos and avatars are public; match proof is only for the two sides and staff. */
export const PUBLIC_PURPOSES: string[] = [UPLOAD_PURPOSE.TEAM_LOGO, UPLOAD_PURPOSE.AVATAR];

/** The URL an upload is served from (src/app/media/[id]/route.ts). */
export function mediaUrl(uploadId: string): string {
  return `/media/${uploadId}`;
}
