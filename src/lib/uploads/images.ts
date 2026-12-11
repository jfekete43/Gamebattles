import { randomUUID } from "node:crypto";
import sharp from "sharp";
import type { Prisma } from "@/generated/prisma/client";
import { MAX_UPLOAD_BYTES, type UploadPurpose } from "@/lib/constants";
import { deleteObject, putObject } from "./storage";

// No "server-only" here: the seed script stores demo images too.

/**
 * Every uploaded image is decoded and re-encoded as WebP before it's stored.
 * That shrinks it, turns phone photos the right way up, and drops metadata
 * such as the GPS position a phone camera writes into a photo.
 */

const ACCEPTED_FORMATS = new Set(["jpeg", "png", "webp", "gif", "avif", "tiff"]);

const SHAPES: Record<UploadPurpose, { size: number; fit: "inside" | "cover"; quality: number }> = {
  // Screenshots need to stay readable.
  PROOF: { size: 2048, fit: "inside", quality: 82 },
  TEAM_LOGO: { size: 512, fit: "inside", quality: 90 },
  AVATAR: { size: 512, fit: "cover", quality: 88 },
};

export interface PreparedImage {
  purpose: UploadPurpose;
  data: Buffer;
  width: number;
  height: number;
}

export type PrepareResult = { ok: true; image: PreparedImage } | { ok: false; error: string };

/** Files from a form, ignoring empty file inputs. */
export function filesFrom(formData: FormData, name: string): File[] {
  return formData.getAll(name).filter((value): value is File => value instanceof File && value.size > 0);
}

/** Checks and converts one uploaded image. Nothing is stored yet. */
export async function prepareImage(input: Blob | Buffer, purpose: UploadPurpose): Promise<PrepareResult> {
  const size = input instanceof Blob ? input.size : input.byteLength;
  if (size === 0) return { ok: false, error: "That file is empty." };
  if (size > MAX_UPLOAD_BYTES) {
    return { ok: false, error: `Images can be up to ${Math.round(MAX_UPLOAD_BYTES / 1024 / 1024)} MB.` };
  }
  const bytes = input instanceof Blob ? Buffer.from(await input.arrayBuffer()) : input;

  try {
    const source = sharp(bytes, { limitInputPixels: 50_000_000 });
    const meta = await source.metadata();
    if (!meta.format || !ACCEPTED_FORMATS.has(meta.format)) {
      return { ok: false, error: "Use a PNG, JPG, WebP or GIF image." };
    }
    const shape = SHAPES[purpose];
    const { data, info } = await source
      .rotate()
      .resize({ width: shape.size, height: shape.size, fit: shape.fit, withoutEnlargement: shape.fit === "inside" })
      .webp({ quality: shape.quality })
      .toBuffer({ resolveWithObject: true });
    return { ok: true, image: { purpose, data, width: info.width, height: info.height } };
  } catch {
    return { ok: false, error: "That file isn't an image we can read. Use a PNG, JPG, WebP or GIF." };
  }
}

/** Prepares several images, stopping at the first that fails. */
export async function prepareImages(files: Blob[], purpose: UploadPurpose): Promise<{ ok: true; images: PreparedImage[] } | { ok: false; error: string }> {
  const images: PreparedImage[] = [];
  for (const file of files) {
    const result = await prepareImage(file, purpose);
    if (!result.ok) return result;
    images.push(result.image);
  }
  return { ok: true, images };
}

/** An image written to storage but not yet recorded in the database. */
export interface StagedImage extends PreparedImage {
  key: string;
}

/** Writes prepared images to storage. Record them with `recordUpload`, or `discardStaged` them. */
export async function stageImages(images: PreparedImage[]): Promise<StagedImage[]> {
  const staged: StagedImage[] = [];
  const month = new Date().toISOString().slice(0, 7);
  for (const image of images) {
    const key = `${image.purpose.toLowerCase()}/${month}/${randomUUID()}.webp`;
    await putObject(key, image.data);
    staged.push({ ...image, key });
  }
  return staged;
}

export async function discardStaged(staged: StagedImage[]): Promise<void> {
  await Promise.all(staged.map((image) => deleteObject(image.key)));
}

/** Records a staged image. Returns the new upload's id. */
export async function recordUpload(
  client: Prisma.TransactionClient,
  image: StagedImage,
  uploadedById: string | null,
): Promise<string> {
  const upload = await client.upload.create({
    data: {
      key: image.key,
      contentType: "image/webp",
      size: image.data.byteLength,
      width: image.width,
      height: image.height,
      purpose: image.purpose,
      uploadedById,
    },
    select: { id: true },
  });
  return upload.id;
}

/**
 * Deletes an upload's row, e.g. a replaced team logo, and returns its storage
 * key. Delete the file with `deleteObject` once the transaction has committed.
 */
export async function deleteUploadRow(client: Prisma.TransactionClient, uploadId: string): Promise<string | null> {
  const upload = await client.upload.findUnique({ where: { id: uploadId }, select: { key: true } });
  if (!upload) return null;
  await client.upload.delete({ where: { id: uploadId } });
  return upload.key;
}
