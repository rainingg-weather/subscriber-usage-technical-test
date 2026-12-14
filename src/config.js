import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const PROJECT_ROOT = path.resolve(__dirname, "..");

let envFileLoaded = false;

/**
 * Loads `.env` into process.env once if present (requires Node >= 20.12).
 */
function ensureDotEnvLoaded() {
  if (envFileLoaded || typeof process.loadEnvFile !== "function") {
    return;
  }
  envFileLoaded = true;
  const envPath = path.join(PROJECT_ROOT, ".env");
  if (fs.existsSync(envPath)) {
    process.loadEnvFile(envPath);
  }
}

/**
 * Parses a positive integer environment variable with a safe fallback.
 *
 * @param {string | undefined} rawValue
 * @param {number} fallback
 * @returns {number}
 */
function parsePositiveInt(rawValue, fallback) {
  if (rawValue === undefined || rawValue === "") {
    return fallback;
  }
  const parsed = Number.parseInt(rawValue, 10);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

/**
 * Loads application configuration from environment variables.
 *
 * @param {NodeJS.ProcessEnv} [env=process.env]
 */
export function loadConfig(env = process.env) {
  if (env === process.env) {
    ensureDotEnvLoaded();
  }
  const port = parsePositiveInt(env.PORT, 3000);
  const host = env.HOST?.trim() || "127.0.0.1";
  const seedData = env.SEED_DATA !== "false";
  const apiBaseUrl = (env.API_BASE_URL?.trim() || `http://${host}:${port}`).replace(/\/+$/, "");
  const snapshotDir = env.SNAPSHOT_DIR?.trim()
    ? path.resolve(PROJECT_ROOT, env.SNAPSHOT_DIR.trim())
    : path.join(PROJECT_ROOT, "snapshots");
  const snapshotRetentionDays = parsePositiveInt(env.SNAPSHOT_RETENTION_DAYS, 30);

  return {
    port,
    host,
    seedData,
    apiBaseUrl,
    snapshotDir,
    snapshotRetentionDays
  };
}
