# Firebase Production Authentication Failure — Diagnostic Checklist

- **Project:** SyncSphere
- **Target branch:** `agentic-development`
- **Status:** Investigation in progress
- **Production changes:** Not authorized; none planned in this checklist
- **Scope:** Diagnose the dashboard's `Unable to synchronize Firebase authentication.` message without exposing credentials, tokens, or personal data.

## Confirmed symptom

The signed-in Clerk dashboard renders in Production, but the Firebase auth bridge reports:

`Unable to synchronize Firebase authentication.`

This indicates the bridge entered its error state; it does **not** identify which upstream step failed.

## Trace already reviewed

- [x] Root layout mounts `FirebaseAuthBridgeProvider` inside `ClerkProvider`.
- [x] Provider obtains Clerk `isLoaded` and `userId`, then queues synchronization.
- [x] Signed-in path POSTs to `/api/auth/firebase-token` with same-origin credentials and no-cache request.
- [x] API route checks Origin/Host and Fetch Metadata, then reads server-side Clerk auth.
- [x] API route derives Firebase UID from verified Clerk `userId` and mints a Firebase Admin custom token.
- [x] Client calls Firebase `signInWithCustomToken(auth, token)` and checks returned UID equals Clerk UID.
- [x] Catch handler clears Firebase client auth before setting the generic UI error; diagnostics now omit raw error messages.
- [x] Dashboard workspace queries are gated on bridge status `authenticated`.
- [ ] No live Production request/response evidence yet; failing boundary remains unconfirmed.

## Work packages — address one at a time

### WP-FB-01 — Capture failure stage and safe diagnostics

- [ ] Reproduce the Production symptom and capture the token endpoint HTTP status (without copying token payloads).
- [x] Add explicit stage-specific diagnostics in the client bridge for token request, HTTP rejection, response parsing, missing token, Firebase token exchange, and UID verification.
- [x] Ensure bridge logs include controlled stage labels, HTTP status, sanitized error name, and allow-listed Firebase Auth error code only; never log raw exception messages, tokens, credentials, headers, cookies, session IDs, or user data.
- [x] Ensure client-visible error remains generic and does not reveal implementation details.
- [x] Add tests for HTTP rejection, malformed JSON, missing token, Firebase exchange failure, and safe log redaction.
- [x] Run CI and inspect completed logs — CI #220 completed successfully: lint (0 errors, 1 pre-existing warning), 11 test files / 53 tests passed, production build succeeded.

**Acceptance:** A future failure can be localized to a specific stage without secrets being exposed. No Production env, rules, or deployment changes.

**WP-FB-01 implementation and verification:** Safe stage diagnostics and regression tests are committed (`5275678`, `8f15659`, checklist update `7203471`). CI #220 (`7203471`) passed: lint (0 errors, 1 pre-existing warning), 11 files / 53 tests, and Next.js production build. The actual Production failure stage remains unknown until live request evidence is available.

### WP-FB-01B — Server-side client failure telemetry

- [x] Add authenticated, same-origin endpoint for client Firebase bridge failures.
- [x] Validate payload against allow-listed stage, error name, Firebase error code, and HTTP status; reject extra fields and oversized requests.
- [x] Log sanitized structured diagnostics without user IDs, tokens, cookies, headers, IPs, or raw exception messages.
- [x] Client reporting is best-effort and does not change the auth error state if telemetry is unavailable.
- [x] Add endpoint tests for origin/auth, payload validation, redaction, and malformed/oversized requests.
- [x] CI and deployment logs inspected — CI #225 passed (lint, 58 tests, build); Production deployment `dpl_9jWV54hiXdwHvWYDaQ3ojtuBDwWP` reached READY on 2026-11-29.

**Limitations:** Clerk authentication, strict same-origin checks, an allow-listed payload, and a request size cap protect the endpoint. It does not claim distributed rate limiting. Client telemetry is best-effort; failed reports are not guaranteed to appear in server logs.

**Verification:** CI #225 passed: lint, 58 tests, and production build. Production deployment `dpl_9jWV54hiXdwHvWYDaQ3ojtuBDwWP` reached READY and assigned `syncsphereai.vercel.app`. Route was included in the build output. A live authenticated telemetry request has not yet been observed; therefore endpoint runtime behavior under a signed-in browser remains pending.

**Acceptance:** Auth failures produce structured Vercel runtime log entries when telemetry reaches the endpoint; sensitive data is excluded and the auth flow remains unchanged. Code and deployment verified; live telemetry still needs an actual failure.

### WP-FB-01C — Migrate Firebase client configuration variable names

