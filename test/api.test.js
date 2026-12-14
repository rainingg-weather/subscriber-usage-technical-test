import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, test } from "node:test";
import { createApp } from "../src/app.js";

describe("Subscriber Usage API", () => {
  let server;
  let baseUrl;

  beforeEach(async () => {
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
  });

  test("GET /api/health reports service health and recordCount", async () => {
    const res = await fetch(`${baseUrl}/api/health`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.status, "ok");
    assert.equal(body.recordCount, 0);
  });

  test("POST /api/usage records valid usage and GET /api/usage retrieves it", async () => {
    const createRes = await fetch(`${baseUrl}/api/usage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        subscriberId: "SUB01",
        callMinutes: 40,
        smsCount: 10,
        dataUsageMB: 1500
      })
    });

    assert.equal(createRes.status, 201);
    const created = await createRes.json();
    assert.equal(created.success, true);
    assert.equal(created.data.subscriberId, "SUB01");
    assert.equal(created.data.callMinutes, 40);
    assert.equal(created.data.smsCount, 10);
    assert.equal(created.data.dataUsageMB, 1500);
    assert.ok(created.data.id);
    assert.ok(created.data.recordedAt);

    const listRes = await fetch(`${baseUrl}/api/usage`);
    assert.equal(listRes.status, 200);
    const listed = await listRes.json();
    assert.equal(listed.data.length, 1);
    assert.equal(listed.meta.totalMatching, 1);
    assert.deepEqual(listed.meta.summary, {
      recordCount: 1,
      totalCallMinutes: 40,
      totalSmsCount: 10,
      totalDataUsageMB: 1500
    });
  });

  test("POST /api/usage rejects invalid payloads and malformed JSON", async () => {
    const invalidPayloadRes = await fetch(`${baseUrl}/api/usage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        subscriberId: "   ",
        callMinutes: -5,
        smsCount: 1.5,
        dataUsageMB: "abc"
      })
    });
    assert.equal(invalidPayloadRes.status, 400);
    const invalidBody = await invalidPayloadRes.json();
    assert.equal(invalidBody.success, false);
    assert.equal(invalidBody.error.code, "VALIDATION_ERROR");
    assert.equal(invalidBody.error.details.length, 4);

    const malformedJsonRes = await fetch(`${baseUrl}/api/usage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{bad-json"
    });
    assert.equal(malformedJsonRes.status, 400);
    const malformedBody = await malformedJsonRes.json();
    assert.equal(malformedBody.error.code, "INVALID_JSON");
  });

  test("GET /api/usage supports filtering, sorting, and pagination", async () => {
    const records = [
      {
        subscriberId: "SUB01",
        callMinutes: 40,
        smsCount: 10,
        dataUsageMB: 1500,
        recordedAt: "2025-08-01T01:00:00.000Z"
      },
      {
        subscriberId: "SUB02",
        callMinutes: 90,
        smsCount: 20,
        dataUsageMB: 6000,
        recordedAt: "2025-08-01T02:00:00.000Z"
      },
      {
        subscriberId: "SUB01",
        callMinutes: 35,
        smsCount: 8,
        dataUsageMB: 1200,
        recordedAt: "2025-08-01T05:00:00.000Z"
      }
    ];

    for (const item of records) {
      await fetch(`${baseUrl}/api/usage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(item)
      });
    }

    const filteredRes = await fetch(`${baseUrl}/api/usage?subscriberId=SUB01&order=asc`);
    assert.equal(filteredRes.status, 200);
    const filtered = await filteredRes.json();
    assert.equal(filtered.data.length, 2);
    assert.equal(filtered.data[0].callMinutes, 40);
    assert.equal(filtered.data[1].callMinutes, 35);
    assert.equal(filtered.meta.summary.totalDataUsageMB, 2700);

    const pagedRes = await fetch(`${baseUrl}/api/usage?order=asc&limit=1&offset=1`);
    assert.equal(pagedRes.status, 200);
    const paged = await pagedRes.json();
    assert.equal(paged.data.length, 1);
    assert.equal(paged.data[0].subscriberId, "SUB02");
    assert.equal(paged.meta.totalMatching, 3);
  });

  test("GET /api/usage/summary and /api/usage/subscribers/:id return aggregated data", async () => {
    const seedInputs = [
      { subscriberId: "SUB01", callMinutes: 40, smsCount: 10, dataUsageMB: 1500 },
      { subscriberId: "SUB02", callMinutes: 90, smsCount: 20, dataUsageMB: 6000 },
      { subscriberId: "SUB01", callMinutes: 35, smsCount: 8, dataUsageMB: 1200 }
    ];

    for (const item of seedInputs) {
      await fetch(`${baseUrl}/api/usage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(item)
      });
    }

    const summaryRes = await fetch(`${baseUrl}/api/usage/summary`);
    assert.equal(summaryRes.status, 200);
    const summary = await summaryRes.json();
    assert.equal(summary.meta.subscriberCount, 2);
    assert.equal(summary.meta.totalDataUsageMB, 8700);
    assert.equal(summary.data[0].subscriberId, "SUB02");
    assert.equal(summary.data[1].subscriberId, "SUB01");
    assert.equal(summary.data[1].totalDataUsageMB, 2700);

    const subRes = await fetch(`${baseUrl}/api/usage/subscribers/SUB01`);
    assert.equal(subRes.status, 200);
    const subBody = await subRes.json();
    assert.equal(subBody.meta.subscriberId, "SUB01");
    assert.equal(subBody.data.length, 2);

    const missingRes = await fetch(`${baseUrl}/api/usage/subscribers/SUB999`);
    assert.equal(missingRes.status, 404);
  });

  test("serves static frontend dashboard at / and returns JSON 404 for unknown API paths", async () => {
    const htmlRes = await fetch(`${baseUrl}/`);
    assert.equal(htmlRes.status, 200);
    assert.match(htmlRes.headers.get("content-type") || "", /text\/html/);

    const unknownApiRes = await fetch(`${baseUrl}/api/does-not-exist`);
    assert.equal(unknownApiRes.status, 404);
    const body = await unknownApiRes.json();
    assert.equal(body.error.code, "ROUTE_NOT_FOUND");
  });
});
