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

## UX-002 — Prevent accidental editing with the sidebar open; make Generative AI controls less intrusive

**Status:** Proposed / Deferred  
**Priority:** TBD  
**Affected area:** Workspace sidebar, document/editor interaction layer, and Generative AI button placement/visibility.

### Problem
With the sidebar open, the visible document/text area can still be touched and unexpectedly enter or trigger writing/editing interactions. This is confusing on mobile, where overlapping or compressed areas and touch targets can make accidental edits easier.

The Generative AI button is also perceived as intrusive in the editing experience, competing with the document and interrupting the user's focus.

### Proposal
Review the sidebar-open layout and interaction behavior so the sidebar can remain open without accidental document edits, and redesign the Generative AI affordance so it is available when needed without dominating the workspace.

### UX / behavior considerations
- When the sidebar is open, tapping document content outside the intended active interaction region should not unexpectedly start editing or insert/change content; interactions must be intentional and consistent.
- Verify overlay, stacking, touch hitboxes, and responsive layout behavior rather than assuming this is only a styling issue.
- Keep sidebar actions usable while preventing unintended interactions with the document behind/alongside it.
- Revisit the Generative AI button's size, position, prominence, and context; consider a less disruptive or context-aware entry point rather than removing functionality outright.
- Avoid obscuring document content, primary editing controls, or navigation—particularly on narrow mobile screens.
- Preserve accessibility and discoverability: any relocated or reduced AI affordance should still be reachable, clearly labeled, and operable.
- Evaluate both sidebar-open and sidebar-closed states on mobile and desktop; document the intended behavior before implementation.

### Acceptance ideas (to refine later)
- With the sidebar open, taps on document content outside the intended active interaction region do not trigger editing or change content unexpectedly.
- The sidebar remains usable without accidental background interactions.
- Generative AI no longer feels visually or functionally obstructive, while its capability remains discoverable and accessible.
- No content or action is hidden behind overlapping controls at mobile-sized viewports.
- The intended behavior is verified across relevant touch and pointer interactions.

### Notes
- No code changes are included in this backlog entry.
- Revisit this item after current security/recovery work unless the project owner reprioritizes it.

## UX-003 — Implement functional dashboard List/Grid view switching

**Status:** Proposed / Deferred  
**Priority:** TBD  
**Affected area:** Dashboard document listing, list/grid view controls, responsive document presentation.

### Problem
The dashboard displays List and Grid view icons that appear to be view-switching controls, but they currently do not implement the corresponding view behavior. This leaves visible controls that suggest functionality the dashboard does not provide.

### Proposal
Implement both view modes as real, functional dashboard presentation options:

- **List view:** present documents in a compact, readable row-based layout that supports efficient scanning and metadata visibility.
- **Grid view:** present documents as cards/tiles in a responsive grid with appropriate spacing and visual hierarchy.

The intended default mode, state persistence (if any), and precise layout details are to be decided during implementation review.

### UX / behavior considerations
- Both controls must visibly and correctly switch the document collection presentation; they must not remain decorative or inert.
- Keep existing document actions, navigation, sorting, filtering/search, selection, and other supported behavior intact across both modes.
- Clearly indicate the active view mode, with accessible labels and appropriate touch targets.
- Ensure the list layout remains legible and useful on mobile and desktop; grid columns and card sizing should adapt to viewport size.
- Avoid layout jumps or losing the user's current document context when switching modes.
- Decide whether view preference persists for the session, per-user, or not at all; do not add persistence without deciding its scope.
- Confirm empty, loading, and populated states for both layouts.
- Check keyboard, touch, and pointer accessibility where supported.

### Acceptance ideas (to refine later)
- Tapping/clicking List or Grid immediately changes the rendered layout and clearly reflects which mode is active.
- Both modes show the same documents and preserve the same core actions.
- Search/filter/sort behavior (where available) remains consistent in both modes.
- Switching views does not reset the current results or unexpectedly navigate away.
- Both modes are responsive and usable on mobile and desktop, including empty/loading states.

### Notes
- No code changes are included in this backlog entry.
- Revisit this item after current security/recovery work unless the project owner reprioritizes it.
