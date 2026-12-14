/**
 * Validates and normalizes an incoming usage creation payload.
 *
 * @param {unknown} payload
 * @returns {{ valid: true, data: { subscriberId: string, callMinutes: number, smsCount: number, dataUsageMB: number, recordedAt: string } } | { valid: false, errors: Array<{ field: string, message: string }> }}
 */
export function validateUsagePayload(payload) {
  const errors = [];

  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return {
      valid: false,
      errors: [{ field: "body", message: "Request body must be a JSON object." }]
    };
  }

  const rawSubscriberId = payload.subscriberId;
  let subscriberId = "";
  if (typeof rawSubscriberId !== "string" || rawSubscriberId.trim().length === 0) {
    errors.push({
      field: "subscriberId",
      message: "subscriberId is required and must be a non-empty string."
    });
  } else {
    subscriberId = rawSubscriberId.trim();
    if (subscriberId.length > 64) {
      errors.push({
        field: "subscriberId",
        message: "subscriberId must not exceed 64 characters."
      });
    }
  }

  const { callMinutes, smsCount, dataUsageMB, recordedAt } = payload;

  if (typeof callMinutes !== "number" || !Number.isFinite(callMinutes) || callMinutes < 0) {
    errors.push({
      field: "callMinutes",
      message: "callMinutes is required and must be a finite number >= 0."
    });
  }

  if (typeof smsCount !== "number" || !Number.isInteger(smsCount) || smsCount < 0) {
    errors.push({
      field: "smsCount",
      message: "smsCount is required and must be an integer >= 0."
    });
  }

  if (typeof dataUsageMB !== "number" || !Number.isFinite(dataUsageMB) || dataUsageMB < 0) {
    errors.push({
      field: "dataUsageMB",
      message: "dataUsageMB is required and must be a finite number >= 0."
    });
  }

  let normalizedRecordedAt = new Date().toISOString();
  if (recordedAt !== undefined) {
    if (typeof recordedAt !== "string" || Number.isNaN(Date.parse(recordedAt))) {
      errors.push({
        field: "recordedAt",
        message: "recordedAt, when provided, must be a valid ISO-8601 date string."
      });
    } else {
      normalizedRecordedAt = new Date(recordedAt).toISOString();
    }
  }

  if (errors.length > 0) {
    return { valid: false, errors };
  }

  return {
    valid: true,
    data: {
      subscriberId,
      callMinutes,
      smsCount,
      dataUsageMB,
      recordedAt: normalizedRecordedAt
    }
  };
}

/**
 * Validates and normalizes query parameters for listing usage records.
 *
 * @param {Record<string, unknown>} query
 * @returns {{ valid: true, filters: { subscriberId?: string, order: "asc" | "desc", limit: number | null, offset: number } } | { valid: false, errors: Array<{ field: string, message: string }> }}
 */
export function validateListQuery(query = {}) {
  const errors = [];

  let subscriberId;
  if (query.subscriberId !== undefined && String(query.subscriberId).trim() !== "") {
    subscriberId = String(query.subscriberId).trim();
  }

  let order = "desc";
  if (query.order !== undefined && query.order !== "") {
    const normalizedOrder = String(query.order).toLowerCase();
    if (normalizedOrder !== "asc" && normalizedOrder !== "desc") {
      errors.push({
        field: "order",
        message: "order must be either 'asc' or 'desc'."
      });
    } else {
      order = normalizedOrder;
    }
  }

  let limit = null;
  if (query.limit !== undefined && query.limit !== "") {
    const parsedLimit = Number(query.limit);
    if (!Number.isInteger(parsedLimit) || parsedLimit < 1 || parsedLimit > 1000) {
      errors.push({
        field: "limit",
        message: "limit must be an integer between 1 and 1000."
      });
    } else {
      limit = parsedLimit;
    }
  }

  let offset = 0;
  if (query.offset !== undefined && query.offset !== "") {
    const parsedOffset = Number(query.offset);
    if (!Number.isInteger(parsedOffset) || parsedOffset < 0) {
      errors.push({
        field: "offset",
        message: "offset must be an integer >= 0."
      });
    } else {
      offset = parsedOffset;
    }
  }

  if (errors.length > 0) {
    return { valid: false, errors };
  }

  return {
    valid: true,
    filters: { subscriberId, order, limit, offset }
  };
}