- [x] Source and CI configuration use `NEXT_FIREBASE_*` names rather than `NEXT_PUBLIC_FIREBASE_*`.
- [x] Add an explicit Next.js config allowlist to expose only client-safe Firebase configuration values to browser code.
- [x] Add regression tests for the allowlist and confirm Firebase Admin credential names are not exposed.
- [x] Migrate required Firebase Production environment variable names by copying existing legacy values, preserving legacy variables.
- [x] CI verification completed after the Production environment migration.

**Status:** Completed on `agentic-development`. The three Production variables `NEXT_FIREBASE_API_KEY`, `NEXT_FIREBASE_PROJECT_ID`, and `NEXT_FIREBASE_APP_ID` were created from their existing `NEXT_PUBLIC_FIREBASE_*` counterparts. Production target presence was verified without exposing values. Preview and Development targets were not changed. CI #235 (run `46240088724`) passed; no deployment was triggered during this migration.

**Acceptance:** Client config uses the renamed variables; only safe Firebase client values are exposed; Admin credentials remain server-only; CI passes after the approved environment migration.

### WP-FB-02 — Verify Production origin-boundary behavior

- [ ] Compare the safe Production request outcome with the route's Origin/Host/Fetch Metadata checks.
- [ ] Confirm supported Vercel production domain/alias request behavior.
- [ ] Review proxy/header assumptions against trustworthy request evidence.
- [ ] Add realistic tests for observed headers, including missing and mismatched headers.

**Status:** Blocked on live Production request/header evidence. Source and mocked tests were reviewed; no changes are justified without real request evidence. CI #221 passed on checklist commit `9ff59cd`.

**Acceptance:** Origin policy is evidence-based, retains protections, and passes realistic tests. Do not weaken checks speculatively.

### WP-FB-03 — Validate Firebase client/Admin project alignment

- [x] Compare client project ID and Admin project ID using non-secret evidence. Production values were retrieved only for this comparison and were not displayed; they **do not match**.
- [ ] Confirm Firebase Auth is enabled for the intended project (runtime/project-console evidence required).
- [ ] Review client API key restrictions and authorized domain configuration as relevant to observed error (Firebase Console evidence required).
- [x] Verify all six required Firebase client config variables are present in the Production environment inventory. Their values were not displayed; internal consistency is blocked by the confirmed project-ID mismatch.

**Source review note:** Client config reads public Firebase settings from environment variables and requires `apiKey`, `authDomain`, `projectId`, `storageBucket`, `messagingSenderId`, and `appId`. Admin initialization is server-only and rejects mismatched client/Admin project IDs. `tests/unit/firebase-config.test.js` asserts the pulled CI environment is passed into client initialization, and `tests/integration/firebase-admin-production.test.js` conditionally checks Admin/client project alignment and custom-token signing when credentials are present. This is source/CI coverage only; it does not prove the live Production values or Firebase Console settings. CI logs inspected for #223 show 11 test files / 53 tests passed; integration credential-based coverage status is not exposed in the summary, so no claims about real Firebase service exchange are made.

**Status:** Source guard and CI configuration checks exist. Actual Firebase Console settings (Auth enabled, authorized domains, API key restrictions) and live Production project alignment remain unverified. Do not inspect or print secret values.

**Acceptance:** Config is verified against the intended Firebase project; no secrets are printed or changed.



**WP-FB-03 Production environment evidence (2026-11-29):** Vercel Production inventory confirms all six required client configuration variables are set: `NEXT_FIREBASE_API_KEY`, `NEXT_FIREBASE_AUTH_DOMAIN`, `NEXT_FIREBASE_PROJECT_ID`, `NEXT_FIREBASE_STORAGE_BUCKET`, `NEXT_FIREBASE_MESSAGING_SENDER_ID`, and `NEXT_FIREBASE_APP_ID`. A narrowly scoped read of the two project-ID variables was performed only to compare them; the client and Admin project IDs **do not match**. Values were not exposed in logs or this report. This is a concrete configuration defect and a strong candidate for the observed client custom-token exchange failure. Firebase Console Authentication state, authorized domains, and API-key restrictions are still not verified. No Production environment variable was changed and no deployment was triggered.

| 2026-11-29 | WP-FB-03 | Production env inventory: all six required client config variables are present. Safe client/Admin project-ID comparison returned **mismatch**. No secret values were displayed. Firebase Console settings remain unverified. | Confirmed client/Admin project mismatch; do not change Production without approval. Ask for approval to align the client project ID to the Admin project ID after the intended Firebase project is confirmed; continue Console verification. |

### WP-FB-04 — Test real custom-token exchange

- [ ] Select a safe, isolated testing method (prefer Firebase Auth Emulator where feasible).
- [ ] Add integration coverage for token issuance and client custom-token exchange beyond mocked Firebase client SDK tests.
- [ ] Exercise invalid token, wrong project, and UID mismatch failure cases.
- [ ] Document any test limitations (emulator vs actual Production service).

