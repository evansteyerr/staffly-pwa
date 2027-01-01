/** npm run demo : le site complet sur ton ordinateur, sans compte Supabase ni Brevo. */
import { spawn } from "node:child_process";
import { localEnv } from "./env-local.mjs";

const env = { ...process.env, ...localEnv };
const run = (args) => spawn(process.execPath, args, { stdio: "inherit", env });
const children = [
  run(["scripts/faux-services.mjs"]),
  run(["node_modules/next/dist/bin/next", "dev", "-p", "3100"]),
];
const stop = () => children.forEach((child) => child.kill());
children.forEach((child) => child.on("exit", stop));
process.on("SIGINT", stop);
console.log("\nStaffly : http://localhost:3100\nE-mails fictifs : http://localhost:4010/emails\n");
