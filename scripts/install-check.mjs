// Packs this package, installs it in an empty folder with a space in its name, and runs it there
// with no account. Works the same on macOS, Windows and Linux.
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";

const windows = process.platform === "win32";
const npm = (args, cwd) => execFileSync("npm", args, { cwd, encoding: "utf8", shell: windows, stdio: ["ignore", "pipe", "inherit"] });
const { name, version } = JSON.parse(readFileSync("package.json", "utf8"));
const root = mkdtempSync(path.join(os.tmpdir(), "modelbound install "));
const project = path.join(root, "my project");
mkdirSync(project);
const [pack] = JSON.parse(npm(["pack", "--json", "--silent"], process.cwd()).replace(/^[^[]*/, ""));
writeFileSync(path.join(project, "package.json"), JSON.stringify({ private: true, dependencies: { [name]: `file:${path.resolve(pack.filename).replaceAll("\\", "/")}` } }));
npm(["install", "--no-audit", "--no-fund", "--silent"], project);

const samples = JSON.parse(readFileSync("test/samples.json", "utf8"));
const content = (n) => samples.find((s) => s.name === n).content;
writeFileSync(path.join(project, "safe.md"), content("safe"));
writeFileSync(path.join(project, "unsafe.md"), content("destructive command"));
const env = { ...process.env, HOME: root, USERPROFILE: root, MODELBOUND_API_KEY: "", MODELBOUND_API_URL: "http://127.0.0.1:9", NO_COLOR: "1" };
const run = (args) => {
  const bin = path.join(project, "node_modules", ".bin", `modelbound-mcp${windows ? ".cmd" : ""}`);
  const r = spawnSync(windows ? `"${bin}"` : bin, args, { cwd: project, env, encoding: "utf8", shell: windows });
  return { status: r.status, out: `${r.stdout}${r.stderr}` };
};
let failed = 0;
const expect = (args, status, text) => {
  const r = run(args);
  const good = r.status === status && (!text || r.out.includes(text));
  if (!good) failed++;
  console.log(`${good ? "ok  " : "FAIL"} ${args.join(" ")} (exit ${r.status})${good ? "" : `\n${r.out}`}`);
};
expect(["--version"], 0, version);
expect(["lint", "safe.md"], 0, "OK");
expect(["lint", "unsafe.md"], 1, "Destructive shell command");
expect(["validate", "safe.md"], 0);
expect(["lint", "nope.md"], 2, "nope.md");
// An editor starts the server and talks to it over stdin.
{
  const ask = (id, method, params) => JSON.stringify({ jsonrpc: "2.0", ...(id ? { id } : {}), method, params }) + "\n";
  // Every tool that works without an account, called the way Claude and Cursor call it.
  const calls = [
    ["skills.flightCheck", { path: "unsafe.md" }, "AGY001"],
    ["ide.detectLayout", {}, ""],
    ["skills.listLocal", {}, ""],
    ["skills.readLocal", { path: "safe.md" }, "description"],
    ["skills.writeLocal", { path: "written.md", contents: content("safe") }, "written.md"],
    ["skills.lint", { path: "safe.md" }, "ok"],
    ["skills.validateFormat", { path: "safe.md" }, ""],
    ["skills.convert", { path: "safe.md", from: "cursor", to: "claude" }, "description"],
    ["skills.diff", { path: "safe.md", slug: "safe" }, "local_only"],
    ["skills.scaffold", { name: "new-skill", description: "Use when testing the install.", path: "new-skill.md" }, "new-skill"],
    ["skills.checks", { path: "safe.md" }, ""],
    ["skills.reviewRequest", { path: "written.md" }, ""],
    ["skills.reviewStatus", { path: "written.md" }, ""],
    ["skills.reviewApprove", { path: "written.md", reviewed_by: "me" }, ""],
    ["skills.reviewGate", { path: "written.md" }, ""],
    ["skills.reviewReject", { path: "written.md", reviewed_by: "me", notes: "no" }, ""],
    ["check_harness", { path: "unsafe.md" }, "permissions"],
  ];
  const last = calls.length + 2;
  const answer = await new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [path.join(project, "node_modules", name, "dist", "cli.js")], { cwd: project, env });
    let out = "";
    const timer = setTimeout(() => { child.kill(); reject(new Error(`the server didn't answer: ${out}`)); }, 20_000);
    const send = (n) => (n === 2 ? child.stdin.write(ask(2, "tools/list", {})) : child.stdin.write(ask(n, "tools/call", { name: calls[n - 3][0], arguments: calls[n - 3][1] })));
    let next = 2;
    child.stdout.on("data", (d) => {
      out += d;
      while (next <= last && out.split("\n").slice(0, -1).some((l) => l.includes(`"id":${next}}`) || l.includes(`"id":${next},`))) {
        if (next === last) { clearTimeout(timer); child.kill(); resolve(out); }
        else send(next + 1);
        next++;
      }
    });
    child.stdin.write(ask(1, "initialize", { protocolVersion: "2024-11-05", capabilities: {}, clientInfo: { name: "install-check", version: "1" } }));
    child.stdin.write(ask(0, "notifications/initialized", {}));
    send(2);
  });
  const replies = answer.trim().split("\n").map((l) => JSON.parse(l));
  calls.forEach(([tool, , text], i) => {
    const { result } = replies.find((r) => r.id === i + 3);
    const good = !result.isError && result.content[0].text.includes(text);
    if (!good) failed++;
    console.log(`${good ? "ok  " : "FAIL"} ${tool}${good ? "" : ` ${result.content[0].text}`}`);
  });
  const good = answer.includes("skills.lint");
  if (!good) failed++;
  console.log(`${good ? "ok  " : "FAIL"} the server lists its tools${good ? "" : `\n${answer}`}`);
}
if (failed) process.exit(1);
console.log(`${name} ${version} installs and runs with no account`);
