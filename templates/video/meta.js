// Publishing metadata. Fill this in after the video is rendered, then run `npm run meta -- <slug>`.
// The command adds exact chapter timestamps, checks platform limits, and writes
// out/youtube.txt, metadata.json, thumbnail.jpg and the .srt captions. See "Publishing metadata" in AGENTS.md.
export default {
  title: 'Main keyword first: a specific promise in under 70 characters',
  altTitles: [],                         // 2–3 different angles for A/B testing

  // First ~150 characters show in search: lead with the promise. {chapters} becomes real timestamps.
  description: `One or two sentences that say what the viewer gets and for whom.

What you will learn
- …

Chapters
{chapters}`,

  hashtags: [],                          // 3–5, one word each; the first three show above the title
  tags: [],                              // 10–20 search phrases, 500 characters in total
  category: 'Education',
  thumbnail: { variant: 'hero' },        // which variant of thumbnail.js to publish (docs/thumbnails.md); without thumbnail.js: { scene, beat } still
  chapters: {},                          // optional: { sceneId: 'Better chapter label', intro: 'Label for 0:00' }
  posts: {},                             // optional: { x: '…', linkedin: '…' }
};
