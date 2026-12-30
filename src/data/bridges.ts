// Which hidden numbers can be worked out, when the totals around them are known.
/**
 * Every hidden number joins two totals: its row's and its column's. When a number is the only thing that joins two parts of that map, the totals on one side of it give it away.
 * That's called a bridge, and this finds them all in one trip around the map. It gives back their places in `joins`.
 */
export function bridges(joins: [from: number, to: number][], totals: number): number[] {
  const next: number[][] = Array.from({ length: totals }, () => []), seen = new Uint32Array(totals), low = new Uint32Array(totals), found: number[] = [];
  joins.forEach(([a, b], i) => { if (a !== b) { next[a]!.push(i); next[b]!.push(i); } });
  let time = 0;
  for (let start = 0; start < totals; start++) if (!seen[start]) {
    const trip = [{ at: start, by: -1, i: 0 }];
    seen[start] = low[start] = ++time;
    while (trip.length) {
      const step = trip.at(-1)!, { at, by } = step, join = next[at]![step.i++];
      if (join === undefined) {
        trip.pop();
        const back = trip.at(-1)?.at;
        if (back === undefined) continue;
        low[back] = Math.min(low[back]!, low[at]!);
        if (low[at]! > seen[back]!) found.push(by);
      } else if (join !== by) {
        const [a, b] = joins[join]!, to = a === at ? b : a;
        if (seen[to]) low[at] = Math.min(low[at]!, seen[to]!);
        else { seen[to] = low[to] = ++time; trip.push({ at: to, by: join, i: 0 }); }
      }
    }
  }
  return found;
}
