const encoder = new TextEncoder();

function bytes(value: string) {
  return encoder.encode(value);
}

function concatenate(parts: Uint8Array[]) {
  const length = parts.reduce((sum, part) => sum + part.length, 0);
  const result = new Uint8Array(length); let offset = 0;
  parts.forEach((part) => { result.set(part, offset); offset += part.length; });
  return result;
}

export interface ImagePdfPage {
  jpeg: Uint8Array;
  imageWidth: number;
  imageHeight: number;
}

/** Builds a compact, local-only PDF with one full-page JPEG per page. */
export function imagePagesPdf(pages: ImagePdfPage[], pageWidth: number, pageHeight: number) {
  if (!pages.length) throw new Error('At least one image is required to create a PDF.');
  const pageObjectNumbers = pages.map((_, index) => 3 + index * 3);
  const objects: Uint8Array[] = [
    bytes('<< /Type /Catalog /Pages 2 0 R >>'),
    bytes(`<< /Type /Pages /Kids [${pageObjectNumbers.map((number) => `${number} 0 R`).join(' ')}] /Count ${pages.length} >>`)
  ];
  pages.forEach((page, index) => {
    const pageObjectNumber = pageObjectNumbers[index];
    const imageObjectNumber = pageObjectNumber + 1;
    const contentObjectNumber = pageObjectNumber + 2;
    const content = bytes(`q\n${pageWidth} 0 0 ${pageHeight} 0 0 cm\n/Im0 Do\nQ\n`);
    objects.push(
      bytes(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] /Resources << /XObject << /Im0 ${imageObjectNumber} 0 R >> >> /Contents ${contentObjectNumber} 0 R >>`),
      concatenate([bytes(`<< /Type /XObject /Subtype /Image /Width ${page.imageWidth} /Height ${page.imageHeight} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${page.jpeg.length} >>\nstream\n`), page.jpeg, bytes('\nendstream')]),
      concatenate([bytes(`<< /Length ${content.length} >>\nstream\n`), content, bytes('endstream')])
    );
  });
  const parts: Uint8Array[] = [bytes('%PDF-1.4\n%âãÏÓ\n')]; const offsets = [0]; let offset = parts[0].length;
  objects.forEach((object, index) => {
    offsets.push(offset); const wrapped = concatenate([bytes(`${index + 1} 0 obj\n`), object, bytes('\nendobj\n')]); parts.push(wrapped); offset += wrapped.length;
  });
  const xrefOffset = offset;
  const xref = [`xref\n0 ${objects.length + 1}\n`, '0000000000 65535 f \n', ...offsets.slice(1).map((value) => `${String(value).padStart(10, '0')} 00000 n \n`)].join('');
  parts.push(bytes(`${xref}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`));
  return new Blob([concatenate(parts).buffer as ArrayBuffer], { type: 'application/pdf' });
}

/** Backwards-compatible single-page helper used by the current-view export. */
export function imagePdf(jpeg: Uint8Array, imageWidth: number, imageHeight: number, pageWidth: number, pageHeight: number) {
  return imagePagesPdf([{ jpeg, imageWidth, imageHeight }], pageWidth, pageHeight);
}
