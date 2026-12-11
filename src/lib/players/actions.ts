"use server";

import { refresh, updateTag } from "next/cache";
import { getCurrentUser } from "@/lib/auth/session";
import { PROFILE_BIO_MAX, UPLOAD_PURPOSE } from "@/lib/constants";
import { tags } from "@/lib/data/tags";
import { db } from "@/lib/db";
import { formFlag, formText, type FormState } from "@/lib/forms";
import { deleteUploadRow, discardStaged, filesFrom, prepareImage, recordUpload, stageImages } from "@/lib/uploads/images";
import { deleteObject } from "@/lib/uploads/storage";

const COUNTRY_MAX = 40;

type ProfileField = "bio" | "country" | "avatar" | "featuredAwardId";

/** Updates the signed-in player's profile: bio, country, avatar and featured trophy. */
export async function updateProfile(_prev: FormState<ProfileField>, formData: FormData): Promise<FormState<ProfileField>> {
  const user = await getCurrentUser();
  if (!user) return { message: "Your session has ended. Log in again." };

  const values = {
    bio: formText(formData, "bio").trim(),
    country: formText(formData, "country").trim().replace(/\s+/g, " "),
    featuredAwardId: formText(formData, "featuredAwardId"),
  };
  if (values.bio.length > PROFILE_BIO_MAX) return { errors: { bio: `Keep it to ${PROFILE_BIO_MAX} characters.` }, values };
  if (values.country.length > COUNTRY_MAX) return { errors: { country: `Keep it to ${COUNTRY_MAX} characters.` }, values };

  if (values.featuredAwardId) {
    const award = await db.award.findUnique({ where: { id: values.featuredAwardId }, select: { userId: true, scope: true } });
    if (!award || award.userId !== user.id || award.scope !== "PLAYER") {
      return { errors: { featuredAwardId: "Pick one of your own trophies." }, values };
    }
  }

  const [avatarFile] = filesFrom(formData, "avatar");
  const removeAvatar = formFlag(formData, "removeAvatar");
  let staged: Awaited<ReturnType<typeof stageImages>> = [];
  if (avatarFile) {
    const prepared = await prepareImage(avatarFile, UPLOAD_PURPOSE.AVATAR);
    if (!prepared.ok) return { errors: { avatar: prepared.error }, values };
    staged = await stageImages([prepared.image]);
  }

  let oldKey: string | null = null;
  try {
    await db.$transaction(async (tx) => {
      const current = await tx.user.findUniqueOrThrow({ where: { id: user.id }, select: { avatarId: true } });
      let avatarId = current.avatarId;
      if ((staged.length > 0 || removeAvatar) && current.avatarId) {
        await tx.user.update({ where: { id: user.id }, data: { avatarId: null } });
        oldKey = await deleteUploadRow(tx, current.avatarId);
        avatarId = null;
      }
      if (staged.length > 0) avatarId = await recordUpload(tx, staged[0], user.id);
      await tx.user.update({
        where: { id: user.id },
        data: {
          bio: values.bio || null,
          country: values.country || null,
          featuredAwardId: values.featuredAwardId || null,
          avatarId,
        },
      });
    });
  } catch (error) {
    await discardStaged(staged);
    throw error;
  }
  if (oldKey) await deleteObject(oldKey);

  // Avatars show on standings and results.
  updateTag(tags.results);
  updateTag(tags.stats);
  refresh();
  return { success: "Profile saved." };
}
