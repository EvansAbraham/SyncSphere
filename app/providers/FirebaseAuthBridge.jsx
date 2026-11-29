"use client";

import { useAuth } from "@clerk/nextjs";
import { signInWithCustomToken, signOut } from "firebase/auth";
import { createContext, useContext, useEffect, useRef, useState } from "react";
import { auth } from "../../config/firebaseAuth";

const FirebaseAuthBridgeContext = createContext({
  status: "loading",
  firebaseUid: null,
  error: null,
});

let syncQueue = Promise.resolve();
let syncGeneration = 0;

const SAFE_ERROR_NAMES = new Set(["Error", "FirebaseError", "TypeError", "SyntaxError", "AbortError"]);

function safeErrorName(error) {
  return SAFE_ERROR_NAMES.has(error?.name) ? error.name : "UnknownError";
}

function safeFirebaseErrorCode(error) {
  const code = error?.code;
  return typeof code === "string" && /^auth\/[a-z0-9-]{1,80}$/.test(code)
    ? code
    : null;
}

function reportBridgeFailure(stage, error, httpStatus = null) {
  const diagnostic = {
    stage,
    errorName: safeErrorName(error),
    errorCode: safeFirebaseErrorCode(error),
    httpStatus: Number.isInteger(httpStatus) && httpStatus >= 100 && httpStatus <= 599
      ? httpStatus
      : null,
  };

  fetch("/api/diagnostics/firebase-auth", {
    method: "POST",
    credentials: "same-origin",
    cache: "no-store",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(diagnostic),
  }).catch(() => undefined);
}

function enqueueSync(task) {
  const next = syncQueue.then(task, task);
  syncQueue = next.catch(() => undefined);
  return next;
}

export function FirebaseAuthBridgeProvider({ children }) {
  const { isLoaded, userId } = useAuth();
  const generationRef = useRef(0);
  const [state, setState] = useState({
    status: "loading",
    firebaseUid: null,
    error: null,
  });

  useEffect(() => {
    if (!isLoaded) {
      setState({ status: "loading", firebaseUid: null, error: null });
      return;
    }

    const generation = ++syncGeneration;
    generationRef.current = generation;
    let cancelled = false;
    const controller = new AbortController();
    const isCurrent = () => !cancelled && generationRef.current === generation;

    setState({ status: "loading", firebaseUid: null, error: null });

    enqueueSync(async () => {
      if (!isCurrent()) return;
      let stage = "identity_state";
      let tokenHttpStatus = null;
      try {
        if (!userId) {
          await signOut(auth);
          if (isCurrent()) setState({ status: "signed-out", firebaseUid: null, error: null });
          return;
        }

        if (auth.currentUser?.uid !== userId) await signOut(auth);
        if (!isCurrent()) return;

        stage = "token_request";
        const response = await fetch("/api/auth/firebase-token", {
          method: "POST",
          credentials: "same-origin",
          cache: "no-store",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
        });
        if (!response.ok) {
          stage = "token_http_rejection";
          tokenHttpStatus = response.status;
          throw new Error("Token endpoint rejected request");
        }

        stage = "token_response_parse";
        const payload = await response.json();
        stage = "token_missing";
        if (!payload?.token || typeof payload.token !== "string") {
          throw new Error("Token endpoint returned an invalid payload");
        }
        if (!isCurrent()) return;

        stage = "firebase_token_exchange";
        const credential = await signInWithCustomToken(auth, payload.token);
        stage = "uid_verification";
        if (credential.user.uid !== userId) {
          await signOut(auth);
          throw new Error("Firebase UID did not match Clerk UID");
        }

        if (isCurrent()) {
          setState({ status: "authenticated", firebaseUid: credential.user.uid, error: null });
        } else if (auth.currentUser?.uid === userId) {
          await signOut(auth);
        }
      } catch (error) {
        if (isCurrent() && error?.name !== "AbortError") {
          reportBridgeFailure(stage, error, tokenHttpStatus);
          await signOut(auth).catch(() => undefined);
          setState({
            status: "error",
            firebaseUid: null,
            error: "Unable to synchronize Firebase authentication.",
          });
        }
      }
    });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [isLoaded, userId]);

  return (
    <FirebaseAuthBridgeContext.Provider value={state}>
      {children}
    </FirebaseAuthBridgeContext.Provider>
  );
}

export function useFirebaseAuthBridge() {
  return useContext(FirebaseAuthBridgeContext);
}
