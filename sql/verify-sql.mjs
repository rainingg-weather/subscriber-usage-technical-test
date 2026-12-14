import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/**
 * Strips full-line SQL comments and splits into non-empty statements.
 *
 * @param {string} sql
 * @returns {string[]}
 */
function splitSqlStatements(sql) {
  const withoutLineComments = sql
    .split(/\r?\n/)
    .filter((line) => !line.trimStart().startsWith("--"))
    .join("\n");

  return withoutLineComments
    .split(";")
    .map((stmt) => stmt.trim())
    .filter(Boolean);
}

async function verify() {
  const schemaSql = await fs.readFile(path.join(__dirname, "schema.sql"), "utf8");
  const seedSql = await fs.readFile(path.join(__dirname, "seed.sql"), "utf8");
  const queriesSql = await fs.readFile(path.join(__dirname, "queries.sql"), "utf8");

  const db = new DatabaseSync(":memory:");
  db.exec(schemaSql);
  db.exec(seedSql);

  const statements = splitSqlStatements(queriesSql);
  assert.equal(statements.length, 6, "Expected 6 executable SQL statements in queries.sql");

  // Q3.1: Insert Fajar
  db.exec(statements[0]);
  const fajarAfterInsert = {
    ...db
      .prepare("SELECT id, name, plan, activation_date FROM subscribers WHERE id = 'SUB07'")
      .get()
  };
  assert.deepEqual(fajarAfterInsert, {
    id: "SUB07",
    name: "Fajar",
    plan: "Basic",
    activation_date: "2024-01-24"
  });

  // Q3.2: Update Fajar's plan to Premium
  db.exec(statements[1]);
  const fajarAfterUpdate = {
    ...db.prepare("SELECT id, name, plan FROM subscribers WHERE id = 'SUB07'").get()
  };
  assert.equal(fajarAfterUpdate.plan, "Premium");

  // Q3.3a: Combined Premium total data usage
  const premiumCombined = { ...db.prepare(statements[2]).get() };
  assert.equal(premiumCombined.totalPremiumDataUsageMB, 16800);

  // Q3.3b: Per-subscriber Premium data usage
  const premiumPerSubscriber = db
    .prepare(statements[3])
    .all()
    .map((r) => ({ ...r }));
  assert.deepEqual(
    premiumPerSubscriber.map((r) => ({ subscriberId: r.subscriberId, totalDataUsageMB: r.totalDataUsageMB })),
    [
      { subscriberId: "SUB02", totalDataUsageMB: 11800 },
      { subscriberId: "SUB05", totalDataUsageMB: 5000 },
      { subscriberId: "SUB07", totalDataUsageMB: 0 }
    ]
  );

  // Q3.4: Top 3 subscribers by total data usage
  const top3 = db.prepare(statements[4]).all().map((r) => ({ ...r }));
  assert.deepEqual(
    top3.map((r) => ({ subscriberId: r.subscriberId, name: r.name, totalDataUsageMB: r.totalDataUsageMB })),
    [
      { subscriberId: "SUB02", name: "Sari", totalDataUsageMB: 11800 },
      { subscriberId: "SUB04", name: "Dewi", totalDataUsageMB: 9000 },
      { subscriberId: "SUB05", name: "Rian", totalDataUsageMB: 5000 }
    ]
  );

  // Q3.5: Subquery for average call minutes <= 30
  const lowCallAvg = db.prepare(statements[5]).all().map((r) => ({ ...r }));
  assert.deepEqual(
    lowCallAvg.map((r) => ({ subscriberId: r.subscriberId, name: r.name, avgCallMinutes: r.avgCallMinutes })),
    [
      { subscriberId: "SUB03", name: "Budi", avgCallMinutes: 20 },
      { subscriberId: "SUB06", name: "Nia", avgCallMinutes: 25 }
    ]
  );

  console.log("All Q3 SQL statements executed and verified successfully:");
  console.log("  Q3.1 Insert Fajar:", fajarAfterInsert);
  console.log("  Q3.2 Update Fajar:", fajarAfterUpdate);
  console.log("  Q3.3a Combined Premium Data Usage:", premiumCombined);
  console.log("  Q3.3b Per-Subscriber Premium Data Usage:", premiumPerSubscriber);
  console.log("  Q3.4 Top 3 Subscribers:", top3);
  console.log("  Q3.5 Avg Call Minutes <= 30:", lowCallAvg);
}

verify().catch((err) => {
  console.error("SQL verification failed:", err);
  process.exitCode = 1;
});
