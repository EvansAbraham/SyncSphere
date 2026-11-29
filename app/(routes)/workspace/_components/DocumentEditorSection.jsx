import React from 'react'
import dynamic from 'next/dynamic'
import DocumentHeader from './DocumentHeader'
import DocumentInfo from './DocumentInfo'

const RichTextEditor = dynamic(() => import('./RichTextEditor'), {
  ssr: false,
  loading: () => <p className="mb-4 text-sm text-muted-foreground">Loading editor…</p>,
})

function DocumentEditorSection({ params, setIsVisible }) {
  return (
    <div>
      {/* Header */}
      <DocumentHeader setIsVisible={setIsVisible} />
        {/* Document Info */}
        <DocumentInfo params={params} />
        {/* Editor: browser-only Editor.js boundary */}
        <RichTextEditor params={params}/>
    </div>
  );
}

export default DocumentEditorSection
