/**
 * Local SQLite store for Precedent.
 *
 * Mirrors the server's chunk table so the app can show regulations
 * without internet. Managed by @tauri-apps/plugin-sql; the file lives
 * in the OS app-data directory (Windows: %APPDATA%\app.precedent.desktop\).
 *
 * The store has two tables:
 *   chunks      - one row per chunk, mirrors the server's shape
 *   sync_state  - tiny key/value store for last_synced_at and such
 *
 * All callers go through the exported `localDb` singleton so we only
 * open one connection per app session. `init()` is idempotent.
 */
import Database from "@tauri-apps/plugin-sql";

import type { ChunkData, ChunkRef } from "./types";

const DB_URL = "sqlite:precedent.db";

/** Max rows per INSERT to keep the parameter count under SQLite's 999 limit.
 * Each chunk row binds 8 params, so 100 rows uses 800 slots. */
const INSERT_BATCH = 100;

let dbPromise: Promise<Database> | null = null;

async function connect(): Promise<Database> {
  if (!dbPromise) {
    dbPromise = Database.load(DB_URL).then(async (db) => {
      await bootstrapSchema(db);
      return db;
    });
  }
  return dbPromise;
}

async function bootstrapSchema(db: Database): Promise<void> {
  await db.execute(`
    CREATE TABLE IF NOT EXISTS chunks (
      id INTEGER PRIMARY KEY,
      content_hash TEXT NOT NULL,
      content TEXT NOT NULL,
      source_ref TEXT NOT NULL,
      jurisdiction TEXT,
      document_id INTEGER NOT NULL,
      document_title TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
  `);
  await db.execute(`
    CREATE INDEX IF NOT EXISTS ix_chunks_jurisdiction
      ON chunks(jurisdiction);
  `);
  await db.execute(`
    CREATE INDEX IF NOT EXISTS ix_chunks_source_ref
      ON chunks(source_ref);
  `);
  await db.execute(`
    CREATE TABLE IF NOT EXISTS sync_state (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
  `);
}

export interface LocalChunkRow extends ChunkData {
  updated_at: string;
}

/** Current id -> content_hash mapping for every local chunk. Cheap; one query. */
async function getLocalHashes(): Promise<Map<number, string>> {
  const db = await connect();
  const rows = await db.select<{ id: number; content_hash: string }[]>(
    "SELECT id, content_hash FROM chunks"
  );
  const map = new Map<number, string>();
  for (const row of rows) map.set(row.id, row.content_hash);
  return map;
}

/** Insert or update a batch of chunks in one transaction. */
async function upsertChunks(chunks: ChunkData[]): Promise<void> {
  if (chunks.length === 0) return;
  const db = await connect();
  const now = new Date().toISOString();

  await db.execute("BEGIN TRANSACTION");
  try {
    for (let i = 0; i < chunks.length; i += INSERT_BATCH) {
      const slice = chunks.slice(i, i + INSERT_BATCH);
      const placeholders = slice
        .map((_, idx) => {
          const base = idx * 8;
          return `($${base + 1}, $${base + 2}, $${base + 3}, $${base + 4}, $${base + 5}, $${base + 6}, $${base + 7}, $${base + 8})`;
        })
        .join(", ");
      const params: unknown[] = [];
      for (const c of slice) {
        params.push(
          c.id,
          c.content_hash,
          c.content,
          c.source_ref,
          c.jurisdiction,
          c.document_id,
          c.document_title,
          now,
        );
      }
      await db.execute(
        `INSERT OR REPLACE INTO chunks
           (id, content_hash, content, source_ref, jurisdiction,
            document_id, document_title, updated_at)
         VALUES ${placeholders}`,
        params,
      );
    }
    await db.execute("COMMIT");
  } catch (err) {
    await db.execute("ROLLBACK");
    throw err;
  }
}

/** Remove chunks the manifest no longer lists. */
async function deleteChunks(ids: number[]): Promise<void> {
  if (ids.length === 0) return;
  const db = await connect();
  // Chunk the delete the same way as inserts, to be safe with large diffs.
  for (let i = 0; i < ids.length; i += INSERT_BATCH) {
    const slice = ids.slice(i, i + INSERT_BATCH);
    const placeholders = slice.map((_, idx) => `$${idx + 1}`).join(", ");
    await db.execute(`DELETE FROM chunks WHERE id IN (${placeholders})`, slice);
  }
}

async function countChunks(): Promise<number> {
  const db = await connect();
  const rows = await db.select<{ n: number }[]>("SELECT COUNT(*) AS n FROM chunks");
  return rows[0]?.n ?? 0;
}

async function getState(key: string): Promise<string | null> {
  const db = await connect();
  const rows = await db.select<{ value: string }[]>(
    "SELECT value FROM sync_state WHERE key = $1",
    [key],
  );
  return rows[0]?.value ?? null;
}

async function setState(key: string, value: string): Promise<void> {
  const db = await connect();
  await db.execute(
    "INSERT OR REPLACE INTO sync_state (key, value) VALUES ($1, $2)",
    [key, value],
  );
}

/** Simple LIKE-based search for offline mode. Good enough to look up a
 * regulation number or a keyword; full semantic search comes in a later
 * milestone when embeddings land locally. */
async function searchChunks(query: string, limit = 25): Promise<LocalChunkRow[]> {
  const db = await connect();
  const pattern = `%${query.replace(/[%_]/g, "\\$&")}%`;
  return db.select<LocalChunkRow[]>(
    `SELECT id, content_hash, content, source_ref, jurisdiction,
            document_id, document_title, updated_at
       FROM chunks
      WHERE content LIKE $1 ESCAPE '\\' OR source_ref LIKE $1 ESCAPE '\\'
      ORDER BY source_ref
      LIMIT $2`,
    [pattern, limit],
  );
}

/** Diff a remote manifest against the local store. Returns the ids to
 * fetch (new or content-changed) and the ids to delete (removed upstream). */
function diffManifest(
  remote: ChunkRef[],
  local: Map<number, string>,
): { toFetch: number[]; toDelete: number[] } {
  const toFetch: number[] = [];
  const remoteIds = new Set<number>();
  for (const ref of remote) {
    remoteIds.add(ref.id);
    const localHash = local.get(ref.id);
    if (localHash !== ref.content_hash) toFetch.push(ref.id);
  }
  const toDelete: number[] = [];
  for (const id of local.keys()) {
    if (!remoteIds.has(id)) toDelete.push(id);
  }
  return { toFetch, toDelete };
}

export const localDb = {
  init: connect,
  getLocalHashes,
  upsertChunks,
  deleteChunks,
  countChunks,
  getState,
  setState,
  searchChunks,
  diffManifest,
};

export const SYNC_STATE_KEYS = {
  lastSyncedAt: "last_synced_at",
  lastRunAt: "last_run_at",
  lastResult: "last_result",
} as const;
