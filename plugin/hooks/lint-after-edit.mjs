// PostToolUse (Edit|Write|MultiEdit): format and lint the edited file, report what is left to Claude.
import { existsSync } from "node:fs";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { payload, siteRoot, block } from "./site.mjs";

const file = payload().tool_input?.file_path;
const root = file && siteRoot(file);
if (!root || /\/(node_modules|dist|\.astro)\//.test(file) || !existsSync(file)) process.exit(0);

const bin = (name) => join(root, "node_modules", ".bin", name);
const run = (name, args) => {
  if (!existsSync(bin(name))) return "";
  const r = spawnSync(bin(name), args, { cwd: root, encoding: "utf8" });
  return r.status === 0 ? "" : `${name} :\n${(r.stdout + r.stderr).trim()}`;
};

const problems = [];
if (/\.(astro|css|m?[jt]s|json|md)$/.test(file)) run("prettier", ["--write", "--log-level", "warn", file]);
if (/\.(astro|css)$/.test(file)) problems.push(run("stylelint", ["--fix", file]));
if (/\.(astro|m?[jt]s)$/.test(file)) problems.push(run("eslint", ["--fix", file]));

const report = problems.filter(Boolean).join("\n\n");
if (report) block(`Erreurs de lint restantes après correction automatique :\n${report}`);
