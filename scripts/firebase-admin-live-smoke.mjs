import { getFirebaseAdminApp } from "../lib/firebase-admin/admin.js";
import { getAuth } from "firebase-admin/auth";

const uid = `syncsphere-ci-smoke-${process.env.GITHUB_RUN_ID ?? "local"}-${process.env.GITHUB_RUN_ATTEMPT ?? "1"}`;

try {
  const app = getFirebaseAdminApp();
  const auth = getAuth(app);
  const token = await auth.createCustomToken(uid);
  const parts = token.split(".");
  if (parts.length !== 3 || parts.some((part) => !part)) {
    throw new Error("Admin custom-token smoke check returned malformed JWT.");
  }

  const claims = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
  const expectedAudience = "https://identitytoolkit.googleapis.com/google.identity.identitytoolkit.v1.IdentityToolkit";
  const expectedIssuer = process.env.FIREBASE_ADMIN_CLIENT_EMAIL;
  if (claims.uid !== uid || claims.aud !== expectedAudience || claims.iss !== expectedIssuer || claims.sub !== expectedIssuer) {
    throw new Error("Admin custom-token smoke check returned unexpected claims.");
  }

  console.log("Firebase Admin Production-credential smoke check passed.");
  console.log("Admin initialization and custom-token signing succeeded. Token not printed.");
} catch (error) {
  console.error("Firebase Admin Production-credential smoke check failed.");
  console.error("Error name:", error?.name ?? "UnknownError");
  console.error("Error code:", error?.code ?? "none");
  console.error("Error detail:", error?.message ?? "No error message");
  process.exitCode = 1;
}
