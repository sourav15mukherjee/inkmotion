// Headless Chromium via playwright-core. Uses an installed Chrome/Edge first so there is nothing to download.
import { UserError } from './util.mjs';

const ARGS = [
  '--force-color-profile=srgb', '--font-render-hinting=none', '--disable-lcd-text', '--hide-scrollbars',
  '--autoplay-policy=no-user-gesture-required', '--disable-background-timer-throttling', '--disable-renderer-backgrounding',
  '--disable-backgrounding-occluded-windows', '--mute-audio',
];

export async function launchBrowser() {
  let chromium;
  try { ({ chromium } = await import('playwright-core')); } catch { throw new UserError('playwright-core is not installed. Run `npm install`.'); }
  const tries = [];
  if (process.env.INK_BROWSER) tries.push({ executablePath: process.env.INK_BROWSER });
  tries.push({ channel: 'chrome' }, { channel: 'msedge' }, { channel: 'chromium' }, {});
  let last;
  for (const t of tries) {
    try { return await chromium.launch({ headless: true, args: ARGS, ...t }); } catch (e) { last = e; }
  }
  throw new UserError(`No Chromium-based browser found. Install Chrome or Edge, or run \`npx playwright install chromium\`, or set INK_BROWSER=/path/to/chrome.\n(${String(last && last.message).split('\n')[0]})`);
}

/**
 * Open the stage for a video and wait until every scene is built.
 * Returns { page, cdp, info, logs, seek(t), shot(t, opts), close() }.
 */
export async function openStage(browser, baseUrl, slug, { scale = 1, mode = 'render', captions = null, w = 1920, h = 1080, thumb = false } = {}) {
  const context = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: scale });
  const page = await context.newPage();
  const logs = [];
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') logs.push({ type: m.type(), text: m.text() }); });
  page.on('pageerror', (e) => logs.push({ type: 'error', text: String(e.message || e) }));
  page.on('requestfailed', (r) => logs.push({ type: 'error', text: `request failed: ${r.url()}` }));
  const q = new URLSearchParams({ video: slug, mode });
  if (captions != null) q.set('captions', captions ? '1' : '0');
  if (thumb) q.set('thumb', '1');
  await page.goto(`${baseUrl}/engine/runtime/stage.html?${q}`, { waitUntil: 'load' });
  try {
    await page.waitForFunction(() => window.__ink && (window.__ink.ready || window.__ink.fatal), null, { timeout: 120000 });
  } catch {
    throw new Error(`Stage did not become ready.\n${logs.map((l) => l.text).join('\n')}`);
  }
  const info = thumb ? await page.evaluate(() => ({ fatal: window.__ink.fatal })) : await page.evaluate(() => window.__ink.info());
  if (info.fatal) throw new UserError(`Stage failed to start: ${info.fatal}`);
  const cdp = await context.newCDPSession(page);
  const seek = (t) => page.evaluate((x) => window.__ink.seek(x), t);
  const shot = async (t, { format = 'jpeg', quality = 92, clipScale } = {}) => {
    if (t != null) await seek(t);
    const params = { format, optimizeForSpeed: true, captureBeyondViewport: false };
    if (format === 'jpeg') params.quality = quality;
    if (clipScale) params.clip = { x: 0, y: 0, width: w, height: h, scale: clipScale };
    const { data } = await cdp.send('Page.captureScreenshot', params);
    return Buffer.from(data, 'base64');
  };
  return { page, cdp, info, logs, seek, shot, close: () => context.close() };
}
