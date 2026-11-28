# Firestore Client Access & Authorization Matrix — WP-03-D3

**Project:** SyncSphere  
**Branch reviewed:** `agentic-development`  
**Review date:** 2026-11-28  
**Status:** Source inventory and preliminary authorization mapping completed; Rules implementation remains blocked by WP-02 policy decisions.  
**Scope:** Static review of direct Firebase Web SDK consumers and their data paths. This document does not validate deployed Rules or production runtime behavior.

## Method and completeness
- Reviewed the `agentic-development` repository tree and searched source for Firestore references.
- Identified eight client consumer files. The repository search also surfaced Firebase client initialization; no additional direct Firestore consumer was returned by the source search.
- Read each identified consumer and mapped operations, collection paths, relationship fields, and client-provided values.
- This is source-level coverage only. Re-check after new Firestore code is added and before WP-04 Rules are finalized.

## Collections and access paths
| Collection | Read/query/listener paths | Create/update/delete paths | Security relationship |
|---|---|---|---|
| `Workspace` | Dashboard query by `orgId`; workspace route direct `getDoc` | Create via batch; delete parent after child cascade | Workspace ownership/scope; `orgId` and `createdBy` currently client-populated |
| `workspaceDocuments` | SideNav listener filtered by numeric `workspaceId`; DocumentInfo direct `getDoc`; cascade query by `workspaceId` | Workspace creation and SideNav create batches; DocumentInfo metadata update; DocumentList pair-delete; workspace cascade | `workspaceId` must reference authorized Workspace; document IDs are client-controlled |
| `documentOutput` | RichTextEditor listener by document ID | Creation in batches; RichTextEditor `updateDoc`; document/workspace cascade deletion | Output `docId` must match metadata key and parent workspace; `editedBy` is a client email and not trusted |

## File-by-file inventory

### 1. `app/(routes)/createworkspace/page.jsx`
- Creates a workspace, initial `workspaceDocuments` metadata, and `documentOutput` using a single Firestore batch.
- Workspace fields include `workSpaceName`, `emoji`, `coverImage`, numeric `id`, `createdBy` email, and `orgId` from Clerk client state or email fallback.
- Initial document fields include `workspaceId`, `createdBy` email, display metadata, `id`, and initial output metadata; output record contains `docId` and `output`.
- **Authorization assumption:** creator email and client-supplied `orgId` are not trusted ownership or membership proof. Proposed trusted `ownerUid/accessScope/createdByUid` fields and verified membership are absent from existing records. Rules must validate creation policy and related IDs.

### 2. `app/(routes)/dashboard/_components/WorkSpaceList.jsx`
- Reads `Workspace` using query `where("orgId", "==", orgId || primaryEmail)`.
- Query filter is a UI discovery filter, not authorization; Rules must authorize each matching workspace and be compatible with this query.
- The personal-email fallback is legacy behavior and needs explicit classification/policy. Query failure is handled in UI, but no server authorization is implemented in the component.

### 3. `app/(routes)/dashboard/_components/WorkSpaceListItem.jsx`
- Queries `workspaceDocuments` by numeric `workspaceId`, deletes metadata/output pairs in bounded batches, then deletes `Workspace/{workspaceId}`.
- The document list and workspace ID come from client state/route/UI. The cascade helper's sequencing and batch size improve integrity but do not grant permission.
- Each child metadata/output deletion and parent deletion must be Rules-authorized; child-to-parent relationship validation is required. Multi-batch operation remains non-atomic and concurrent child creation/orphan output risks remain tracked under F-002/F-004.

### 4. `app/(routes)/workspace/[workspaceid]/page.jsx`
- Directly reads `Workspace/{workspaceid}` with `getDoc` after bridge status becomes authenticated.
- It does not perform a client-side ownership/org check. That is acceptable only if Rules enforce workspace authorization and the UI treats permission-denied as a safe failure.

