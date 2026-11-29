import { beforeAll, describe, expect, it, vi } from "vitest";

const { initializeApp, getFirestore } = vi.hoisted(() => ({
  initializeApp: vi.fn((config) => ({ config })),
  getFirestore: vi.fn((app) => ({ app })),
}));

vi.mock("firebase/app", () => ({ initializeApp }));
vi.mock("firebase/firestore", () => ({ getFirestore }));

const requiredClientEnv = [
  "NEXT_PUBLIC_FIREBASE_API_KEY",
  "NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN",
  "NEXT_PUBLIC_FIREBASE_PROJECT_ID",
  "NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET",
  "NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID",
  "NEXT_PUBLIC_FIREBASE_APP_ID",
];

async function loadClientConfig() {
  vi.resetModules();
  return import("../../config/firebaseConfig.js");
}

describe("Firebase Client configuration with pulled Production environment", () => {
  beforeAll(() => {
    const missing = requiredClientEnv.filter((key) => !process.env[key]?.trim());
    if (missing.length) {
      throw new Error(`Firebase Client config tests require pulled Vercel Production variables. Missing: ${missing.join(", ")}`);
    }
  });

  it("initializes Firebase Client using real pulled Production variables", async () => {
    await loadClientConfig();

    expect(initializeApp).toHaveBeenCalledWith({
      apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
      authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
      projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
      storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
      messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
      appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
      measurementId: process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID,
    });
    expect(getFirestore).toHaveBeenCalledWith(initializeApp.mock.results[0].value);
  });
});
