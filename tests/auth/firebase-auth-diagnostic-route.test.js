import { beforeEach, describe, expect, it, vi } from "vitest";
const { clerkAuth } = vi.hoisted(() => ({ clerkAuth: vi.fn() }));
vi.mock("@clerk/nextjs/server", () => ({ auth: clerkAuth }));
vi.mock("next/server", () => ({ NextResponse: class extends Response { constructor(body, init) { super(body, init); } } }));
async function loadRoute() { vi.resetModules(); return import("../../app/api/diagnostics/firebase-auth/route.js"); }
function req(payload = {}) {
  return new Request("https://example.test/api/diagnostics/firebase-auth", {
    method: "POST",
    headers: { origin: "https://example.test", host: "example.test", "sec-fetch-site": "same-origin", "content-type": "application/json" },
    body: JSON.stringify(payload),
  });
}
describe("Firebase auth client diagnostic endpoint", () => {
  beforeEach(() => { vi.clearAllMocks(); clerkAuth.mockResolvedValue({ userId: "clerk-test" }); });
  it("rejects absent or cross-origin metadata before Clerk auth", async () => {
    const { POST } = await loadRoute();
    const absent = new Request("https://example.test/api/diagnostics/firebase-auth", { method: "POST" });
    expect((await POST(absent)).status).toBe(403);
    const cross = req({ stage: "firebase_token_exchange", errorName: "FirebaseError" });
    cross.headers.set("origin", "https://evil.test");
    expect((await POST(cross)).status).toBe(403);
    expect(clerkAuth).not.toHaveBeenCalled();
  });
  it("requires a signed-in Clerk session", async () => {
    clerkAuth.mockResolvedValue({ userId: null });
    const { POST } = await loadRoute();
    expect((await POST(req({ stage: "firebase_token_exchange", errorName: "FirebaseError" }))).status).toBe(401);
  });
  it("logs allow-listed diagnostic fields only", async () => {
    const { POST } = await loadRoute();
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const response = await POST(req({ stage: "firebase_token_exchange", errorName: "FirebaseError", errorCode: "auth/invalid-custom-token", httpStatus: 200 }));
    expect(response.status).toBe(204);
    const logs = JSON.stringify(spy.mock.calls);
    expect(logs).toContain("firebase_auth_bridge_failure");
    expect(logs).toContain("auth/invalid-custom-token");
    expect(logs).not.toContain("clerk-test");
    expect(response.headers.get("cache-control")).toContain("no-store");
  });
  it("rejects unapproved stages, codes, statuses, and unknown fields", async () => {
    const { POST } = await loadRoute();
    expect((await POST(req({ stage: "unsafe", errorName: "Error" }))).status).toBe(400);
    expect((await POST(req({ stage: "firebase_token_exchange", errorName: "Error", errorCode: "raw exception" }))).status).toBe(400);
    expect((await POST(req({ stage: "firebase_token_exchange", errorName: "Error", httpStatus: 999 }))).status).toBe(400);
    expect((await POST(req({ stage: "firebase_token_exchange", errorName: "Error", extra: "reject" }))).status).toBe(400);
  });
  it("rejects malformed and oversized request bodies", async () => {
    const { POST } = await loadRoute();
    const base = req({});
    const malformed = new Request(base.url, { method: "POST", headers: base.headers, body: "{" });
    expect((await POST(malformed)).status).toBe(400);
    const oversized = new Request(base.url, { method: "POST", headers: base.headers, body: "x".repeat(2049) });
    expect((await POST(oversized)).status).toBe(413);
  });
});
