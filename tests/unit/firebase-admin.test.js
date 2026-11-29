import { beforeAll, describe, expect, it } from "vitest";
import { getFirebaseAdminApp } from "../../lib/firebase-admin/admin.js";
import { getAuth } from "firebase-admin/auth";

const requiredEnv = [
  "FIREBASE_ADMIN_PROJECT_ID",
  "FIREBASE_ADMIN_CLIENT_EMAIL",
  "FIREBASE_ADMIN_PRIVATE_KEY",
  "NEXT_PUBLIC_FIREBASE_PROJECT_ID",
];

describe("Firebase Admin Production-credential integration", () => {
  beforeAll(() => {
    const missing = requiredEnv.filter((key) => !process.env[key]?.trim());
    if (missing.length) {
      throw new Error(`Firebase Admin integration tests require real Vercel Production environment variables. Missing: ${missing.join(", ")}`);
    }
  });

  it("initializes with pulled Production credentials and signs a custom token", async () => {
    const app = getFirebaseAdminApp();
    expect(app.options.projectId).toBe(process.env.FIREBASE_ADMIN_PROJECT_ID);
    expect(app.options.projectId).toBe(process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID);

    const uid = `syncsphere-vitest-${process.env.GITHUB_RUN_ID ?? "local"}-${Date.now()}`;
    const token = await getAuth(app).createCustomToken(uid);
    const parts = token.split(".");
    expect(parts).toHaveLength(3);
    expect(parts.every(Boolean)).toBe(true);

    const claims = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
    expect(claims.uid).toBe(uid);
    expect(claims.aud).toBe("https://identitytoolkit.googleapis.com/google.identity.identitytoolkit.v1.IdentityToolkit");
    expect(claims.iss).toBe(process.env.FIREBASE_ADMIN_CLIENT_EMAIL);
    expect(claims.sub).toBe(process.env.FIREBASE_ADMIN_CLIENT_EMAIL);
  });
});
