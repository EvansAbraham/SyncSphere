"use client";
import React, { useRef, useEffect, useState } from 'react';
import EditorJS from '@editorjs/editorjs';
import Header from '@editorjs/header';
import Delimiter from '@coolbytes/editorjs-delimiter';
import Alert from 'editorjs-alert';
import Marker from '@editorjs/marker';
import InlineCode from '@editorjs/inline-code';
import Underline from '@editorjs/underline';
import Hyperlink from 'editorjs-hyperlink';
import Table from '@editorjs/table';
import SimpleImage from 'simple-image-editorjs';
import List from "@editorjs/list";
import Checklist from '@editorjs/checklist';
import CodeTool from '@editorjs/code';
import Quote from '@editorjs/quote';
import { doc, onSnapshot, updateDoc } from 'firebase/firestore';
import { db } from '@/config/firebaseConfig';
import { useUser } from '@clerk/nextjs';
import GenerateAITemplate from './GenerateAITemplate';
import { useFirebaseAuthBridge } from '@/app/providers/FirebaseAuthBridge';
import { createAutosaveQueue } from '@/lib/document-autosave';
import { Button } from '@/components/ui/button';
import { createDocumentSnapshotCoordinator } from '@/lib/document-snapshot-coordinator';
import { executeDocumentSaveSession } from '@/lib/document-save-session';
import { createDocumentSnapshotRenderQueue } from '@/lib/document-snapshot-render-queue';
import { appendGeneratedBlocksToDocument } from '@/lib/document-ai-append';

function safeTraceError(error) {
  const name = typeof error?.name === 'string' && /^[A-Za-z0-9]{1,40}$/.test(error.name) ? error.name : 'UnknownError';
  const code = typeof error?.code === 'string' && /^[a-z0-9/-]{1,80}$/.test(error.code) ? error.code : null;
  return { errorName: name, errorCode: code };
}

let forwardedTraceCount = 0;
function traceDocumentSync(event, details = {}) {
  const trace = { event, ...details };
  console.info('[DocumentSyncTrace]', trace);
  // Forward only diagnostic event metadata. The server independently whitelists fields.
  if (forwardedTraceCount < 100) {
    forwardedTraceCount += 1;
    fetch('/api/diagnostics/document-sync', {
      method: 'POST',
      credentials: 'same-origin',
      cache: 'no-store',
      keepalive: true,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ event, details }),
    }).catch(() => undefined);
  }
}

