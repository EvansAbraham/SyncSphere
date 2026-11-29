# Bug Backlog

**Project:** SyncSphere  
**Status:** Reported bugs tracked separately from UI/UX enhancements  
**Target Branch:** `agentic-development`  
**Purpose:** Record, triage, investigate, fix, and verify functional defects without mixing them into enhancement proposals.

> Root causes must be evidence-based. Do not mark a bug confirmed, fixed, or resolved until the investigation and verification support that status.

## Bug workflow

- **Reported** — Observed by a user; not yet reproduced.
- **Investigating** — Reproduction or root-cause analysis is underway.
- **Confirmed** — Defect reproduced and/or root cause established with evidence.
- **Fix In Progress** — A correction is being implemented.
- **Resolved** — A fix is in place and verification passed.
- **Closed** — Resolution and follow-up are complete.

## Bug-001 — Blank untitled document appears after deleting a document

**Status:** Reported / Not investigated  
**Priority:** TBD  
**Severity:** TBD  
**Affected area:** Document deletion flow, selected-document/workspace state, editor initialization or fallback behavior.

### Observed behavior
After deleting a document, a blank, untitled document appears or remains in the workspace instead of a clear empty state. It is not yet known whether this is a newly created persisted document, an editor placeholder, stale selection state, or another issue.

### Expected behavior
Deleting a document should remove it from the collection and leave the workspace in a consistent, intentional state. If no document is selected or remains, the workspace should show its proper empty state—not an unexplained blank untitled document.

### Reproduction steps
1. Open a document in the workspace.
2. Delete that document.
3. Observe the workspace and document collection immediately after deletion.
4. Repeat when other documents remain and when deleting the last document, if safe to test.

### Investigation checklist
- [ ] Reproduce the issue.
- [ ] Determine whether the blank untitled document is persisted or only rendered locally.
- [ ] Inspect deletion handler and post-delete selection/navigation logic.
- [ ] Check editor initialization and any automatic default-document creation.
- [ ] Check stale selected-document references and state synchronization.
- [ ] Identify and document root cause before proposing the fix.

### Resolution / verification notes
_Not yet investigated. No root cause or fix claimed._

### Acceptance criteria
- [ ] Deleting a document does not unexpectedly create or persist a blank untitled document.
- [ ] Selection/editor state is consistent with the remaining document collection.
- [ ] Deleting the last document results in an intentional empty state (unless an explicitly designed behavior is approved).
- [ ] Relevant deletion scenarios are tested and verified.

---
## New bug report template

### Bug-XXX — <Short descriptive title>

**Status:** Reported / Not investigated  
**Priority:** TBD  
**Severity:** TBD  
**Affected area:** TBD

### Observed behavior
_TBD_

### Expected behavior
_TBD_

### Reproduction steps
1. _TBD_

### Investigation checklist
- [ ] Reproduce the issue.
- [ ] Identify evidence and root cause.

### Resolution / verification notes
_TBD_

### Acceptance criteria
- [ ] _TBD_
