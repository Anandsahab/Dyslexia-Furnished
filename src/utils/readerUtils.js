// src/utils/readerUtils.js
// Shared content formatting, pagination, sentence splitting, and plain-text extraction utilities
// used across ReaderPage, LayoutCReaderModal, and UploadPage.

/**
 * Format raw byte size into human-readable string (consistent with legacy upload.js).
 */
export function formatFileSize(bytes) {
  const num = Number(bytes) || 0;
  if (num < 1024) return `${num} B`;
  if (num < 1024 * 1024) return `${(num / 1024).toFixed(1)} KB`;
  return `${(num / (1024 * 1024)).toFixed(2)} MB`;
}

/**
 * Split a paragraph or sentence block into individual readable sentences while preserving punctuation.
 */
export function splitIntoSentences(text) {
  if (!text || typeof text !== 'string') return [];
  const trimmed = text.trim();
  if (!trimmed) return [];
  const parts = trimmed.split(/(?<=[.!?])\s+(?=[A-Z0-9"'(])/g).filter(Boolean);
  return parts.length > 0 ? parts : [trimmed];
}

/**
 * Decode basic HTML entities safely for plain text views (TTS, Visual Learning, word count).
 */
export function stripHtmlToText(input) {
  if (!input || typeof input !== 'string') return '';
  return input
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<\/(p|h1|h2|h3|h4|h5|h6|li|tr|div|section|blockquote|pre)>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

/**
 * Compute word count from HTML or plain text.
 */
export function countWords(content) {
  const plain = stripHtmlToText(content);
  if (!plain) return 0;
  return plain.split(/\s+/).filter(Boolean).length;
}

/**
 * Estimate reading time in minutes (calibrated slightly slower for accessible reading pacing).
 */
export function estimateReadMinutes(content, wpm = 180) {
  const words = countWords(content);
  if (words === 0) return 1;
  return Math.max(1, Math.ceil(words / wpm));
}

/**
 * Check whether extracted or article content looks like HTML markup.
 */
export function isHtmlContent(content) {
  if (!content || typeof content !== 'string') return false;
  const trimmed = content.trim();
  return /^<(div|table|h1|h2|h3|p|ul|ol|section|article|blockquote|pre)\b/i.test(trimmed) ||
    /<(p|h2|h3|ul|ol|table|pre)\b[^>]*>[\s\S]*<\/(p|h2|h3|ul|ol|table|pre)>/i.test(trimmed);
}

/**
 * Parse simple HTML article/parsed tables into structured React-safe blocks,
 * OR split plain extracted document text by page markers into pages & structured blocks.
 * Returns { pages: Array<{ pageNumber, blocks: Array<{ id, type, level?, text?, items?, rows? }> }>, toc: Array<{ id, title, level }> }
 */
export function parseContentToReaderModel(rawContent, fallbackTitle = 'Document') {
  if (!rawContent || typeof rawContent !== 'string' || !rawContent.trim()) {
    return { pages: [], toc: [] };
  }

  const trimmed = rawContent.trim();

  // Case 1: Structured HTML (curated CORE_ARTICLES, DOCX/CSV/XLSX HTML tables/sections)
  if (isHtmlContent(trimmed)) {
    const blocks = [];
    const toc = [];

    // Match top-level semantic tags cleanly
    const tokenRegex = /<(h[1-4]|p|ul|ol|pre|table|blockquote)([^>]*)>([\s\S]*?)<\/\1>/gi;
    let match;
    let idx = 0;

    while ((match = tokenRegex.exec(trimmed)) !== null) {
      const tag = match[1].toLowerCase();
      const attrs = match[2] || '';
      const inner = match[3] || '';
      idx += 1;

      const idMatch = attrs.match(/\bid=["']([^"']+)["']/i);
      const explicitId = idMatch ? idMatch[1] : `sec-${idx}`;

      if (tag === 'h1' || tag === 'h2' || tag === 'h3' || tag === 'h4') {
        const text = stripHtmlToText(inner);
        if (text) {
          const level = Number(tag.slice(1));
          blocks.push({ id: explicitId, type: 'heading', level, text });
          toc.push({ id: explicitId, title: text, level });
        }
      } else if (tag === 'ul' || tag === 'ol') {
        const items = [];
        const liRegex = /<li[^>]*>([\s\S]*?)<\/li>/gi;
        let liMatch;
        while ((liMatch = liRegex.exec(inner)) !== null) {
          const liText = stripHtmlToText(liMatch[1]);
          if (liText) items.push(liText);
        }
        if (items.length > 0) {
          blocks.push({ id: `list-${idx}`, type: 'list', ordered: tag === 'ol', items });
        }
      } else if (tag === 'pre') {
        const text = stripHtmlToText(inner.replace(/<\/?code[^>]*>/gi, ''));
        if (text) {
          blocks.push({ id: `code-${idx}`, type: 'code', text });
        }
      } else if (tag === 'table') {
        const rows = [];
        const trRegex = /<tr[^>]*>([\s\S]*?)<\/tr>/gi;
        let trMatch;
        while ((trMatch = trRegex.exec(inner)) !== null) {
          const cells = [];
          const cellRegex = /<(th|td)[^>]*>([\s\S]*?)<\/\1>/gi;
          let cellMatch;
          while ((cellMatch = cellRegex.exec(trMatch[1])) !== null) {
            cells.push({
              isHeader: cellMatch[1].toLowerCase() === 'th',
              text: stripHtmlToText(cellMatch[2])
            });
          }
          if (cells.length > 0) rows.push(cells);
        }
        if (rows.length > 0) {
          blocks.push({ id: `table-${idx}`, type: 'table', rows });
        }
      } else {
        const text = stripHtmlToText(inner);
        if (text) {
          blocks.push({
            id: `para-${idx}`,
            type: tag === 'blockquote' ? 'quote' : 'paragraph',
            text
          });
        }
      }
    }

    if (blocks.length > 0) {
      return {
        pages: [{ pageNumber: 1, blocks }],
        toc
      };
    }
  }

  // Case 2: Multi-page extracted plain text (PDFs, TXT, MD, RTF, JSON, XML, etc.)
  const rawPages = trimmed.split(/-- Page Break --|<!-- Page \d+ -->/i);
  const pages = [];
  const toc = [];
  let blockCounter = 0;

  rawPages.forEach((pageText, pageIdx) => {
    const pageNumber = pageIdx + 1;
    const cleanPage = pageText.trim();
    if (!cleanPage) return;

    const blocks = [];
    const chunks = cleanPage.split(/\n\s*\n/);

    chunks.forEach((chunk) => {
      const cleanChunk = chunk.trim();
      if (!cleanChunk) return;
      const lines = cleanChunk.split(/\n/).map((l) => l.trim()).filter(Boolean);
      if (lines.length === 0) return;

      blockCounter += 1;
      const firstLine = lines[0];
      const headingId = `page-${pageNumber}-sec-${blockCounter}`;

      // Markdown heading
      const mdHeading = firstLine.match(/^(#{1,4})\s+(.+)$/);
      if (mdHeading && lines.length === 1) {
        const level = Math.min(4, Math.max(2, mdHeading[1].length));
        const title = mdHeading[2].trim();
        blocks.push({ id: headingId, type: 'heading', level, text: title });
        toc.push({ id: headingId, title, level });
        return;
      }

      // Structured section headings preserved from legacy formatExtractedContentToHTML
      if (
        lines.length === 1 &&
        (/^(question|chapter|section)\s*\d+/i.test(firstLine) ||
          /^(input format|output format|sample input|sample output)/i.test(firstLine))
      ) {
        blocks.push({ id: headingId, type: 'heading', level: 3, text: firstLine });
        toc.push({ id: headingId, title: firstLine, level: 3 });
        return;
      }

      if (
        lines.length === 1 &&
        /^[A-Z0-9\s:,.\-?]{4,60}$/.test(cleanChunk) &&
        !cleanChunk.endsWith('.') &&
        !cleanChunk.includes('http')
      ) {
        blocks.push({ id: headingId, type: 'heading', level: 2, text: cleanChunk });
        toc.push({ id: headingId, title: cleanChunk, level: 2 });
        return;
      }

      if (/^[\u2022\u25E6\u2023\-*]\s+/.test(cleanChunk)) {
        const items = lines.map((l) => l.replace(/^[\u2022\u25E6\u2023\-*]\s+/, '').trim()).filter(Boolean);
        blocks.push({ id: `list-${blockCounter}`, type: 'list', ordered: false, items });
        return;
      }

      if (/^\d+[.)]\s+/.test(cleanChunk)) {
        const items = lines.map((l) => l.replace(/^\d+[.)]\s+/, '').trim()).filter(Boolean);
        blocks.push({ id: `list-${blockCounter}`, type: 'list', ordered: true, items });
        return;
      }

      blocks.push({
        id: `para-${blockCounter}`,
        type: 'paragraph',
        text: lines.join(' ')
      });
    });

    if (blocks.length > 0) {
      pages.push({ pageNumber, blocks });
    }
  });

  if (pages.length === 0) {
    return {
      pages: [{ pageNumber: 1, blocks: [{ id: 'para-fallback', type: 'paragraph', text: fallbackTitle }] }],
      toc: []
    };
  }

  return { pages, toc };
}

/**
 * Flatten reader model into ordered speech sentences for TTS playback.
 */
export function extractSentencesForSpeech(rawContent) {
  const plain = stripHtmlToText(rawContent);
  if (!plain) return [];
  const paragraphs = plain.split(/\n+/).map((p) => p.trim()).filter(Boolean);
  const sentences = [];
  paragraphs.forEach((p) => {
    splitIntoSentences(p).forEach((s) => {
      if (s.trim()) sentences.push(s.trim());
    });
  });
  return sentences;
}
