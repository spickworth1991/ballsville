import { createStreamSession, streamSessionCookie } from "../functions/_lib/streamAuth.js";
import { onRequestPost } from "../functions/api/stream/refresh.js";

let updatedAt = new Date().toISOString();
const bucket = {
  async get() {
    return { async json() { return { updatedAt }; } };
  },
};
const env = {
  ADMIN_BUCKET: bucket,
  STREAM_AUTH_SECRET: "local-stream-refresh-test-secret-that-is-not-production",
  GITHUB_REPO: "owner/repo",
  GH_WORKFLOW_TOKEN: "test-token",
};
const session = await createStreamSession(env, { username: "stream_test", name: "stream_test" });
const cookie = streamSessionCookie(session, undefined, false).split(";")[0];
const request = () => new Request("http://localhost/api/stream/refresh", { method: "POST", headers: { cookie, "content-type": "application/json" }, body: JSON.stringify({ kind: "injuries" }) });
const originalFetch = globalThis.fetch;
let dispatches = 0;
globalThis.fetch = async () => { dispatches += 1; return new Response(null, { status: 204 }); };

try {
  let response = await onRequestPost({ request: request(), env });
  let body = await response.json();
  if (!response.ok || body.queued !== false || body.reason !== "recent_snapshot" || dispatches !== 0) throw new Error("A recent Injury Report did not suppress the duplicate workflow dispatch.");

  updatedAt = new Date(Date.now() - 16 * 60 * 1000).toISOString();
  response = await onRequestPost({ request: request(), env });
  body = await response.json();
  if (!response.ok || body.queued !== true || dispatches !== 1) throw new Error("An eligible Injury Report refresh was not dispatched.");
  console.log("Stream Injury Report refresh cooldown and eligible dispatch passed.");
} finally {
  globalThis.fetch = originalFetch;
}
