import { Router } from "express";
import { validateListQuery, validateUsagePayload } from "../utils/validation.js";

/**
 * Creates the REST API router for subscriber usage endpoints.
 *
 * @param {ReturnType<import("../store/usageStore.js").createUsageStore>} store
 */
export function createUsageRouter(store) {
  const router = Router();

  router.get("/health", (_req, res) => {
    res.status(200).json({
      status: "ok",
      timestamp: new Date().toISOString(),
      uptimeSeconds: Number(process.uptime().toFixed(2)),
      recordCount: store.count()
    });
  });

  router.post("/usage", (req, res) => {
    const validation = validateUsagePayload(req.body);
    if (!validation.valid) {
      return res.status(400).json({
        success: false,
        error: {
          code: "VALIDATION_ERROR",
          message: "Invalid usage payload.",
          details: validation.errors
        }
      });
    }

    const created = store.recordUsage(validation.data);
    return res.status(201).json({
      success: true,
      data: created
    });
  });

  router.get("/usage", (req, res) => {
    const validation = validateListQuery(req.query);
    if (!validation.valid) {
      return res.status(400).json({
        success: false,
        error: {
          code: "VALIDATION_ERROR",
          message: "Invalid query parameters.",
          details: validation.errors
        }
      });
    }

    const { filters } = validation;
    const result = store.listUsage(filters);

    return res.status(200).json({
      success: true,
      data: result.records,
      meta: {
        count: result.records.length,
        totalMatching: result.totalMatching,
        order: filters.order,
        limit: filters.limit,
        offset: filters.offset,
        summary: result.summary
      }
    });
  });

  router.get("/usage/summary", (_req, res) => {
    const summary = store.getSummaryBySubscriber();
    return res.status(200).json({
      success: true,
      data: summary.subscribers,
      meta: summary.totals
    });
  });

  router.get("/usage/subscribers/:subscriberId", (req, res) => {
    const subscriberId = req.params.subscriberId?.trim();
    if (!subscriberId) {
      return res.status(400).json({
        success: false,
        error: {
          code: "VALIDATION_ERROR",
          message: "subscriberId path parameter is required."
        }
      });
    }

    const subscriberUsage = store.getSubscriberUsage(subscriberId);
    if (!subscriberUsage) {
      return res.status(404).json({
        success: false,
        error: {
          code: "NOT_FOUND",
          message: `No usage records found for subscriber '${subscriberId}'.`
        }
      });
    }

    return res.status(200).json({
      success: true,
      data: subscriberUsage.records,
      meta: {
        subscriberId: subscriberUsage.subscriberId,
        summary: subscriberUsage.summary
      }
    });
  });

  return router;
}
