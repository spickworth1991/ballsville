import { spawnSync } from "node:child_process";
import path from "node:path";

const node = process.execPath;
const wranglerCli = path.resolve("node_modules/wrangler/bin/wrangler.js");
const sharedEnv = {
  ...process.env,
  POLL_DEVICE_SECRET: process.env.POLL_DEVICE_SECRET || "ballsville-local-polls-device-secret",
  XDG_CONFIG_HOME: process.env.XDG_CONFIG_HOME || path.resolve(".wrangler/config"),
};

console.log("Initializing the local polls database…");
const migration = spawnSync(node, [wranglerCli, "d1", "migrations", "apply", "ballsville-polls", "--local"], {
  stdio: "inherit",
  env: sharedEnv,
});
if (migration.status !== 0) process.exit(migration.status || 1);

console.log("Starting Ballsville with local Admin access…");
console.log("The browser will open the Admin login. For the first local run:");
console.log("  1. Select Create account and choose a 12+ character password.");
console.log("  2. Open the local approval link shown after submitting.");
console.log("  3. Approve the account, sign in, and open /admin/polls.");
console.log("Local accounts and votes stay separate from production.\n");

const launcher = spawnSync(node, [path.resolve("script/dev-auth.mjs"), "admin"], {
  stdio: "inherit",
  env: sharedEnv,
});
process.exit(launcher.status || 0);
