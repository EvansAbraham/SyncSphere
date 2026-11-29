import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";

const ALLOWED_STAGES = new Set(["identity_state","token_request","token_http_rejection","token_response_parse","token_missing","firebase_token_exchange","uid_verification"]);
const ALLOWED_ERROR_NAMES = new Set(["Error","FirebaseError","TypeError","SyntaxError","AbortError","UnknownError"]);
const RESPONSE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate, private",
  Pragma: "no-cache",
  "X-Content-Type-Options": "nosniff",
};
function reject(status = 403) { return new NextResponse(null, { status, headers: RESPONSE_HEADERS }); }
function isSameOriginRequest(request) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  if (!origin || !host) return false;
  try {
    const url = new URL(origin);
    if (url.protocol !== "https:" || url.host !== host) return false;
    const fetchSite = request.headers.get("sec-fetch-site");
    return !fetchSite || fetchSite === "same-origin";
  } catch { return false; }
}
export async function POST(request) {
  if (!isSameOriginRequest(request)) return reject(403);
  let userId;
  try { ({ userId } = await auth()); } catch { return reject(401); }
  if (!userId) return reject(401);
  let rawBody;
  try { rawBody = await request.text(); } catch { return reject(400); }
  if (rawBody.length > 2048) return reject(413);
  let payload;
  try { payload = JSON.parse(rawBody); } catch { return reject(400); }
  if (
    !payload || typeof payload !== "object" || Array.isArray(payload) ||
    Object.keys(payload).some((key) => !["stage","errorName","errorCode","httpStatus"].includes(key)) ||
    !ALLOWED_STAGES.has(payload.stage) || !ALLOWED_ERROR_NAMES.has(payload.errorName) ||
    (payload.errorCode !== null && payload.errorCode !== undefined &&
      (typeof payload.errorCode !== "string" || !/^auth\/[a-z0-9-]{1,80}$/.test(payload.errorCode))) ||
    (payload.httpStatus !== null && payload.httpStatus !== undefined &&
      (!Number.isInteger(payload.httpStatus) || payload.httpStatus < 100 || payload.httpStatus > 599))
  ) return reject(400);
  // No identity, token, header, IP, or raw exception data is logged.
  console.error("[FirebaseAuthBridgeDiagnostic] Client synchronization failure.", {
    event: "firebase_auth_bridge_failure",
    diagnosticVersion: 1,
    stage: payload.stage,
    errorName: payload.errorName,
    errorCode: payload.errorCode ?? null,
    httpStatus: payload.httpStatus ?? null,
  });
  return new NextResponse(null, { status: 204, headers: RESPONSE_HEADERS });
}
