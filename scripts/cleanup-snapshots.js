import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadConfig } from "../src/config.js";
import { parseSnapshotFilenameTimestamp } from "../src/utils/csv.js";

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/**
 * Removes CSV snapshot files older than `retentionDays` days.
 *
 * Age is determined by taking the older timestamp between:
 *  1) the WIB timestamp encoded in `usage-snapshot-YYYY-MM-DD_HH-mm-ss-WIB.csv` (if matched), and
 *  2) the file's filesystem modification time (`mtimeMs`).
 *
 * @param {{
 *   snapshotDir?: string,
 *   retentionDays?: number,
 *   now?: Date,
 *   dryRun?: boolean
 * }} [options]
 */
export async function cleanupOldSnapshots(options = {}) {
  const config = loadConfig();
  const snapshotDir = options.snapshotDir || config.snapshotDir;
  const retentionDays = options.retentionDays ?? config.snapshotRetentionDays;
  const now = options.now || new Date();
  const dryRun = Boolean(options.dryRun);

  if (!Number.isFinite(retentionDays) || retentionDays <= 0) {
    throw new RangeError(`retentionDays must be a positive number, received: ${retentionDays}`);
  }

  let entries;
  try {
    entries = await fs.readdir(snapshotDir, { withFileTypes: true });
  } catch (err) {
    if (err.code === "ENOENT") {
      return { snapshotDir, retentionDays, dryRun, inspected: 0, deleted: [], kept: [] };
    }
    throw err;
  }

  const cutoffMs = retentionDays * MS_PER_DAY;
  const nowMs = now.getTime();
  const deleted = [];
  const kept = [];
  let inspected = 0;

  for (const entry of entries) {
    if (!entry.isFile() || !entry.name.toLowerCase().endsWith(".csv")) {
      continue;
    }

    inspected += 1;
    const filePath = path.join(snapshotDir, entry.name);
    const stats = await fs.stat(filePath);
    const filenameTimestampMs = parseSnapshotFilenameTimestamp(entry.name);

    const referenceMs =
      filenameTimestampMs !== null
        ? Math.min(filenameTimestampMs, stats.mtimeMs)
        : stats.mtimeMs;

    const ageMs = nowMs - referenceMs;
    const ageDays = Number((ageMs / MS_PER_DAY).toFixed(2));

    if (ageMs > cutoffMs) {
      if (!dryRun) {
        await fs.unlink(filePath);
      }
      deleted.push({ filename: entry.name, filePath, ageDays });
    } else {
      kept.push({ filename: entry.name, filePath, ageDays });
    }
  }

  return {
    snapshotDir,
    retentionDays,
    dryRun,
    inspected,
    deleted,
    kept
  };
}

function parseCliArgs(argv) {
  const args = { dryRun: false };

  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === "--dry-run") {
      args.dryRun = true;
    } else if (token === "--days" && argv[i + 1]) {
      args.retentionDays = Number(argv[i + 1]);
      i += 1;
    } else if (token.startsWith("--days=")) {
      args.retentionDays = Number(token.split("=")[1]);
    } else if (token === "--dir" && argv[i + 1]) {
      args.snapshotDir = path.resolve(argv[i + 1]);
      i += 1;
    } else if (token.startsWith("--dir=")) {
      args.snapshotDir = path.resolve(token.split("=")[1]);
    }
  }

  return args;
}

const isMainModule =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMainModule) {
  const cliOptions = parseCliArgs(process.argv.slice(2));
  cleanupOldSnapshots(cliOptions)
    .then((result) => {
      const modeLabel = result.dryRun ? "DRY RUN" : "CLEANUP";
      console.log(
        `[${modeLabel}] Directory: ${result.snapshotDir} | Retention: >${result.retentionDays} days | Inspected: ${result.inspected} CSV(s)`
      );

      for (const file of result.deleted) {
        const verb = result.dryRun ? "Would remove" : "Removed";
        console.log(`  - ${verb}: ${file.filename} (age: ${file.ageDays} days)`);
      }

      console.log(
        `[${modeLabel}] ${result.dryRun ? "Matched for removal" : "Removed"}: ${result.deleted.length}, Kept: ${result.kept.length}`
      );
    })
    .catch((err) => {
      console.error(`[Cleanup Error] ${err.message}`);
      process.exitCode = 1;
    });
}
