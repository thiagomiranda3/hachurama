// Ben Williams, Character Trajectories, UCI, CC BY 4.0.
// https://doi.org/10.24432/C58G7V. Only the local timing experiment reads
// these pen-tablet measurements. No archive or example trace is distributed.
// The archive is a fixed MAT 5 file. Only its exact digest and layout work.
import { execFileSync } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import { inflateSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';

const path = '.local/uci175.zip';
const source = 'https://archive.ics.uci.edu/static/public/175/character+trajectories.zip';
export async function samples() {
  const local = await readFile(path).catch((e) => {
    if (e.code !== 'ENOENT') throw e;
  });
  const bytes = local ?? execFileSync('curl', ['-fsSL', '--retry', '2', source], { maxBuffer: 10e6 });
  assert.equal(
    createHash('sha256').update(bytes).digest('hex'),
    '5d2db017ef0d8cf0e65ed060c9e90399f78eb9f1e3cb63e22ca8c3ef4ba67d52',
  );
  if (!local) await writeFile(path, bytes, { flag: 'wx' });
  const raw = execFileSync('unzip', ['-p', path, 'mixoutALL_shifted.mat'], { maxBuffer: 10e6 });
  const records = {};
  for (let i = 128; i < raw.length;) {
    assert.equal(raw.readUInt32LE(i), 15);
    const n = raw.readUInt32LE(i + 4);
    const block = inflateSync(raw.subarray(i + 8, i + 8 + n));
    i += 8 + n;
    let offset = 0;
    function element() {
      const id = block.readUInt32LE(offset),
        small = id >>> 16;
      const length = small || block.readUInt32LE(offset + 4);
      const start = offset + (small ? 4 : 8);
      offset += 8 + (small ? 0 : 8 * Math.ceil(length / 8));
      return { type: id & 65535, data: block.subarray(start, start + length), start };
    }
    function value() {
      const { type, data, start } = element();
      assert.equal(type, 14);
      const end = offset;
      offset = start;
      const cls = element().data[0];
      const dim = element().data,
        count = dim.readInt32LE(0) * dim.readInt32LE(4);
      const key = element().data.toString();
      let result;
      if (cls === 1) result = Array.from({ length: count }, () => value().result);
      else if (cls === 2) {
        const span = element().data.readInt32LE(),
          names = element().data;
        result = {};
        for (let j = 0; j < names.length; j += span)
          result[
            names
              .subarray(j, j + span)
              .toString()
              .split('\0')[0]
          ] = value().result;
      } else if (count) {
        const { type, data } = element();
        if (cls === 4) result = data.toString(type === 17 ? 'utf16le' : 'utf8');
        else {
          const ctor = {
            1: Int8Array,
            2: Uint8Array,
            3: Int16Array,
            4: Uint16Array,
            5: Int32Array,
            6: Uint32Array,
            7: Float32Array,
            9: Float64Array,
          }[type];
          assert.ok(ctor, 'Unrecognized numeric column ' + type);
          result = new ctor(data.buffer, data.byteOffset, count);
        }
      }
      offset = end;
      return { key, result };
    }
    const { key, result } = value();
    records[key] = result;
  }
  return records;
}

export async function traces(set = 'check') {
  const { consts: c, mixout } = await samples();
  assert.equal(c.dt[0], 0.005);
  assert.equal(mixout.length, 2858);
  const result = [];
  for (let i = 0; i < mixout.length; i++) {
    const index = c.charlabels[i] - 1;
    if ((set === 'check') !== !!(index % 2)) continue;
    const row = mixout[i];
    let peak = 0;
    const way = [];
    for (let k = 0; k < row.length; k += 3) {
      const dx = row[k] * c.datanorm[0],
        dy = row[k + 1] * c.datanorm[1];
      const speed = Math.hypot(dx, dy);
      peak = Math.max(peak, speed);
      way.push({ dx, dy, speed });
    }
    let a = 0,
      b = way.length;
    while (a < b && way[a].speed < peak * 0.02) a++;
    while (b > a && way[b - 1].speed < peak * 0.02) b--;
    const points = [{ x: 0, y: 0 }];
    for (let j = a; j < b; j++) {
      const x = points.at(-1).x + way[j].dx * c.dt[0],
        y = points.at(-1).y + way[j].dy * c.dt[0];
      points.push({ x, y });
    }
    assert.ok(points.length > 10);
    result.push({ i, key: c.key[index], points, dt: c.dt[0] });
  }
  return result;
}
