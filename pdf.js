"use strict";

// Minimal PDF writer: one original-quality JPEG crop and its timestamp per page.
// Frames are JPEG byte arrays; no image re-encoding occurs at PDF assembly time.
async function makeCapturePdf(frames) {
  if (!frames.length) throw new Error("No frames were selected for the PDF.");
  const encoder = new TextEncoder();
  const parts = [];
  const offsets = [0];
  let byteCount = 0;
  function add(value) {
    const bytes = typeof value === "string" ? encoder.encode(value) : value;
    parts.push(bytes);
    byteCount += bytes.byteLength;
  }
  function object(number, body) {
    offsets[number] = byteCount;
    add(`${number} 0 obj\n`);
    add(body);
    add("\nendobj\n");
  }
  function time(seconds) {
    const ms = Math.round(seconds * 1000);
    const h = Math.floor(ms / 3600000);
    const m = Math.floor(ms / 60000) % 60;
    const s = Math.floor(ms / 1000) % 60;
    return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}.${String(ms % 1000).padStart(3, "0")}`;
  }

  add("%PDF-1.4\n");
  const fontId = 3 + frames.length * 3;
  object(1, "<< /Type /Catalog /Pages 2 0 R >>");
  const kids = frames.map((_, i) => `${5 + i * 3} 0 R`).join(" ");
  object(2, `<< /Type /Pages /Count ${frames.length} /Kids [ ${kids} ] >>`);
  for (let i = 0; i < frames.length; i++) {
    const frame = frames[i];
    const imageId = 3 + i * 3;
    const contentId = imageId + 1;
    const pageId = imageId + 2;
    offsets[imageId] = byteCount;
    add(`${imageId} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${frame.width} /Height ${frame.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${frame.jpeg.byteLength} >>\nstream\n`);
    add(frame.jpeg);
    add("\nendstream\nendobj\n");
    const content = `q\n${frame.width} 0 0 ${frame.height} 0 30 cm\n/Im0 Do\nQ\nBT /F1 12 Tf 20 11 Td (${time(frame.time)}) Tj ET\n`;
    const contentBytes = encoder.encode(content);
    offsets[contentId] = byteCount;
    add(`${contentId} 0 obj\n<< /Length ${contentBytes.byteLength} >>\nstream\n`);
    add(contentBytes);
    add("endstream\nendobj\n");
    object(pageId, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${frame.width} ${frame.height + 30}] /Resources << /XObject << /Im0 ${imageId} 0 R >> /Font << /F1 ${fontId} 0 R >> >> /Contents ${contentId} 0 R >>`);
  }
  object(fontId, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");
  const xref = byteCount;
  add(`xref\n0 ${fontId + 1}\n0000000000 65535 f \n`);
  for (let i = 1; i <= fontId; i++) add(`${String(offsets[i]).padStart(10, "0")} 00000 n \n`);
  add(`trailer\n<< /Size ${fontId + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(parts, { type: "application/pdf" });
}
