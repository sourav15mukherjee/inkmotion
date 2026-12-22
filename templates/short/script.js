// A Short (vertical, 15–60 s) that sends viewers to a long video. Shape that has worked on this kit's channel:
//  hook: a claim the viewer can test or a question, said in the first 2 s, with the proof on screen at once
//  one surprising sourced fact · one picture of why · stop before the answer · "full video ↓"
export default {
  title: 'My Short',
  theme: 'paper',
  size: { w: 1080, h: 1920 },
  captions: true,
  voice: { provider: 'kokoro', voice: 'af_heart', speed: 1 },
  pacing: { natural: true, sentence: 0.55, beat: 0.7, question: 0.3, chapter: 0 },
  music: { preset: 'warm' },
  lexicon: {},
  scenes: [
    { id: 'main', hud: false, beats: [
      { id: 'hook', say: 'A claim the viewer can check, in under two seconds.' },
      { id: 'proof', say: 'Show it working, right away.' },
      { id: 'why', say: 'One surprising, sourced fact that makes them ask how.' },
      { id: 'tease', say: 'How it works is in the full video.' },
    ] },
  ],
};
