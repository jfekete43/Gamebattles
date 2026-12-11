import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";

// No "server-only" here: the seed script stores demo images too.

/**
 * Where uploaded images are kept: a folder on this server (storage/uploads,
 * or UPLOAD_DIR). That's fine for one server. To run several, replace these
 * three functions with calls to an object store such as S3 or R2; nothing
 * else needs to change.
 */
// The ignore comment keeps the build from tracing this runtime folder (and with it, the whole project) into the server bundle.
const ROOT = path.resolve(/*turbopackIgnore: true*/ process.env.UPLOAD_DIR ?? path.join(process.cwd(), "storage", "uploads"));

function pathFor(key: string): string {
  const target = path.resolve(ROOT, key);
  if (!target.startsWith(ROOT + path.sep)) throw new Error(`Bad storage key: ${key}`);
  return target;
}

export async function putObject(key: string, data: Uint8Array): Promise<void> {
  const target = pathFor(key);
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, data);
}

/** The stored bytes, or null if the file is gone. */
export async function getObject(key: string): Promise<Buffer | null> {
  try {
    return await readFile(pathFor(key));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
}

export async function deleteObject(key: string): Promise<void> {
  await unlink(pathFor(key)).catch(() => undefined);
}
