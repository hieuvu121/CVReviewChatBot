/**
 * Builds tiny PDFs in memory for tests, so no binary fixtures live in the repo.
 * Each page shows its lines of text in Helvetica; an empty page has no text layer,
 * like a scanned CV.
 */
export function buildPdf(pages: string[][], options: { encrypted?: boolean } = {}): Buffer {
  const objects: string[] = [];
  const add = (body: string): number => objects.push(body);

  add('<< /Type /Catalog /Pages 2 0 R >>');
  add(''); // pages tree, filled in below once the page ids are known
  add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
  const pageIds = pages.map((lines) => {
    const text = lines
      .map((line, index) => `BT /F1 11 Tf 50 ${780 - index * 14} Td (${escape(line)}) Tj ET`)
      .join('\n');
    const contentId = add(`<< /Length ${text.length} >>\nstream\n${text}\nendstream`);
    return add(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] ` +
        `/Resources << /Font << /F1 3 0 R >> >> /Contents ${contentId} 0 R >>`,
    );
  });
  objects[1] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageIds.length} >>`;
  const encryptId = options.encrypted
    ? add(
        // Standard security handler with a password we never give: PDF.js asks for it.
        '<< /Filter /Standard /V 1 /R 2 /Length 40 /P -4 ' +
          `/O <${'a1'.repeat(32)}> /U <${'b2'.repeat(32)}> >>`,
      )
    : undefined;

  let pdf = '%PDF-1.4\n';
  const offsets = objects.map((body, index) => {
    const offset = pdf.length;
    pdf += `${index + 1} 0 obj\n${body}\nendobj\n`;
    return offset;
  });
  const xrefOffset = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  pdf += offsets.map((offset) => `${String(offset).padStart(10, '0')} 00000 n \n`).join('');
  const encrypt = encryptId
    ? ` /Encrypt ${encryptId} 0 R /ID [<${'c3'.repeat(16)}> <${'c3'.repeat(16)}>]`
    : '';
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R${encrypt} >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return Buffer.from(pdf, 'latin1');
}

function escape(line: string): string {
  return line.replace(/[\\()]/g, (char) => `\\${char}`);
}
