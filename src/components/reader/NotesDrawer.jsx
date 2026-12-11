// src/components/reader/NotesDrawer.jsx
// Document- and topic-scoped Notes drawer preserving legacy `readx_notes_*` localStorage format
// and optional /api/notes synchronization via notesService.

import { useEffect, useRef, useState } from 'react';
import { storageService } from '../../services/storageService.js';
import { notesService } from '../../services/notesService.js';
import styles from './NotesDrawer.module.css';

function normalizeNotesArray(raw) {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item) => item && typeof item === 'object' && typeof item.text === 'string')
    .map((item, idx) => ({
      id: String(item.id || `note_${idx}_${Date.now()}`),
      text: item.text,
      createdAt: item.createdAt || new Date().toISOString(),
      updatedAt: item.updatedAt || item.createdAt || new Date().toISOString()
    }));
}

export function saveNotesWithResult(safeType, safeTargetId, updatedNotes) {
  const result = storageService.saveLocalNotes(safeType, safeTargetId, updatedNotes);
  if (!result || !result.ok) {
    return {
      ok: false,
      errorMessage: result?.quotaExceeded
        ? 'Browser storage is full. Please delete older notes or documents to free space.'
        : result?.error || 'Could not save note to browser storage.'
    };
  }
  return { ok: true, errorMessage: '' };
}

