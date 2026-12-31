import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

const dirs = process.argv.slice(2);
if (!dirs.length) throw Error('Provide a lab folder.');
const metrics = [
  ['Photo similarity', 'photo', 'msSSIM', 1],
  ['Edge F1', 'photo', 'fineEdgeF1', 1],
  ['Edge recall', 'photo', 'recall', 1],
  ['Chamfer distance', 'photo', 'chamfer', -1],
  ['Assisted detail MAE', 'detail', 'mae', -1],
  ['Assisted detail similarity', 'detail', 'msSSIM', 1],
  ['Engine time (ms)', null, 'elapsed', -1],
  ['Strokes', null, 'count', -1],
];
const mean = (list) => list.reduce((sum, n) => sum + n, 0) / list.length;
for (const dir of dirs) {
  const run = JSON.parse(await readFile(join(dir, 'manifest.json'), 'utf8'));
  const selected = run.studies.filter((row) => row.split !== 'blind' || process.env.BLIND === '1');
  if (!selected.length) throw Error('No eligible studies');
  for (const split of [...new Set(selected.map((r) => r.split))]) {
    const cases = selected.filter((r) => r.split === split);
    const groups = [...new Set(cases.map((row) => row.group))];
    console.log(run.label, run.quality, run.style ?? 'realistic', split, groups.length, 'groups');
    const rows = metrics.map(([metric, field, key, sign]) => {
      const groupsFor = (column) =>
        groups.map((group) =>
          mean(
            cases
              .filter((r) => r.group === group)
              .map((row) => {
                const record = row.results[column];
                const score = (field ? record[field] : record)[key];
                if (!Number.isFinite(score)) throw Error('No ' + metric + ' for ' + row.id);
                return score;
              }),
          ),
        );
      const before = groupsFor(1),
        after = groupsFor(2);
      const gains = before.map((v, i) => sign * (after[i] - v));
      const worst = gains.indexOf(Math.min(...gains));
      return {
        metric,
        Universal: +mean(before).toFixed(5),
        candidate: +mean(after).toFixed(5),
        improved: gains.filter((g) => g > 0).length,
        tied: gains.filter((g) => g === 0).length,
        'largest regression': gains[worst] < 0 ? groups[worst] : '—',
      };
    });
    console.table(rows);
  }
}
