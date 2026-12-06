import { pollNetworkIdentity } from "../functions/_lib/polls.js";
import { networkVoteDecision } from "../functions/api/polls/vote.js";

const now = Date.parse("2026-12-05T18:00:00.000Z");
const oldest = "2026-12-05T17:10:00.000Z";
for (const accepted of [0, 1, 2]) {
  if (networkVoteDecision({ accepted, oldest, now }).action !== "accepted") throw new Error(`Normal network activity was blocked at ${accepted} prior votes.`);
}
for (const accepted of [3, 4]) {
  const decision = networkVoteDecision({ accepted, oldest, now });
  if (decision.action !== "flagged" || decision.riskLevel !== 1 || !decision.riskFlags.includes("shared_network_volume")) throw new Error(`Suspicious activity was not flagged at ${accepted} prior votes.`);
}
const throttled = networkVoteDecision({ accepted: 5, oldest, now });
if (throttled.action !== "throttled" || throttled.retryAfter !== 10 * 60) throw new Error("Continued network activity was not throttled for the remaining rolling window.");

const ip = "203.0.113.42";
const request = new Request("https://example.com/api/polls/vote", { headers: { "CF-Connecting-IP": ip } });
const env = { POLL_DEVICE_SECRET: "local-test-secret-not-used-in-production" };
const first = await pollNetworkIdentity(request, env);
const second = await pollNetworkIdentity(request, env);
if (!first || first !== second || first.includes(ip) || first.length !== 64) throw new Error("Network identity was not stored as a stable one-way SHA-256 hash.");
const missing = await pollNetworkIdentity(new Request("http://localhost/api/polls/vote"), env);
if (missing !== null) throw new Error("Missing Cloudflare IP headers should disable the network rule locally.");

console.log("Poll network flagging, throttling, retry timing, and hashed-only identity passed.");
