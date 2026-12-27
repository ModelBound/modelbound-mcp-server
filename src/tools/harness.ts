import { readFileSync } from "node:fs";
import path from "node:path";
import { localHarness } from "../lib/localHarness.js";
import { CloudClient } from "../proxy.js";

const requireCloud = (client: CloudClient | null): CloudClient => {
  if (!client) {
    throw new Error(
      "This tool uses the ModelBound platform, which needs a plan and MODELBOUND_API_KEY. See https://modelbound.co/platform. The skills.* tools and check_harness with a path work without one.",
    );
  }
  return client;
};

/**
 * The agent harness gate.
 *
 * Before an agent uses a skill unattended it should know whether the skill has
 * cleared the four harness pillars: context, permissions, guardrails, verification.
 * A local file is checked offline; a library skill uses the platform's own answer. No model call.
 */
export function harnessTools(client: CloudClient | null) {
  return [
    {
      name: "check_harness",
      description:
        "Check whether a skill is safe to run unattended. Pass `path` for a local file (offline) or `skill_id` for a library skill. Returns pass/warn/fail across context, permissions, guardrails and verification, with the reasons for anything blocking. Call this before using a skill for a task you will not review.",
      inputSchema: {
        type: "object",
        properties: {
          path: { type: "string", description: "A local skill file, relative to the workspace. Checked offline, no account needed." },
          skill_id: { type: "string", description: "Skill UUID or slug in the ModelBound library. Needs MODELBOUND_API_KEY." },
        },
      },
      handler: async (args: { skill_id?: string; path?: string }, ctx?: { cwd: string }) => {
        if (args.path) {
          const r = localHarness(readFileSync(path.resolve(ctx?.cwd ?? process.cwd(), args.path), "utf8"));
          return { status: r.status, ready: r.ready, summary: r.summary, pillars: r.pillars, blocking: r.checks.filter((c) => c.status === "fail"), cautions: r.checks.filter((c) => c.status === "warn") };
        }
        if (!args.skill_id) throw new Error("Pass `path` for a local skill file, or `skill_id` for one in your library.");
        const cloud = requireCloud(client);
        const uuid = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(args.skill_id);
        const id = uuid ? args.skill_id : (await cloud.callToolData("get_skill", { skill_id: args.skill_id })).skill_id;
        if (!id) throw new Error(`No skill called ${args.skill_id} in your library.`);
        const r: any = await cloud.callToolData("check_harness", { skill_id: id });
        if (!r.pillars) {
          return {
            status: "unknown",
            ready: false,
            message:
              "No harness result yet. Run the skill pipeline (mb pipeline, or Test & Optimize in the app) to evaluate it.",
          };
        }
        const checks: { status: string }[] = r.blocking ?? [];
        return {
          status: r.status,
          ready: r.cleared === true,
          score: r.score,
          pillars: r.pillars,
          blocking: checks.filter((c) => c.status === "fail"),
          cautions: checks.filter((c) => c.status === "warn"),
          evidence: r.evidence,
        };
      },
    },
  ];
}
