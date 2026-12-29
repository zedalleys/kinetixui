/**
 * Independent M6.35 footer contrast gate. Uses actual composited screenshot backgrounds and
 * computed RGBA foreground, nine points per text run, pinned nonempty text population.
 * Text transitions are suspended ONLY in the disposable measuring context: otherwise fading
 * glyphs contaminate background samples and restoration colors remain transient.
 * Each group introduces a real1:1 text/background color fault, requires rejection, restores
 * exact inline properties, and requires baseline color/ratio correspondence. No installation.
 * Usage: node scripts/bio-footer-contrast.mjs --base http://127.0.0.1:3000 --out artifacts/contrast
 * Scope: representative samples in Chrome, not every background pixel, screen-reader speech,
 * physical High Contrast or whole-site accessibility. Product website commit remains3a9ad364.
 */
import fs from 'node:fs';
import { chromium } from 'playwright';
import { decode } from './visual-harness.mjs';
const arg = (name, fallback) => { const i = process.argv.indexOf(name); return i >= 0 ? process.argv[i + 1] : fallback; };
const base = arg('--base', 'http://127.0.0.1:3000');
const out = arg('--out', 'artifacts/bio-footer-contrast');
const expectedPopulation = Number(arg('--expected-texts', '19'));
fs.mkdirSync(out, { recursive: true });
await (async () => {
    const b = await chromium.launch({ channel: 'chrome' }), rows = [];
    try {
        for (const width of [390, 1440])
            for (const theme of ['light', 'dark']) {
                const c = await b.newContext({ viewport: { width, height: 940 }, deviceScaleFactor: 1 });
                await c.addInitScript(t => localStorage.setItem('theme', t), theme);
                const p = await c.newPage();
                await p.goto(base, { waitUntil: 'load' });
                await p.locator('footer').scrollIntoViewIfNeeded();
                await p.waitForTimeout(250);
                const texts = await p.locator('footer a, footer p').evaluateAll(xs => xs.filter(x => x.textContent.trim() && (!x.querySelector('a') || x.tagName === 'A')).map((x, i) => { x.dataset.m635Contrast = String(i); return { text: x.textContent.trim(), index: i }; }));
                await p.addStyleTag({ content: '[data-m635-contrast],[data-m635-contrast] *{transition:none!important;animation:none!important}' });
                for (const state of ['field', 'no-field', 'insufficient-control', 'restored']) {
                    if (state === 'no-field')
                        await p.locator('.kx-bio-currents').evaluate(x => x.style.display = 'none');
                    if (state === 'insufficient-control')
                        await p.locator('[data-m635-contrast="0"]').evaluate(x => { x.style.setProperty('color', 'rgb(120,120,120)', 'important'); x.style.setProperty('background-color', 'rgb(120,120,120)', 'important'); });
                    if (state === 'restored') {
                        await p.locator('[data-m635-contrast="0"]').evaluate(x => { x.style.removeProperty('color'); x.style.removeProperty('background-color'); });
                        await p.locator('.kx-bio-currents').evaluate(x => x.style.removeProperty('display'));
                    }
                    await p.waitForTimeout(100);
                    const data = await p.locator('footer').evaluate(footer => { const f = footer.getBoundingClientRect(); return [...footer.querySelectorAll('[data-m635-contrast]')].map(x => { const range = document.createRange(); range.selectNodeContents(x); return { index: Number(x.dataset.m635Contrast), text: x.textContent.trim(), color: getComputedStyle(x).color, rects: [...range.getClientRects()].filter(r => r.width > 0 && r.height > 0).map(r => ({ x: r.x - f.x, y: r.y - f.y, w: r.width, h: r.height })) }; }); });
                    const hide = await p.addStyleTag({ content: '[data-m635-contrast],[data-m635-contrast] *{transition:none!important;animation:none!important;color:transparent!important;text-shadow:none!important;text-decoration-color:transparent!important}' });
                    await p.waitForTimeout(120);
                    const id = width + '-' + theme + '-' + state;
                    await p.locator('footer').screenshot({ path: out + '/' + id + '.png' });
                    await hide.evaluate(x => x.remove());
                    rows.push({ id, width, theme, state, field: state === 'field' || state === 'restored', data });
                }
                await p.locator('footer').screenshot({ path: out + '/' + width + '-' + theme + '-actual.png' });
                await c.close();
            }
        fs.writeFileSync(out + '/samples.json', JSON.stringify({ candidate: '3a9ad364887531132ab40b68bc3ab3d6873da3e3', browser: b.version(), method: 'Actual footer raster after making only tested text transparent; computed RGBA foreground is composited over sampled background.9 sample points per text run; minimum ratio. CSS display/foreground faults are disposable only. No blanket physical/accessibility certification.', rows }, null, 2));
    }
    finally {
        await b.close();
    }
})();
const lum = rgb => rgb.map(v => { v /= 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }).reduce((n, v, i) => n + v * [.2126, .7152, .0722][i], 0);
const contrast = (a, b) => { const la = lum(a), lb = lum(b); return (Math.max(la, lb) + .05) / (Math.min(la, lb) + .05); };
const x = JSON.parse(fs.readFileSync(out + '/samples.json'));
const rows = [];
await (async () => { for (const row of x.rows) {
    const image = decode(fs.readFileSync(out + '/' + row.id + '.png'));
    const data = image.data, info = { width: image.w, height: image.h, channels: 4 };
    const texts = [];
    for (const item of row.data) {
        const v = item.color.match(/[\d.]+/g).map(Number);
        const fg = v.slice(0, 3), alpha = v[3] ?? 1;
        const samples = [];
        for (const rect of item.rects)
            for (const dx of [.2, .5, .8])
                for (const dy of [.25, .5, .75]) {
                    const px = Math.min(info.width - 1, Math.max(0, Math.floor(rect.x + rect.w * dx))), py = Math.min(info.height - 1, Math.max(0, Math.floor(rect.y + rect.h * dy))), i = (py * info.width + px) * info.channels, bg = [...data.subarray(i, i + 3)], paint = fg.map((v, i) => v * alpha + bg[i] * (1 - alpha));
                    samples.push({ px, py, bg, composited: paint, ratio: contrast(paint, bg) });
                }
        texts.push({ ...item, samples, minRatio: Math.min(...samples.map(s => s.ratio)) });
    }
    rows.push({ id: row.id, width: row.width, theme: row.theme, state: row.state, texts, minRatio: Math.min(...texts.map(t => t.minRatio)), pass: texts.every(t => t.minRatio >= 4.5) });
} const controls = rows.filter(r => r.state === 'insufficient-control'), baseline = rows.filter(r => r.state !== 'insufficient-control'); fs.writeFileSync(out + '/ratios.json', JSON.stringify({ threshold: 4.5, method: x.method, rows, allBaselinesPass: baseline.every(r => r.pass), allControlsRejected: controls.every(r => !r.pass) }, null, 2)); console.log(JSON.stringify(rows.map(r => ({ id: r.id, minRatio: r.minRatio, pass: r.pass, population: r.texts.length })))); })();
const result = JSON.parse(fs.readFileSync(out + '/ratios.json'));
if (result.rows.length !== 16 || result.rows.some(r => r.texts.length !== expectedPopulation || r.texts.some(t => !t.samples.length || !Number.isFinite(t.minRatio))))
    throw Error('CONTRAST_POPULATION');
if (!result.allBaselinesPass || !result.allControlsRejected)
    throw Error('CONTRAST_GATE');
for (const r of result.rows.filter(x => x.state === 'field')) {
    const restored = result.rows.find(x => x.width === r.width && x.theme === r.theme && x.state === 'restored');
    if (JSON.stringify(r.texts.map(t => t.color)) !== JSON.stringify(restored.texts.map(t => t.color)) || Math.abs(r.minRatio - restored.minRatio) > 1e-6)
        throw Error('CONTRAST_RESTORATION');
}
console.log('PASS: 4 theme/viewport groups, each19 text subjects, field/hidden-field/1:1 fault/restoration. Representative sampled backgrounds only; not blanket WCAG conformance.');
