import { useEffect, useRef, useState } from 'react';
import type { Document } from '../db';
import ConfirmDialog from './ConfirmDialog';
import './DocumentPanel.css';

export const MAX_DOCUMENT_SIZE_BYTES = 25 * 1024 * 1024;

const DOC_FILTERS = ['All', 'Flight', 'Hotel', 'Activity', 'Other'] as const;
type DocFilter = (typeof DOC_FILTERS)[number];

function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 1024) return `${Math.max(0, Math.round(bytes || 0))} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function isPreviewable(doc: Document): boolean {
  return doc.type.startsWith('image/') || doc.type === 'application/pdf';
}

interface DocumentPanelProps {
  documents: Document[];
  onUpload: (file: File, category: Document['category']) => void;
  onDownload: (doc: Document) => void;
  onDelete: (id: string) => void;
  /** View-only mode: no upload or delete affordances (shared-trips viewers). */
  readOnly?: boolean;
}

const DocumentPanel: React.FC<DocumentPanelProps> = ({ documents, onUpload, onDownload, onDelete, readOnly = false }) => {
  const [docFile, setDocFile] = useState<File | null>(null);
  const [docCategory, setDocCategory] = useState<Document['category']>('Other');
  const [filter, setFilter] = useState<DocFilter>('All');
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState('');
  const [previewDoc, setPreviewDoc] = useState<Document | null>(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);
  const lightboxRef = useRef<HTMLDialogElement>(null);
  const previewUrlRef = useRef('');

  useEffect(() => () => {
    if (previewUrlRef.current && typeof URL.revokeObjectURL === 'function') {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = '';
    }
  }, []);

  const openPreview = (doc: Document) => {
    if (previewUrlRef.current && typeof URL.revokeObjectURL === 'function') {
      URL.revokeObjectURL(previewUrlRef.current);
    }
    const url = typeof URL.createObjectURL === 'function' ? URL.createObjectURL(doc.data) : '';
    previewUrlRef.current = url;
    setPreviewDoc(doc);
    setPreviewUrl(url);
    lightboxRef.current?.showModal();
  };

  const closePreview = () => {
    if (previewUrlRef.current && typeof URL.revokeObjectURL === 'function') {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = '';
    }
    setPreviewDoc(null);
    setPreviewUrl('');
    if (lightboxRef.current?.open) lightboxRef.current.close();
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0] || null;
    if (selected && selected.size > MAX_DOCUMENT_SIZE_BYTES) {
      setUploadError(`"${selected.name}" exceeds the 25 MB size limit`);
      setDocFile(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }
    setUploadError('');
    setDocFile(selected);
  };

  const handleUpload = (e: React.FormEvent) => {
    e.preventDefault();
    if (!docFile) return;
    if (docFile.size > MAX_DOCUMENT_SIZE_BYTES) {
      setUploadError(`"${docFile.name}" exceeds the 25 MB size limit`);
      setDocFile(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }
    setUploadError('');
    onUpload(docFile, docCategory);
    setDocFile(null);
    setDocCategory('Other');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const visibleDocuments = filter === 'All' ? documents : documents.filter((d) => d.category === filter);

  return (
    <section>
      <h2>Documents</h2>
      {!readOnly && (
        <form onSubmit={handleUpload} className="add-trip-form upload-form">
          <div className="form-group">
            <label htmlFor="doc-upload">Upload File</label>
            <input ref={fileInputRef} id="doc-upload" type="file" onChange={handleFileChange} required />
          </div>
          <div className="form-group">
            <label htmlFor="doc-category">Category</label>
            <select id="doc-category" value={docCategory} onChange={(e) => setDocCategory(e.target.value as Document['category'])}>
              <option value="Flight">Flight</option>
              <option value="Hotel">Hotel</option>
              <option value="Activity">Activity</option>
              <option value="Other">Other</option>
            </select>
          </div>
          {uploadError && <p className="form-error" role="alert">{uploadError}</p>}
          <button type="submit" className="btn-submit">Upload</button>
        </form>
      )}

      {documents.length > 0 && (
        <div className="doc-filter-pills" role="group" aria-label="Filter documents">
          {DOC_FILTERS.map((f) => {
            const count = f === 'All' ? documents.length : documents.filter((d) => d.category === f).length;
            return (
              <button
                key={f}
                type="button"
                className={`doc-filter-pill${filter === f ? ' doc-filter-pill--active' : ''}`}
                aria-pressed={filter === f}
                onClick={() => setFilter(f)}
              >
                {f} ({count})
              </button>
            );
          })}
        </div>
      )}

      <div className="document-list">
        {visibleDocuments.map((doc) => (
          <div key={doc.id} className="trip-card document-item">
            <div className="document-meta">
              <span className="document-category">{doc.category}</span>
              <span className="document-name">{doc.name}</span>
              <span className="document-size">{formatFileSize(doc.data.size)}</span>
            </div>
            <div className="document-actions">
              {isPreviewable(doc) && (
                <button type="button" className="doc-preview-btn" onClick={() => openPreview(doc)}>Quick Look</button>
              )}
              <button type="button" onClick={() => onDownload(doc)}>View</button>
              {!readOnly && (
                <button type="button" className="delete-btn" onClick={() => setDeleteTarget(doc.id!)}>Delete</button>
              )}
            </div>
          </div>
        ))}
        {!documents.length && (
          <div className="empty-documents">
            <p>No documents yet</p>
            <p className="empty-documents-hint">Upload boarding passes, hotel confirmations, or any travel documents (PDF, images).</p>
          </div>
        )}
      </div>

      <dialog ref={lightboxRef} className="doc-lightbox" aria-label={previewDoc ? `Quick look: ${previewDoc.name}` : 'Document viewer'}>
        {previewDoc && (
          <div className="doc-lightbox-content">
            <div className="doc-lightbox-header">
              <span className="doc-lightbox-title">{previewDoc.name}</span>
              <button type="button" className="cancel-btn" onClick={closePreview}>Close</button>
            </div>
            {previewDoc.type.startsWith('image/') && previewUrl && (
              <img src={previewUrl} alt={previewDoc.name} className="doc-lightbox-img" />
            )}
            {previewDoc.type === 'application/pdf' && previewUrl && (
              <iframe src={previewUrl} title={previewDoc.name} className="doc-lightbox-frame" />
            )}
          </div>
        )}
      </dialog>

      <ConfirmDialog
        open={deleteTarget !== null}
        title="Delete document?"
        message="This document will be permanently removed."
        confirmLabel="Remove document"
        danger
        onConfirm={() => { if (deleteTarget) onDelete(deleteTarget); setDeleteTarget(null); }}
        onCancel={() => setDeleteTarget(null)}
      />
    </section>
  );
};

export default DocumentPanel;
