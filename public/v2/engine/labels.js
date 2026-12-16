function rectsOverlap(a, b) {
  return !(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y);
}

export function getLodTier(zoom = 1.0) {
  if (zoom < 0.4) return 'zones';
  if (zoom <= 1.0) return 'key';
  return 'all';
}

export function resolveLabels(stations, zoom = 1.0, activeIds = new Set()) {
  const tier = getLodTier(zoom);
  if (tier === 'zones') return [];

  const sorted = [...(stations || [])].sort((a, b) => (b.rank - a.rank) || a.id.localeCompare(b.id));
  const candidatesList = tier === 'key'
    ? sorted.filter((s, idx) => idx < 18 || s.isEntryPoint || activeIds.has(s.id))
    : sorted;

  const placedBoxes = [];
  const labels = [];

  for (const st of candidatesList) {
    const text = st.name || st.id;
    const w = Math.min(180, Math.max(44, text.length * 7 + 12));
    const h = 18;
    const offsets = [
      { pos: 'top', x: st.x - w / 2, y: st.y - 26 },
      { pos: 'right', x: st.x + 14, y: st.y - h / 2 },
      { pos: 'bottom', x: st.x - w / 2, y: st.y + 12 },
      { pos: 'left', x: st.x - w - 14, y: st.y - h / 2 },
    ];

    for (const cand of offsets) {
      const box = { x: cand.x, y: cand.y, w, h };
      if (!placedBoxes.some((b) => rectsOverlap(box, b))) {
        placedBoxes.push(box);
        labels.push({
          id: st.id,
          text,
          x: cand.x,
          y: cand.y,
          w,
          h,
          pos: cand.pos,
        });
        break;
      }
    }
  }

  return labels;
}
