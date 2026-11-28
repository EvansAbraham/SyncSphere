# WP-03-D4 — Residual Editor Lifecycle & Emulator Coverage Review

**Project:** SyncSphere  
**Branch:** `agentic-development`  
**Date:** 2026-11-28  
**Status:** Source review completed; remediation work not started.  
**Scope:** Review only. No code, Rules, environment, production data, or deployment changes.

## Review targets
- `app/(routes)/workspace/_components/RichTextEditor.jsx`
- `lib/document-autosave.js`
- `lib/document-snapshot-coordinator.js`
- `lib/document-save-session.js`
- Focused tests under `tests/workspace/`
- Repository tree for Firebase/Firestore/Rules/Emulator setup

## Existing verified safeguards
- Autosave queue coalesces edits while a save is active and drains a follow-up save; it can be disposed and is guarded by active/auth state.
- Snapshot coordinator tracks local/persisted revisions and prevents remote snapshots from replacing dirty local edits; local write echoes after initialization are ignored.
- Save-session guard checks context before preparation, before persistence, and after an in-flight write before revision bookkeeping.
- These are helper-level unit tests. D1/D2 CI evidence is documented in the checklist/register; no Firebase integration test has been run.

## Residual source-level findings

### D4-1 — Initial snapshot render is not awaited before editor visibility
In `RichTextEditor.jsx`, the first snapshot callback initiates `editorInstance.render(parsed)` asynchronously but sets `editorReady` immediately afterward. The editor container can become visible before that initial render finishes. This creates a narrow UI race where a user may begin editing while the programmatic initial render is still in progress.

**Recommended bounded fix:** gate initial visibility on completion of the first snapshot render promise; render failure should resolve the gate to a safe error state, not silently permit unsynchronized editing. Add deterministic deferred-promise tests for the render/ready ordering.

### D4-2 — Snapshot listener failure leaves loading state without actionable UI
The `onSnapshot` error callback currently logs the error only. It does not set an editor error state or resolve readiness. If the listener fails before its first snapshot, the user can remain on the generic “Loading editor…” message indefinitely.

**Recommended bounded fix:** expose a clear listener-failure state/message and keep editing/autosave disabled until synchronization is healthy. Test listener failure before initial snapshot.

### D4-3 — Snapshot renders are not serialized
Each accepted snapshot may start an asynchronous EditorJS `render()`; render promises are not serialized. The shared `suppressEditorChangeRef` can be cleared by an earlier render's `finally` while a later render is still active, potentially allowing programmatic render changes to be treated as local edits. This is a source-level concurrency concern, not a reproduced incident.

**Recommended bounded fix:** serialize accepted renders or use a render-generation/count guard so suppression remains active for the entire programmatic render sequence. Add overlapping deferred render tests and a dirty-edit protection regression test.

## Emulator/integration-test feasibility
- Repository tree review found no `firebase.json`, Firestore Rules file, emulator configuration, or Firebase Emulator test suite.
- `package.json` does not include `firebase-tools`; current tests use Vitest helper/unit tests.
- The emulator-based Rules tests in WP-02 design therefore cannot run as currently configured. Introducing emulator tooling should be a separate bounded setup task with explicit CI resource/runtime configuration and seeded test fixtures, not an ad hoc local assumption.
- Before WP-04, add emulator setup, baseline Rules file (default-deny), Rules unit-test harness, and test fixtures. This must not connect to production or alter live Rules.

## D4 disposition and next work
- D1 snapshot integrity and D2 save-session guard remain verified; D4 does not invalidate their test evidence.
- D4 source review is complete. The three residual findings above are carried into Stage E as a **single bounded editor lifecycle hardening task**: initial-render gating, listener-error state, render serialization/suppression, and focused regression tests.
- Separately, WP-04 is still blocked by unresolved WP-02 policy decisions and unverified deployed Rules state. Emulator infrastructure is absent and must be established before Rules validation.
- No code or production changes were performed in D4.
