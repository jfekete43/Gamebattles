"use client";

import { PROFILE_BIO_MAX } from "@/lib/constants";
import { updateProfile } from "@/lib/players/actions";
import { Checkbox, FormStatus, SelectField, TextArea, TextField } from "./forms";
import { ImagePicker } from "./image-picker";
import { buttonClass } from "./ui";
import { useKeptForm } from "./use-kept-form";

/** The signed-in player's own profile: picture, country, bio and the trophy shown as their title. */
export function ProfileForm({
  profile,
  trophies,
}: {
  profile: { username: string; country: string | null; bio: string | null; avatarUrl: string | null; featuredId: string | null };
  trophies: { id: string; title: string }[];
}) {
  const { state, pending, form } = useKeptForm(updateProfile);
  return (
    <form {...form} className="space-y-5">
      <FormStatus message={state.message} success={state.success} />
      <div className="space-y-3">
        <ImagePicker
          name="avatar"
          label="Profile picture"
          max={1}
          maxSize={512}
          fit="cover"
          error={state.errors?.avatar}
          current={profile.avatarUrl ? { url: profile.avatarUrl, alt: `${profile.username}'s picture`, round: true } : null}
          hint="Cropped to a square. Trophies you win add a frame around it."
        />
        {profile.avatarUrl && <Checkbox name="removeAvatar" label="Remove my picture" />}
      </div>
      <SelectField
        label="Title"
        name="featuredAwardId"
        defaultValue={profile.featuredId ?? ""}
        error={state.errors?.featuredAwardId}
        hint={trophies.length > 0 ? "Shown under your name on your profile and team pages." : "Win a trophy in a season championship to unlock titles."}
        disabled={trophies.length === 0}
      >
        <option value="">No title</option>
        {trophies.map((t) => (
          <option key={t.id} value={t.id}>
            {t.title}
          </option>
        ))}
      </SelectField>
      <TextField
        label="Country (optional)"
        name="country"
        maxLength={40}
        defaultValue={profile.country ?? ""}
        error={state.errors?.country}
        placeholder="Canada"
      />
      <TextArea
        label="About you (optional)"
        name="bio"
        maxLength={PROFILE_BIO_MAX}
        defaultValue={profile.bio ?? ""}
        error={state.errors?.bio}
        placeholder="Main game, role, when you play…"
      />
      <button type="submit" disabled={pending} className={buttonClass("primary", "md")}>
        {pending ? "Saving…" : "Save profile"}
      </button>
    </form>
  );
}
