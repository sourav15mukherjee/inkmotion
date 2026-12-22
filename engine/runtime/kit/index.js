// The kit handed to every scene as ctx.kit. See docs/04-scene-api.md for the full reference.
import { h, s, col, fmt, place, layoutBox, rng, hashStr } from './dom.js';
import { createAnim } from './anim.js';
import { createSketch } from './sketch.js';
import { createComponents } from './components.js';
import { createFx } from './fx.js';
import { createNotebook } from './notebook.js';
import { createWorld, art } from './world.js';

export function createKit(ctx) {
  const anim = createAnim(ctx);
  const comps = createComponents(ctx, anim);
  const fx = createFx(ctx);
  const nb = createNotebook(ctx, comps, fx);
  const wd = createWorld(ctx);
  return {
    // dom
    h, s, fmt, place,
    color: col,
    /** Scene-scoped CSS: kit.css('.thing { ... }') only affects this scene. */
    css: (str) => { const st = document.createElement('style'); st.textContent = `[data-scene="${ctx.id}"] { ${str} }`; document.head.append(st); return st; },
    add: (...els) => { ctx.root.append(...els.flat()); return els[0]; },
    measure: (el, relativeTo = ctx.root) => layoutBox(el, relativeTo),
    random: (seed = 1) => rng(hashStr(ctx.id) + seed),
    // sketch layer factory
    sketch: (o) => createSketch(ctx, o),
    ...anim,
    ...comps,
    ...fx,
    ...nb,
    ...wd,
    /** Pure drawing + timing helpers for kit.world() layers. */
    art,
  };
}
