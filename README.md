# Subscriber Usage Technical Test

Complete implementation for the Subscriber Usage Technical Test covering:
- **Q1**: Node.js + Express REST API (in-memory storage) with a built-in telemetry web dashboard
- **Q2**: Automated WIB (`08:00`, `12:00`, `15:00`) CSV snapshot cron job and standalone 30-day retention cleanup script
- **Q3**: SQL schema, seed data, verified SQL solutions (1–5), and automated SQL verification script
- **Q4**: Root-cause troubleshooting, fix, unit tests, and prevention strategy for `getTotalUsageMB(records)`

---

## Project Structure

```text
subscriber-usage-technical-test/
├── README.md
├── package.json
├── .env.example
├── .gitignore
├── src/
│   ├── app.js                      # Express app factory, static UI, error handling
│   ├── server.js                   # HTTP server entry point
│   ├── config.js                   # Environment variable configuration
│   ├── routes/
│   │   └── usageRoutes.js          # REST endpoints (/api/health, /api/usage, ...)
│   ├── store/
│   │   └── usageStore.js           # In-memory usage repository (optional sample seed)
│   ├── utils/
│   │   ├── csv.js                  # RFC-4180 CSV serializer & WIB filename helpers
│   │   ├── usageCalculator.js      # Fixed Q4 getTotalUsageMB + summary aggregator
│   │   └── validation.js           # Request payload & query parameter validation
│   └── public/                     # Bonus frontend dashboard consuming the API
│       ├── index.html
│       ├── styles.css
│       └── app.js
├── scripts/
│   ├── snapshot-usage.js           # Q2: Fetches API usage and saves CSV snapshot
│   ├── cleanup-snapshots.js        # Q2: Standalone script removing CSVs > 30 days
│   ├── cron-scheduler.js           # Q2: Node-cron runner (08:00, 12:00, 15:00 WIB)
│   ├── crontab.example             # Q2: Standard Linux/macOS crontab configuration
│   └── register-windows-tasks.ps1  # Q2: Windows Task Scheduler registration helper
├── snapshots/                      # Default output folder for generated CSV snapshots
├── sql/
│   ├── schema.sql                  # Q3: Table DDL (subscribers & usage)
│   ├── seed.sql                    # Q3: Reference rows (SUB01-SUB06 + 8 usage rows)
│   ├── queries.sql                 # Q3: Solutions for SQL tasks 1 through 5
│   └── verify-sql.mjs              # Runs schema + seed + queries against SQLite in-memory
├── troubleshooting/
│   └── q4-get-total-usage.md       # Q4: Full written root-cause analysis & prevention
└── test/
    ├── api.test.js                 # API integration tests
    ├── snapshot.test.js            # Snapshot CSV & 30-day cleanup tests
    └── usageCalculator.test.js     # Unit tests for Q4 getTotalUsageMB
```

---

## Setup & Configuration

### Prerequisites
- **Node.js `>= 22.13.0`** (required by `sql/verify-sql.mjs`, which uses the built-in `node:sqlite` module)
- **npm**

### Installation & Running

```bash
# 1. Install dependencies
npm install

# 2. (Optional) Copy environment config if you want custom settings
cp .env.example .env

# 3. Start the backend server (also serves the bonus frontend UI at /)
npm start
```

By default, the server listens on `http://127.0.0.1:3000` and pre-loads the 8 sample records from Q3 so the dashboard and snapshot scripts work out of the box.

### Environment Variables

| Variable | Default | Description |
|---|---|---|
| `PORT` | `3000` | HTTP server port |
| `HOST` | `127.0.0.1` | Bind host address |
| `SEED_DATA` | `true` | Set to `"false"` to start with an empty in-memory store |
| `API_BASE_URL` | `http://127.0.0.1:3000` | Target API base URL used by `snapshot-usage.js` |
| `SNAPSHOT_DIR` | `./snapshots` | Directory where CSV snapshots are written and cleaned up |
| `SNAPSHOT_RETENTION_DAYS` | `30` | Retention period in days before CSV snapshots are removed |

---

## Q1: Subscriber Usage API

