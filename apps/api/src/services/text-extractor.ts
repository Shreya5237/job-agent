import path from 'node:path';
import mammoth from 'mammoth';
import WordExtractor from 'word-extractor';
import { ALLOWED_RESUME_EXTENSIONS, ALLOWED_RESUME_MIME_TYPES } from '@job-agent/shared';
import { HttpError } from '../middleware/error-handler.js';

// Load internal pdf-parse implementation directly to avoid pdf-parse's index.js debug check
// when imported in non-standard environments.
async function parsePdfBuffer(buffer: Buffer): Promise<string> {
  const mod = (await import('pdf-parse/lib/pdf-parse.js' as string)) as {
    default?: (dataBuffer: Uint8Array) => Promise<{ text: string }>;
  };
  const fn = mod.default ?? (mod as unknown as (dataBuffer: Uint8Array) => Promise<{ text: string }>);
  // Copy into a standalone Uint8Array (byteOffset === 0) so pdf.js never reads pooled Buffer offsets.
  const standaloneBytes = new Uint8Array(buffer);
  const result = await fn(standaloneBytes);
  return result.text ?? '';
}

export function validateResumeFileSignature(
  buffer: Buffer,
  mimeType: string,
  fileName: string
): 'pdf' | 'docx' | 'doc' {
  const ext = path.extname(fileName).toLowerCase();
  if (!ALLOWED_RESUME_EXTENSIONS.includes(ext as (typeof ALLOWED_RESUME_EXTENSIONS)[number])) {
    throw new HttpError(
      400,
      'UNSUPPORTED_FILE_EXTENSION',
      `Unsupported file extension "${ext}". Only PDF, DOCX, and DOC files are allowed.`
    );
  }

  if (
    mimeType &&
    mimeType !== 'application/octet-stream' &&
    !ALLOWED_RESUME_MIME_TYPES.includes(mimeType as (typeof ALLOWED_RESUME_MIME_TYPES)[number])
  ) {
    throw new HttpError(
      400,
      'UNSUPPORTED_MIME_TYPE',
      `Unsupported MIME type "${mimeType}". Only PDF, DOCX, and DOC files are allowed.`
    );
  }

  if (buffer.length < 4) {
    throw new HttpError(400, 'EMPTY_OR_CORRUPT_FILE', 'Uploaded file is empty or corrupted.');
  }

  if (ext === '.pdf') {
    const header = buffer.subarray(0, 4).toString('ascii');
    if (header !== '%PDF') {
      throw new HttpError(400, 'INVALID_PDF_SIGNATURE', 'File extension is .pdf but content is not a valid PDF.');
    }
    return 'pdf';
  }

  if (ext === '.docx') {
    // DOCX is a ZIP container: PK\x03\x04
    const isZip =
      buffer[0] === 0x50 && buffer[1] === 0x4b && buffer[2] === 0x03 && buffer[3] === 0x04;
    if (!isZip) {
      throw new HttpError(400, 'INVALID_DOCX_SIGNATURE', 'File extension is .docx but content is not a valid DOCX archive.');
    }
    return 'docx';
  }

  // .doc (OLE2 Compound Binary File or RTF)
  const isOle2 =
    buffer.length >= 8 &&
    buffer[0] === 0xd0 &&
    buffer[1] === 0xcf &&
    buffer[2] === 0x11 &&
    buffer[3] === 0xe0;
  const isRtf = buffer.subarray(0, 5).toString('ascii') === '{\\rtf';
  if (!isOle2 && !isRtf) {
    throw new HttpError(400, 'INVALID_DOC_SIGNATURE', 'File extension is .doc but content is not a valid DOC document.');
  }
  return 'doc';
}

function normalizeExtractedText(raw: string): string {
  return raw
    .replace(/\r\n/g, '\n')
    .replace(/\u0000/g, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export async function extractResumeText(
  buffer: Buffer,
  mimeType: string,
  fileName: string
): Promise<string> {
  const kind = validateResumeFileSignature(buffer, mimeType, fileName);

  try {
    if (kind === 'pdf') {
      const text = await parsePdfBuffer(buffer);
      return normalizeExtractedText(text);
    }

    if (kind === 'docx') {
      const result = await mammoth.extractRawText({ buffer });
      return normalizeExtractedText(result.value ?? '');
    }

    // .doc
    const extractor = new WordExtractor();
    const doc = await extractor.extract(buffer);
    return normalizeExtractedText(doc.getBody() ?? '');
  } catch (err) {
    if (err instanceof HttpError) throw err;
    const msg = err instanceof Error ? err.message : 'Unknown extraction error';
    throw new HttpError(
      422,
      'TEXT_EXTRACTION_FAILED',
      `Could not extract text from ${kind.toUpperCase()} file: ${msg}`
    );
  }
}
