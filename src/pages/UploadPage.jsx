// src/pages/UploadPage.jsx
// Owner: Tanishka · Member 3 (Phase 3D Migration)
// Upload & Document Management page using documentParserService and storageService.

import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import {
  MAX_FILE_SIZE_BYTES,
  parseDocument,
  validateFile
} from '../services/documentParserService.js';
import { storageService } from '../services/storageService.js';
import { formatFileSize } from '../utils/readerUtils.js';
import { LayoutCReaderModal } from '../components/reader/LayoutCReaderModal.jsx';
import styles from './UploadPage.module.css';

const FILTER_OPTIONS = [
  { id: 'all', label: 'All Files' },
  { id: 'readable', label: 'ReadX Ready' },
  { id: 'docs', label: 'Documents (PDF / Word / Text)' },
  { id: 'sheets', label: 'Sheets & Slides' }
];

const DOC_EXTS = new Set(['pdf', 'doc', 'docx', 'txt', 'md', 'html', 'htm', 'rtf', 'json', 'xml', 'log']);
const SHEET_SLIDE_EXTS = new Set(['xlsx', 'xls', 'csv', 'ppt', 'pptx']);

export function filterUploadedDocs(docs, query, categoryFilter) {
  const cleanQuery = (query || '').trim().toLowerCase();
  return docs.filter((doc) => {
    const ext = String(doc.ext || doc.extension || '').toLowerCase();
    const isReadable = doc.hasExtractableText !== false && Boolean(doc.content && doc.content.trim());

    if (categoryFilter === 'readable' && !isReadable) return false;
    if (categoryFilter === 'docs' && !DOC_EXTS.has(ext)) return false;
    if (categoryFilter === 'sheets' && !SHEET_SLIDE_EXTS.has(ext)) return false;

    if (!cleanQuery) return true;
    const haystack = [doc.title, doc.filename, ext, doc.desc, doc.excerpt]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    return haystack.includes(cleanQuery);
  });
}

