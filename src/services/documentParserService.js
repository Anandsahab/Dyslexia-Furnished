// src/services/documentParserService.js
// Multi-format client-side document validation and text/content extraction service.
// Reuses ReadX vendored parsers (pdf.min.js, mammoth.browser.min.js, xlsx.mini.min.js)
// with zero additional npm dependencies.

export const MAX_FILE_SIZE_BYTES = 50 * 1024 * 1024; // 50MB

export const BLOCKED_EXTENSIONS = [
  'zip', 'rar', '7z', 'tar', 'gz', 'bz2', 'xz', 'iso', 'tgz', 'zipx', 'z', 'cab', 'arj',
  'exe', 'msi', 'bat', 'cmd', 'sh', 'bin', 'apk', 'jar', 'dmg', 'app', 'com', 'scr',
  'vbs', 'ps1', 'dll', 'sys', 'deb', 'rpm'
];

export const BLOCKED_MIME_TYPES = [
  'application/zip',
  'application/x-zip-compressed',
  'application/x-zip',
  'multipart/x-zip',
  'application/x-rar-compressed',
  'application/x-rar',
  'application/vnd.rar',
  'application/x-7z-compressed',
  'application/gzip',
  'application/x-gzip',
  'application/x-tar',
  'application/x-bzip2',
  'application/x-xz',
  'application/x-msdownload',
  'application/x-msdos-program',
  'application/x-executable',
  'application/x-sh',
  'application/x-shellscript',
  'application/vnd.microsoft.portable-executable',
  'application/java-archive'
];

export const ALLOWED_EXTENSIONS = [
  // Documents
  'pdf', 'doc', 'docx', 'txt', 'rtf', 'md', 'html', 'htm', 'json', 'xml', 'log',
  // Presentations
  'ppt', 'pptx',
  // Spreadsheets
  'xls', 'xlsx', 'csv',
  // Media (preserved without text extraction)
  'jpg', 'jpeg', 'png', 'webp', 'gif', 'svg', 'bmp',
  'mp3', 'wav', 'ogg', 'm4a', 'aac', 'flac',
  'mp4', 'webm', 'mov', 'ogv', 'avi', 'mkv'
];

const OFFICE_OPEN_XML_EXTENSIONS = ['docx', 'pptx', 'xlsx'];

const MEDIA_EXTENSIONS = {
  image: ['jpg', 'jpeg', 'png', 'webp', 'gif', 'svg', 'bmp'],
  audio: ['mp3', 'wav', 'ogg', 'm4a', 'aac', 'flac'],
  video: ['mp4', 'webm', 'mov', 'ogv', 'avi', 'mkv']
};

export class DocumentParseError extends Error {
  constructor(message, code = 'PARSE_ERROR') {
    super(message);
    this.name = 'DocumentParseError';
    this.code = code;
  }
}

const loadedScriptsCache = new Map();

