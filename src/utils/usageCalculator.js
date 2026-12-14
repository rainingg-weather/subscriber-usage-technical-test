/**
 * Sums a finite numeric field across an array of usage records.
 *
 * @param {Array<Record<string, unknown>>} records
 * @param {string} fieldName
 * @returns {number}
 */
function sumNumericField(records, fieldName) {
  if (!Array.isArray(records)) {
    throw new TypeError("Expected 'records' to be an array.");
  }

  return records.reduce((total, record) => {
    const value = record?.[fieldName];
    if (typeof value !== "number" || !Number.isFinite(value)) {
      throw new TypeError(`Each usage record must contain a finite numeric '${fieldName}'.`);
    }
    return total + value;
  }, 0);
}

/**
 * Calculates total data usage in megabytes across usage records.
 * (Fixed implementation for Q4: explicitly returns accumulated total and supplies 0 as initialValue.)
 *
 * @param {Array<{ dataUsageMB: number }>} records
 * @returns {number}
 */
export function getTotalUsageMB(records) {
  return sumNumericField(records, "dataUsageMB");
}

/**
 * Produces aggregated usage totals for a list of usage records.
 *
 * @param {Array<{ callMinutes: number, smsCount: number, dataUsageMB: number }>} records
 * @returns {{ recordCount: number, totalCallMinutes: number, totalSmsCount: number, totalDataUsageMB: number }}
 */
export function summarizeUsage(records) {
  if (!Array.isArray(records)) {
    throw new TypeError("Expected 'records' to be an array.");
  }

  return {
    recordCount: records.length,
    totalCallMinutes: sumNumericField(records, "callMinutes"),
    totalSmsCount: sumNumericField(records, "smsCount"),
    totalDataUsageMB: getTotalUsageMB(records)
  };
}
