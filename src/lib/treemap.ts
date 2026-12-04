/**
 * Squarified treemap (Bruls, Huizing, van Wijk). Pure function: no DOM, no randomness.
 * Each item gets a rectangle whose area is proportional to its value, and every rectangle stays inside `bounds`.
 * Items with a value that is not a positive finite number are skipped (they get no rectangle).
 */
export interface TreemapRect { x: number; y: number; w: number; h: number }
export interface TreemapItem<T> { value: number; data: T }
export interface TreemapTile<T> extends TreemapRect { value: number; data: T }

/** Worst aspect ratio (always >= 1) of a row of areas laid along a side of length `side`. */
function worst(row: number[], side: number): number {
  const sum = row.reduce((a, b) => a + b, 0);
  const max = Math.max(...row), min = Math.min(...row);
  const s2 = side * side, sum2 = sum * sum;
  return Math.max((s2 * max) / sum2, sum2 / (s2 * min));
}

export function squarify<T>(items: TreemapItem<T>[], bounds: TreemapRect): TreemapTile<T>[] {
  const list = items.filter((i) => Number.isFinite(i.value) && i.value > 0).sort((a, b) => b.value - a.value);
  if (!list.length || !(bounds.w > 0) || !(bounds.h > 0)) return [];
  const total = list.reduce((s, i) => s + i.value, 0);
  const scale = (bounds.w * bounds.h) / total; // value -> pixel area
  const out: TreemapTile<T>[] = [];
  let { x, y, w, h } = bounds;
  let i = 0;
  while (i < list.length) {
    const side = Math.min(w, h);
    const row: number[] = [];
    let j = i;
    // grow the row while the worst aspect ratio does not get worse
    while (j < list.length) {
      const a = list[j].value * scale;
      if (row.length && worst([...row, a], side) > worst(row, side)) break;
      row.push(a);
      j++;
    }
    const rowArea = row.reduce((s, a) => s + a, 0);
    const last = j >= list.length;
    if (w >= h) {
      // lay the row as a column on the left edge
      const colW = last ? w : rowArea / h;
      let cy = y;
      row.forEach((a, k) => {
        const th = k === row.length - 1 ? y + h - cy : a / colW;
        out.push({ x, y: cy, w: colW, h: th, value: list[i + k].value, data: list[i + k].data });
        cy += th;
      });
      x += colW; w -= colW;
    } else {
      // lay the row along the top edge
      const rowH = last ? h : rowArea / w;
      let cx = x;
      row.forEach((a, k) => {
        const tw = k === row.length - 1 ? x + w - cx : a / rowH;
        out.push({ x: cx, y, w: tw, h: rowH, value: list[i + k].value, data: list[i + k].data });
        cx += tw;
      });
      y += rowH; h -= rowH;
    }
    i = j;
  }
  return out;
}
