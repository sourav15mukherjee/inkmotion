export default function ({ kit, beat }) {
  kit.bg('paper');
  const col = kit.center({ gap: 26 });
  const line = kit.hand('your story goes here', { parent: col, color: 'a5' });
  const title = kit.h2('Edit **script.js**, then the scenes.', { parent: col });
  kit.reveal(title, beat('cta').start, { by: 'words' });
  kit.reveal(line, beat('cta').start + 0.9, { from: 'rotate' });
  kit.mark(title.querySelector('b'), beat('cta').start + 1.4, { type: 'circle', color: 'a2' });
  kit.burst(960, 520, beat('hold').start, { count: 60 });
}