### Endpoint Reference

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/health` | Health check and current in-memory record count |
| `POST` | `/api/usage` | Record a new subscriber usage entry |
| `GET` | `/api/usage` | Retrieve recorded usage entries (filterable & paginated) |
| `GET` | `/api/usage/summary` | Retrieve per-subscriber and overall aggregated usage totals |
| `GET` | `/api/usage/subscribers/:subscriberId` | Retrieve usage history and totals for a specific subscriber |

### 1. `POST /api/usage` — Record Subscriber Usage

**Request Body (`application/json`):**
```json
{
  "subscriberId": "SUB01",
  "callMinutes": 40,
  "smsCount": 10,
  "dataUsageMB": 1500
}
```
- `subscriberId` *(string, required)*: Non-empty string, max 64 characters.
- `callMinutes` *(number, required)*: Finite number `>= 0`.
- `smsCount` *(integer, required)*: Integer `>= 0`.
- `dataUsageMB` *(number, required)*: Finite number `>= 0`.
- `recordedAt` *(string, optional)*: ISO-8601 timestamp; defaults to current UTC server time.

**Success Response (`201 Created`):**
```json
{
  "success": true,
  "data": {
    "id": "b63f5b10-08b6-4d7c-93e1-60a1e8f8e71a",
    "subscriberId": "SUB01",
    "callMinutes": 40,
    "smsCount": 10,
    "dataUsageMB": 1500,
    "recordedAt": "2026-12-13T12:45:00.000Z"
  }
}
```

**Validation Error Response (`400 Bad Request`):**
```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Invalid usage payload.",
    "details": [
      {
        "field": "callMinutes",
        "message": "callMinutes is required and must be a finite number >= 0."
      }
    ]
  }
}
```

### 2. `GET /api/usage` — Retrieve Recorded Usage

**Optional Query Parameters:**
- `subscriberId`: Exact filter by subscriber ID (e.g. `?subscriberId=SUB01`)
- `order`: `desc` (default, newest first) or `asc` (oldest first)
- `limit`: Integer `1..1000`
- `offset`: Integer `>= 0`

**Success Response (`200 OK`):**
```json
{
  "success": true,
  "data": [
    {
      "id": "...",
      "subscriberId": "SUB01",
      "callMinutes": 40,
      "smsCount": 10,
      "dataUsageMB": 1500,
      "recordedAt": "2025-08-01T01:00:00.000Z"
    }
  ],
  "meta": {
    "count": 1,
    "totalMatching": 1,
    "order": "desc",
    "limit": null,
    "offset": 0,
    "summary": {
      "recordCount": 1,
      "totalCallMinutes": 40,
      "totalSmsCount": 10,
      "totalDataUsageMB": 1500
    }
  }
}
```

### 3. `GET /api/usage/summary` — Aggregated Subscriber Totals

Returns per-subscriber aggregated totals sorted by `totalDataUsageMB` descending, plus overall totals in `meta`.

### 4. `GET /api/usage/subscribers/:subscriberId` — Single Subscriber History

Returns `200 OK` with the subscriber's records and `summary`, or `404 Not Found` (`{ success: false, error: { code: "NOT_FOUND", ... } }`) if no usage has been recorded for that ID.

### Quick `curl` Examples

```bash
# Record new usage
curl -X POST http://127.0.0.1:3000/api/usage \
  -H "Content-Type: application/json" \
  -d '{"subscriberId":"SUB07","callMinutes":60,"smsCount":14,"dataUsageMB":3200}'

# Retrieve all usage records
curl http://127.0.0.1:3000/api/usage

# Filter by subscriberId
curl "http://127.0.0.1:3000/api/usage?subscriberId=SUB01&order=asc"

# Aggregated summary per subscriber
curl http://127.0.0.1:3000/api/usage/summary
```

### Bonus Frontend Dashboard

With the server running (`npm start`), open **`http://127.0.0.1:3000/`** in a browser to access the Subscriber Usage Ledger UI (`src/public/`). It provides live API health status, KPI totals, a form to submit new usage records (`POST /api/usage`), a per-subscriber usage breakdown (`GET /api/usage/summary`), and a filterable usage event table (`GET /api/usage`).

---

## Q2: Usage Snapshot Automation

### Snapshot Script (`scripts/snapshot-usage.js`)

Fetches `GET /api/usage?order=asc` from the running API and writes a CSV file into `SNAPSHOT_DIR` (`./snapshots`).

Run manually on demand:
```bash
npm run snapshot
```

### File Naming Convention

```text
usage-snapshot-YYYY-MM-DD_HH-mm-ss-WIB.csv
```
Example: `usage-snapshot-2026-12-13_08-00-00-WIB.csv`

**Rationale:**
1. **Chronological Sorting**: `YYYY-MM-DD_HH-mm-ss` ensures alphabetical sorting matches chronological order.
2. **Explicit Timezone**: Timestamp is explicitly formatted in `Asia/Jakarta` (WIB / UTC+7) regardless of the server's local timezone and labeled `-WIB`.
3. **Cross-Platform Safe**: Uses hyphens (`-`) instead of colons (`:`), ensuring compatibility across Windows, macOS, and Linux filesystems.
4. **Targeted Cleanup**: The `usage-snapshot-` prefix and `.csv` extension clearly distinguish snapshot artifacts from unrelated files.

**CSV Columns:**
```text
id,subscriberId,callMinutes,smsCount,dataUsageMB,recordedAt,snapshotCapturedAtWIB
```

### Cron Schedule (08:00, 12:00, 15:00 WIB)

Three scheduling options are provided depending on deployment environment:

1. **Linux / macOS Crontab (`scripts/crontab.example`)**:
   ```cron
   CRON_TZ=Asia/Jakarta
   0 8,12,15 * * * cd /path/to/subscriber-usage-technical-test && mkdir -p logs && /usr/bin/node scripts/snapshot-usage.js >> logs/snapshot.log 2>&1
   ```
   *(`CRON_TZ` scheduling works with cronie (Fedora/RHEL), not with the default Debian/Ubuntu cron. On a UTC host without cronie, use `0 1,5,8 * * *` as documented in `scripts/crontab.example`.)*

