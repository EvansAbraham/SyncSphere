import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { getAuth } from "firebase-admin/auth";
import { getFirebaseAdminApp } from "../../../../lib/firebase-admin/admin.js";

const TOKEN_RESPONSE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate, private",
  Pragma: "no-cache",
  "X-Content-Type-Options": "nosniff",
};

function rejectRequest(status = 403) {
  return NextResponse.json(
    { error: "Request not allowed." },
    { status, headers: TOKEN_RESPONSE_HEADERS },
  );
}

function isSameOriginRequest(request) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  if (!origin || !host) return false;

  try {
    const originUrl = new URL(origin);
    // Vercel/Next may expose a rewritten request URL behind its proxy. Validate
    // the browser Origin against the incoming Host header, not request.url.
    if (originUrl.host !== host || originUrl.protocol !== "https:") return false;
    const fetchSite = request.headers.get("sec-fetch-site");
    return !fetchSite || fetchSite === "same-origin";
  } catch {
    return false;
  }
}

export async function POST(request) {
  if (!isSameOriginRequest(request)) {
    console.warn("[FirebaseTokenRoute] Rejected request at origin boundary.");
    return rejectRequest(403);
  }

  try {
    const { userId } = await auth();
    if (!userId) return rejectRequest(401);

    const firebaseAuth = getAuth(getFirebaseAdminApp());
    const token = await firebaseAuth.createCustomToken(userId);
    return NextResponse.json({ token }, { status: 200, headers: TOKEN_RESPONSE_HEADERS });
  } catch (error) {
    // Diagnostic identifiers only: do not log credential/token values or raw messages.
    console.error("[FirebaseTokenRoute] Custom-token issuance failed.", {
      errorName: error?.name || "UnknownError",
      errorCode: error?.code || null,
    });
    return NextResponse.json(
      { error: "Unable to establish Firebase authentication." },
      { status: 500, headers: TOKEN_RESPONSE_HEADERS },
    );
  }
}
