import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, test } from "node:test";
import cron from "node-cron";
import { cleanupOldSnapshots } from "../scripts/cleanup-snapshots.js";
import { runSnapshot } from "../scripts/snapshot-usage.js";
import { createApp } from "../src/app.js";
import { buildSnapshotFilename, parseSnapshotFilenameTimestamp } from "../src/utils/csv.js";

describe("Q2 Usage Snapshot & Retention Cleanup", () => {
  let tempDir;
  let server;
  let baseUrl;

  beforeEach(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "usage-snapshots-test-"));
    const { app } = createApp({ seedData: false });
    await new Promise((resolve) => {
      server = app.listen(0, "127.0.0.1", () => {
        const address = server.address();
        baseUrl = `http://127.0.0.1:${address.port}`;
        resolve();
      });
    });
  });

  afterEach(async () => {
    await new Promise((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
    await fs.rm(tempDir, { recursive: true, force: true });
  });

  test("buildSnapshotFilename formats WIB (UTC+7) accurately", () => {
    // 2026-12-13 01:00:00 UTC === 2026-12-13 08:00:00 WIB
    const utcDate = new Date("2026-12-13T01:00:00.000Z");
    const filename = buildSnapshotFilename(utcDate);
    assert.equal(filename, "usage-snapshot-2026-12-13_08-00-00-WIB.csv");
    assert.equal(parseSnapshotFilenameTimestamp(filename), utcDate.getTime());
  });

  test("runSnapshot fetches API usage data and writes valid RFC-4180 CSV", async () => {
    await fetch(`${baseUrl}/api/usage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        subscriberId: 'SUB,01"X',
        callMinutes: 40,
        smsCount: 10,
        dataUsageMB: 1500,
        recordedAt: "2026-12-13T01:00:00.000Z"
      })
    });

    const snapshotDate = new Date("2026-12-13T05:00:00.000Z"); // 12:00:00 WIB
    const result = await runSnapshot({
      apiBaseUrl: baseUrl,
      snapshotDir: tempDir,
      now: snapshotDate
    });

    assert.equal(result.filename, "usage-snapshot-2026-12-13_12-00-00-WIB.csv");
    assert.equal(result.recordCount, 1);
    assert.equal(result.capturedAtWib, "2026-12-13 12:00:00 WIB");

    const csv = await fs.readFile(result.filePath, "utf8");
    const lines = csv.trim().split("\n");
    assert.equal(lines.length, 2);
    assert.equal(
      lines[0],
      "id,subscriberId,callMinutes,smsCount,dataUsageMB,recordedAt,snapshotCapturedAtWIB"
    );
    assert.match(lines[1], /"SUB,01""X",40,10,1500,2026-12-13T01:00:00\.000Z,2026-12-13 12:00:00 WIB/);
  });

  test("cleanupOldSnapshots removes CSV files strictly older than 30 days and keeps newer ones", async () => {
    const now = new Date("2026-12-13T08:00:00.000Z");

    const oldByFilename = "usage-snapshot-2026-11-01_08-00-00-WIB.csv"; // ~42 days old
    const exactly30Days = "usage-snapshot-2026-11-13_15-00-00-WIB.csv"; // exactly 30 days (15:00 WIB == 08:00 UTC)
    const recentFile = "usage-snapshot-2026-12-12_15-00-00-WIB.csv"; // 1 day old
    const backdatedGenericCsv = "manual-export.csv";
    const nonCsvFile = ".gitkeep";

    await fs.writeFile(path.join(tempDir, oldByFilename), "id\n");
    await fs.writeFile(path.join(tempDir, exactly30Days), "id\n");
    await fs.writeFile(path.join(tempDir, recentFile), "id\n");
    await fs.writeFile(path.join(tempDir, backdatedGenericCsv), "id\n");
    await fs.writeFile(path.join(tempDir, nonCsvFile), "");

    // Set mtime for exactly30Days and recentFile to match now so filename determines exact boundary
    await fs.utimes(path.join(tempDir, exactly30Days), now, now);
    await fs.utimes(path.join(tempDir, recentFile), now, now);

    // Backdate manual-export.csv mtime by 31 days
    const thirtyOneDaysAgo = new Date(now.getTime() - 31 * 24 * 60 * 60 * 1000);
    await fs.utimes(path.join(tempDir, backdatedGenericCsv), thirtyOneDaysAgo, thirtyOneDaysAgo);

    const dryRunResult = await cleanupOldSnapshots({
      snapshotDir: tempDir,
      retentionDays: 30,
      now,
      dryRun: true
    });
    assert.equal(dryRunResult.deleted.length, 2);
    assert.equal(dryRunResult.kept.length, 2);

    const actualResult = await cleanupOldSnapshots({
      snapshotDir: tempDir,
      retentionDays: 30,
      now,
      dryRun: false
    });
    assert.deepEqual(
      actualResult.deleted.map((f) => f.filename).sort(),
      [backdatedGenericCsv, oldByFilename].sort()
    );
    assert.deepEqual(
      actualResult.kept.map((f) => f.filename).sort(),
      [exactly30Days, recentFile].sort()
    );

    const remainingEntries = await fs.readdir(tempDir);
    assert.deepEqual(remainingEntries.sort(), [nonCsvFile, exactly30Days, recentFile].sort());
  });

  test("cron schedule 0 8,12,15 * * * with Asia/Jakarta timezone is valid", () => {
    const expr = "0 8,12,15 * * *";
    assert.equal(cron.validate(expr), true);
    const task = cron.schedule(expr, () => {}, {
      scheduled: false,
      timezone: "Asia/Jakarta"
    });
    assert.equal(typeof task.start, "function");
    assert.equal(typeof task.stop, "function");
    task.stop();
  });
});