2. **In-Process Node Cron Runner (`scripts/cron-scheduler.js`)**:
   Uses `node-cron` pinned to `timezone: "Asia/Jakarta"` with expression `0 8,12,15 * * *`:
   ```bash
   npm run cron
   ```

3. **Windows Task Scheduler (`scripts/register-windows-tasks.ps1`)**:
   Registers daily triggers at `08:00`, `12:00`, and `15:00` plus the daily cleanup task:
   ```powershell
   powershell -ExecutionPolicy Bypass -File scripts/register-windows-tasks.ps1
   ```

### 30-Day Retention Cleanup Script (`scripts/cleanup-snapshots.js`)

Separate standalone script that removes `.csv` snapshots strictly older than 30 days (`age > 30 days`):

```bash
# Preview which files would be removed without deleting them
npm run cleanup:dry-run

# Delete CSV snapshots older than 30 days
npm run cleanup

# Custom retention period or target directory
node scripts/cleanup-snapshots.js --days 30 --dir ./snapshots
```

**Age Determination:** For each `.csv` file in the snapshot directory (ignoring `.gitkeep` and non-CSV files), age is calculated from the older of (a) the WIB timestamp encoded in `usage-snapshot-YYYY-MM-DD_HH-mm-ss-WIB.csv` or (b) the file's filesystem `mtimeMs`.

In `scripts/crontab.example`, cleanup is scheduled daily at `00:30 WIB`:
```cron
30 0 * * * cd /path/to/subscriber-usage-technical-test && mkdir -p logs && /usr/bin/node scripts/cleanup-snapshots.js >> logs/cleanup.log 2>&1
```

---

## Q3: Subscriber & Usage SQL

All SQL files live in [`sql/`](sql/):
- [`sql/schema.sql`](sql/schema.sql) — `subscribers` and `usage` DDL
- [`sql/seed.sql`](sql/seed.sql) — Reference data (`SUB01`–`SUB06` and 8 usage rows)
- [`sql/queries.sql`](sql/queries.sql) — Solutions 1–5
- [`sql/verify-sql.mjs`](sql/verify-sql.mjs) — Automated verification against in-memory SQLite

Run automated SQL verification:
```bash
npm run verify:sql
```

### Summary of Queries (1–5)

1. **Insert Fajar (`Basic`, activated `2024-01-24`)**:
   ```sql
   INSERT INTO subscribers (id, name, plan, activation_date)
   VALUES ('SUB07', 'Fajar', 'Basic', '2024-01-24');
   ```
2. **Update Fajar's plan to `Premium`**:
   ```sql
   UPDATE subscribers
   SET plan = 'Premium'
   WHERE id = 'SUB07';
   ```
3. **Total data usage for all `Premium`-plan subscribers**:
   - Combined total across all Premium subscribers: **`16800` MB** (`SUB02` 11800 + `SUB05` 5000 + `SUB07` 0)
   - Per-subscriber breakdown query (using `LEFT JOIN` + `COALESCE`) is also provided in `sql/queries.sql`.
4. **Top 3 subscribers by total data usage across all snapshots**:
   1. `SUB02` — Sari (`Premium`): `11800` MB
   2. `SUB04` — Dewi (`Family`): `9000` MB
   3. `SUB05` — Rian (`Premium`): `5000` MB
5. **Subquery for subscribers with average call minutes `<= 30`**:
   - Matches `SUB03` (Budi, avg `20.0`) and `SUB06` (Nia, avg `25.0`).

---

## Q4: Troubleshoot & Explain

See the full write-up in [`troubleshooting/q4-get-total-usage.md`](troubleshooting/q4-get-total-usage.md) and fixed implementation in [`src/utils/usageCalculator.js`](src/utils/usageCalculator.js).

### Summary
- **Root Causes**:
  1. **Missing `return`** inside the `.reduce()` block body caused every callback invocation to return `undefined` (making `getTotalUsageMB` return `undefined` for arrays with 2+ records).
  2. **Missing `initialValue` (`0`)** in `records.reduce(..., 0)` caused `TypeError` on empty arrays (`[]`), returned the raw first object on 1-element arrays, and initialized `total` to `records[0]` (an object) on multi-element arrays.
  3. **No runtime validation** for non-array inputs or non-numeric `dataUsageMB` fields.
- **Prevention**: Always pass an explicit `initialValue` to `.reduce()`, enforce ESLint `array-callback-return`, enable TypeScript/`checkJs` static checking, and write edge-case unit tests (`[]`, single element, multiple elements, invalid input).

---

## Running Tests

```bash
# Run all API, snapshot, cleanup, and Q4 unit/integration tests
npm test

# Verify all Q3 SQL schema, seed, and queries
npm run verify:sql
```
