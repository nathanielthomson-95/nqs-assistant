/**
 * Content sync service.
 *
 * Pulls the server's chunk manifest, diffs it against the local SQLite
 * mirror, downloads what has changed in batches, and records the
 * server's `latest_at` as the new local watermark.
 *
 * The algorithm is deliberately dumb and restart-safe:
 *   1. GET /content/version. If `latest_at` <= local watermark, stop.
 *   2. GET /content/manifest. Compute toFetch / toDelete.
 *   3. If nothing changed, update the watermark and stop.
 *   4. POST /content/chunks in batches of CHUNK_BATCH for the ids to fetch,
 *      upserting as each batch arrives.
 *   5. Delete the toDelete ids locally.
 *   6. Record `latest_at` as the new watermark and the summary as
 *      last_result.
 *
 * Progress is reported via the optional `onProgress` callback so the
 * Settings page can show a tiny progress line while a large first-time
 * bootstrap is running.
 */
import { api, ApiError } from "./api";
import { localDb, SYNC_STATE_KEYS } from "./db";
import type { ChunkData, SyncProgress, SyncResult } from "./types";

/** Server /content/chunks caps at 500; we leave headroom so a future
 *  server change can shrink the cap without breaking older clients. */
const CHUNK_BATCH = 200;

export type ProgressCallback = (progress: SyncProgress) => void;

export class SyncError extends Error {
  cause?: unknown;
  constructor(message: string, cause?: unknown) {
    super(message);
    this.cause = cause;
  }
}

/** Run one sync pass. Safe to call repeatedly; no-ops when up to date.
 *  Returns a summary even when nothing changed, so the UI can always
 *  show "Last checked: ..." afterwards. */
export async function syncContent(onProgress?: ProgressCallback): Promise<SyncResult> {
  const report = (p: SyncProgress) => onProgress?.(p);
  await localDb.init();

  report({ phase: "checking" });
  let version;
  try {
    version = await api.contentVersion();
  } catch (err) {
    const msg = describe(err);
    report({ phase: "error", message: msg });
    throw new SyncError(`Could not check server version: ${msg}`, err);
  }

  const localWatermark = await localDb.getState(SYNC_STATE_KEYS.lastSyncedAt);
  const totalLocalBefore = await localDb.countChunks();
  const upToDate =
    localWatermark !== null &&
    totalLocalBefore > 0 &&
    new Date(version.latest_at).getTime() <= new Date(localWatermark).getTime();

  if (upToDate) {
    const result: SyncResult = {
      changed: false,
      added: 0,
      updated: 0,
      removed: 0,
      totalLocal: totalLocalBefore,
      latestAt: version.latest_at,
    };
    await recordResult(result);
    report({ phase: "done" });
    return result;
  }

  report({ phase: "manifest" });
  let manifest;
  try {
    manifest = await api.contentManifest();
  } catch (err) {
    const msg = describe(err);
    report({ phase: "error", message: msg });
    throw new SyncError(`Could not fetch manifest: ${msg}`, err);
  }

  const localHashes = await localDb.getLocalHashes();
  const { toFetch, toDelete } = localDb.diffManifest(manifest.chunks, localHashes);

  // Count how many of the toFetch ids are brand new vs updates so we
  // can report added/updated separately at the end.
  let addedCount = 0;
  for (const id of toFetch) if (!localHashes.has(id)) addedCount += 1;
  const updatedCount = toFetch.length - addedCount;

  if (toFetch.length === 0 && toDelete.length === 0) {
    const result: SyncResult = {
      changed: false,
      added: 0,
      updated: 0,
      removed: 0,
      totalLocal: totalLocalBefore,
      latestAt: manifest.latest_at,
    };
    await localDb.setState(SYNC_STATE_KEYS.lastSyncedAt, manifest.latest_at);
    await recordResult(result);
    report({ phase: "done" });
    return result;
  }

  const downloaded: ChunkData[] = [];
  for (let i = 0; i < toFetch.length; i += CHUNK_BATCH) {
    const slice = toFetch.slice(i, i + CHUNK_BATCH);
    report({
      phase: "downloading",
      fraction: toFetch.length === 0 ? 1 : i / toFetch.length,
      message: `Downloading ${i + slice.length} of ${toFetch.length}`,
    });
    try {
      const response = await api.contentChunks({ ids: slice });
      downloaded.push(...response.chunks);
      // Upsert as we go so a partial run still leaves data behind
      // instead of losing progress on a mid-way failure.
      report({ phase: "writing" });
      await localDb.upsertChunks(response.chunks);
    } catch (err) {
      const msg = describe(err);
      report({ phase: "error", message: msg });
      throw new SyncError(`Failed fetching chunks batch: ${msg}`, err);
    }
  }

  if (toDelete.length > 0) {
    report({ phase: "writing" });
    await localDb.deleteChunks(toDelete);
  }

  // Watermark goes last: if anything above failed, the watermark stays
  // as it was and the next sync will retry what wasn't finished.
  await localDb.setState(SYNC_STATE_KEYS.lastSyncedAt, manifest.latest_at);
  const totalLocalAfter = await localDb.countChunks();
  const result: SyncResult = {
    changed: true,
    added: addedCount,
    updated: updatedCount,
    removed: toDelete.length,
    totalLocal: totalLocalAfter,
    latestAt: manifest.latest_at,
  };
  await recordResult(result);
  report({ phase: "done" });
  // `downloaded` is held open until here so GC doesn't drop the array
  // mid-loop on constrained hosts; discard it now.
  void downloaded;
  return result;
}

async function recordResult(result: SyncResult): Promise<void> {
  await localDb.setState(SYNC_STATE_KEYS.lastRunAt, new Date().toISOString());
  await localDb.setState(SYNC_STATE_KEYS.lastResult, JSON.stringify(result));
}

/** Last sync summary from storage, or null if never synced. */
export async function getLastResult(): Promise<SyncResult | null> {
  const raw = await localDb.getState(SYNC_STATE_KEYS.lastResult);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as SyncResult;
  } catch {
    return null;
  }
}

export async function getLastRunAt(): Promise<Date | null> {
  const raw = await localDb.getState(SYNC_STATE_KEYS.lastRunAt);
  return raw ? new Date(raw) : null;
}

function describe(err: unknown): string {
  if (err instanceof ApiError) return err.detail ?? err.message;
  if (err instanceof Error) return err.message;
  return String(err);
}
