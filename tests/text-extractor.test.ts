import { describe, expect, it } from 'vitest';
import {
  extractResumeText,
  validateResumeFileSignature,
} from '../apps/api/src/services/text-extractor.js';

function buildMinimalPdfBuffer(text: string): Buffer {
  const escaped = text.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
  const streamContent = `BT\n/F1 12 Tf\n72 720 Td\n(${escaped}) Tj\nET`;
  const objects = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n',
    `4 0 obj\n<< /Length ${Buffer.byteLength(streamContent, 'ascii')} >>\nstream\n${streamContent}\nendstream\nendobj\n`,
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
  ];

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, 'ascii'));
    pdf += obj;
  }
  const xrefOffset = Buffer.byteLength(pdf, 'ascii');
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return Buffer.from(pdf, 'ascii');
}

describe('Resume File Signature & Text Extractor', () => {
  it('rejects unsupported extensions and spoofed file signatures', () => {
    expect(() =>
      validateResumeFileSignature(Buffer.from('hello world'), 'text/plain', 'resume.txt')
    ).toThrow(/Unsupported file extension/i);

    expect(() =>
      validateResumeFileSignature(Buffer.from('NOT_A_PDF_FILE'), 'application/pdf', 'fake.pdf')
    ).toThrow(/not a valid PDF/i);

    expect(() =>
      validateResumeFileSignature(
        Buffer.from('NOT_A_ZIP_FILE'),
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'fake.docx'
      )
    ).toThrow(/not a valid DOCX/i);
  });

  it('extracts readable text from a valid PDF buffer', async () => {
    const pdfBuffer = buildMinimalPdfBuffer('Ananya Gupta Full Stack TypeScript Engineer');
    const extracted = await extractResumeText(pdfBuffer, 'application/pdf', 'ananya.pdf');
    expect(extracted).toContain('Ananya Gupta');
    expect(extracted).toContain('TypeScript Engineer');
  });
});
