#!/usr/bin/env node
import { argv, exit } from "node:process";

const [command, ...args] = argv.slice(2);
const commands = {
  tokens: () => import("../src/cli/tokens.js"),
  fidelity: () => import("../src/cli/fidelity.js"),
  overflow: () => import("../src/cli/overflow.js"),
  migrate: () => import("../src/cli/migrate.js"),
  "check-legal": () => import("../src/cli/check-legal.js"),
  "check-external": () => import("../src/cli/check-external.js"),
};

if (!commands[command]) {
  console.error(`Usage : site-tooling <${Object.keys(commands).join("|")}> [options]`);
  exit(2);
}
const { run } = await commands[command]();
exit((await run(args)) ?? 0);
