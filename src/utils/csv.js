const WIB_TIMEZONE = "Asia/Jakarta";
const SNAPSHOT_FILENAME_REGEX =
  /^usage-snapshot-(\d{4})-(\d{2})-(\d{2})_(\d{2})-(\d{2})-(\d{2})-WIB\.csv$/;

/**
 * Formats a Date into calendar/clock components in WIB (Asia/Jakarta, UTC+7).
 *
 * @param {Date} [date=new Date()]
 */
export function getWibTimestampParts(date = new Date()) {
  const formatter = new Intl.DateTimeFormat("en-GB", {
    timeZone: WIB_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false
  });

  const parts = Object.fromEntries(
    formatter
      .formatToParts(date)
      .filter((part) => part.type !== "literal")
      .map((part) => [part.type, part.value])
  );

  // Normalize midnight "24" emitted by some ICU builds to "00"
  const hour = parts.hour === "24" ? "00" : parts.hour;

  return {
    year: parts.year,
    month: parts.month,
    day: parts.day,
    hour,
    minute: parts.minute,
    second: parts.second
  };
}

/**
 * Returns an ISO-like WIB timestamp string for CSV metadata, e.g. "2026-12-13 08:00:00 WIB".
 *
 * @param {Date} [date=new Date()]
 * @returns {string}
 */
export function formatWibTimestamp(date = new Date()) {
  const { year, month, day, hour, minute, second } = getWibTimestampParts(date);
  return `${year}-${month}-${day} ${hour}:${minute}:${second} WIB`;
}

/**
 * Builds the standardized snapshot filename:
 * usage-snapshot-YYYY-MM-DD_HH-mm-ss-WIB.csv
 *
 * @param {Date} [date=new Date()]
 * @returns {string}
 */
export function buildSnapshotFilename(date = new Date()) {
  const { year, month, day, hour, minute, second } = getWibTimestampParts(date);
  return `usage-snapshot-${year}-${month}-${day}_${hour}-${minute}-${second}-WIB.csv`;
}

/**
 * Parses a snapshot filename back into UTC epoch milliseconds (interpreting WIB = UTC+7).
 * Returns null if the filename does not match the snapshot naming convention.
 *
 * @param {string} filename
 * @returns {number | null}
 */
export function parseSnapshotFilenameTimestamp(filename) {
  const match = SNAPSHOT_FILENAME_REGEX.exec(filename);
  if (!match) {
    return null;
  }

  const [, year, month, day, hour, minute, second] = match;
  const parsedMs = Date.parse(`${year}-${month}-${day}T${hour}:${minute}:${second}+07:00`);
  return Number.isNaN(parsedMs) ? null : parsedMs;
}

/**
 * Escapes a single cell according to RFC 4180 CSV rules.
 *
 * @param {unknown} value
 * @returns {string}
 */
export function escapeCsvCell(value) {
  const str = value === null || value === undefined ? "" : String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replaceAll('"', '""')}"`;
  }
  return str;
}

/**
 * Serializes subscriber usage records into CSV format.
 *
 * @param {Array<{ id: string, subscriberId: string, callMinutes: number, smsCount: number, dataUsageMB: number, recordedAt: string }>} records
 * @param {Date} [snapshotDate=new Date()]
 * @returns {string}
 */
export function serializeUsageToCsv(records, snapshotDate = new Date()) {
  const headers = [
    "id",
    "subscriberId",
    "callMinutes",
    "smsCount",
    "dataUsageMB",
    "recordedAt",
    "snapshotCapturedAtWIB"
  ];

  const capturedAtWib = formatWibTimestamp(snapshotDate);
  const lines = [headers.join(",")];

  for (const record of records) {
    const row = [
      record.id,
      record.subscriberId,
      record.callMinutes,
      record.smsCount,
      record.dataUsageMB,
      record.recordedAt,
      capturedAtWib
    ].map(escapeCsvCell);

    lines.push(row.join(","));
  }

  return `${lines.join("\n")}\n`;
}
