import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { staticScan } from "./lib/flightCheck.js";
import { lintSkill } from "./lib/lint.js";
import { harnessTools } from "./tools/harness.js";

// The same samples run in every ModelBound tool, so they can't disagree about a file.
type Sample = { name: string; content: string; blocking: string[]; warnings: string[] };
const samples: Sample[] = JSON.parse(readFileSync("test/samples.json", "utf8")).map((s: Sample) => ({ ...s, content: s.content.replace("{{FAKE_KEY}}", "sk-" + "a".repeat(24)) }));

for (const s of samples) test(`sample: ${s.name}`, () => {
  const { findings } = staticScan(s.content);
  assert.deepEqual(findings.filter((f) => f.severity === "blocking").map((f) => f.id), s.blocking);
  assert.deepEqual(findings.filter((f) => f.severity === "warning").map((f) => f.id), s.warnings);
  assert.equal(lintSkill(s.content).ok, s.blocking.length === 0, "lint agrees with the safety check");
});

test("check_harness reads a local file with no account", async () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), "modelbound mcp "));
  writeFileSync(path.join(dir, "a.md"), samples.find((s) => s.name === "destructive command")!.content);
  const [tool] = harnessTools(null);
  const r = await tool.handler({ path: "a.md" }, { cwd: dir }) as { ready: boolean; blocking: unknown[] };
  assert.equal(r.ready, false);
  assert.ok(r.blocking.length > 0);
  await assert.rejects(() => tool.handler({ skill_id: "some-skill" }, { cwd: dir }), /needs a plan/);
});
