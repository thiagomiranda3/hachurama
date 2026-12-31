// A single sheet with no text, metadata or embedded images. Keep offsets in
// bytes and let the browser compress successive pieces of ASCII operators.
// The source picture and the drawing filename never enter the PDF.
const encoder = new TextEncoder();
type ObjectData = string | Blob;

export async function contentStream(commands: Iterable<string>, extra = '') {
  const compress = typeof CompressionStream !== 'undefined';
  const iterator = commands[Symbol.iterator]();
  const raw = new ReadableStream<Uint8Array<ArrayBuffer>>({
    pull(controller) {
      const part = iterator.next();
      if (part.done) controller.close();
      else controller.enqueue(encoder.encode(part.value));
    },
  });
  const payload = await new Response(
    compress ? raw.pipeThrough(new CompressionStream('deflate')) : raw,
  ).blob();
  const filter = compress ? '/Filter /FlateDecode ' : '';
  return new Blob([
    '<< ' + extra + filter + '/Length ' + payload.size + ' >>\nstream\n',
    payload,
    '\nendstream',
  ]);
}

export function onePage(page: string, content: Blob, resources: Blob[]) {
  const objects: ObjectData[] = [
    '<< /Type /Catalog /Pages 2 0 R /ViewerPreferences << /PrintScaling /None >> >>',
    '<< /Type /Pages /Count 1 /Kids [3 0 R] >>',
    '<< /Type /Page /Parent 2 0 R /Contents 4 0 R ' + page + ' >>',
    content,
    ...resources,
  ];
  const header = new Blob(['%PDF-1.7\n%', Uint8Array.of(234, 233, 228, 230, 10)]);
  const blobs = [header];
  const count = objects.length + 1;
  let offset = header.size;
  let trailer = 'xref\n0 ' + count + '\n0000000000 65535 f \n';
  for (const [idx, object] of objects.entries()) {
    const data = new Blob([idx + 1 + ' 0 obj\n', object, '\nendobj\n']);
    trailer += String(offset).padStart(10, '0') + ' 00000 n \n';
    blobs.push(data);
    offset += data.size;
  }
  trailer += 'trailer\n<< /Size ' + count + ' /Root 1 0 R >>\nstartxref\n' + offset + '\n%%EOF\n';
  return new Blob([...blobs, trailer], { type: 'application/pdf' });
}