function loadBrowserScript(src) {
  if (typeof document === 'undefined') {
    return Promise.reject(new DocumentParseError('Document object unavailable for script loading.', 'ENV_ERROR'));
  }
  if (loadedScriptsCache.has(src)) {
    return loadedScriptsCache.get(src);
  }
  const promise = new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[src="${src}"]`);
    if (existing && existing.dataset.loaded === 'true') {
      resolve();
      return;
    }
    const script = document.createElement('script');
    script.src = src;
    script.async = true;
    script.onload = () => {
      script.dataset.loaded = 'true';
      resolve();
    };
    script.onerror = () => {
      loadedScriptsCache.delete(src);
      reject(new DocumentParseError(`Failed to load parser library from ${src}.`, 'PARSER_LOAD_ERROR'));
    };
    document.head.appendChild(script);
  });
  loadedScriptsCache.set(src, promise);
  return promise;
}

async function loadNodeVendoredModule(filename) {
  const nodeModuleId = 'node:module';
  const nodeUrlId = 'node:url';
  const nodePathId = 'node:path';
  const { createRequire } = await import(/* @vite-ignore */ nodeModuleId);
  const { fileURLToPath } = await import(/* @vite-ignore */ nodeUrlId);
  const path = await import(/* @vite-ignore */ nodePathId);
  const currentFile = fileURLToPath(import.meta.url);
  const req = createRequire(currentFile);
  return req(path.resolve(path.dirname(currentFile), '../../js', filename));
}

async function getPdfJsLib(overrides) {
  if (overrides?.pdfjsLib) return overrides.pdfjsLib;
  if (globalThis.pdfjsLib) {
    if (typeof document !== 'undefined' && globalThis.pdfjsLib.GlobalWorkerOptions) {
      globalThis.pdfjsLib.GlobalWorkerOptions.workerSrc = '/js/pdf.worker.min.js';
    }
    return globalThis.pdfjsLib;
  }

  if (typeof document !== 'undefined') {
    await loadBrowserScript('/js/pdf.min.js');
    if (globalThis.pdfjsLib?.GlobalWorkerOptions) {
      globalThis.pdfjsLib.GlobalWorkerOptions.workerSrc = '/js/pdf.worker.min.js';
    }
    if (globalThis.pdfjsLib) return globalThis.pdfjsLib;
  } else {
    if (!globalThis.pdfjsWorker) {
      const workerMod = await loadNodeVendoredModule('pdf.worker.min.js');
      globalThis.pdfjsWorker = workerMod;
    }
    const pdfLib = await loadNodeVendoredModule('pdf.min.js');
    if (pdfLib) return pdfLib;
  }

  throw new DocumentParseError('PDF parser library (pdf.min.js) is unavailable.', 'PARSER_UNAVAILABLE');
}

async function getMammothLib(overrides) {
  if (overrides?.mammoth) return overrides.mammoth;
  if (globalThis.mammoth) return globalThis.mammoth;

  if (typeof document !== 'undefined') {
    await loadBrowserScript('/js/mammoth.browser.min.js');
    if (globalThis.mammoth) return globalThis.mammoth;
  } else {
    const mammothLib = await loadNodeVendoredModule('mammoth.browser.min.js');
    if (mammothLib) return mammothLib;
  }

  throw new DocumentParseError('DOCX parser library (mammoth.browser.min.js) is unavailable.', 'PARSER_UNAVAILABLE');
}

async function getXlsxLib(overrides) {
  if (overrides?.XLSX) return overrides.XLSX;
  if (globalThis.XLSX) return globalThis.XLSX;

  if (typeof document !== 'undefined') {
    await loadBrowserScript('/js/xlsx.mini.min.js');
    if (globalThis.XLSX) return globalThis.XLSX;
  } else {
    const xlsxLib = await loadNodeVendoredModule('xlsx.mini.min.js');
    if (xlsxLib) return xlsxLib;
  }

  throw new DocumentParseError('Spreadsheet/Office parser library (xlsx.mini.min.js) is unavailable.', 'PARSER_UNAVAILABLE');
}

export function getFileExtension(file) {
  if (!file || !file.name) return '';
  const name = String(file.name).trim();
  const lastDot = name.lastIndexOf('.');
  if (lastDot <= 0 || lastDot === name.length - 1) return '';
  return name.slice(lastDot + 1).toLowerCase();
}

export function validateFile(file) {
  if (!file || !file.name) {
    throw new DocumentParseError('No file provided for parsing.', 'INVALID_FILE');
  }

  const ext = getFileExtension(file);
  const mime = String(file.type || '').toLowerCase().trim();

  // 1. Strictly reject ZIP and all archive/executable extensions
  if (
    ext === 'zip' ||
    (BLOCKED_MIME_TYPES.includes(mime) && !OFFICE_OPEN_XML_EXTENSIONS.includes(ext))
  ) {
    throw new DocumentParseError(
      `Files with format .${ext || 'zip'} are not supported. Archive and executable formats cannot be uploaded.`,
      'UNSUPPORTED_ARCHIVE_OR_EXECUTABLE'
    );
  }

  if (BLOCKED_EXTENSIONS.includes(ext)) {
    throw new DocumentParseError(
      `Files with format .${ext} are not supported. Archive and executable formats cannot be uploaded.`,
      'UNSUPPORTED_ARCHIVE_OR_EXECUTABLE'
    );
  }

  // 2. Validate against allowlist
  const isMimeAllowed =
    mime.startsWith('image/') ||
    mime.startsWith('audio/') ||
    mime.startsWith('video/') ||
    mime.startsWith('text/') ||
    mime.includes('pdf') ||
    mime.includes('word') ||
    mime.includes('officedocument') ||
    mime.includes('excel') ||
    mime.includes('powerpoint') ||
    mime.includes('spreadsheet') ||
    mime === 'application/json' ||
    mime === 'application/xml' ||
    mime === 'application/rtf';

  const isExtAllowed = ALLOWED_EXTENSIONS.includes(ext);
  if ((ext && !isExtAllowed) || (!ext && !isMimeAllowed)) {
    throw new DocumentParseError(
      `Unsupported file format (.${ext || 'unknown'}). Please upload a supported study material format.`,
      'UNSUPPORTED_FORMAT'
    );
  }

  // 3. Validate file size (non-empty and <= 50MB)
  const size = typeof file.size === 'number' ? file.size : 0;
  if (size <= 0) {
    throw new DocumentParseError('The selected file is empty (0 bytes).', 'EMPTY_FILE');
  }

  if (size > MAX_FILE_SIZE_BYTES) {
    const sizeMb = Math.round(size / (1024 * 1024));
    throw new DocumentParseError(
      `File is too large (${sizeMb}MB). Maximum allowed upload size is 50MB.`,
      'FILE_TOO_LARGE'
    );
  }

  return {
    valid: true,
    ext: ext || inferExtFromMime(mime) || 'txt',
    mimeType: mime || inferMimeFromExt(ext)
  };
}

function inferExtFromMime(mime) {
  if (!mime) return '';
  if (mime.includes('pdf')) return 'pdf';
  if (mime.includes('wordprocessingml')) return 'docx';
  if (mime === 'application/msword') return 'doc';
  if (mime.includes('spreadsheetml')) return 'xlsx';
  if (mime === 'application/vnd.ms-excel') return 'xls';
  if (mime.includes('presentationml')) return 'pptx';
  if (mime === 'application/vnd.ms-powerpoint') return 'ppt';
  if (mime === 'text/csv') return 'csv';
  if (mime === 'application/json') return 'json';
  if (mime === 'application/xml' || mime === 'text/xml') return 'xml';
  if (mime === 'text/html') return 'html';
  if (mime === 'text/markdown') return 'md';
  if (mime === 'application/rtf' || mime === 'text/rtf') return 'rtf';
  if (mime.startsWith('text/')) return 'txt';
  return '';
}

function inferMimeFromExt(ext) {
  const map = {
    pdf: 'application/pdf',
    docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    doc: 'application/msword',
    pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    ppt: 'application/vnd.ms-powerpoint',
    xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    xls: 'application/vnd.ms-excel',
    csv: 'text/csv',
    txt: 'text/plain',
    log: 'text/plain',
    md: 'text/markdown',
    html: 'text/html',
    htm: 'text/html',
    json: 'application/json',
    xml: 'application/xml',
    rtf: 'application/rtf'
  };
  return map[ext] || 'application/octet-stream';
}

async function readFileAsArrayBuffer(file) {
  if (typeof file.arrayBuffer === 'function') {
    return await file.arrayBuffer();
  }
  if (typeof FileReader !== 'undefined') {
    return await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (e) => resolve(e.target.result);
      reader.onerror = () => reject(new DocumentParseError('Failed to read file bytes.', 'READ_ERROR'));
      reader.readAsArrayBuffer(file);
    });
  }
  throw new DocumentParseError('Unable to read binary file in this environment.', 'READ_ERROR');
}

async function readFileAsText(file) {
  if (typeof file.text === 'function') {
    return await file.text();
  }
  if (typeof FileReader !== 'undefined') {
    return await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (e) => resolve(e.target.result || '');
      reader.onerror = () => reject(new DocumentParseError('Failed to read text file.', 'READ_ERROR'));
      reader.readAsText(file);
    });
  }
  const buf = await readFileAsArrayBuffer(file);
  return new TextDecoder('utf-8').decode(buf);
}

async function readFileAsDataUrl(file, mimeType) {
  const size = typeof file.size === 'number' ? file.size : 0;
  const isImage = mimeType.startsWith('image/');
  if (!isImage && size > 200000) {
    return '';
  }

  if (typeof FileReader !== 'undefined') {
    try {
      const dataUrl = await new Promise((resolve) => {
        const reader = new FileReader();
        reader.onload = (e) => resolve(e.target.result || '');
        reader.onerror = () => resolve('');
        reader.readAsDataURL(file);
      });
      if (!isImage && dataUrl.length > 200000) return '';
      return dataUrl;
    } catch (e) {
      return '';
    }
  }

  try {
    const ab = await readFileAsArrayBuffer(file);
    if (typeof Buffer !== 'undefined') {
      const b64 = Buffer.from(ab).toString('base64');
      const dataUrl = `data:${mimeType};base64,${b64}`;
      if (!isImage && dataUrl.length > 200000) return '';
      return dataUrl;
    }
  } catch (e) {}
  return '';
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function decodeXmlEntities(str) {
  return String(str || '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

function formatPlainTextToHtml(text) {
  const clean = String(text || '').trim();
  if (!clean) return '';
  return clean
    .split(/\n\n+/)
    .map(para => `<p>${escapeHtml(para).replace(/\n/g, '<br>')}</p>`)
    .join('\n');
}

function stripHtmlTags(html) {
  return String(html || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

/**
 * Multi-column & Paragraph-Preserving PDF Text Extractor (migrated from js/upload.js).
 */
export function extractMultiColumnPdfText(pageItems) {
  if (!pageItems || pageItems.length === 0) return '';

  const items = pageItems
    .map(item => {
      const transform = item.transform || [];
      const x = transform[4] !== undefined ? transform[4] : 0;
      const y = transform[5] !== undefined ? transform[5] : 0;
      return {
        str: item.str || '',
        x,
        y,
        width: item.width || 0,
        height: item.height || 0
      };
    })
    .filter(item => item.str.trim().length > 0);

  if (items.length === 0) return '';

  // Sort items vertically top-to-bottom, breaking ties left-to-right
  items.sort((a, b) => {
    if (Math.abs(b.y - a.y) > 4) {
      return b.y - a.y;
    }
    return a.x - b.x;
  });

  const paragraphs = [];
  let currentParagraphLines = [];
  let currentLineItems = [];
  let lastY = null;

  items.forEach(item => {
    if (lastY === null) {
      currentLineItems = [item];
      lastY = item.y;
    } else {
      const yDiff = Math.abs(lastY - item.y);
      if (yDiff <= 4) {
        currentLineItems.push(item);
      } else {
        currentLineItems.sort((a, b) => a.x - b.x);
        const lineStr = currentLineItems.map(i => i.str).join(' ').trim();
        if (lineStr) {
          currentParagraphLines.push(lineStr);
        }
        currentLineItems = [item];

        if (yDiff > 14 && currentParagraphLines.length > 0) {
          paragraphs.push(currentParagraphLines.join('\n'));
          currentParagraphLines = [];
        }
        lastY = item.y;
      }
    }
  });

  if (currentLineItems.length > 0) {
    currentLineItems.sort((a, b) => a.x - b.x);
    const lineStr = currentLineItems.map(i => i.str).join(' ').trim();
    if (lineStr) {
      currentParagraphLines.push(lineStr);
    }
  }

  if (currentParagraphLines.length > 0) {
    paragraphs.push(currentParagraphLines.join('\n'));
  }

  return paragraphs.filter(Boolean).join('\n\n');
}

export function extractTextFromRtf(rtfStr) {
  if (!rtfStr) return '';
  let text = String(rtfStr)
    .replace(/\{\\fonttbl[\s\S]*?\}/gi, '')
    .replace(/\{\\colortbl[\s\S]*?\}/gi, '')
    .replace(/\{\\stylesheet[\s\S]*?\}/gi, '')
    .replace(/\{\\info[\s\S]*?\}/gi, '')
    .replace(/\{\\\*[\s\S]*?\}/gi, '');

  text = text
    .replace(/\\par\b/gi, '\n')
    .replace(/\\line\b/gi, '\n')
    .replace(/\\tab\b/gi, '\t');

  text = text.replace(/\\'([0-9a-fA-F]{2})/g, (match, hex) => {
    try {
      return String.fromCharCode(parseInt(hex, 16));
    } catch (e) {
      return match;
    }
  });

  text = text.replace(/\\u([0-9]{2,5})\??/g, (match, code) => {
    try {
      return String.fromCharCode(parseInt(code, 10));
    } catch (e) {
      return match;
    }
  });

  text = text.replace(/\\[a-zA-Z0-9-]+\b ?/g, '');
  text = text.replace(/[{}]/g, '');
  return text.trim();
}

export function extractBinaryOfficeText(arrayBuffer, minLength = 4) {
  try {
    const uint8 = new Uint8Array(arrayBuffer);
    const strings = [];

    // Scan UTF-16LE text runs
    let currentUtf16 = '';
    for (let i = 0; i < uint8.length - 1; i += 2) {
      const code = uint8[i] | (uint8[i + 1] << 8);
      if (code >= 32 && code <= 126) {
        currentUtf16 += String.fromCharCode(code);
      } else {
        if (currentUtf16.trim().length >= minLength) strings.push(currentUtf16.trim());
        currentUtf16 = '';
      }
    }
    if (currentUtf16.trim().length >= minLength) strings.push(currentUtf16.trim());

    // Scan ASCII text runs
    let currentAscii = '';
    for (let i = 0; i < uint8.length; i++) {
      const b = uint8[i];
      if (b >= 32 && b <= 126) {
        currentAscii += String.fromCharCode(b);
      } else {
        if (currentAscii.trim().length >= minLength) strings.push(currentAscii.trim());
        currentAscii = '';
      }
    }
    if (currentAscii.trim().length >= minLength) strings.push(currentAscii.trim());

    const filtered = strings.filter(s => {
      if (s.length < minLength) return false;
      if (/^(Root Entry|WordDocument|SummaryInformation|DocumentSummaryInformation|Table|CompObj|Current User|PowerPoint Document)/i.test(s)) {
        return false;
      }
      if (/^[^\w\s]+$/.test(s)) return false;
      // Ignore short binary noise fragments
      if (!/[a-zA-Z]{2,}/.test(s)) return false;
      return true;
    });

    const deduped = [];
    for (const s of filtered) {
      if (deduped.length === 0 || deduped[deduped.length - 1] !== s) {
        deduped.push(s);
      }
    }
    return deduped.join('\n\n');
  } catch (err) {
    return '';
  }
}

export function parseCsvToHtml(csvText) {
  if (!csvText || !csvText.trim()) return '';
  const lines = csvText.trim().split(/\r?\n/);
  if (lines.length === 0) return '';

  let html = '<div class="rx-excel-sheet" style="overflow-x:auto; margin-bottom:1.5rem;"><table class="rx-excel-table" style="width:100%; border-collapse:collapse;">';
  lines.forEach((line, idx) => {
    const regex = /(?:,|\n|^)("(?:(?:"")*[^"]*)*"|[^",\n]*|(?:\n|$))/g;
    const cols = [];
    let match;
    while ((match = regex.exec(line)) !== null) {
      let val = match[1] || '';
      if (val.startsWith('"') && val.endsWith('"')) {
        val = val.slice(1, -1).replace(/""/g, '"');
      }
      cols.push(val.trim());
      if (match.index + match[0].length >= line.length) break;
    }
    const cleanCols = cols.length > 0 ? cols : line.split(',');
    const tag = idx === 0 ? 'th' : 'td';
    html += '<tr>' + cleanCols.map(c => `<${tag} style="padding:8px 12px; border:1px solid var(--border-subtle, rgba(255,255,255,0.1)); text-align:left;">${escapeHtml(c)}</${tag}>`).join('') + '</tr>';
  });
  html += '</table></div>';
  return html;
}

function hasZipMagicBytes(uint8) {
  return uint8 && uint8.length >= 4 && uint8[0] === 0x50 && uint8[1] === 0x4b;
}

function hasOle2MagicBytes(uint8) {
  return (
    uint8 &&
    uint8.length >= 8 &&
    uint8[0] === 0xd0 &&
    uint8[1] === 0xcf &&
    uint8[2] === 0x11 &&
    uint8[3] === 0xe0
  );
}

async function parsePdfFile(file, overrides) {
  const pdfjsLib = await getPdfJsLib(overrides);
  const arrayBuffer = await readFileAsArrayBuffer(file);
  const uint8 = new Uint8Array(arrayBuffer);

  let pdf;
  try {
    pdf = await pdfjsLib.getDocument({ data: uint8 }).promise;
  } catch (err) {
    throw new DocumentParseError(
      `Unable to parse PDF file "${file.name}": the file appears to be corrupt or invalid.`,
      'CORRUPT_PDF'
    );
  }

  const numPages = pdf.numPages || 0;
  const pageTexts = [];
  for (let i = 1; i <= numPages; i++) {
    const page = await pdf.getPage(i);
    const tc = await page.getTextContent();
    const extracted = extractMultiColumnPdfText(tc.items);
    if (extracted) pageTexts.push(extracted);
  }

  const fullText = pageTexts.join('\n\n-- Page Break --\n\n').trim();
  const hasExtractableText = Boolean(fullText);

  return {
    content: fullText,
    hasExtractableText,
    desc: hasExtractableText ? undefined : 'PDF original file preserved (no extractable text layer found).',
    metadata: {
      parser: 'pdfjs-multicolumn',
      pageCount: numPages
    }
  };
}

async function parseDocxFile(file, overrides) {
  const arrayBuffer = await readFileAsArrayBuffer(file);
  const uint8 = new Uint8Array(arrayBuffer);
  if (!hasZipMagicBytes(uint8)) {
    throw new DocumentParseError(
      `Unable to parse DOCX file "${file.name}": invalid or corrupt Word document archive.`,
      'CORRUPT_DOCX'
    );
  }

  const mammoth = await getMammothLib(overrides);
  try {
    const result = await mammoth.convertToHtml({ arrayBuffer });
    const html = String(result?.value || '').trim();
    return {
      content: html,
      hasExtractableText: Boolean(html),
      metadata: {
        parser: 'mammoth',
        messagesCount: Array.isArray(result?.messages) ? result.messages.length : 0
      }
    };
  } catch (err) {
    throw new DocumentParseError(
      `Unable to parse DOCX file "${file.name}": ${err?.message || 'corrupt document structure'}.`,
      'CORRUPT_DOCX'
    );
  }
}

async function parseDocFile(file) {
  const arrayBuffer = await readFileAsArrayBuffer(file);
  const uint8 = new Uint8Array(arrayBuffer);

  // Some .doc files are saved as RTF with a .doc extension
  const headerText = new TextDecoder('utf-8', { fatal: false }).decode(uint8.slice(0, 32)).trim();
  if (headerText.startsWith('{\\rtf')) {
    const rawRtf = new TextDecoder('utf-8', { fatal: false }).decode(uint8);
    const cleanText = extractTextFromRtf(rawRtf);
    if (cleanText) {
      return {
        content: formatPlainTextToHtml(cleanText),
        hasExtractableText: true,
        desc: 'Word document text extracted.',
        metadata: { parser: 'doc-rtf-fallback' }
      };
    }
  }

  const text = extractBinaryOfficeText(arrayBuffer);
  if (text && text.length > 10) {
    return {
      content: formatPlainTextToHtml(text),
      hasExtractableText: true,
      desc: 'Word document text extracted.',
      metadata: {
        parser: 'doc-binary-text',
        isOle2: hasOle2MagicBytes(uint8)
      }
    };
  }

  throw new DocumentParseError(
    `Unable to extract readable text from "${file.name}": the .doc file appears to be corrupt or unsupported.`,
    'CORRUPT_DOC'
  );
}

async function parsePptxFile(file, overrides) {
  const arrayBuffer = await readFileAsArrayBuffer(file);
  const uint8 = new Uint8Array(arrayBuffer);
  if (!hasZipMagicBytes(uint8)) {
    throw new DocumentParseError(
      `Unable to parse PPTX file "${file.name}": invalid or corrupt presentation archive.`,
      'CORRUPT_PPTX'
    );
  }

  let slideCardsHtml = '';
  let slideCount = 0;

  // 1. Prefer XLSX.CFB (built into vendored xlsx.mini.min.js) to read compressed PPTX ZIP entries
  try {
    const XLSX = await getXlsxLib(overrides);
    if (XLSX?.CFB?.read) {
      const cfb = XLSX.CFB.read(uint8, { type: 'array' });
      const slidePaths = (cfb.FullPaths || [])
        .filter(p => /ppt\/slides\/slide\d+\.xml$/i.test(p))
        .sort((a, b) => {
          const numA = parseInt(a.match(/slide(\d+)\.xml/i)?.[1] || '0', 10);
          const numB = parseInt(b.match(/slide(\d+)\.xml/i)?.[1] || '0', 10);
          return numA - numB;
        });

      const decoder = new TextDecoder('utf-8', { fatal: false });
      slidePaths.forEach((slidePath, idx) => {
        const entry = XLSX.CFB.find(cfb, slidePath);
        if (!entry || !entry.content) return;
        const xml = decoder.decode(new Uint8Array(entry.content));
        const matches = xml.match(/<a:t>([^<]+)<\/a:t>/gi) || [];
        const textArr = matches
          .map(m => decodeXmlEntities(m.replace(/<\/?a:t>/gi, '').trim()))
          .filter(Boolean);
        const cleanText = textArr.join(' ');
        if (cleanText) {
          slideCount += 1;
          slideCardsHtml += `<div class="rx-slide-card" style="margin-bottom:1.5rem;"><h4>Slide ${idx + 1}</h4><p style="margin-top:0.75rem;">${escapeHtml(cleanText)}</p></div>`;
        }
      });
    }
  } catch (cfbErr) {
    throw new DocumentParseError(
      `Unable to parse PPTX file "${file.name}": ${cfbErr?.message || 'corrupt presentation archive'}.`,
      'CORRUPT_PPTX'
    );
  }

  // 2. Fallback to JSZip if available in host environment
  if (!slideCardsHtml && globalThis.JSZip?.loadAsync) {
    const zip = await globalThis.JSZip.loadAsync(arrayBuffer);
    const slideFiles = [];
    zip.forEach((relativePath, zipEntry) => {
      if (/^ppt\/slides\/slide\d+\.xml$/i.test(relativePath)) {
        slideFiles.push(zipEntry);
      }
    });
    slideFiles.sort((a, b) => {
      const numA = parseInt(a.name.match(/\d+/)?.[0] || '0', 10);
      const numB = parseInt(b.name.match(/\d+/)?.[0] || '0', 10);
      return numA - numB;
    });
    for (let i = 0; i < slideFiles.length; i++) {
      const xml = await slideFiles[i].async('text');
      const matches = xml.match(/<a:t>([^<]+)<\/a:t>/gi) || [];
      const textArr = matches
        .map(m => decodeXmlEntities(m.replace(/<\/?a:t>/gi, '').trim()))
        .filter(Boolean);
      const cleanText = textArr.join(' ');
      if (cleanText) {
        slideCount += 1;
        slideCardsHtml += `<div class="rx-slide-card" style="margin-bottom:1.5rem;"><h4>Slide ${i + 1}</h4><p style="margin-top:0.75rem;">${escapeHtml(cleanText)}</p></div>`;
      }
    }
  }

  if (!slideCardsHtml) {
    throw new DocumentParseError(
      `Unable to extract slide text from "${file.name}": no readable slides were found.`,
      'EMPTY_OR_CORRUPT_PPTX'
    );
  }

  return {
    content: slideCardsHtml,
    hasExtractableText: true,
    desc: `PowerPoint presentation parsed (${slideCount} slide${slideCount === 1 ? '' : 's'}).`,
    metadata: {
      parser: 'cfb-pptx',
      slideCount
    }
  };
}

async function parsePptFile(file) {
  const arrayBuffer = await readFileAsArrayBuffer(file);
  const text = extractBinaryOfficeText(arrayBuffer);
  if (!text || text.length <= 10) {
    throw new DocumentParseError(
      `Unable to extract readable text from "${file.name}": the .ppt file appears to be corrupt or empty.`,
      'CORRUPT_PPT'
    );
  }

  const chunks = text.split(/\n\n+/).filter(Boolean);
  const html = chunks
    .map((chunk, i) => `<div class="rx-slide-card" style="margin-bottom:1.5rem;"><h4>Slide / Section ${i + 1}</h4><p style="margin-top:0.75rem;">${escapeHtml(chunk)}</p></div>`)
    .join('\n');

  return {
    content: html,
    hasExtractableText: true,
    desc: 'PowerPoint presentation content extracted.',
    metadata: {
      parser: 'ppt-binary-text',
      slideCount: chunks.length
    }
  };
}

async function parseSpreadsheetFile(file, overrides) {
  const XLSX = await getXlsxLib(overrides);
  const arrayBuffer = await readFileAsArrayBuffer(file);
  const data = new Uint8Array(arrayBuffer);
  const ext = getFileExtension(file);

  if (ext === 'xlsx' && !hasZipMagicBytes(data)) {
    throw new DocumentParseError(
      `Unable to parse spreadsheet "${file.name}": invalid or corrupt .xlsx archive.`,
      'CORRUPT_SPREADSHEET'
    );
  }

  let workbook;
  try {
    workbook = XLSX.read(data, { type: 'array' });
  } catch (err) {
    if (ext === 'xls' && hasOle2MagicBytes(data)) {
      const binaryText = extractBinaryOfficeText(arrayBuffer);
      if (binaryText && binaryText.length >= 4) {
        return {
          content: `<div class="rx-excel-sheet" style="margin-bottom:1.5rem;">${formatPlainTextToHtml(binaryText)}</div>`,
          hasExtractableText: true,
          desc: 'Legacy Excel (.xls) text extracted.',
          metadata: {
            parser: 'xls-binary-fallback',
            sheetNames: []
          }
        };
      }
    }
    throw new DocumentParseError(
      `Unable to parse spreadsheet "${file.name}": the file appears to be corrupt or invalid.`,
      'CORRUPT_SPREADSHEET'
    );
  }

  const sheetNames = Array.isArray(workbook?.SheetNames) ? workbook.SheetNames : [];
  if (sheetNames.length === 0) {
    throw new DocumentParseError(`Spreadsheet "${file.name}" contains no readable sheets.`, 'EMPTY_SPREADSHEET');
  }

  let htmlTables = '';
  sheetNames.forEach(name => {
    const sheet = workbook.Sheets[name];
    const tableHtml = XLSX.utils.sheet_to_html(sheet, { header: '', footer: '' });
    if (tableHtml) {
      htmlTables += `<div class="rx-excel-sheet" style="margin-bottom:1.5rem;"><h4 style="margin-bottom:0.5rem;">Sheet: ${escapeHtml(name)}</h4>${tableHtml}</div>`;
    }
  });

  if (!htmlTables.trim()) {
    throw new DocumentParseError(`Spreadsheet "${file.name}" has no extractable table data.`, 'EMPTY_SPREADSHEET');
  }

  return {
    content: htmlTables.trim(),
    hasExtractableText: true,
    desc: 'Spreadsheet table converted.',
    metadata: {
      parser: 'xlsx',
      sheetNames
    }
  };
}

async function parseCsvFile(file, overrides) {
  const raw = (await readFileAsText(file)).trim();
  if (!raw) {
    throw new DocumentParseError(`CSV file "${file.name}" is empty.`, 'EMPTY_FILE');
  }

  let tableHtml = '';
  try {
    const XLSX = await getXlsxLib(overrides);
    const wb = XLSX.read(raw, { type: 'string' });
    const sheetName = wb?.SheetNames?.[0];
    if (sheetName) {
      const sheet = wb.Sheets[sheetName];
      const rendered = XLSX.utils.sheet_to_html(sheet, { header: '', footer: '' });
      if (rendered) {
        tableHtml = `<div class="rx-excel-sheet" style="margin-bottom:1.5rem;"><h4 style="margin-bottom:0.5rem;">Data: ${escapeHtml(file.name)}</h4>${rendered}</div>`;
      }
    }
  } catch (e) {
    // Fallback to built-in CSV parser
  }

  if (!tableHtml) {
    tableHtml = parseCsvToHtml(raw);
  }

  return {
    content: tableHtml || formatPlainTextToHtml(raw),
    hasExtractableText: true,
    desc: 'Spreadsheet CSV imported.',
    metadata: {
      parser: 'csv'
    }
  };
}

async function parseRtfFile(file) {
  const raw = await readFileAsText(file);
  if (!raw || !raw.trim().startsWith('{\\rtf')) {
    throw new DocumentParseError(
      `Unable to parse RTF file "${file.name}": invalid or corrupt RTF header.`,
      'CORRUPT_RTF'
    );
  }
  const cleanText = extractTextFromRtf(raw);
  if (!cleanText) {
    throw new DocumentParseError(`RTF file "${file.name}" contains no readable text.`, 'EMPTY_RTF');
  }

  return {
    content: formatPlainTextToHtml(cleanText),
    hasExtractableText: true,
    desc: 'Rich Text document parsed.',
    metadata: { parser: 'rtf' }
  };
}

async function parseTextBasedFile(file, ext) {
  const raw = (await readFileAsText(file)).trim();
  if (!raw) {
    throw new DocumentParseError(`File "${file.name}" contains no readable text.`, 'EMPTY_FILE');
  }

  if (ext === 'html' || ext === 'htm') {
    const sanitized = raw
      .replace(/<script[\s\S]*?<\/script>/gi, '')
      .replace(/<style[\s\S]*?<\/style>/gi, '');
    return {
      content: sanitized,
      hasExtractableText: Boolean(stripHtmlTags(sanitized)),
      metadata: { parser: 'html' }
    };
  }

  if (ext === 'md') {
    const html = raw
      .replace(/^### (.*$)/gim, '<h3>$1</h3>')
      .replace(/^## (.*$)/gim, '<h2>$1</h2>')
      .replace(/^# (.*$)/gim, '<h1>$1</h1>')
      .replace(/^\* (.*$)/gim, '<ul><li>$1</li></ul>')
      .replace(/^- (.*$)/gim, '<ul><li>$1</li></ul>')
      .replace(/^(?!<[a-z])(.*$)/gim, (line) => (line.trim() ? `<p>${line}</p>` : ''))
      .replace(/<\/ul>\s*<ul>/g, '');
    return {
      content: html.trim(),
      hasExtractableText: true,
      metadata: { parser: 'markdown' }
    };
  }

  if (ext === 'json') {
    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch (err) {
      throw new DocumentParseError(
        `Invalid JSON in "${file.name}": ${err?.message || 'syntax error'}.`,
        'CORRUPT_JSON'
      );
    }
    const pretty = JSON.stringify(parsed, null, 2);
    return {
      content: `<pre class="rx-code-preview"><code>${escapeHtml(pretty)}</code></pre>`,
      plainTextOverride: pretty,
      hasExtractableText: true,
      metadata: { parser: 'json' }
    };
  }

  if (ext === 'xml') {
    if (!/<[a-zA-Z_][\w:.-]*[\s\S]*>/.test(raw)) {
      throw new DocumentParseError(`Invalid XML structure in "${file.name}".`, 'CORRUPT_XML');
    }
    return {
      content: `<pre class="rx-code-preview"><code>${escapeHtml(raw)}</code></pre>`,
      plainTextOverride: raw.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim() || raw,
      hasExtractableText: true,
      metadata: { parser: 'xml' }
    };
  }

  return {
    content: formatPlainTextToHtml(raw),
    hasExtractableText: true,
    metadata: { parser: 'text' }
  };
}

export async function parseDocument(file, options = {}) {
  const { ext, mimeType } = validateFile(file);
  const overrides = options.parsers || {};
  const shouldSkipDataUrl = options.skipDataUrl === true || options.includeDataUrl === false;
  const originalDataUrl = shouldSkipDataUrl ? '' : await readFileAsDataUrl(file, mimeType);

  let parsedResult;
  if (MEDIA_EXTENSIONS.image.includes(ext) || mimeType.startsWith('image/')) {
    parsedResult = {
      content: '',
      hasExtractableText: false,
      desc: 'Uploaded image — original format preserved.',
      metadata: { parser: 'media-image' }
    };
  } else if (MEDIA_EXTENSIONS.audio.includes(ext) || mimeType.startsWith('audio/')) {
    parsedResult = {
      content: '',
      hasExtractableText: false,
      desc: 'Uploaded audio — original format preserved.',
      metadata: { parser: 'media-audio' }
    };
  } else if (MEDIA_EXTENSIONS.video.includes(ext) || mimeType.startsWith('video/')) {
    parsedResult = {
      content: '',
      hasExtractableText: false,
      desc: 'Uploaded video — original format preserved.',
      metadata: { parser: 'media-video' }
    };
  } else if (ext === 'pdf' || mimeType.includes('pdf')) {
    parsedResult = await parsePdfFile(file, overrides);
  } else if (ext === 'docx' || mimeType.includes('wordprocessingml')) {
    parsedResult = await parseDocxFile(file, overrides);
  } else if (ext === 'doc' || mimeType === 'application/msword') {
    parsedResult = await parseDocFile(file);
  } else if (ext === 'pptx' || mimeType.includes('presentationml')) {
    parsedResult = await parsePptxFile(file, overrides);
  } else if (ext === 'ppt' || mimeType === 'application/vnd.ms-powerpoint') {
    parsedResult = await parsePptFile(file);
  } else if (ext === 'xlsx' || ext === 'xls' || mimeType.includes('spreadsheet') || mimeType.includes('excel')) {
    parsedResult = await parseSpreadsheetFile(file, overrides);
  } else if (ext === 'csv' || mimeType === 'text/csv') {
    parsedResult = await parseCsvFile(file, overrides);
  } else if (ext === 'rtf' || mimeType === 'application/rtf' || mimeType === 'text/rtf') {
    parsedResult = await parseRtfFile(file);
  } else {
    parsedResult = await parseTextBasedFile(file, ext);
  }

  const content = String(parsedResult.content || '');
  const plainText = parsedResult.plainTextOverride !== undefined
    ? parsedResult.plainTextOverride
    : stripHtmlTags(content);
  const hasExtractableText = Boolean(parsedResult.hasExtractableText && plainText.length > 0);
  const wordCount = hasExtractableText ? plainText.split(/\s+/).filter(Boolean).length : 0;
  const now = Date.now();
  const id = options.id || `upload-${now}`;
  const title = file.name.replace(/\.[^/.]+$/, '') || file.name;

  return {
    id,
    title,
    filename: file.name,
    ext,
    mimeType,
    size: file.size,
    originalDataUrl,
    hasExtractableText,
    isReadable: hasExtractableText,
    content,
    plainText,
    wordCount,
    desc: parsedResult.desc || (hasExtractableText ? `Uploaded document — ${wordCount} words.` : 'Original format preserved.'),
    excerpt: hasExtractableText ? `${plainText.substring(0, 120)}…` : 'Original view available.',
    readTime: hasExtractableText ? `${Math.max(1, Math.ceil(wordCount / 200))} min` : 'N/A',
    date: new Date(now).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }),
    originalFile: {
      name: file.name,
      size: file.size,
      type: mimeType,
      lastModified: file.lastModified || null
    },
    metadata: {
      ...(parsedResult.metadata || {}),
      wordCount,
      characterCount: plainText.length,
      extractedAt: new Date(now).toISOString()
    }
  };
}

export const documentParserService = {
  MAX_FILE_SIZE_BYTES,
  BLOCKED_EXTENSIONS,
  BLOCKED_MIME_TYPES,
  ALLOWED_EXTENSIONS,
  getFileExtension,
  validateFile,
  parseDocument,
  extractMultiColumnPdfText,
  extractTextFromRtf,
  extractBinaryOfficeText,
  parseCsvToHtml
};
