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

function RichTextEditor({ params }) {
  const editorRef = useRef(null);
  const autosaveQueueRef = useRef(null);
  const [autosaveStatus, setAutosaveStatus] = useState('idle');
  const unsubscribeRef = useRef(null);
  const snapshotCoordinatorRef = useRef(null);\n  const snapshotRenderQueueRef = useRef(null);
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

    if (bridgeStatus !== 'authenticated' || !user || !params?.documentid) {
      return () => { active = false; };
    }

    const snapshotRenderQueue = createDocumentSnapshotRenderQueue({
      renderSnapshot: (parsed) => editorInstance?.render(parsed),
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
        console.error('Unable to render document snapshot:', error);
      },
    });

    snapshotRenderQueueRef.current = snapshotRenderQueue;\n\n    const autosaveQueue = createAutosaveQueue(async () => {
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
      unsubscribeRef.current = onSnapshot(doc(db, 'documentOutput', params.documentid), (snapshot) => {
        if (!active) return;
        const data = snapshot.exists() ? snapshot.data() : {};
        const isLocalWrite = data.editedBy === user.primaryEmailAddress?.emailAddress;
        const decision = snapshotCoordinatorRef.current?.receiveSnapshot({ isLocalWrite });
        if (!decision) return;
        const isInitialSnapshot = !decision.wasInitialized;
        if (decision.shouldRender && data.output) {
          try {
            const parsed = typeof data.output === 'string' ? (data.output.trim() ? JSON.parse(data.output) : null) : data.output;
            if (parsed) {
              const renderTask = snapshotRenderQueue.render(parsed);
              if (isInitialSnapshot) {
                renderTask.then(() => {
                  if (active && !editorErrorRef.current) setEditorReady(true);
                }).catch(() => {});
              } else {
                renderTask.catch(() => {});
              }
            } else if (isInitialSnapshot) {
              setEditorReady(true);
            }
          } catch (error) {
            editorErrorRef.current = true;
            setEditorReady(false);
            setEditorError('Document contents could not be parsed. Editing is disabled; reload the document to retry.');
            console.error('Error parsing document output:', error);
          }
        } else if (isInitialSnapshot) {
          setEditorReady(true);
        }
      }, (error) => {
        if (!active) return;
        editorErrorRef.current = true;
        setEditorReady(false);
        setEditorError('Unable to synchronize document contents. Editing is disabled; reload the document to retry.');
        console.error('Document output subscription failed:', error);
      });
    };

    editorInstance = new EditorJS({
      holder: 'editorjs',
      onChange: saveDocument,
      onReady: () => {
        if (!active) return;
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
    editorRef.current = editorInstance;

    return () => {
      active = false;
      autosaveQueue.dispose();
      autosaveQueueRef.current = null;
      snapshotRenderQueue.dispose();
      suppressEditorChangeRef.current = false;
      unsubscribeRef.current?.();
      unsubscribeRef.current = null;
      editorRef.current = null;
      snapshotCoordinatorRef.current = null;\n      snapshotRenderQueueRef.current = null;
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
              queue.render(async () => {
                if (!isCurrentSession()) return;
                const existingContent = await generationSession.editor.save();
                if (!isCurrentSession()) return;
                await generationSession.editor.render({ blocks: [...existingContent.blocks, ...normalizedBlocks] });
              }).then(() => {
                if (!isCurrentSession()) return;
                generationSession.coordinator.markLocalEdit();
                autosaveQueueRef.current?.notify();
              }).catch((error) => console.error('Failed to append generated content:', error));
            }}
          />
        </div>
      )}
    </div>
  );
}
export default RichTextEditor;
