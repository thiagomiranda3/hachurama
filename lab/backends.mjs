import { chromium } from 'playwright-core';
import { createServer } from 'node:http';
import { execFileSync } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
await mkdir('reports', { recursive: true });
const binary = {};
for (const [name, flags] of [
  ['scalar', ['-fno-vectorize', '-fno-slp-vectorize']],
  ['simd', ['-msimd128']],
]) {
  const path = 'reports/' + name + '.wasm';
  const args = ['--target=wasm32', '-O3', ...flags, 'lab/gradient.cpp'];
  execFileSync('clang++', [...args, '-c', '-o', path]);
  if (
    name === 'simd' &&
    !execFileSync('clang++', [...args, '-S', '-o', '-'], { encoding: 'utf8' }).includes('i32x4.mul')
  )
    throw Error('No SIMD instructions');
  binary[name] = [...(await readFile(path))];
}
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_PATH ??
    (process.platform === 'darwin'
      ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
      : '/usr/bin/google-chrome'),
});
const server = createServer((req, res) => {
  res.setHeader('Content-Type', 'text/html');
  res.end('<title>Local benchmark</title>');
});
try {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const page = await browser.newPage();
  await page.goto('http://127.0.0.1:' + server.address().port);
  const result = await page.evaluate(async (binary) => {
    const width = 1536,
      height = 1024,
      n = width * height,
      size = n * 4;
    const pixels = Int32Array.from(
      { length: n },
      (_, i) => (Math.imul(i + 31, 134775813) >>> 15) & 255,
    );
    function energy(p, width) {
      const out = new Int32Array(p.length);
      for (let j = width; j < p.length - width; j++) {
        const dx = p[j + 1] - p[j - 1],
          dy = p[j + width] - p[j - width];
        out[j] = dx * dx + dy * dy;
      }
      return out;
    }
    const reference = energy(pixels, width);
    const timings = {};
    async function measure(name, job) {
      const times = [];
      for (let i = 0; i < 9; i++) {
        const t = performance.now();
        const out = await job();
        times.push(performance.now() - t);
        if (
          out.length !== n ||
          out.some((v, j) => j % width !== 0 && j % width !== width - 1 && reference[j] !== v)
        )
          throw Error(name + ' mismatch');
      }
      const cold = times.shift();
      times.sort((a, b) => a - b);
      timings[name] = { cold, median: (times[3] + times[4]) * 0.5 };
    }
    await measure('javascript', () => energy(pixels, width));
    for (const name of ['scalar', 'simd']) {
      const mem = new WebAssembly.Memory({ initial: (2 * size) / 65536 });
      const { instance } = await WebAssembly.instantiate(new Uint8Array(binary[name]), {
        env: {
          __linear_memory: mem,
          __indirect_function_table: new WebAssembly.Table({ element: 'anyfunc', initial: 1 }),
        },
      });
      const p = new Int32Array(mem.buffer, 0, n),
        v = new Int32Array(mem.buffer, size, n);
      await measure(name, () => {
        p.set(pixels);
        instance.exports.energy(0, size, width, n);
        return v.slice();
      });
    }
    // A one-row halo on each side allows the bands to complete independently.
    const url = URL.createObjectURL(
      new Blob(
        [
          energy.toString(),
          '\nself.onmessage=({data:[p,w]})=>{const out=energy(p,w);self.postMessage(out,[out.buffer])}',
        ],
        { type: 'text/javascript' },
      ),
    );
    const pool = Array.from({ length: 4 }, () => new Worker(url));
    await measure('workers', async () => {
      const parts = await Promise.all(
        pool.map(
          (worker, i) =>
            new Promise((resolve, reject) => {
              const start = ((i * height) / 4) * width,
                end = start + n / 4;
              const band = pixels.slice(Math.max(0, start - width), end + width);
              worker.onmessage = (e) =>
                resolve(e.data.subarray(i ? width : 0, (i ? width : 0) + n / 4));
              worker.onerror = reject;
              worker.postMessage([band, width], [band.buffer]);
            }),
        ),
      );
      const output = new Int32Array(n);
      parts.forEach((p, i) => output.set(p, (n * i) / 4));
      return output;
    });
    pool.forEach((w) => w.terminate());
    URL.revokeObjectURL(url);
    const adapter = await navigator.gpu?.requestAdapter();
    if (!adapter) timings.webgpu = 'No adapter';
    else {
      const device = await adapter.requestDevice();
      const { STORAGE, COPY_DST, COPY_SRC, MAP_READ } = GPUBufferUsage;
      const input = device.createBuffer({ size, usage: STORAGE | COPY_DST }),
        output = device.createBuffer({ size, usage: STORAGE | COPY_SRC });
      const read = device.createBuffer({ size, usage: MAP_READ | COPY_DST });
      const module = device.createShaderModule({
        code: `
      @group(0) @binding(0) var<storage,read> p:array<i32>;
      @group(0) @binding(1) var<storage,read_write> a:array<i32>;
      @compute @workgroup_size(128) fn main(@builtin(global_invocation_id) id:vec3u) {
        let i=id.x;
        let w=1536u;
        if(i>=w && i<arrayLength(&p)-w){
          let x=p[i+1u]-p[i-1u];
          let y=p[i+w]-p[i-w];
          a[i]=x*x+y*y;
        }
      }`,
      });
      const pipeline = await device.createComputePipelineAsync({
        layout: 'auto',
        compute: { module, entryPoint: 'main' },
      });
      const group = device.createBindGroup({
        layout: pipeline.getBindGroupLayout(0),
        entries: [input, output].map((buffer, binding) => ({ binding, resource: { buffer } })),
      });
      await measure('webgpu', async () => {
        device.queue.writeBuffer(input, 0, pixels);
        const encoder = device.createCommandEncoder(),
          pass = encoder.beginComputePass();
        pass.setPipeline(pipeline);
        pass.setBindGroup(0, group);
        pass.dispatchWorkgroups(n / 128);
        pass.end();
        encoder.copyBufferToBuffer(output, 0, read, 0, size);
        device.queue.submit([encoder.finish()]);
        await read.mapAsync(GPUMapMode.READ);
        const out = new Int32Array(read.getMappedRange()).slice();
        read.unmap();
        return out;
      });
      device.destroy();
    }
    return { width, height, timings };
  }, binary);
  console.log(result);
  await writeFile(
    'reports/backends.json',
    JSON.stringify({ ...result, chrome: browser.version() }, null, 2),
  );
} finally {
  server.close();
  await browser.close();
}
