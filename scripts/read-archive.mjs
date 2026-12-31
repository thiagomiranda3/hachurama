import assert from 'node:assert/strict';
import { crc32 } from 'node:zlib';

// For test artifacts only. Read the central index before checking every
// local entry, including the UTF-8 flag, sizes, name and independent CRC.
export function contents(file) {
  const u16 = (at) => file.readUInt16LE(at),
    u32 = (at) => file.readUInt32LE(at);
  const end = file.length - 22;
  assert.equal(u32(end), 0x06054b50);
  assert.equal(u16(end + 8), u16(end + 10));
  const count = u16(end + 8),
    index = u32(end + 16);
  assert.equal(index + u32(end + 12), end);
  let cursor = index,
    at = 0;
  const entries = new Map();
  for (let k = 0; k < count; k++) {
    assert.equal(u32(cursor), 0x02014b50);
    assert.equal(u32(cursor + 42), at);
    assert.equal(u32(at), 0x04034b50);
    assert.equal(u16(cursor + 8), 0x800);
    assert.equal(u16(cursor + 10), 0);
    assert.equal(u32(cursor + 20), u32(cursor + 24));
    const size = u32(cursor + 24),
      n = u16(cursor + 28);
    const name = file.subarray(cursor + 46, cursor + 46 + n).toString();
    assert.ok(!entries.has(name));
    assert.ok(file.subarray(cursor + 6, cursor + 32).equals(file.subarray(at + 4, at + 30)));
    at += 30;
    assert.equal(file.subarray(at, at + n).toString(), name);
    at += n;
    const bytes = file.subarray(at, at + size);
    assert.equal(crc32(bytes), u32(cursor + 16), name);
    entries.set(name, bytes);
    at += size;
    cursor += 46 + n;
  }
  assert.equal(at, index);
  assert.equal(cursor, end);
  return entries;
}
