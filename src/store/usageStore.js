import { randomUUID } from "node:crypto";
import { summarizeUsage } from "../utils/usageCalculator.js";

/**
 * Sample initial records mirroring the Q3 dataset (WIB timestamps converted to UTC ISO strings).
 */
const INITIAL_SAMPLE_RECORDS = [
  {
    subscriberId: "SUB01",
    callMinutes: 40,
    smsCount: 10,
    dataUsageMB: 1500,
    recordedAt: "2025-08-01T01:00:00.000Z"
  },
  {
    subscriberId: "SUB01",
    callMinutes: 35,
    smsCount: 8,
    dataUsageMB: 1200,
    recordedAt: "2025-08-01T05:00:00.000Z"
  },
  {
    subscriberId: "SUB02",
    callMinutes: 90,
    smsCount: 20,
    dataUsageMB: 6000,
    recordedAt: "2025-08-01T01:00:00.000Z"
  },
  {
    subscriberId: "SUB02",
    callMinutes: 85,
    smsCount: 18,
    dataUsageMB: 5800,
    recordedAt: "2025-08-01T05:00:00.000Z"
  },
  {
    subscriberId: "SUB03",
    callMinutes: 20,
    smsCount: 5,
    dataUsageMB: 500,
    recordedAt: "2025-08-01T01:00:00.000Z"
  },
  {
    subscriberId: "SUB04",
    callMinutes: 150,
    smsCount: 30,
    dataUsageMB: 9000,
    recordedAt: "2025-08-01T01:00:00.000Z"
  },
  {
    subscriberId: "SUB05",
    callMinutes: 70,
    smsCount: 15,
    dataUsageMB: 5000,
    recordedAt: "2025-08-01T01:00:00.000Z"
  },
  {
    subscriberId: "SUB06",
    callMinutes: 25,
    smsCount: 6,
    dataUsageMB: 700,
    recordedAt: "2025-08-01T01:00:00.000Z"
  }
];

/**
 * Creates an isolated in-memory subscriber usage store.
 *
 * @param {{ seed?: boolean }} [options]
 */
export function createUsageStore({ seed = false } = {}) {
  /** @type {Array<{ id: string, subscriberId: string, callMinutes: number, smsCount: number, dataUsageMB: number, recordedAt: string }>} */
  const records = [];

  if (seed) {
    for (const sample of INITIAL_SAMPLE_RECORDS) {
      records.push({ id: randomUUID(), ...sample });
    }
  }

  function sortRecords(list, order) {
    const direction = order === "asc" ? 1 : -1;
    return list
      .map((item, idx) => ({ item, idx }))
      .sort((a, b) => {
        const timeDiff = Date.parse(a.item.recordedAt) - Date.parse(b.item.recordedAt);
        if (timeDiff !== 0) {
          return timeDiff * direction;
        }
        return (a.idx - b.idx) * direction;
      })
      .map(({ item }) => ({ ...item }));
  }

  return {
    /**
     * Records a new subscriber usage entry.
     */
    recordUsage({ subscriberId, callMinutes, smsCount, dataUsageMB, recordedAt }) {
      const entry = {
        id: randomUUID(),
        subscriberId,
        callMinutes,
        smsCount,
        dataUsageMB,
        recordedAt: recordedAt || new Date().toISOString()
      };
      records.push(entry);
      return { ...entry };
    },

    /**
     * Lists usage records with optional subscriberId filtering, sorting, and pagination.
     */
    listUsage({ subscriberId, order = "desc", limit = null, offset = 0 } = {}) {
      const filtered = subscriberId
        ? records.filter((record) => record.subscriberId === subscriberId)
        : records;

      const sorted = sortRecords(filtered, order);
      const summary = summarizeUsage(sorted);
      const paginated =
        limit === null ? sorted.slice(offset) : sorted.slice(offset, offset + limit);

      return {
        records: paginated,
        totalMatching: sorted.length,
        summary
      };
    },

    /**
     * Retrieves all usage records and aggregated summary for a specific subscriber.
     * Returns null when the subscriber has no recorded entries.
     */
    getSubscriberUsage(subscriberId) {
      const matching = records.filter((record) => record.subscriberId === subscriberId);
      if (matching.length === 0) {
        return null;
      }

      const sorted = sortRecords(matching, "desc");
      return {
        subscriberId,
        summary: summarizeUsage(sorted),
        records: sorted
      };
    },

    /**
     * Produces per-subscriber usage summaries sorted by totalDataUsageMB descending.
     */
    getSummaryBySubscriber() {
      const grouped = new Map();

      for (const record of records) {
        if (!grouped.has(record.subscriberId)) {
          grouped.set(record.subscriberId, []);
        }
        grouped.get(record.subscriberId).push(record);
      }

      const subscribers = Array.from(grouped.entries())
        .map(([subscriberId, subscriberRecords]) => {
          const summary = summarizeUsage(subscriberRecords);
          const latestRecord = sortRecords(subscriberRecords, "desc")[0];
          return {
            subscriberId,
            ...summary,
            lastRecordedAt: latestRecord.recordedAt
          };
        })
        .sort((a, b) => b.totalDataUsageMB - a.totalDataUsageMB);

      return {
        subscribers,
        totals: {
          subscriberCount: subscribers.length,
          ...summarizeUsage(records)
        }
      };
    },

    /**
     * Returns total number of stored records.
     */
    count() {
      return records.length;
    },

    /**
     * Removes all records from the in-memory store.
     */
    clear() {
      records.length = 0;
    }
  };
}
