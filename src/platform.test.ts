import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, test } from "node:test";
import { ALL_ADAPTERS } from "./adapters/index.js";
import { CloudClient } from "./proxy.js";
import { allMcpTools } from "./toolRegistry.js";

// The platform tools against the answers the real server gives. A trial and older plans look like any plan here.
const NO_PLAN = "This uses the ModelBound platform, which needs a plan. Local checks work without an account. See https://modelbound.co/platform";
const ID = "11111111-1111-4111-8111-111111111111";
const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; });
const dir = mkdtempSync(path.join(os.tmpdir(), "modelbound mcp platform "));
const tools = allMcpTools(new CloudClient("mb_live_test"));
const run = (name: string, args: unknown): Promise<any> => (tools.find((t) => t.name === name)!.handler as any)(args, { cwd: dir });
const answer = (status: number, body: unknown) => { globalThis.fetch = async () => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } }); };
const result = (data: Record<string, unknown>, isError = false) => ({ jsonrpc: "2.0", id: 1, result: { content: [{ type: "text", text: isError ? `[MCP_ERROR] ${data.error}: ${data.message}\nDO NOT write this` : JSON.stringify(data) }], structuredContent: data, ...(isError ? { isError } : {}) } });
const CALLS: [string, unknown][] = [["cloud.pullSkill", { slug: "demo" }], ["cloud.pushSkill", { slug: "demo", body_md: "x" }], ["check_harness", { skill_id: "demo" }]];

test("with a plan the platform tools return their data", async () => {
  answer(200, result({ skill_id: ID, body_md: "# Hi" }));
  assert.equal((await run("cloud.pullSkill", { slug: "demo" })).body_md, "# Hi");
  answer(200, result({ skill_id: ID, cleared: false, status: "fail", score: 60, pillars: { permissions: "fail" }, blocking: [{ label: "Write tools need approval", status: "fail" }] }));
  const h = await run("check_harness", { skill_id: "demo" });
  assert.equal(h.ready, false);
  assert.equal(h.blocking.length, 1);
});
for (const [name, status, body, says] of [
  ["no plan", 200, result({ error: "plan_required", message: NO_PLAN }, true), new RegExp(`^${NO_PLAN}$`)],
  ["rejected key", 401, { error: "invalid_token" }, /didn't accept MODELBOUND_API_KEY/],
  ["outage", 503, { error: "temporarily_unavailable", error_description: "Account data is temporarily unavailable. Try again in a moment." }, /temporarily unavailable/],
] as const) test(`${name}: the agent gets the reason, never a result`, async () => {
  answer(status, body);
  for (const [tool, args] of CALLS) await assert.rejects(run(tool, args), (e: Error) => says.test(e.message), tool);
});
test("no connection: names the tools that still work", async () => {
  globalThis.fetch = async () => { throw new TypeError("fetch failed"); };
  for (const [tool, args] of CALLS) await assert.rejects(run(tool, args), /Couldn't reach ModelBound\. The skills\.\* tools/, tool);
});

test("converting between any two formats and back keeps every word", async () => {
  const raw = readFileSync("test/samples.json", "utf8");
  const skill = JSON.parse(raw).find((s: { name: string }) => s.name === "safe").content as string;
  const body = `${skill}\n## Unusual text\n\n\`\`\`yaml\nkey: "value"  # not front matter\n---\n\`\`\`\n\n| a | b |\n|---|---|\n| é | 日本 |\n`;
  for (const from of ALL_ADAPTERS) for (const to of ALL_ADAPTERS) {
    writeFileSync(path.join(dir, "in.md"), body);
    await run("skills.convert", { path: "in.md", from: from.id, to: to.id, outPath: "out.md" });
    const back = await run("skills.convert", { path: "out.md", from: to.id, to: from.id });
    assert.deepEqual(from.toCanonical(back.contents), from.toCanonical(body), `${from.id} to ${to.id}`);
  }
});
