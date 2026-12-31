// Binary image partition on a four-neighbor grid. A positive preference
// charges for discarding a pixel. Horizontal and vertical weights charge for
// splitting two neighbors. Capacities use a fixed scale for repeatable ties.
export function partition(
  w: number,
  h: number,
  preference: Float32Array,
  right: Float32Array,
  down: Float32Array,
) {
  const n = w * h,
    source = n,
    sink = n + 1,
    size = n + 2;
  const head = new Int32Array(size).fill(-1);
  const next = new Int32Array(n * 6),
    to = new Int32Array(n * 6),
    capacity = new Int32Array(n * 6);
  let edges = 0;
  function arc(a: number, b: number, weight: number) {
    next[edges] = head[a];
    head[a] = edges;
    to[edges] = b;
    capacity[edges++] = Math.round(weight * 1024);
  }
  const join = (a: number, b: number, v: number) => {
    arc(a, b, v);
    arc(b, a, v);
  };
  for (let i = 0; i < n; i++) {
    const v = preference[i];
    if (v > 0) {
      arc(source, i, v);
      arc(i, source, 0);
    } else if (v < 0) {
      arc(i, sink, -v);
      arc(sink, i, 0);
    }
    if (i % w < w - 1) join(i, i + 1, right[i]);
    if (i < n - w) join(i, i + w, down[i]);
  }
  const queue = new Int32Array(size),
    level = new Int32Array(size),
    cursor = new Int32Array(size);
  // Dinic blocking flow. Explicit paths avoid recursion on thin regions.
  for (;;) {
    level.fill(-1);
    queue[0] = source;
    level[source] = 0;
    let end = 1;
    for (let j = 0; j < end; j++) {
      const a = queue[j];
      for (let e = head[a]; e !== -1; e = next[e]) {
        const b = to[e];
        if (capacity[e] > 0 && level[b] === -1) {
          queue[end++] = b;
          level[b] = level[a] + 1;
        }
      }
    }
    if (level[sink] === -1) break;
    cursor.set(head);
    let depth = 0,
      node = source;
    const path = queue;
    for (;;) {
      if (node === sink) {
        let flow = 0x7fffffff;
        for (let i = 0; i < depth; i++) flow = Math.min(flow, capacity[path[i]]);
        for (let i = 0; i < depth; i++) {
          capacity[path[i]] -= flow;
          capacity[path[i] ^ 1] += flow;
        }
        node = source;
        depth = 0;
        continue;
      }
      let e = cursor[node];
      while (e !== -1 && (!capacity[e] || level[to[e]] !== level[node] + 1)) e = next[e];
      cursor[node] = e;
      if (e === -1) {
        if (node === source) break;
        level[node] = -1;
        node = to[path[--depth] ^ 1];
      } else {
        path[depth++] = e;
        node = to[e];
      }
    }
  }
  return Float32Array.from({ length: n }, (_, i) => Number(level[i] >= 0));
}