export function UploadPage() {
  const { currentUser } = useAuth();
  const userId = currentUser?.id || storageService.getCurrentUserId();

  const [uploads, setUploads] = useState(() => storageService.getUploads(userId));
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState('all');
  const [isDragging, setIsDragging] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [processingLabel, setProcessingLabel] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [activeModalDoc, setActiveModalDoc] = useState(null);

  const fileInputRef = useRef(null);
  const blobUrlsRef = useRef(new Map());

  // Refresh uploads when user scope switches
  useEffect(() => {
    setUploads(storageService.getUploads(userId));
  }, [userId]);

  // Revoke any in-memory object URLs on unmount
  useEffect(() => {
    const urlMap = blobUrlsRef.current;
    return () => {
      urlMap.forEach((url) => {
        try {
          URL.revokeObjectURL(url);
        } catch {
          // ignore
        }
      });
      urlMap.clear();
    };
  }, []);

  const filteredDocs = useMemo(
    () => filterUploadedDocs(uploads, searchQuery, activeFilter),
    [uploads, searchQuery, activeFilter]
  );

  async function processFiles(fileList) {
    const files = Array.from(fileList || []);
    if (files.length === 0) return;

    setErrorMessage('');
    setStatusMessage('');
    setIsProcessing(true);

    let addedCount = 0;
    const errors = [];
    const notices = [];

    for (const file of files) {
      setProcessingLabel(`Parsing ${file.name}...`);
      try {
        // Explicit validation before parsing (supports 50MB max, extension & MIME check)
        validateFile(file);

        const skipDataUrl = file.size > 1.5 * 1024 * 1024;
        const parsedDoc = await parseDocument(file, {
          userId,
          skipDataUrl
        });

        let previewTrimmedForRefresh = skipDataUrl;
        let saveResult = storageService.addUpload(parsedDoc, userId);

        // Retry without embedded originalDataUrl if quota exceeded on binary preview data
        if (!saveResult.success && saveResult.quotaExceeded && parsedDoc.originalDataUrl) {
          const compactDoc = {
            ...parsedDoc,
            originalDataUrl: ''
          };
          saveResult = storageService.addUpload(compactDoc, userId);
          if (saveResult.success) {
            previewTrimmedForRefresh = true;
          }
        }

        if (!saveResult.success) {
          if (saveResult.duplicate) {
            notices.push(`Skipped duplicate file: "${file.name}".`);
            continue;
          }
          if (saveResult.quotaExceeded) {
            errors.push(
              saveResult.error ||
                `Browser storage quota exceeded while saving "${file.name}". Remove older files and retry.`
            );
            continue;
          }
          errors.push(saveResult.error || `Could not save "${file.name}".`);
          continue;
        }

        const savedId = saveResult.document?.id || parsedDoc.id;
        if (savedId && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
          try {
            blobUrlsRef.current.set(savedId, URL.createObjectURL(file));
          } catch {
            // ignore in non-browser tests
          }
        }

        if (previewTrimmedForRefresh) {
          notices.push(
            `Extracted text and metadata for "${file.name}" were saved, while its original binary preview is session-only and will not persist after browser refresh.`
          );
        }
        addedCount += 1;
      } catch (err) {
        errors.push(err?.message || `Failed to process "${file.name}".`);
      }
    }

    setUploads(storageService.getUploads(userId));
    setIsProcessing(false);
    setProcessingLabel('');

    if (addedCount > 0) {
      setStatusMessage(
        `${addedCount} document${addedCount === 1 ? '' : 's'} parsed and saved.${
          notices.length ? ` ${notices.join(' ')}` : ''
        }`
      );
    } else if (notices.length > 0 && errors.length === 0) {
      setStatusMessage(notices.join(' '));
    }

    if (errors.length > 0) {
      setErrorMessage(errors.join(' '));
    }

    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }

  function handleConfirmRemove(docId) {
    const result = storageService.deleteUpload(docId, userId);
    if (result.success) {
      const existingUrl = blobUrlsRef.current.get(docId);
      if (existingUrl) {
        try {
          URL.revokeObjectURL(existingUrl);
        } catch {
          // ignore
        }
        blobUrlsRef.current.delete(docId);
      }
      setUploads(result.uploads);
      setConfirmDeleteId(null);
      setStatusMessage('Document removed from saved uploads.');
    } else {
      setErrorMessage(result.error || 'Could not remove document.');
    }
  }

  const maxMbLabel = Math.round(MAX_FILE_SIZE_BYTES / (1024 * 1024));

  return (
    <main className={styles.pageMain}>
      <div className="container">
        <header className={styles.pageHeader}>
          <span className="text-label">Document Upload & Workspace</span>
          <h1 className={styles.pageTitle}>My Study Documents</h1>
          <p className={styles.pageDesc}>
            Upload course readings, PDFs, slides, spreadsheets, or notes (up to {maxMbLabel}MB) to
            read with ReadX typography, sentence focus, text-to-speech, and study notes.
          </p>
        </header>

        {/* Dropzone */}
        <section
          className={`${styles.dropzone} ${isDragging ? styles.dropzoneActive : ''}`}
          aria-label="Upload documents dropzone"
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            processFiles(e.dataTransfer?.files);
          }}
          onClick={() => fileInputRef.current?.click()}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              fileInputRef.current?.click();
            }
          }}
          tabIndex={0}
          role="button"
          aria-describedby="uploadFormatHelp"
        >
          <span className={styles.dropzoneIcon} aria-hidden="true">
            📄
          </span>
          <h2 className={styles.dropzoneTitle}>
            {isProcessing ? processingLabel : 'Drop files here or click to upload'}
          </h2>
          <p id="uploadFormatHelp" className={styles.dropzoneMeta}>
            Supports PDF, DOCX, DOC, PPT, PPTX, XLSX, XLS, CSV, TXT, MD, HTML, JSON, XML, and RTF.
            Max file size: {maxMbLabel}MB. Executables and archives are automatically blocked.
          </p>
          <span className="btn btn-primary btn-sm">
            {isProcessing ? 'Processing...' : 'Choose Files'}
          </span>
          <input
            ref={fileInputRef}
            type="file"
            multiple
            className={styles.hiddenFileInput}
            aria-label="Select files to upload"
            accept=".pdf,.doc,.docx,.ppt,.pptx,.xlsx,.xls,.csv,.txt,.md,.html,.htm,.json,.xml,.rtf"
            onChange={(e) => processFiles(e.target.files)}
          />
        </section>

        {errorMessage && (
          <div className={styles.errorBanner} role="alert">
            <span>{errorMessage}</span>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => setErrorMessage('')}
            >
              Dismiss
            </button>
          </div>
        )}

        {statusMessage && (
          <div className={styles.statusBanner} role="status" aria-live="polite">
            <span>{statusMessage}</span>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => setStatusMessage('')}
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Search & Filters */}
        <div className={styles.toolbar}>
          <div className={styles.searchWrap}>
            <input
              type="search"
              className={styles.searchInput}
              placeholder="Search uploaded documents by name or type..."
              aria-label="Search uploaded documents"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>

          <div className={styles.filterGroup} role="group" aria-label="Filter uploaded documents">
            {FILTER_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                className={`${styles.filterPill} ${
                  activeFilter === opt.id ? styles.filterPillActive : ''
                }`}
                onClick={() => setActiveFilter(opt.id)}
                aria-pressed={activeFilter === opt.id}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Documents List / Grid */}
        {uploads.length === 0 ? (
          <div className={styles.emptyState}>
            <h3>No Uploaded Documents Yet</h3>
            <p className="text-secondary">
              Upload any supported study file above, or explore curated topics in the Library.
            </p>
            <Link to="/library" className="btn btn-outline btn-sm">
              Browse Learning Library →
            </Link>
          </div>
        ) : filteredDocs.length === 0 ? (
          <div className={styles.emptyState}>
            <h3>No Documents Match Your Filter</h3>
            <p className="text-secondary">
              Try clearing your search query or switching the file type filter.
            </p>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => {
                setSearchQuery('');
                setActiveFilter('all');
              }}
            >
              Reset Filters
            </button>
          </div>
        ) : (
          <div className={styles.docsGrid}>
            {filteredDocs.map((doc) => {
              const ext = String(doc.ext || doc.extension || 'file').toUpperCase();
              const lowerExt = ext.toLowerCase();
              const isBinaryPreviewType = [
                'pdf', 'png', 'jpg', 'jpeg', 'webp', 'svg', 'gif', 'bmp',
                'mp3', 'wav', 'ogg', 'm4a', 'aac', 'flac',
                'mp4', 'webm', 'mov', 'ogv', 'avi', 'mkv'
              ].includes(lowerExt);
              const hasSessionOrSavedBinary = Boolean(
                blobUrlsRef.current.get(doc.id) || doc.originalDataUrl
              );
              const isReadable =
                doc.hasExtractableText !== false && Boolean(doc.content && doc.content.trim());
              const parseStatusLabel = isReadable ? 'ReadX Ready' : 'Original Preserved';
              const sizeLabel = doc.sizeFormatted || formatFileSize(doc.fileSize || doc.originalFile?.size || 0);

              return (
                <article key={doc.id} className={styles.docCard}>
                  <div className={styles.docTopRow}>
                    <span className={styles.extBadge}>{ext}</span>
                    <span className={styles.statusBadge}>{parseStatusLabel}</span>
                  </div>

                  <h3 className={styles.docTitle}>{doc.title || doc.filename}</h3>

                  <div className={styles.docMeta}>
                    <span>{sizeLabel}</span>
                    {doc.wordCount > 0 && <span>· {doc.wordCount} words</span>}
                    {doc.date && <span>· {doc.date}</span>}
                  </div>

                  {isBinaryPreviewType && !hasSessionOrSavedBinary && (
                    <p className="text-caption" style={{ margin: 0, color: 'var(--text-muted)' }}>
                      Original binary preview unavailable after refresh{isReadable ? ' — extracted text remains readable.' : '.'}
                    </p>
                  )}

                  <p className={styles.docExcerpt}>
                    {doc.excerpt || doc.desc || 'Document ready to open in ReadX Reader.'}
                  </p>

                  <div className={styles.cardActions}>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => setActiveModalDoc(doc)}
                    >
                      Open Reader
                    </button>

                    <Link
                      to={`/reader?docId=${encodeURIComponent(doc.id)}`}
                      className="btn btn-outline btn-sm"
                    >
                      Studio View
                    </Link>

                    <button
                      type="button"
                      className={`btn btn-outline btn-sm ${styles.dangerBtn}`}
                      onClick={() => setConfirmDeleteId(doc.id)}
                      aria-label={`Remove ${doc.title || doc.filename}`}
                    >
                      Remove
                    </button>
                  </div>

                  {confirmDeleteId === doc.id && (
                    <div className={styles.confirmBox} role="alertdialog" aria-label="Confirm document removal">
                      <span>Delete "{doc.title || doc.filename}"?</span>
                      <div style={{ display: 'flex', gap: '0.35rem' }}>
                        <button
                          type="button"
                          className={`btn btn-outline btn-sm ${styles.dangerBtn}`}
                          onClick={() => handleConfirmRemove(doc.id)}
                        >
                          Confirm
                        </button>
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          onClick={() => setConfirmDeleteId(null)}
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </div>

      <LayoutCReaderModal
        isOpen={Boolean(activeModalDoc)}
        onClose={() => setActiveModalDoc(null)}
        item={activeModalDoc ? { ...activeModalDoc, noteType: 'doc' } : null}
        blobUrl={activeModalDoc ? blobUrlsRef.current.get(activeModalDoc.id) || '' : ''}
        initialMode={
          activeModalDoc?.hasExtractableText === false ? 'standard' : 'readx'
        }
      />
    </main>
  );
}

export default UploadPage;
