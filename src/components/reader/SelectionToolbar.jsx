// src/components/reader/SelectionToolbar.jsx
// Floating contextual toolbar shown when user selects text inside an active reading container.

import { useCallback, useEffect, useState } from 'react';
import styles from './ReaderComponents.module.css';

export function SelectionToolbar({
  containerRef,
  enabled = true,
  onCopy,
  onAddToNotes,
  onSpeakSelection,
  onFocusLine
}) {
  const [selectionState, setSelectionState] = useState({
    visible: false,
    text: '',
    top: 0,
    left: 0
  });
  const [copied, setCopied] = useState(false);

  const hide = useCallback(() => {
    setSelectionState((prev) => (prev.visible ? { visible: false, text: '', top: 0, left: 0 } : prev));
    setCopied(false);
  }, []);

  const updateFromSelection = useCallback(() => {
    if (!enabled || typeof window === 'undefined' || typeof document === 'undefined') {
      hide();
      return;
    }

    const containerEl = containerRef?.current;
    if (!containerEl) {
      hide();
      return;
    }

    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || sel.rangeCount === 0) {
      hide();
      return;
    }

    const selectedText = sel.toString().trim();
    if (selectedText.length < 2) {
      hide();
      return;
    }

    const anchorNode = sel.anchorNode;
    const anchorEl = anchorNode?.nodeType === 1 ? anchorNode : anchorNode?.parentElement;
    if (!anchorEl || !containerEl.contains(anchorEl)) {
      hide();
      return;
    }

    const range = sel.getRangeAt(0);
    const rect = range.getBoundingClientRect();
    if (!rect || (rect.width === 0 && rect.height === 0)) {
      hide();
      return;
    }

    const toolbarWidth = 280;
    const toolbarHeight = 44;
    const gap = 10;

    const vw = window.innerWidth || 1024;
    const vh = window.innerHeight || 768;

    let left = rect.left + rect.width / 2 - toolbarWidth / 2;
    left = Math.max(12, Math.min(left, vw - toolbarWidth - 12));

    let top = rect.top - toolbarHeight - gap;
    if (top < 64) {
      top = Math.min(vh - toolbarHeight - 12, rect.bottom + gap);
    }

    setSelectionState({
      visible: true,
      text: selectedText,
      top: Math.round(top),
      left: Math.round(left)
    });
  }, [containerRef, enabled, hide]);

  useEffect(() => {
    if (!enabled || typeof document === 'undefined') {
      hide();
      return;
    }

    let timer = null;
    const scheduleUpdate = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(updateFromSelection, 30);
    };

    const handleSelectionChange = () => {
      const sel = window.getSelection();
      if (!sel || sel.isCollapsed) {
        hide();
      }
    };

    const handleMouseDown = (e) => {
      if (e.target?.closest?.('[data-rx-selection-toolbar="true"]')) return;
      if (!containerRef?.current?.contains(e.target)) {
        hide();
      }
    };

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        hide();
      }
    };

    document.addEventListener('mouseup', scheduleUpdate);
    document.addEventListener('touchend', scheduleUpdate);
    document.addEventListener('keyup', scheduleUpdate);
    document.addEventListener('selectionchange', handleSelectionChange);
    document.addEventListener('mousedown', handleMouseDown);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('scroll', scheduleUpdate, { passive: true });
    window.addEventListener('resize', scheduleUpdate, { passive: true });

    return () => {
      if (timer) clearTimeout(timer);
      document.removeEventListener('mouseup', scheduleUpdate);
      document.removeEventListener('touchend', scheduleUpdate);
      document.removeEventListener('keyup', scheduleUpdate);
      document.removeEventListener('selectionchange', handleSelectionChange);
      document.removeEventListener('mousedown', handleMouseDown);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('scroll', scheduleUpdate);
      window.removeEventListener('resize', scheduleUpdate);
    };
  }, [containerRef, enabled, hide, updateFromSelection]);

  if (!enabled || !selectionState.visible || !selectionState.text) {
    return null;
  }

  async function handleCopy() {
    const text = selectionState.text;
    try {
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else if (typeof document !== 'undefined') {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      setCopied(true);
      onCopy?.(text);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard denied safely ignored
    }
  }

  return (
    <div
      className={styles.selectionToolbar}
      style={{ top: `${selectionState.top}px`, left: `${selectionState.left}px` }}
      role="toolbar"
      aria-label="Selected text actions"
      data-rx-selection-toolbar="true"
      onMouseDown={(e) => e.preventDefault()}
    >
      <button
        type="button"
        className={styles.selBtn}
        onClick={handleCopy}
        aria-label="Copy selected text"
      >
        {copied ? '✓ Copied' : '📋 Copy'}
      </button>

      {onFocusLine && (
        <button
          type="button"
          className={styles.selBtn}
          onClick={() => {
            onFocusLine(selectionState.text);
            hide();
          }}
          aria-label="Focus selected line"
        >
          🎯 Focus
        </button>
      )}

      {onSpeakSelection && (
        <button
          type="button"
          className={styles.selBtn}
          onClick={() => onSpeakSelection(selectionState.text)}
          aria-label="Read selected text aloud"
        >
          🔊 Read
        </button>
      )}

      {onAddToNotes && (
        <button
          type="button"
          className={styles.selBtn}
          onClick={() => {
            onAddToNotes(selectionState.text);
            hide();
          }}
          aria-label="Add selected text to notes"
        >
          📝 Note
        </button>
      )}
    </div>
  );
}

export default SelectionToolbar;
