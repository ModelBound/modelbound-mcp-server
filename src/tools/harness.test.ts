import assert from "node:assert/strict";
import test from "node:test";
import { CloudClient } from "../proxy.js";
import { harnessTools } from "./harness.js";

const cloud = (data: Record<string, unknown>) => ({ callToolData: async (name: string) => (name === "get_skill" ? { skill_id: "id" } : data) }) as unknown as CloudClient;
const check = (data: Record<string, unknown>) => harnessTools(cloud(data))[0].handler({ skill_id: "demo" }) as Promise<{ status: string; ready: boolean; cautions?: unknown[] }>;

test("a skill that was never tested is not ready", async () => {
  const r = await check({ cleared: false, status: "unknown" });
  assert.equal(r.status, "unknown");
  assert.equal(r.ready, false);
});

test("passing checks alone are not ready until the platform clears the skill", async () => {
  assert.equal((await check({ status: "pass", cleared: false, pillars: { context: "pass" }, blocking: [] })).ready, false);
  assert.equal((await check({ status: "pass", cleared: true, pillars: { context: "pass" }, blocking: [] })).ready, true);
  assert.equal((await check({ status: "warn", cleared: false, pillars: { verification: "warn" }, blocking: [{ status: "warn" }] })).cautions?.length, 1);
});
