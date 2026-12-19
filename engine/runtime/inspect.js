// Automated visual review, run inside the page by `npm run check`.
// Finds: text clipped by the frame, text spilling out of its container, overlapping text, tiny text, dead air, silent beats.
const fmtT = (s) => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`;

function effectiveOpacity(el, stop) {
  let o = 1;
  for (let n = el; n && n !== stop.parentNode; n = n.parentElement) {
    const cs = getComputedStyle(n);
    if (cs.display === 'none' || cs.visibility === 'hidden') return 0;
    o *= parseFloat(cs.opacity);
    if (o < 0.02) return 0;
  }
  return o;
}

function textBlocks(root) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const blocks = new Map();
  while (walker.nextNode()) {
    const node = walker.currentNode;
    if (!node.textContent.trim()) continue;
    const leaf = node.parentElement;
    if (!leaf || leaf.closest('.scene-error, [data-check="off"], .caret')) continue;
    let block = leaf;
    while (block !== root && (block.classList.contains('w') || block.classList.contains('c') || getComputedStyle(block).display === 'inline' || block instanceof SVGTSpanElement)) block = block.parentElement;
    if (!blocks.has(block)) blocks.set(block, []);
    blocks.get(block).push(leaf);
  }
  return blocks;
}

function union(rects) {
  let l = Infinity, t = Infinity, r = -Infinity, b = -Infinity;
  for (const q of rects) { if (!q.width && !q.height) continue; l = Math.min(l, q.left); t = Math.min(t, q.top); r = Math.max(r, q.right); b = Math.max(b, q.bottom); }
  return l === Infinity ? null : { l, t, r, b, w: r - l, h: b - t };
}

function tweenTimes(tl) {
  const out = [];
  for (const tw of tl.getChildren(true, true, false)) {
    let t = tw.startTime(), p = tw.parent;
    while (p && p !== tl) { t = p.startTime() + t / (p.timeScale() || 1); p = p.parent; }
    const d = tw.totalDuration();
    if (d > 0.015) out.push([t, t + d]);
  }
  return out.sort((a, b) => a[0] - b[0]);
}

export function inspect(ink, scenes, { scene = null } = {}) {
  const issues = [];
  const seen = new Set();
  const add = (level, sc, key, msg) => { const k = sc + '|' + key; if (seen.has(k)) return; seen.add(k); issues.push({ level, scene: sc, msg }); };
  const W = ink.script.size.w, H = ink.script.size.h;
  const stageRect = () => document.getElementById('stage').getBoundingClientRect();
  const snip = (el) => `"${(el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 38)}"`;

  for (const sc of scenes) {
    if (scene && sc.id !== scene) continue;
    // ---- motion coverage
    const tw = tweenTimes(sc.tl).filter(([a, b]) => b - a < 8);
    if (!tw.length) add('warn', sc.id, 'notween', 'scene has no animation at all');
    const marks = [0, ...tw.flatMap(([a, b]) => [a, b]).filter((x) => x <= sc.dur), sc.dur].sort((a, b) => a - b);
    for (let i = 1; i < marks.length; i++) {
      const gap = marks[i] - marks[i - 1];
      if (gap > 4.2) add('warn', sc.id, 'dead' + i, `dead air: nothing new on screen from +${marks[i - 1].toFixed(1)}s to +${marks[i].toFixed(1)}s (${gap.toFixed(1)}s). Add a reveal, a mark, a camera move or a doodle.`);
    }
    for (const b of sc.beats) {
      if (b.dur < 2.2) continue;
      if (!tw.some(([a]) => a >= b.start - 0.5 && a <= b.end - 0.3)) add('warn', sc.id, 'beat' + b.id, `beat "${b.id}" (${b.dur.toFixed(1)}s) starts no animation — the picture should change when the narration moves on`);
    }
    // ---- layout at settled moments
    const times = [];
    for (const b of sc.beats) { if (b.dur > 3) times.push(b.start + b.dur * 0.5); times.push(Math.min(sc.dur - 0.05, b.end + 0.05)); }
    for (const lt of times) {
      ink.seek(sc.start + lt);
      const sr = stageRect(), k = sr.width / W;
      const blocks = [...textBlocks(sc.root)].map(([block, leaves]) => {
        const vis = leaves.filter((l) => effectiveOpacity(l, sc.root) > 0.55);
        if (!vis.length) return null;
        const u = union(vis.map((l) => l.getBoundingClientRect()));
        if (!u) return null;
        return { block, rect: { l: (u.l - sr.left) / k, t: (u.t - sr.top) / k, r: (u.r - sr.left) / k, b: (u.b - sr.top) / k, w: u.w / k, h: u.h / k } };
      }).filter(Boolean);
      const at = `at ${fmtT(sc.start + lt)} (+${lt.toFixed(1)}s)`;
      for (const { block, rect } of blocks) {
        const bleed = block.closest('[data-bleed]');
        if (!bleed) {
          if (rect.l < -3 || rect.t < -3 || rect.r > W + 3 || rect.b > H + 3) add('error', sc.id, 'clip' + snip(block), `text ${snip(block)} is cut off by the frame edge ${at}`);
          else if (rect.l < 44 || rect.t < 30 || rect.r > W - 44 || rect.b > H - 50) add('warn', sc.id, 'safe' + snip(block), `text ${snip(block)} sits inside the edge safe-margin ${at}`);
          // vertical (Shorts): YouTube draws its title, buttons and progress over the bottom and the right edge
          else if (H > W && (rect.b > H - 420 || (rect.r > W - 150 && rect.b > H * 0.45) || rect.t < 160)) add('warn', sc.id, 'short' + snip(block), `text ${snip(block)} sits under the Shorts overlay (keep text between y 160 and ${H - 420}, and clear of the right 150 px in the lower half) ${at}`);
        }
        const fs = parseFloat(getComputedStyle(block).fontSize);
        const scale = block.offsetHeight ? block.getBoundingClientRect().height / k / block.offsetHeight : 1;
        if (fs * scale < 23.5 && !block.closest('[data-fine]')) add('warn', sc.id, 'tiny' + snip(block), `text ${snip(block)} renders at ${(fs * scale).toFixed(0)}px — below the 24px legibility floor ${at}`);
        for (let p = block.parentElement; p && p !== sc.root; p = p.parentElement) {
          const cs = getComputedStyle(p);
          if (cs.overflow === 'visible' && !p.matches('.card, .win-body, .chip, .bubble')) continue;
          const pr = p.getBoundingClientRect();
          const o = { l: (pr.left - sr.left) / k, t: (pr.top - sr.top) / k, r: (pr.right - sr.left) / k, b: (pr.bottom - sr.top) / k };
          if (rect.l < o.l - 6 || rect.r > o.r + 6 || rect.t < o.t - 6 || rect.b > o.b + 6) { add('warn', sc.id, 'spill' + snip(block), `text ${snip(block)} spills out of its ${p.className.split(' ')[0] || p.tagName.toLowerCase()} ${at}`); break; }
        }
      }
      for (let i = 0; i < blocks.length; i++) for (let j = i + 1; j < blocks.length; j++) {
        const a = blocks[i], b = blocks[j];
        if (a.block.contains(b.block) || b.block.contains(a.block)) continue;
        if (a.block.closest('[data-overlap-ok]') || b.block.closest('[data-overlap-ok]')) continue;
        const ix = Math.min(a.rect.r, b.rect.r) - Math.max(a.rect.l, b.rect.l), iy = Math.min(a.rect.b, b.rect.b) - Math.max(a.rect.t, b.rect.t);
        if (ix <= 0 || iy <= 0) continue;
        const frac = (ix * iy) / Math.max(1, Math.min(a.rect.w * a.rect.h, b.rect.w * b.rect.h));
        if (frac > 0.2) add('error', sc.id, 'ovl' + snip(a.block) + snip(b.block), `text ${snip(a.block)} overlaps ${snip(b.block)} ${at}`);
      }
    }
  }
  ink.seek(0);
  return issues;
}
