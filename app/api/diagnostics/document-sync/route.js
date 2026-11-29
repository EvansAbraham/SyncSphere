import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";

const ALLOWED_EVENTS = new Set([
  "editor_session_setup", "editor_session_blocked", "editorjs_initialization_start",
  "editorjs_ready", "editorjs_initialization_failure", "firestore_listener_start",
  "firestore_snapshot_received", "snapshot_render_decision", "firestore_snapshot_no_coordinator",
  "document_output_parse_success", "document_output_parse_failure", "editorjs_render_start",
  "editorjs_render_success", "editorjs_render_failure", "snapshot_render_queue_failure",
  "firestore_listener_failure", "editor_initial_snapshot_render_rejected",
  "editor_snapshot_render_rejected", "editor_initial_snapshot_ready",
  "editor_ready_empty_snapshot", "editor_ready_without_output",
  "firestore_snapshot_ignored_inactive", "editorjs_ready_after_inactive_session",
  "editor_session_cleanup", "editor_session_cleanup_blocked",
]);
const SAFE_ERROR_NAMES = new Set(["Error","FirebaseError","TypeError","SyntaxError","AbortError","UnknownError"]);
const SAFE_ERROR_CODES = /^[a-z0-9/-]{1,80}$/;
const RESPONSE_HEADERS = { "Cache-Control":"no-store, private", "X-Content-Type-Options":"nosniff" };
const rateBuckets = new Map();
const LIMIT = 120;
const WINDOW_MS = 60_000;

function reject(status) { return new NextResponse(null, { status, headers: RESPONSE_HEADERS }); }
function isSameOrigin(request) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  if (!origin || !host) return false;
  try {
    const url = new URL(origin);
    const secure = url.protocol === "https:" || (url.protocol === "http:" && /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host));
    return secure && url.host === host && (!request.headers.get("sec-fetch-site") || request.headers.get("sec-fetch-site") === "same-origin");
  } catch { return false; }
}
function sanitize(event, details) {
  const safe = { event };
  const boolKeys = ["clerkUserPresent","documentIdPresent","exists","fromCache","hasPendingWrites","outputPresent","initial","shouldRender","hasLocalChanges","isLocalWrite","snapshotExists","editorInitialized"];
  for (const key of boolKeys) if (typeof details?.[key] === "boolean") safe[key] = details[key];
  const numberKeys = ["blockCount","outputLength"];
  for (const key of numberKeys) if (Number.isInteger(details?.[key]) && details[key] >= 0 && details[key] <= 1000000) safe[key] = details[key];
  if (["editor_session_setup"].includes(event) && ["loading","authenticated","signed-out","error"].includes(details?.bridgeStatus)) safe.bridgeStatus = details.bridgeStatus;
  if (typeof details?.reason === "string" && ["firebase_auth_not_ready","clerk_user_missing","document_id_missing"].includes(details.reason)) safe.reason = details.reason;
  if (typeof details?.errorName === "string" && SAFE_ERROR_NAMES.has(details.errorName)) safe.errorName = details.errorName;
  if (details?.errorCode === null) safe.errorCode = null;
  else if (typeof details?.errorCode === "string" && SAFE_ERROR_CODES.test(details.errorCode)) safe.errorCode = details.errorCode;
  return safe;
}
export async function POST(request) {
  if (!isSameOrigin(request)) return reject(403);
  let userId;
  try { ({ userId } = await auth()); } catch { return reject(401); }
  if (!userId) return reject(401);
  let raw;
  try { raw = await request.text(); } catch { return reject(400); }
  if (raw.length > 2048) return reject(413);
  let payload;
  try { payload = JSON.parse(raw); } catch { return reject(400); }
  if (!payload || typeof payload !== "object" || Array.isArray(payload) ||
      Object.keys(payload).some((k) => !["event","details"].includes(k)) ||
      !ALLOWED_EVENTS.has(payload.event) || !payload.details || typeof payload.details !== "object" || Array.isArray(payload.details)) return reject(400);
  const now = Date.now();
  const bucket = rateBuckets.get(userId);
  if (!bucket || now - bucket.start >= WINDOW_MS) rateBuckets.set(userId, { start: now, count: 1 });
  else if (bucket.count >= LIMIT) return reject(429);
  else bucket.count++;
  const event = sanitize(payload.event, payload.details);
  console.info("[DocumentSyncTraceServer]", { diagnosticVersion: 1, ...event });
  return new NextResponse(null, { status: 204, headers: RESPONSE_HEADERS });
}