**Feasibility review:** `package.json` has only generic Vitest scripts and no Firebase Emulator Suite dependency or emulator script/config. Existing integration test `tests/integration/firebase-admin-production.test.js` conditionally signs a custom token with CI-pulled Admin credentials; this is not a client SDK custom-token exchange test. Plan emulator integration as an isolated, explicit script/test lane and avoid using Production credentials for client exchange tests.

**Acceptance:** Evidence demonstrates the token exchange path and negative cases; tests don't claim to prove live Production unless they actually exercise it.

### WP-FB-05 — Review lifecycle queue, cancellation, retry, and recovery

- [ ] Review global sync queue and generation/cancellation logic for Strict Mode, rapid Clerk changes, aborted fetches, and stale completions.
- [ ] Determine whether transient errors can recover automatically or require a reload.
- [ ] Implement a bounded retry/backoff or explicit retry mechanism only if evidence and design justify it.
- [ ] Add lifecycle regression tests.

**Acceptance:** Auth transitions are deterministic, stale identities cannot persist, and recovery behavior is bounded and tested.

### WP-FB-06 — Firestore integration and regression

- [ ] Verify Firestore consumers wait for bridge readiness.
- [ ] Exercise workspace read/create/delete and document workflows after authenticated bridge readiness in an appropriate test environment.
- [ ] Confirm failure states block data operations safely.
- [ ] Check for regressions in existing workspace/document routes.

**Acceptance:** Relevant workflows pass with authenticated bridge and fail closed when bridge is unavailable.

### WP-FB-07 — Final review and closure

- [ ] Review diagnostic findings and fixes.
- [ ] Review CI evidence and known limitations.
- [ ] Update the master security findings register / warnings log with final disposition.
- [ ] Obtain explicit owner approval before any Production rollout.

**Acceptance:** Root cause is supported by evidence, fixes are reviewed and tested, and rollout remains separately approved.

## Investigation notes

| Date | WP | Evidence / result | Decision |
|---|---|---|---|
| 2026-11-29 | Initial trace | Production screenshot confirms Clerk dashboard loads while Firebase bridge displays generic synchronization error. Source review identifies the bridge provider, token route, Admin config, and Firebase client exchange; live failure stage not yet established. | Start WP-FB-01; no speculative config changes. |
| 2026-11-29 | WP-FB-02 | Reviewed route and mocked tests. Origin must be HTTPS and match incoming Host; `sec-fetch-site` is allowed when absent or `same-origin`, and cross-site is rejected. Tests cover mismatches and rewritten URL behavior, but no live Production request headers/status were captured. | Keep origin policy unchanged; WP-FB-02 blocked pending request evidence. Proceed with WP-FB-03 source-level alignment review without reading/changing secrets. |
| 2026-11-29 | WP-FB-03 | Source review confirms client config requires six public Firebase settings; Admin config is server-only and rejects client/Admin project ID mismatch. Unit test checks environment passed to Firebase Client; conditional Admin integration test can sign a custom token with CI credentials. Firebase Console and actual Production values remain unverified. | Record source checks only; no secret or Production configuration access. Proceed to WP-FB-04 emulator feasibility review. |
| 2026-11-29 | WP-FB-01B verification | CI #225 succeeded (lint, 58 tests, production build). Vercel Production deployment `dpl_9jWV54hiXdwHvWYDaQ3ojtuBDwWP` is READY, commit `0e19fe4e68e9f3c970398e9ab26ca3c5937d2da3`, alias `syncsphereai.vercel.app`. Build output includes `/api/diagnostics/firebase-auth`. No live authenticated failure report observed yet. | Code and deployment verified; await first real telemetry event to confirm end-to-end log capture. |
| 2026-11-29 | WP-FB-04 feasibility | No Firebase Emulator Suite dependency or dedicated emulator script/config found. Existing Admin integration test is not client `signInWithCustomToken` exchange coverage. | Design an isolated emulator test lane before implementing; do not use Production credentials for client exchange tests. |

## Safety constraints

- Keep all implementation changes on `agentic-development`.
- Do not modify `main` or Production environment variables.
- Do not deploy or change Firebase Security Rules as part of diagnostics.
- Never log or commit Firebase service-account private keys, custom tokens, Clerk session tokens, cookies, or user data.
- Do not mark a work package complete without evidence and completed CI review.

- 2026-11-29 | WP-FB-01C documentation reconciliation | Updated this checklist to reflect the approved Production env-variable migration and CI #235 verification; no deployment occurred during the migration work. | Mark WP-FB-01C complete; proceed with WP-FB-03 configuration evidence review while WP-FB-02 remains blocked on live request/header evidence.
