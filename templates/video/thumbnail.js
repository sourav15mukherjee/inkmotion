// Thumbnail: a designed still, not a frame from the video. Read docs/thumbnails.md, then replace these three ideas with
// your video's own. `npm run thumb -- <slug>` renders every variant and a review sheet (open it and look).
export const icons = ['sparkles', 'circle-help'];
export const themes = { hero: 'night', twist: 'paper', question: 'night' };

// 1. Hero: one big picture of the core idea + two words.
function hero({ kit }) {
  kit.bg('spot', { colors: ['a1'], at: [[0.3, 0.5]], strength: 0.45 });
  const ic = kit.icon('sparkles', { size: 720, color: 'a1', width: 1.2, x: 90, y: 180 });
  ic.style.filter = 'drop-shadow(0 0 40px rgba(255,184,77,.55))';
  kit.punch('ONE IDEA', { x: 1000, y: 240, size: 160 });
  kit.punch('HUGE', { x: 1060, y: 450, size: 160, color: '#0b0d14', bg: 'a1', tilt: -3 });
}

// 2. Twist: show a contrast or a surprising pair (before/after, wrong/right, same/different).
function twist({ kit }) {
  kit.bg('paper');
  kit.text('A', { x: 360, y: 560, anchor: 'center', size: 640, weight: 800, color: 'ink' });
  kit.text('B', { x: 900, y: 560, anchor: 'center', size: 640, weight: 800, color: 'a2' });
  kit.sketch({ stroke: 'ink', width: 10 }).line(630, 140, 630, 960, { dash: [30, 26] });
  kit.punch('NOT WHAT', { x: 1160, y: 280, size: 120, color: 'ink', outline: '#fff7e8', stroke: 6 });
  kit.punch('YOU THINK', { x: 1180, y: 440, size: 120, color: '#fff', bg: 'a2', tilt: 3 });
}

// 3. Question: a symbol + one question word.
function question({ kit }) {
  kit.bg('spot', { colors: ['a4'], at: [[0.35, 0.5]], strength: 0.4 });
  kit.icon('circle-help', { size: 700, color: 'a4', width: 1.2, x: 110, y: 190 });
  kit.punch('WHY?', { x: 1150, y: 330, size: 260, color: 'a1' });
}

export default { hero, twist, question };
