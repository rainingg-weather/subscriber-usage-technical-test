import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadConfig } from "../src/config.js";
import {
  buildSnapshotFilename,
  formatWibTimestamp,
  serializeUsageToCsv
} from "../src/utils/csv.js";

/**
 * Fetches current subscriber usage records from the API and saves them to a WIB-timestamped CSV file.
 *
 * @param {{
 *   apiBaseUrl?: string,
 *   snapshotDir?: string,
 *   now?: Date,
 *   fetchImpl?: typeof fetch
 * }} [options]
 */
export async function runSnapshot(options = {}) {
  const config = loadConfig();
  const apiBaseUrl = (options.apiBaseUrl || config.apiBaseUrl).replace(/\/+$/, "");
  const snapshotDir = options.snapshotDir || config.snapshotDir;
  const snapshotDate = options.now || new Date();
  const fetchFn = options.fetchImpl || fetch;

  const endpoint = `${apiBaseUrl}/api/usage?order=asc`;
  let response;
  try {
    response = await fetchFn(endpoint, {
      method: "GET",
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(10_000)
    });
  } catch (err) {
    throw new Error(`Failed to reach Subscriber Usage API at ${endpoint}: ${err.message}`);
  }

  if (!response.ok) {
    const bodyText = await response.text().catch(() => "");
    throw new Error(
      `API request to ${endpoint} failed with HTTP ${response.status}: ${bodyText}`
    );
  }

  const payload = await response.json();
  if (!payload || !Array.isArray(payload.data)) {
    throw new Error(`Unexpected response format from ${endpoint}: missing 'data' array.`);
  }

  await fs.mkdir(snapshotDir, { recursive: true });

  const filename = buildSnapshotFilename(snapshotDate);
  const filePath = path.join(snapshotDir, filename);
  const csvContent = serializeUsageToCsv(payload.data, snapshotDate);

  await fs.writeFile(filePath, csvContent, "utf8");

  return {
    filePath,
    filename,
    recordCount: payload.data.length,
    capturedAtWib: formatWibTimestamp(snapshotDate)
  };
}

const isMainModule =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMainModule) {
  runSnapshot()
    .then((result) => {
      console.log(
        `[Snapshot] Saved ${result.recordCount} record(s) to ${result.filePath} (${result.capturedAtWib})`
      );
    })
    .catch((err) => {
      console.error(`[Snapshot Error] ${err.message}`);
      process.exitCode = 1;
    });
}
