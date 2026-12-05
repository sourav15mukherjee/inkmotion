// Icons: ~1500 stroke icons from lucide-static, inlined as SVG so they can be coloured, drawn-on and roughened.
// Names: https://lucide.dev/icons  (files live in node_modules/lucide-static/icons/<name>.svg)
const cache = new Map();   // name → SVGElement template | null

async function load(name) {
  if (cache.has(name)) return cache.get(name);
  let tpl = null;
  try {
    const r = await fetch(`/__icon/${name}`);
    if (r.status === 200) {
      const doc = new DOMParser().parseFromString(await r.text(), 'image/svg+xml');
      const svg = doc.documentElement;
      if (svg && svg.nodeName === 'svg') tpl = svg;
    }
  } catch { /* ignore */ }
  cache.set(name, tpl);
  return tpl;
}

/** Called by the stage before a scene builds: finds icon names in the scene source so kit.icon() can stay synchronous. */
export async function preloadIcons(src, extra) {
  const names = new Set(extra || []);
  const re = /icon\w*\s*[:(,]\s*\[?\s*['"`]([a-z0-9][a-z0-9-]*)['"`]/gi;
  let m;
  while ((m = re.exec(src))) names.add(m[1]);
  const re2 = /['"`]([a-z0-9]+(?:-[a-z0-9]+)*)['"`]/g;   // any short kebab string might be an icon passed through data
  while ((m = re2.exec(src))) if (m[1].length <= 28) names.add(m[1]);
  await Promise.all([...names].map(load));
}

export function hasIcon(name) { return !!cache.get(name); }

export function makeIcon(name, { size = 64, width = 1.75 } = {}) {
  const tpl = cache.get(name);
  if (!tpl) throw new Error(`icon "${name}" not found. Use a lucide icon name (see node_modules/lucide-static/icons/). If the name is computed at runtime, add \`export const icons = ['${name}']\` to the scene file.`);
  const svg = document.importNode(tpl, true);
  svg.setAttribute('width', size); svg.setAttribute('height', size);
  svg.setAttribute('stroke-width', width);
  svg.removeAttribute('class');
  svg.classList.add('ic');
  svg.style.overflow = 'visible';
  return svg;
}
