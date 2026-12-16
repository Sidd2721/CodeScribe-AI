export function createSpatialIndex(stations = [], cellSize = 120) {
  const grid = new Map();

  function key(cx, cy) {
    return `${cx},${cy}`;
  }

  for (const st of stations) {
    const cx = Math.floor(st.x / cellSize);
    const cy = Math.floor(st.y / cellSize);
    const k = key(cx, cy);
    if (!grid.has(k)) grid.set(k, []);
    grid.get(k).push(st);
  }

  function queryRect(x, y, w, h) {
    const minCx = Math.floor(x / cellSize);
    const maxCx = Math.floor((x + w) / cellSize);
    const minCy = Math.floor(y / cellSize);
    const maxCy = Math.floor((y + h) / cellSize);
    const out = [];
    for (let cx = minCx; cx <= maxCx; cx += 1) {
      for (let cy = minCy; cy <= maxCy; cy += 1) {
        const bucket = grid.get(key(cx, cy));
        if (!bucket) continue;
        for (const st of bucket) {
          if (st.x >= x && st.x <= x + w && st.y >= y && st.y <= y + h) {
            out.push(st);
          }
        }
      }
    }
    return out;
  }

  function hitTest(x, y, radius = 18) {
    const candidates = queryRect(x - radius, y - radius, radius * 2, radius * 2);
    let best = null;
    let bestDistSq = radius * radius;
    for (const st of candidates) {
      const dx = st.x - x;
      const dy = st.y - y;
      const d2 = dx * dx + dy * dy;
      if (d2 <= bestDistSq) {
        bestDistSq = d2;
        best = st;
      }
    }
    return best;
  }

  return { queryRect, hitTest };
}