function RichTextEditor({ params }) {
  const editorRef = useRef(null);
  const autosaveQueueRef = useRef(null);
  const [autosaveStatus, setAutosaveStatus] = useState('idle');
  const unsubscribeRef = useRef(null);
  const snapshotCoordinatorRef = useRef(null);
  const snapshotRenderQueueRef = useRef(null);
  const suppressEditorChangeRef = useRef(false);
  const { user } = useUser();
  const { status: bridgeStatus } = useFirebaseAuthBridge();
  const [documentOutput, setDocumentOutput] = useState(null);
  const [editorReady, setEditorReady] = useState(false);
  const [editorError, setEditorError] = useState(null);
  const [snapshotRendering, setSnapshotRendering] = useState(false);
  const editorErrorRef = useRef(false);

  useEffect(() => {
    let active = true;
    let editorInstance = null;
    snapshotCoordinatorRef.current = createDocumentSnapshotCoordinator();
    setEditorReady(false);
    setAutosaveStatus('idle');
    setDocumentOutput(null);
    setEditorError(null);
    setSnapshotRendering(false);
    editorErrorRef.current = false;

    traceDocumentSync('editor_session_setup', {
      bridgeStatus,
      clerkUserPresent: Boolean(user),
      documentIdPresent: Boolean(params?.documentid),
    });

    if (bridgeStatus !== 'authenticated' || !user || !params?.documentid) {
      traceDocumentSync('editor_session_blocked', {
        reason: bridgeStatus !== 'authenticated' ? 'firebase_auth_not_ready' : !user ? 'clerk_user_missing' : 'document_id_missing',
      });
      return () => {
        active = false;
        traceDocumentSync('editor_session_cleanup_blocked');
      };
    }

    const snapshotRenderQueue = createDocumentSnapshotRenderQueue({
      renderSnapshot: async (parsed) => {
        traceDocumentSync('editorjs_render_start', {
          blockCount: Array.isArray(parsed?.blocks) ? parsed.blocks.length : null,
        });
        try {
          await editorInstance?.render(parsed);
          traceDocumentSync('editorjs_render_success', {
            blockCount: Array.isArray(parsed?.blocks) ? parsed.blocks.length : null,
          });
        } catch (error) {
          traceDocumentSync('editorjs_render_failure', safeTraceError(error));
          throw error;
        }
      },
      isActive: () => active && bridgeStatus === 'authenticated' && Boolean(user) && !editorErrorRef.current,
      onRenderingChange: (rendering) => {
        if (!active) return;
        suppressEditorChangeRef.current = rendering;
        setSnapshotRendering(rendering);
      },
      onError: (error) => {
        if (!active) return;
        editorErrorRef.current = true;
        setEditorError('Unable to synchronize document contents. Editing is disabled; reload the document to retry.');
        traceDocumentSync('snapshot_render_queue_failure', safeTraceError(error));
      },
    });

    snapshotRenderQueueRef.current = snapshotRenderQueue;

    const autosaveQueue = createAutosaveQueue(async () => {
      if (!active || editorErrorRef.current || bridgeStatus !== 'authenticated' || !user || !editorRef.current || !snapshotCoordinatorRef.current?.initialized) return;
      const currentEditor = editorRef.current;
      const coordinator = snapshotCoordinatorRef.current;
      const documentId = params.documentid;
      const userEmail = user.primaryEmailAddress?.emailAddress;
      const revision = coordinator.localRevision;
      const isCurrentSession = () => active
        && bridgeStatus === 'authenticated'
        && Boolean(user)
        && !editorErrorRef.current
        && editorRef.current === currentEditor
        && snapshotCoordinatorRef.current === coordinator;
      try {
        await executeDocumentSaveSession({
          isCurrent: isCurrentSession,
          prepare: async () => ({
            revision,
            outputData: await currentEditor.save(),
          }),
          persist: ({ outputData }) => updateDoc(doc(db, 'documentOutput', documentId), {
            output: JSON.stringify(outputData),
            editedBy: userEmail,
          }),
          onPersisted: () => coordinator.markPersisted(revision),
        });
      } catch (error) {
        if (isCurrentSession()) {
          console.error('Unable to save document:', error);
          throw error;
        }
      }
    }, () => active && bridgeStatus === 'authenticated' && Boolean(user), {
      maxRetries: 3,
      retryDelays: [1000, 3000, 7000],
      onStatus: (status) => {
        if (active) setAutosaveStatus(status);
      },
    });
    autosaveQueueRef.current = autosaveQueue;

    const saveDocument = () => {
      if (suppressEditorChangeRef.current) return;
      if (!active || editorErrorRef.current || bridgeStatus !== 'authenticated' || !user || !editorRef.current || !snapshotCoordinatorRef.current?.initialized) return;
      snapshotCoordinatorRef.current.markLocalEdit();
      autosaveQueue.notify();
    };

    const listenForDocumentOutput = () => {
      traceDocumentSync('firestore_listener_start', { collection: 'documentOutput', documentIdPresent: Boolean(params.documentid) });
      unsubscribeRef.current = onSnapshot(doc(db, 'documentOutput', params.documentid), (snapshot) => {
        if (!active) {
          traceDocumentSync('firestore_snapshot_ignored_inactive');
          return;
        }
        const exists = snapshot.exists();
        const data = exists ? snapshot.data() : {};
        const isLocalWrite = data.editedBy === user.primaryEmailAddress?.emailAddress;
        traceDocumentSync('firestore_snapshot_received', {
          exists,
          fromCache: snapshot.metadata?.fromCache ?? null,
          hasPendingWrites: snapshot.metadata?.hasPendingWrites ?? null,
          outputPresent: Boolean(data.output),
          outputType: typeof data.output,
          outputLength: typeof data.output === 'string' ? data.output.length : null,
        });
        const decision = snapshotCoordinatorRef.current?.receiveSnapshot({ isLocalWrite });
        if (!decision) {
          traceDocumentSync('firestore_snapshot_no_coordinator');
          return;
        }
        const isInitialSnapshot = !decision.wasInitialized;
        traceDocumentSync('snapshot_render_decision', {
          initial: isInitialSnapshot,
          shouldRender: decision.shouldRender,
          hasLocalChanges: decision.hasLocalChanges,
          isLocalWrite,
        });
        if (decision.shouldRender && data.output) {
          try {
            const parsed = typeof data.output === 'string' ? (data.output.trim() ? JSON.parse(data.output) : null) : data.output;
            traceDocumentSync('document_output_parse_success', {
              parsedType: parsed === null ? 'null' : typeof parsed,
              blockCount: Array.isArray(parsed?.blocks) ? parsed.blocks.length : null,
            });
            if (parsed) {
              const renderTask = snapshotRenderQueue.render(parsed);
              if (isInitialSnapshot) {
                renderTask.then(() => {
                  if (active && !editorErrorRef.current) {
                    setEditorReady(true);
                    traceDocumentSync('editor_initial_snapshot_ready');
                  }
                }).catch((error) => {
                  traceDocumentSync('editor_initial_snapshot_render_rejected', safeTraceError(error));
                });
              } else {
                renderTask.catch((error) => {
                  traceDocumentSync('editor_snapshot_render_rejected', safeTraceError(error));
                });
              }
            } else if (isInitialSnapshot) {
              setEditorReady(true);
              traceDocumentSync('editor_ready_empty_snapshot');
            }
          } catch (error) {
            editorErrorRef.current = true;
            setEditorReady(false);
            setEditorError('Document contents could not be parsed. Editing is disabled; reload the document to retry.');
            traceDocumentSync('document_output_parse_failure', safeTraceError(error));
          }
        } else if (isInitialSnapshot) {
          setEditorReady(true);
          traceDocumentSync('editor_ready_without_output', { snapshotExists: exists });
        }
      }, (error) => {
        if (!active) return;
        editorErrorRef.current = true;
        setEditorReady(false);
        setEditorError('Unable to synchronize document contents. Editing is disabled; reload the document to retry.');
        traceDocumentSync('firestore_listener_failure', safeTraceError(error));
      });
    };

    traceDocumentSync('editorjs_initialization_start');
    try {
      editorInstance = new EditorJS({
      holder: 'editorjs',
      onChange: saveDocument,
      onReady: () => {
        if (!active) {
          traceDocumentSync('editorjs_ready_after_inactive_session');
          return;
        }
        traceDocumentSync('editorjs_ready');
        editorRef.current = editorInstance;
        listenForDocumentOutput();
      },
      tools: {
        header: Header,
        delimiter: Delimiter,
        alert: Alert,
        Marker: { class: Marker },
        inlineCode: { class: InlineCode },
        underline: Underline,
        hyperlink: { class: Hyperlink },
        quote: Quote,
        code: CodeTool,
        table: { class: Table, inlineToolbar: true, config: { rows: 2, cols: 2 } },
        image: SimpleImage,
        list: { class: List, inlineToolbar: true, config: { defaultStyle: 'unordered' } },
        checklist: {
          class: Checklist,
          inlineToolbar: true,
          toggleCheckbox: (event) => {
            try {
              const checkbox = event.target.querySelector('input[type="checkbox"]');
              if (checkbox) checkbox.click();
              else console.error('Checklist checkbox not found.');
            } catch (error) {
              console.error('Checklist interaction failed:', error);
            }
          },
        },
      },
    });
    } catch (error) {
      traceDocumentSync('editorjs_initialization_failure', safeTraceError(error));
      editorErrorRef.current = true;
      setEditorError('Unable to initialize the editor. Reload the document to retry.');
      return () => { active = false; };
    }
    editorRef.current = editorInstance;

    return () => {
      traceDocumentSync('editor_session_cleanup', { editorInitialized: Boolean(editorInstance) });
      active = false;
      autosaveQueue.dispose();
      autosaveQueueRef.current = null;
      snapshotRenderQueue.dispose();
      suppressEditorChangeRef.current = false;
      unsubscribeRef.current?.();
      unsubscribeRef.current = null;
      editorRef.current = null;
      snapshotCoordinatorRef.current = null;
      snapshotRenderQueueRef.current = null;
      if (editorInstance && typeof editorInstance.destroy === 'function') {
        editorInstance.destroy();
      }
      setEditorReady(false);
    };
  }, [bridgeStatus, user, params?.documentid]);

  const message = bridgeStatus === 'loading' ? 'Synchronizing authentication…'
    : bridgeStatus !== 'authenticated' ? 'Editor is unavailable until Firebase authentication is ready.'
    : editorError || (!editorReady ? 'Loading editor…' : null);

  return (
    <div className='lg:-ml-20'>
      {message && <p className='mb-4 text-sm text-muted-foreground'>{message}</p>}
      {editorReady && !editorError && autosaveStatus !== 'idle' && (
        <div className='mb-3 flex items-center gap-2 text-sm' role='status' aria-live='polite'>
          {autosaveStatus === 'saving' && <span className='text-muted-foreground'>Saving changes…</span>}
          {autosaveStatus === 'retrying' && <span className='text-muted-foreground'>Save failed temporarily. Retrying…</span>}
          {autosaveStatus === 'saved' && <span className='text-muted-foreground'>All changes saved.</span>}
          {autosaveStatus === 'error' && <span className='text-destructive'>Unable to save changes. Your latest edits may not be saved.</span>}
          {autosaveStatus === 'error' && <Button type='button' variant='outline' size='sm' onClick={() => autosaveQueueRef.current?.retry()}>Retry save</Button>}
        </div>
      )}
      <div id="editorjs" className={!editorReady || snapshotRendering || editorError ? 'hidden' : ''}></div>
      {bridgeStatus === 'authenticated' && editorReady && !snapshotRendering && !editorError && (
        <div className='fixed bottom-10 md:ml-80 left-0 z-10'>
          <GenerateAITemplate
            onGenerationStart={() => {
              const capturedEditor = editorRef.current;
              const capturedCoordinator = snapshotCoordinatorRef.current;
              const capturedDocumentId = params.documentid;
              return {
                editor: capturedEditor,
                coordinator: capturedCoordinator,
                documentId: capturedDocumentId,
                isCurrent: () => bridgeStatus === 'authenticated'
                  && Boolean(user)
                  && !editorErrorRef.current
                  && editorRef.current === capturedEditor
                  && snapshotCoordinatorRef.current === capturedCoordinator
                  && params.documentid === capturedDocumentId,
              };
            }}
            setGenerateAIOutput={(output, generationSession) => {
              const isCurrentSession = () => generationSession
                && bridgeStatus === 'authenticated'
                && Boolean(user)
                && !editorErrorRef.current
                && editorRef.current === generationSession.editor
                && snapshotCoordinatorRef.current === generationSession.coordinator
                && params.documentid === generationSession.documentId
                && Boolean(generationSession.isCurrent?.());
              if (!isCurrentSession() || !Array.isArray(output.blocks)) return;
              const normalizedBlocks = output.blocks.map((block) => {
                if (block.type === 'table' && block.data?.content) {
                  return {
                    ...block,
                    data: {
                      ...block.data,
                      content: block.data.content.map((row) =>
                        Array.isArray(row) ? row.map((cell) => (typeof cell === 'object' ? Object.values(cell).join(', ') : cell)) : [row]
                      ),
                    },
                  };
                }
                return block;
              });
              const queue = snapshotRenderQueueRef.current;
              if (!queue) return;
              appendGeneratedBlocksToDocument({
                editor: generationSession.editor,
                blocks: normalizedBlocks,
                renderQueue: queue,
                coordinator: generationSession.coordinator,
                autosaveQueue: autosaveQueueRef.current,
                isCurrent: isCurrentSession,
              }).catch((error) => console.error('Failed to append generated content:', error));
            }}
          />
        </div>
      )}
    </div>
  );
}
export default RichTextEditor;
