import { afterAll, describe, expect, it } from "vitest";
import { deleteApp } from "firebase-admin/app";
import { getFirebaseAdminApp } from "../../lib/firebase-admin/admin.js";
import { getAuth } from "firebase-admin/auth";

const requiredEnv = [
  "FIREBASE_ADMIN_PROJECT_ID",
  "FIREBASE_ADMIN_CLIENT_EMAIL",
  "FIREBASE_ADMIN_PRIVATE_KEY",
  "NEXT_PUBLIC_FIREBASE_PROJECT_ID",
];

const hasAdminCredentials = requiredEnv.every((key) => Boolean(process.env[key]?.trim()));
let adminApp;

describe.skipIf(!hasAdminCredentials)("Firebase Admin Production-credential integration", () => {
  afterAll(async () => {
    if (adminApp) {
      await deleteApp(adminApp);
    }
  });

  it("initializes with Production credentials and signs a valid custom token", async () => {
    adminApp = getFirebaseAdminApp();
    expect(adminApp.options.projectId).toBe(process.env.FIREBASE_ADMIN_PROJECT_ID);
    expect(adminApp.options.projectId).toBe(process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID);

    const uid = `syncsphere-vitest-${process.env.GITHUB_RUN_ID ?? "local"}-${process.env.GITHUB_RUN_ATTEMPT ?? "1"}-${Date.now()}`;
    const token = await getAuth(adminApp).createCustomToken(uid);
    const parts = token.split(".");
    expect(parts).toHaveLength(3);
    expect(parts.every(Boolean)).toBe(true);

    const claims = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
    expect(claims.uid).toBe(uid);
    expect(claims.aud).toBe(
      "https://identitytoolkit.googleapis.com/google.identity.identitytoolkit.v1.IdentityToolkit",
    );
    expect(claims.iss).toBe(process.env.FIREBASE_ADMIN_CLIENT_EMAIL);
    expect(claims.sub).toBe(process.env.FIREBASE_ADMIN_CLIENT_EMAIL);
  });
});
