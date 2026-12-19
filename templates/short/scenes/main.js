// Vertical stage 1080 × 1920. Keep text between y 160 and 1250, 80 px from the sides (YouTube draws over the rest).
export default function ({ kit, beat, cue }) {
  kit.notebook();
  const Hk = beat('hook'), P = beat('proof'), Y = beat('why'), T = beat('tease');

  const title = kit.hand('The hook, in four words', { parent: kit.band(180), size: 100, color: 'ink' });
  kit.reveal(title, Hk.start, { by: 'words', from: 'fade' });

  const proof = kit.note('the proof, on screen', { parent: kit.band(520), size: 72, color: 'a2' });
  kit.reveal(proof, P.start - 0.2, { from: 'fade' });

  const fact = kit.sticky('one sourced fact\n(source, year)', { x: 240, y: 760, w: 600, h: 280, color: 'a1' });
  kit.reveal(fact, Y.start - 0.2, { from: 'fade' });

  kit.exit([proof, fact], T.start);
  const cta = kit.punch('FULL VIDEO ↓', { parent: kit.band(820), size: 96, color: 'bg', bg: 'a1' });
  kit.reveal(cta, cue('tease', 'full video') - 0.2, { from: 'up' });
}