### 5. `app/(routes)/workspace/_components/DocumentInfo.jsx`
- Reads `workspaceDocuments/{documentid}` and updates fields using dynamic `updateDoc` key/value calls invoked by cover, emoji, and document-name controls.
- Document ID is route-provided. Auth bridge readiness is a client gate, not an access grant.
- Rules must validate the document's parent workspace access, immutable relationship fields, and a strict allowed-field set for metadata updates. A client cannot be trusted to only call the currently visible UI controls.

### 6. `app/(routes)/workspace/_components/DocumentList.jsx`
- Deletes `workspaceDocuments/{docId}` and `documentOutput/{docId}` together in a batch.
- Document IDs are sourced from the client-rendered list. The function does not independently verify that the document belongs to the route workspace before attempting deletion.
- Rules must authorize both paths and validate their shared key/metadata relationship. Deletion policy (owner/editor) remains a WP-02 decision.

### 7. `app/(routes)/workspace/_components/RichTextEditor.jsx`
- Listens to `documentOutput/{documentid}`; writes `output` and `editedBy` via `updateDoc` on autosave.
- Document ID and user email are client context. `editedBy` is not a trusted identity attribute.
- Rules must resolve output -> metadata -> workspace authorization and enforce key/docId/relationship invariants. Client session guards are defense-in-depth, not authorization.

### 8. `app/(routes)/workspace/_components/SideNav.jsx`
- Listens to `workspaceDocuments` filtered by numeric `workspaceId`.
- Creates metadata/output records using a batch; document ID is client-generated, `workspaceId` comes from route, and `createdBy` is client email.
- The file-count limit is client-enforced and can be bypassed; any plan/entitlement limit needs trusted enforcement if security/business-critical.
- Rules must validate parent workspace access, document create policy, allowed fields, and output key/link integrity.

## Authorization/data-integrity risks surfaced (source-level)
1. **P1 dependency — Firestore Rules/default-deny:** all direct client operations depend on Rules. The approved design draft says deployed Rules were believed permissive, but exact live rules must be reconfirmed. Treat this as a blocking security verification item, not an assumption that source client checks protect data.
2. **Client-asserted ownership/org:** workspace creation uses email and client Clerk `orgId`/email fallback. Neither is a trusted authorization grant. No UID owner/scope metadata or trusted membership record is present in the reviewed creation path.
3. **Relationship checks:** document metadata carries `workspaceId`; output carries `docId`. Rules must validate metadata->workspace and output->metadata relationships and prevent forged or mismatched IDs.
4. **Delete authorization:** cascade and document deletion are invoked from client IDs. Rules must authorize each child and parent; client query filters and UI confirmation are not security boundaries.
5. **Query compatibility:** workspace list and SideNav queries filter by `orgId` and `workspaceId` respectively. Final Rules must prove query authorization; otherwise the query shape must be redesigned.
6. **Mutable fields:** DocumentInfo exposes only display metadata controls but uses dynamic field updates. Rules must whitelist fields and reject changes to `id`, `workspaceId`, creator, or future security metadata.
7. **Plan limits:** `NEXT_PUBLIC_MAX_FILE_COUNT` is checked client-side in SideNav. This is not enforceable as a hard entitlement limit without trusted enforcement.

## WP-02 decisions that block WP-04
- Canonical personal/org scope and legacy workspace classification.
- Trusted UID ownership and membership record provisioning/revocation.
- Organization role mapping and editor document-deletion policy.
- Whether existing client queries remain Rules-compatible or move to trusted server query endpoints.
- Allowed mutable fields and canonical ID/key rules for each collection.
- Existing data dry-run/migration mapping and ambiguous-record handling.

## Recommended next bounded work
1. Resolve the WP-02 decisions above in the authorization design with owner review.
2. Confirm exact deployed Rules state and arrange safe staging/emulator validation.
3. Use this matrix as the basis for WP-04 Rules tests and per-collection policy implementation.
4. Keep production Rules, data migrations, configuration changes, and deployment approval-gated.

**No application code, Firestore Rules, environment, production data, or deployment was changed during D3 inventory.**
