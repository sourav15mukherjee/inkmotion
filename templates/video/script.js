// The script is the single source of truth for narration and timing.
// Scenes are played in order; each scene has a matching file in scenes/<id>.js.
// Each beat = one spoken thought + the visual moment that goes with it.
export default {
  title: 'My video',
  theme: 'night',                       // default theme: night | paper | chalk | dawn  (override per scene)
  voice: { provider: 'kokoro', voice: 'af_heart', speed: 1 },
  pacing: 'natural',                                // conversational breaths; [0.8] inside `say` adds an exact pause
  lexicon: { SaaS: 'sass' },            // on-screen spelling → how the voice should say it
  music: { preset: 'warm' },            // warm | focus | bright | deep — or `music: false`
  scenes: [
    {
      id: 'intro',
      chapter: 'Intro',
      hud: false,
      beats: [
        { id: 'hook', say: 'Every great explainer starts with a single clear idea.' },
        { id: 'promise', say: 'This kit turns that idea into a narrated, animated video. Entirely from code.' },
      ],
    },
    {
      id: 'outro',
      chapter: 'Outro',
      theme: 'paper',
      transition: 'wipe',
      beats: [
        { id: 'cta', say: 'Now replace this script with your own story.' },
        { id: 'hold', hold: 1.2 },
      ],
    },
  ],
};
