# UI/UX Enhancement Backlog

**Project:** SyncSphere  
**Status:** Ideas captured; implementation not started  
**Target Branch:** `agentic-development`  
**Purpose:** Maintain a lightweight backlog of user-facing usability improvements to review and implement separately from security/recovery work.

> Entries are proposals, not approved implementation specifications. Revisit priority, UX details, accessibility, and scope before implementation.

## UX-001 — Replace repetitive “Document Updated!” metadata toasts with a status indicator

**Status:** Proposed / Deferred  
**Priority:** TBD  
**Affected area:** Document metadata UI (`DocumentInfo.jsx`); placement of the status indicator (taskbar/toolbar) to be confirmed.

### Problem
The generic “Document Updated!” success toast is shown after metadata updates such as cover changes, emoji changes, and document-title updates. Title blur can also trigger a write when the value has not changed. Repeated toast notifications are noisy and interrupt the user's flow.

### Proposal
Explore replacing repetitive success toasts for routine document metadata saves with a small red/green dot indicator in the document taskbar/status area.

- **Green dot:** potentially indicates that the relevant update/save is complete and persisted.
- **Red dot:** potentially indicates unsaved changes or a failed save requiring attention.

These meanings are only a starting proposal and are **not yet finalized**. The indicator must distinguish unsaved/pending work from failed saves (possibly with a separate state), and its status must reflect actual persistence—not merely a local UI change.

### UX / behavior considerations
- Avoid success toasts for routine metadata edits when the status indicator can provide quieter feedback.
- Do not write title changes on blur if the value is unchanged.
- Keep errors actionable; don't hide a failed save behind a red dot alone.
- Consider a pending/saving state (e.g., neutral indicator) so users can tell that a write is in progress.
- Make the status accessible: color must not be the only signal; provide a label, tooltip, or accessible text.
- Decide whether the indicator covers metadata only or the main editor content as well. Do not imply the entire document is saved if only metadata was saved.
- Confirm the intended taskbar/toolbar placement and mobile layout before implementation.

### Acceptance ideas (to refine later)
- Unchanged title blur causes no write and no toast.
- Routine successful cover/emoji/title updates do not generate repetitive success toasts.
- Indicator state is accurate for saving, saved, and failure/unsaved states.
- Failures remain visible and recoverable, and users can understand the status without relying on color.
- UX is verified on mobile and desktop.

### Notes
- No code changes are included in this backlog entry.
- Revisit this item after the current security/recovery work, unless the project owner reprioritizes it.
