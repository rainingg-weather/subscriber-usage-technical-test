import cron from "node-cron";
import { runSnapshot } from "./snapshot-usage.js";

const SNAPSHOT_CRON_EXPRESSION = "0 8,12,15 * * *";
const TIMEZONE = "Asia/Jakarta";

console.log(
  `[Cron Scheduler] Starting subscriber usage snapshot schedule (${SNAPSHOT_CRON_EXPRESSION} ${TIMEZONE} / WIB)`
);

const task = cron.schedule(
  SNAPSHOT_CRON_EXPRESSION,
  async () => {
    try {
      const result = await runSnapshot();
      console.log(
        `[Cron Snapshot] Saved ${result.recordCount} record(s) to ${result.filename} at ${result.capturedAtWib}`
      );
    } catch (err) {
      console.error(`[Cron Snapshot Error] ${err.message}`);
    }
  },
  {
    timezone: TIMEZONE
  }
);

function shutdown(signal) {
  console.log(`[Cron Scheduler] Received ${signal}, stopping scheduled job...`);
  task.stop();
  process.exit(0);
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
