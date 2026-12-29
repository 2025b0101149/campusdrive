const test = require('node:test');
const assert = require('node:assert/strict');
const { validateUploadedFile } = require('../src/utils/fileValidator');

const PDF_BYTES = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\n');
const PNG_BYTES = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]);
const JPG_BYTES = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46]);
const DOCX_BYTES = Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00, 0x06, 0x00]);

test('Accepts genuine PDF, PNG, JPG, and DOCX files', () => {
  assert.equal(
    validateUploadedFile({
      originalname: 'syllabus.pdf',
      mimetype: 'application/pdf',
      buffer: PDF_BYTES,
    }).fileType,
    'PDF'
  );

  assert.equal(
    validateUploadedFile({
      originalname: 'diagram.png',
      mimetype: 'image/png',
      buffer: PNG_BYTES,
    }).fileType,
    'PNG'
  );

  assert.equal(
    validateUploadedFile({
      originalname: 'campus.jpg',
      mimetype: 'image/jpeg',
      buffer: JPG_BYTES,
    }).fileType,
    'JPG'
  );

  assert.equal(
    validateUploadedFile({
      originalname: 'report.docx',
      mimetype: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      buffer: DOCX_BYTES,
    }).fileType,
    'DOCX'
  );
});

test('Rejects unsupported extensions, empty files, and spoofed magic bytes', () => {
  const txtRes = validateUploadedFile({
    originalname: 'notes.txt',
    mimetype: 'text/plain',
    buffer: Buffer.from('hello world'),
  });
  assert.equal(txtRes.valid, false);
  assert.equal(txtRes.code, 'UNSUPPORTED_FILE_FORMAT');

  const exeRes = validateUploadedFile({
    originalname: 'malware.exe',
    mimetype: 'application/octet-stream',
    buffer: Buffer.from('MZ\x90\x00'),
  });
  assert.equal(exeRes.valid, false);

  const spoofedPdf = validateUploadedFile({
    originalname: 'fake.pdf',
    mimetype: 'application/pdf',
    buffer: PNG_BYTES,
  });
  assert.equal(spoofedPdf.valid, false);
  assert.equal(spoofedPdf.code, 'UNSUPPORTED_FILE_FORMAT');

  const emptyPdf = validateUploadedFile({
    originalname: 'empty.pdf',
    mimetype: 'application/pdf',
    buffer: Buffer.alloc(0),
  });
  assert.equal(emptyPdf.valid, false);
});
