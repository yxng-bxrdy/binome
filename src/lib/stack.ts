// Booked calls are often 15 minutes long, too short to show their text at their real height.
// They are drawn taller, so close ones would overlap: push each one down just below the previous
// one in the same column (its time label still says when it really is).

export interface Box {
  top: number;
  height: number;
  lanes: number[]; // the columns it occupies
}

export function stack(boxes: Box[], minHeight: number, gap = 2): { top: number; height: number }[] {
  const order = boxes.map((b, i) => i).sort((a, b) => boxes[a].top - boxes[b].top);
  const bottom = new Map<number, number>();
  const out: { top: number; height: number }[] = new Array(boxes.length);
  for (const i of order) {
    const b = boxes[i];
    const floor = Math.max(-Infinity, ...b.lanes.map((l) => (bottom.get(l) ?? -Infinity) + gap));
    const top = Math.max(b.top, floor);
    const height = Math.max(b.height, minHeight);
    for (const l of b.lanes) bottom.set(l, top + height);
    out[i] = { top, height };
  }
  return out;
}
