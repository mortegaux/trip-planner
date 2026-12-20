import { useRef, useState } from 'react';
import type { Document } from '../db';
import ConfirmDialog from './ConfirmDialog';
import './DocumentPanel.css';

export const MAX_DOCUMENT_SIZE_BYTES = 25 * 1024 * 1024;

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
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] || null;
    if (file && file.size > MAX_DOCUMENT_SIZE_BYTES) {
      setUploadError(`"${file.name}" exceeds the 25 MB size limit`);
      if (fileInputRef.current) fileInputRef.current.value = '';
      setDocFile(null);
      return;
    }
    setUploadError('');
    setDocFile(file);
  };

  const handleUpload = (e: React.FormEvent) => {
    e.preventDefault();
    if (!docFile) return;
    if (docFile.size > MAX_DOCUMENT_SIZE_BYTES) {
      setUploadError(`"${docFile.name}" exceeds the 25 MB size limit`);
      if (fileInputRef.current) fileInputRef.current.value = '';
      setDocFile(null);
      return;
    }
    onUpload(docFile, docCategory);
    setDocFile(null);
    setDocCategory('Other');
    setUploadError('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  return (
    <section>
      <h2>Documents</h2>
      {!readOnly && (
        <form onSubmit={handleUpload} className="add-trip-form upload-form">
          <div className="form-group">
            <label htmlFor="doc-upload">Upload File</label>
            <input ref={fileInputRef} id="doc-upload" type="file" onChange={handleFileSelect} required />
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
          <button type="submit" className="btn-submit">Upload</button>
          {uploadError && <p className="form-error" role="alert">{uploadError}</p>}
        </form>
      )}

      <div className="document-list">
        {documents.map((doc) => (
          <div key={doc.id} className="trip-card document-item">
            <div>
              <span className="document-category">{doc.category}</span>
              <span className="document-name">{doc.name}</span>
            </div>
            <div className="document-actions">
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

      <ConfirmDialog
        open={deleteTarget !== null}
        title="Delete document?"
        message="This document will be permanently removed."
        confirmLabel="Confirm"
        danger
        onConfirm={() => { if (deleteTarget) onDelete(deleteTarget); setDeleteTarget(null); }}
        onCancel={() => setDeleteTarget(null)}
      />
    </section>
  );
};

export default DocumentPanel;
