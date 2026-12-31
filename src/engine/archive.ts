// The archive only contains pre-compressed PNGs and small UTF-8 control
// files. The ZIP STORE method lets editors open each image independently.
const table = Uint32Array.from({ length: 256 }, (_, index) => {
  let value = index;
  for (let bit = 0; bit < 8; bit++) value = (value >>> 1) ^ (value & 1 ? 0xedb88320 : 0);
  return value;
});
async function checksum(blob: Blob) {
  let value = 0xffffffff;
  const reader = blob.stream().getReader();
  try {
    for (;;) {
      const packet = await reader.read();
      if (packet.done) break;
      for (const byte of packet.value) value = (value >>> 8) ^ table[(value ^ byte) & 255];
    }
    return (value ^ 0xffffffff) >>> 0;
  } finally {
    reader.releaseLock();
  }
}

type Entry = { name: Uint8Array<ArrayBuffer>; bytes: Blob; crc: number; offset: number };
const utf8 = new TextEncoder();
const maxSize = 0xffffffff;
function header(entry: Entry, directory: boolean) {
  // Central headers add the two-byte creator version before the minimum
  // reader version. All common fields through name length shift by two.
  const base = directory ? 2 : 0;
  const body = new ArrayBuffer((directory ? 46 : 30) + entry.name.length);
  const view = new DataView(body);
  view.setUint32(0, directory ? 0x02014b50 : 0x04034b50, true);
  if (directory) {
    view.setUint16(4, 20, true);
    view.setUint32(42, entry.offset, true);
  }
  view.setUint16(base + 4, 20, true);
  view.setUint16(base + 6, 0x800, true);
  // Use the first DOS calendar day, with no device or session timestamps.
  view.setUint16(base + 12, 0x21, true);
  view.setUint32(base + 14, entry.crc, true);
  view.setUint32(base + 18, entry.bytes.size, true);
  view.setUint32(base + 22, entry.bytes.size, true);
  view.setUint16(base + 26, entry.name.length, true);
  new Uint8Array(body).set(entry.name, directory ? 46 : 30);
  return body;
}

export class Archive {
  private entries = new Map<string, Entry>();
  private size = 0;
  async add(path: string, content: Blob | string) {
    if (
      !/^[a-z0-9._ -]+(\/[a-z0-9._ -]+)*$/i.test(path) ||
      path.split('/').some((s) => !s.trim() || s.trim() === '.' || s.trim() === '..') ||
      this.entries.has(path)
    )
      throw Error('Invalid archive name.');
    const name = utf8.encode(path);
    const bytes = typeof content === 'string' ? new Blob([content]) : content;
    const crc = await checksum(bytes);
    if (this.entries.has(path)) throw Error('Duplicate archive name.');
    if (
      name.length > 255 ||
      this.entries.size >= 65534 ||
      this.size + 30 + name.length + bytes.size >= maxSize
    )
      throw Error('The archive is too large. Choose a smaller output size.');
    this.entries.set(path, { name, bytes, crc, offset: this.size });
    this.size += 30 + name.length + bytes.size;
  }
  build(type = 'application/zip') {
    const parts: BlobPart[] = [],
      index: BlobPart[] = [];
    for (const entry of this.entries.values()) {
      parts.push(header(entry, false), entry.bytes);
      index.push(header(entry, true));
    }
    const dir = new Blob(index);
    if (dir.size + this.size + 22 >= maxSize) throw Error('The archive is too large.');
    const footer = new ArrayBuffer(22),
      tail = new DataView(footer);
    tail.setUint32(0, 0x06054b50, true);
    tail.setUint16(8, this.entries.size, true);
    tail.setUint16(10, this.entries.size, true);
    tail.setUint32(12, dir.size, true);
    tail.setUint32(16, this.size, true);
    return new Blob([...parts, dir, footer], { type });
  }
}
