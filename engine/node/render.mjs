// render = seek the stage frame by frame in parallel headless browsers → x264 segments → concat + audio.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn } from 'node:child_process';
import { outDir, step, ok, warn, log, fmtTime, ffmpegPath, ffmpeg, cpuCount, UserError, paint } from './util.mjs';
import { build } from './build.mjs';
import { startServer } from './server.mjs';
import { launchBrowser, openStage } from './browser.mjs';

export async function render(slug, flags = {}) {
  const t0 = Date.now();
  const server = await startServer();
  let first = await launchBrowser();
  try {
    const { script, timing, audioFile, sceneErrors } = await build(slug, { env: { server, browser: first } });
    if (sceneErrors.length && !flags.force) throw new UserError('Scenes have build errors (see above). Fix them or pass --force.');
    const draft = !!flags.draft;
    const fps = Number(flags.fps || script.fps);
    const scale = draft ? 0.5 : Number(flags.scale || 1);
    const { w, h } = script.size;
    let from = 0, to = timing.duration;
    if (flags.scene) {
      const ids = String(flags.scene).split(',');
      const scs = ids.map((id) => timing.scenes.find((s) => s.id === id) || (() => { throw new UserError(`No scene "${id}". Scenes: ${timing.scenes.map((s) => s.id).join(', ')}`); })());
      from = Math.min(...scs.map((s) => s.start)); to = Math.max(...scs.map((s) => s.end));
    }
    if (flags.from != null) from = Number(flags.from);
    if (flags.to != null) to = Math.min(timing.duration, Number(flags.to));
    const f0 = Math.round(from * fps), f1 = Math.round(to * fps);
    const total = f1 - f0;
    if (total <= 0) throw new UserError('Nothing to render (empty range).');
    const workers = Math.max(1, Math.min(Number(flags.workers) || Math.max(2, Math.min(6, Math.floor(cpuCount() / 2))), Math.ceil(total / 60)));
    const format = flags.png ? 'png' : 'jpeg';
    const quality = draft ? 80 : 93;
    const crf = String(flags.crf || (draft ? 27 : 19));
    const preset = draft ? 'veryfast' : (flags.preset || 'medium');
    const full = from === 0 && to === timing.duration;
    const name = flags.out || `${slug}${draft ? '-draft' : ''}${full ? '' : `-${Math.round(from)}-${Math.round(to)}s`}${scale === 2 ? '-4k' : ''}.mp4`;
    const outFile = path.isAbsolute(name) ? name : path.join(outDir(slug), name);
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ink-render-'));
    const bin = await ffmpegPath();
    step(`Rendering ${fmtTime(to - from)} · ${total} frames @ ${fps}fps · ${Math.round(w * scale)}×${Math.round(h * scale)} · ${workers} workers`);

    let done = 0, lastPrint = 0;
    const progress = () => {
      const now = Date.now();
      if (now - lastPrint < (process.stdout.isTTY ? 500 : 15000) && done < total) return;
      lastPrint = now;
      const el = (now - t0) / 1000;
      const msg = `  ${String(Math.round((done / total) * 100)).padStart(3)}%  ${done}/${total} frames  ${(done / Math.max(1, el)).toFixed(1)} fps`;
      if (process.stdout.isTTY) process.stdout.write(`\r${msg}   `); else log(msg);
    };

    const per = Math.ceil(total / workers);
    const segs = [];
    let failed = null;
    const jobs = [];
    for (let k = 0; k < workers; k++) {
      const a = f0 + k * per, b = Math.min(f1, a + per);
      if (a >= b) break;
      const seg = path.join(tmp, `seg-${String(k).padStart(3, '0')}.mp4`);
      segs.push(seg);
      jobs.push((async () => {
        const browser = k === 0 ? first : await launchBrowser();
        try {
          const st = await openStage(browser, server.url, slug, { scale, mode: 'render', w, h, captions: flags.captions != null ? !!flags.captions : null });
          const vf = format === 'jpeg'
            ? 'scale=in_color_matrix=bt601:in_range=pc:out_color_matrix=bt709:out_range=tv,format=yuv420p'
            : 'scale=in_range=pc:out_color_matrix=bt709:out_range=tv,format=yuv420p';
          const ff = spawn(bin, ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', format === 'jpeg' ? 'mjpeg' : 'png', '-i', 'pipe:0',
            '-vf', vf, '-c:v', 'libx264', '-preset', preset, '-crf', crf, '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv',
            '-r', String(fps), '-g', String(fps * 2), seg], { stdio: ['pipe', 'ignore', 'pipe'] });
          let err = '';
          ff.stderr.on('data', (d) => (err += d));
          const closed = new Promise((res, rej) => { ff.on('close', (c) => (c === 0 ? res() : rej(new Error(`ffmpeg segment failed: ${err.slice(-800)}`)))); ff.on('error', rej); });
          ff.stdin.on('error', () => {});
          for (let f = a; f < b; f++) {
            if (failed) break;
            const buf = await st.shot(f / fps, { format, quality });
            if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once('drain', r));
            done++; progress();
          }
          ff.stdin.end();
          await closed;
          await st.close();
        } catch (e) { failed = failed || e; } finally { await browser.close().catch(() => {}); }
      })());
    }
    first = null;
    await Promise.all(jobs);
    if (process.stdout.isTTY) process.stdout.write('\n');
    if (failed) throw failed;

    step('Muxing video + audio');
    const list = path.join(tmp, 'list.txt');
    fs.writeFileSync(list, segs.map((s) => `file '${s.replace(/\\/g, '/').replace(/'/g, "'\\''")}'`).join('\n'));
    const args = ['-f', 'concat', '-safe', '0', '-i', list];
    if (fs.existsSync(audioFile)) args.push('-ss', String(f0 / fps), '-t', String(total / fps), '-i', audioFile, '-c:a', 'aac', '-b:a', '192k');
    args.push('-c:v', 'copy', '-movflags', '+faststart', '-metadata', `title=${script.title || slug}`, outFile);
    await ffmpeg(args);
    fs.rmSync(tmp, { recursive: true, force: true });
    const mb = fs.statSync(outFile).size / 1e6;
    ok(`${paint('bold', path.relative(process.cwd(), outFile))}  ${fmtTime(to - from)} · ${mb.toFixed(1)} MB · rendered in ${fmtTime((Date.now() - t0) / 1000)}`);
    if (script.size.h > script.size.w) { if (timing.duration > 60) warn(`Short is ${fmtTime(timing.duration)} — keep Shorts to 60 s or less.`); }
    else if (timing.duration < 240 || timing.duration > 480) warn(`Video is ${fmtTime(timing.duration)} — outside the 4–8 minute target.`);
    return outFile;
  } finally {
    if (first) await first.close().catch(() => {});
    await server.close();
  }
}
