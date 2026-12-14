import assert from "node:assert/strict";
import test from "node:test";
import { getTotalUsageMB, summarizeUsage } from "../src/utils/usageCalculator.js";

test("getTotalUsageMB returns 0 for an empty array", () => {
  assert.equal(getTotalUsageMB([]), 0);
});

test("getTotalUsageMB returns numeric total for a single record", () => {
  assert.equal(getTotalUsageMB([{ dataUsageMB: 1500 }]), 1500);
});

test("getTotalUsageMB sums multiple records accurately", () => {
  const records = [
    { subscriberId: "SUB01", dataUsageMB: 1500 },
    { subscriberId: "SUB01", dataUsageMB: 1200 },
    { subscriberId: "SUB02", dataUsageMB: 6000 }
  ];
  assert.equal(getTotalUsageMB(records), 8700);
});

test("getTotalUsageMB handles zero and decimal megabyte values", () => {
  assert.equal(
    getTotalUsageMB([{ dataUsageMB: 0 }, { dataUsageMB: 12.5 }, { dataUsageMB: 7.5 }]),
    20
  );
});

test("getTotalUsageMB throws TypeError for non-array or invalid record values", () => {
  assert.throws(() => getTotalUsageMB(null), TypeError);
  assert.throws(() => getTotalUsageMB(undefined), TypeError);
  assert.throws(() => getTotalUsageMB([{ dataUsageMB: "1500" }]), TypeError);
  assert.throws(() => getTotalUsageMB([{ dataUsageMB: Number.NaN }]), TypeError);
  assert.throws(() => getTotalUsageMB([{}]), TypeError);
});

test("summarizeUsage aggregates count, callMinutes, smsCount, and dataUsageMB", () => {
  const summary = summarizeUsage([
    { callMinutes: 40, smsCount: 10, dataUsageMB: 1500 },
    { callMinutes: 35, smsCount: 8, dataUsageMB: 1200 }
  ]);

  assert.deepEqual(summary, {
    recordCount: 2,
    totalCallMinutes: 75,
    totalSmsCount: 18,
    totalDataUsageMB: 2700
  });
});