export function NotesDrawer({
  isOpen,
  onClose,
  noteType = 'topic', // 'topic' | 'document'
  targetId = '',
  title = 'Notes',
  initialDraft = ''
}) {
  const safeTargetId = String(targetId || '').trim();
  const safeType = noteType === 'doc' || noteType === 'document' ? 'doc' : 'topic';

  function loadMergedLocalNotes() {
    if (!safeTargetId) return [];
    const primary = normalizeNotesArray(storageService.getLocalNotes(safeType, safeTargetId));
    if (safeType !== 'doc') return primary;
    // Safely include any pre-fix 'document'-prefixed notes without writing duplicate keys or deleting them
    const legacyDocPrefix = normalizeNotesArray(
      storageService.getLocalNotes('document', safeTargetId)
    );
    if (legacyDocPrefix.length === 0) return primary;
    const mergedMap = new Map();
    primary.forEach((n) => mergedMap.set(n.id, n));
    legacyDocPrefix.forEach((n) => {
      if (!mergedMap.has(n.id)) mergedMap.set(n.id, n);
    });
    return Array.from(mergedMap.values());
  }

  const [notes, setNotes] = useState(() =>
    isOpen && safeTargetId ? loadMergedLocalNotes() : []
  );
  const [draft, setDraft] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [editingText, setEditingText] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [statusMessage, setStatusMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [isListening, setIsListening] = useState(false);

  const textareaRef = useRef(null);
  const recognitionRef = useRef(null);

  // Load local notes immediately and optionally merge remote notes
  useEffect(() => {
    if (!isOpen || !safeTargetId) return;
    setErrorMessage('');
    setConfirmDeleteId(null);

    const local = loadMergedLocalNotes();
    setNotes(local);

    let active = true;
    notesService
      .getNotes(safeType, safeTargetId)
      .then((remoteRes) => {
        if (!active) return;
        const remoteList = Array.isArray(remoteRes)
          ? remoteRes
          : Array.isArray(remoteRes?.notes)
          ? remoteRes.notes
          : null;
        if (remoteList && remoteList.length > 0) {
          const normalizedRemote = normalizeNotesArray(remoteList);
          // Merge by id, preserving local notes that may not have synced yet
          const mergedMap = new Map();
          normalizedRemote.forEach((n) => mergedMap.set(n.id, n));
          local.forEach((n) => {
            if (!mergedMap.has(n.id)) mergedMap.set(n.id, n);
          });
          const merged = Array.from(mergedMap.values()).sort(
            (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
          );
          setNotes(merged);
          storageService.saveLocalNotes(safeType, safeTargetId, merged);
        }
      })
      .catch(() => {
        // Offline / local mode silently preserves localStorage notes
      });

    return () => {
      active = false;
    };
  }, [isOpen, safeType, safeTargetId]);

  // Pre-fill selected quote into draft if passed from SelectionToolbar
  useEffect(() => {
    if (isOpen && initialDraft) {
      setDraft((prev) => (prev ? `${prev}\n\n"${initialDraft}"` : `"${initialDraft}"\n`));
    }
  }, [isOpen, initialDraft]);

  // Focus textarea & handle Escape key
  useEffect(() => {
    if (!isOpen) return;
    const timer = setTimeout(() => {
      textareaRef.current?.focus();
    }, 50);

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose?.();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('keydown', handleKeyDown);
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // ignore
        }
        recognitionRef.current = null;
        setIsListening(false);
      }
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const speechSupported =
    typeof window !== 'undefined' &&
    Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);

  function persistLocal(updatedNotes) {
    const res = saveNotesWithResult(safeType, safeTargetId, updatedNotes);
    if (!res.ok) {
      setErrorMessage(res.errorMessage);
      return false;
    }
    setErrorMessage('');
    return true;
  }

  async function handleSaveNote(e) {
    e.preventDefault();
    const cleaned = draft.trim();
    if (!cleaned || !safeTargetId) return;

    const now = new Date().toISOString();
    const newNote = {
      id: `note_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      text: cleaned,
      createdAt: now,
      updatedAt: now
    };

    const nextNotes = [newNote, ...notes];
    if (!persistLocal(nextNotes)) return;

    setNotes(nextNotes);
    setDraft('');
    setStatusMessage('Note saved to local storage.');
    storageService.recordFeatureUse('notes_created');

    try {
      await notesService.createNote(safeType, safeTargetId, cleaned, newNote.id);
      setStatusMessage('Note saved & synced.');
    } catch {
      // Local persistence already succeeded
    }
  }

  async function handleCommitEdit(noteId) {
    const cleaned = editingText.trim();
    if (!cleaned) {
      setErrorMessage('Note text cannot be empty.');
      return;
    }
    const now = new Date().toISOString();
    const nextNotes = notes.map((n) =>
      n.id === noteId ? { ...n, text: cleaned, updatedAt: now } : n
    );

    if (!persistLocal(nextNotes)) return;
    setNotes(nextNotes);
    setEditingId(null);
    setEditingText('');
    setErrorMessage('');
    setStatusMessage('Note updated.');

    try {
      await notesService.updateNote(safeType, safeTargetId, noteId, cleaned);
    } catch {
      // Local update preserved
    }
  }

  async function handleConfirmDelete(noteId) {
    const nextNotes = notes.filter((n) => n.id !== noteId);
    if (!persistLocal(nextNotes)) return;
    setNotes(nextNotes);
    setConfirmDeleteId(null);
    setStatusMessage('Note deleted.');

    try {
      await notesService.deleteNote(safeType, safeTargetId, noteId);
    } catch {
      // Local deletion preserved
    }
  }

  function handleToggleDictation() {
    if (!speechSupported) return;
    if (isListening && recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      setIsListening(false);
      return;
    }

    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    const recognition = new SpeechRec();
    recognition.lang = 'en-US';
    recognition.interimResults = false;
    recognition.continuous = true;

    recognition.onresult = (event) => {
      let transcript = '';
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        if (event.results[i].isFinal) {
          transcript += `${event.results[i][0].transcript} `;
        }
      }
      if (transcript.trim()) {
        setDraft((prev) => (prev ? `${prev.trimEnd()} ${transcript.trim()}` : transcript.trim()));
      }
    };

    recognition.onerror = () => {
      setIsListening(false);
    };
    recognition.onend = () => {
      setIsListening(false);
    };

    recognitionRef.current = recognition;
    recognition.start();
    setIsListening(true);
  }

  return (
    <div
      className={styles.backdrop}
      onClick={onClose}
      role="presentation"
    >
      <aside
        className={styles.drawer}
        role="dialog"
        aria-modal="true"
        aria-label={`Notes for ${title}`}
        onClick={(e) => e.stopPropagation()}
      >
        <header className={styles.header}>
          <div>
            <span className={styles.eyebrow}>
              {safeType === 'doc' ? 'Document Notes' : 'Topic Notes'}
            </span>
            <h2 className={styles.title}>{title}</h2>
          </div>
          <button
            type="button"
            className={styles.closeBtn}
            onClick={onClose}
            aria-label="Close notes drawer"
          >
            ✕
          </button>
        </header>

        <form className={styles.composer} onSubmit={handleSaveNote}>
          <label htmlFor="rxNoteComposer" className={styles.composerLabel}>
            Write a study note for this {safeType}
          </label>
          <textarea
            id="rxNoteComposer"
            ref={textareaRef}
            className={styles.textarea}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Capture key definitions, questions, or reminders..."
          />
          <div className={styles.composerActions}>
            {speechSupported ? (
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={handleToggleDictation}
                aria-pressed={isListening}
              >
                {isListening ? '⏹ Stop Dictation' : '🎙 Speak to Write'}
              </button>
            ) : (
              <span className={styles.timestamp}>
                Saved per {safeType === 'doc' ? 'document' : 'topic'} ID
              </span>
            )}
            <button
              type="submit"
              className="btn btn-primary btn-sm"
              disabled={!draft.trim() || !safeTargetId}
            >
              Save Note
            </button>
          </div>
        </form>

        {statusMessage && (
          <div className={styles.statusNotice} role="status" aria-live="polite">
            {statusMessage}
          </div>
        )}

        {errorMessage && (
          <div className={styles.errorBanner} role="alert">
            {errorMessage}
          </div>
        )}

        <div className={styles.notesList}>
          {notes.length === 0 ? (
            <div className={styles.emptyState}>
              <p>No notes saved yet for this {safeType === 'doc' ? 'document' : 'topic'}.</p>
              <p className="text-caption">
                Storage key: <code>{storageService.getNotesStorageKey(safeType, safeTargetId)}</code>
              </p>
            </div>
          ) : (
            notes.map((note) => (
              <article key={note.id} className={styles.noteCard}>
                {editingId === note.id ? (
                  <>
                    <textarea
                      className={styles.textarea}
                      value={editingText}
                      onChange={(e) => setEditingText(e.target.value)}
                      aria-label="Edit note text"
                    />
                    <div className={styles.noteBtnRow}>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => handleCommitEdit(note.id)}
                      >
                        Update
                      </button>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        onClick={() => {
                          setEditingId(null);
                          setEditingText('');
                        }}
                      >
                        Cancel
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    <p className={styles.noteBody}>{note.text}</p>
                    <div className={styles.noteMetaRow}>
                      <span className={styles.timestamp}>
                        {new Date(note.updatedAt || note.createdAt).toLocaleString()}
                      </span>
                      <div className={styles.noteBtnRow}>
                        <button
                          type="button"
                          className={styles.iconBtn}
                          onClick={() => {
                            setEditingId(note.id);
                            setEditingText(note.text);
                            setConfirmDeleteId(null);
                          }}
                          aria-label="Edit note"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          className={`${styles.iconBtn} ${styles.dangerBtn}`}
                          onClick={() => setConfirmDeleteId(note.id)}
                          aria-label="Delete note"
                        >
                          Delete
                        </button>
                      </div>
                    </div>

                    {confirmDeleteId === note.id && (
                      <div className={styles.confirmBox} role="alertdialog" aria-label="Confirm delete note">
                        <span>Delete this note?</span>
                        <div className={styles.noteBtnRow}>
                          <button
                            type="button"
                            className={`${styles.iconBtn} ${styles.dangerBtn}`}
                            onClick={() => handleConfirmDelete(note.id)}
                          >
                            Confirm
                          </button>
                          <button
                            type="button"
                            className={styles.iconBtn}
                            onClick={() => setConfirmDeleteId(null)}
                          >
                            Keep
                          </button>
                        </div>
                      </div>
                    )}
                  </>
                )}
              </article>
            ))
          )}
        </div>
      </aside>
    </div>
  );
}

export default NotesDrawer;
