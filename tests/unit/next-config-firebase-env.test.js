import { describe, expect, it } from "vitest";
import nextConfig from "../../next.config.mjs";

const clientFirebaseEnv = [
  "NEXT_FIREBASE_API_KEY",
  "NEXT_FIREBASE_AUTH_DOMAIN",
  "NEXT_FIREBASE_PROJECT_ID",
  "NEXT_FIREBASE_STORAGE_BUCKET",
  "NEXT_FIREBASE_MESSAGING_SENDER_ID",
  "NEXT_FIREBASE_APP_ID",
  "NEXT_FIREBASE_MEASUREMENT_ID",
];

describe("Next config Firebase client environment exposure", () => {
  it("exposes only the explicit Firebase client config allowlist", () => {
    expect(Object.keys(nextConfig.env).sort()).toEqual(clientFirebaseEnv.sort());
  });

  it("maps allowlisted values from NEXT_FIREBASE_* variables", () => {
    for (const key of clientFirebaseEnv) {
      expect(nextConfig.env[key]).toBe(process.env[key]);
    }
  });

  it("does not expose Firebase Admin credentials", () => {
    expect(nextConfig.env).not.toHaveProperty("FIREBASE_ADMIN_PROJECT_ID");
    expect(nextConfig.env).not.toHaveProperty("FIREBASE_ADMIN_CLIENT_EMAIL");
    expect(nextConfig.env).not.toHaveProperty("FIREBASE_ADMIN_PRIVATE_KEY");
  });
});
