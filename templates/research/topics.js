// Candidate topics for `npm run topics -- score <name>`. Copy to research/<name>/topics.js.
// Write each `q` the way a viewer would type it into YouTube search, not as a video title.
export default {
  title: 'Neuroscience explainers',
  audience: 'Curious adults and students; comfortable with high-school science',
  lang: 'en',          // search language (YouTube suggestions, Wikipedia)
  region: 'US',        // YouTube region
  candidates: [
    {
      q: 'how grid cells work',
      wiki: 'Grid cell',                       // optional: exact Wikipedia article; otherwise the best match is used, false to skip
      barrier: 4,                              // 1-5, your judgement (rubric in docs/research.md)
      why: 'Nobel-winning idea; most videos stop at "the brain has a GPS". Show the hexagon emerging in a simulation.',
      format: 'long',                          // long | short | series
    },
    { q: 'why do we dream', barrier: 2, why: 'Huge demand, huge supply: a control to calibrate the scores.' },
  ],
};
