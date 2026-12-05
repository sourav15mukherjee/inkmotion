// A scene is one function. It builds DOM/SVG once and schedules animation on `tl` at narration times.
export default function ({ kit, beat, cue, sfx }) {
  kit.bg('aurora', { colors: ['a5', 'a4', 'a2'] });
  kit.particles({ kind: 'dust', count: 40 });

  const col = kit.center({ gap: 30 });
  const kicker = kit.kicker('inkmotion starter', { parent: col });
  const title = kit.title('One clear *idea.*', { parent: col });
  const sub = kit.body('Narrated. Animated. Entirely from code.', { parent: col });

  kit.reveal(kicker, 0.3);
  kit.reveal(title, beat('hook').start, { by: 'words' });
  kit.mark(title.querySelector('.hl'), cue('hook', 'idea'), { type: 'underline', color: 'a1' });

  kit.reveal(sub, beat('promise').start + 0.2, { by: 'words', from: 'blur' });

  const sk = kit.sketch();
  const star = sk.star(1500, 300, 60, { stroke: 'a1', width: 5 });
  kit.draw(star, cue('promise', 'animated'), { dur: 0.7, sfx: true });
  kit.float(star, { amp: 8, period: 4 });
  sfx('chime', cue('promise', 'code'));
}
