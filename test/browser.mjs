#!/usr/bin/env node
/**
 * `npm run test:browser` — what the pages do when something goes wrong, in headless Chrome (software WebGL):
 * a hostile link, a broken one, broken saved filters, a photo chosen while another loads, the graphics context
 * taken away, very thin pictures; and undo, with a real mouse and keyboard (as Chrome gets them). tools/check.mjs compares every filter's pixels; tools/check-apps.mjs uses the
 * small apps as a person would.
 *
 *   npm run test:browser            the pages in demo/
 *   npm run test:browser -- --site  the built ones in site/ (npm run build first)
 *   npm run test:browser -- link    only the checks whose name has "link" in it
 *
 * CHROME overrides the browser's path. Each check is a page (or two) of its own in one Chrome.
 */
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { sendFile } from '../tools/send-file.mjs';
import { GLSL_WORDS, GLSL_WORDS_100, GLSL_WORDS_300 } from '../src/glsl-names.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const args = process.argv.slice(2);
const DIR = args.includes('--site') ? 'site' : 'demo';
const ONLY = args.find((a) => !a.startsWith('--'))?.toLowerCase();
const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml', '.mp4': 'video/mp4', '.wasm': 'application/wasm' };
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// ---- a server and a browser --------------------------------------------------
const slow = new Map();                                              // part of a path → ms: how long those files take to come
const server = createServer(async (req, res) => {
    const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname));
    for (const [part, ms] of slow) if (path.includes(part)) await sleep(ms);
    try {
        const file = path.endsWith('/') ? `${path}index.html` : path;
        sendFile(req, res, await readFile(join(ROOT, file)), { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store' });
    } catch { res.writeHead(404); res.end(); }
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const origin = `http://127.0.0.1:${server.address().port}`;
const profile = join(tmpdir(), `qblur-browser-${process.pid}`);
const chrome = spawn(CHROME, ['--headless=new', '--disable-gpu', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-first-run',
    `--user-data-dir=${profile}`, '--remote-debugging-port=0', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
chrome.on('error', (e) => { console.error(`Could not start Chrome at ${CHROME}: ${e.message} (set CHROME)`); process.exit(2); });
const debug = await new Promise((resolve, reject) => {
    let said = '';
    chrome.stderr.on('data', (d) => { said += d; const m = /ws:\/\/([^/]+)\//.exec(said); if (m) resolve(`http://${m[1]}`); });
    setTimeout(() => reject(new Error('Chrome did not come up')), 20000).unref();
});
async function finish(code) {
    chrome.kill();
    server.close();
    await sleep(200);
    await rm(profile, { recursive: true, force: true }).catch(() => {});
    process.exit(code);
}
setTimeout(() => { console.error('timed out'); finish(2); }, 600000).unref();

/** A page: `before` is a script that runs in it first; `ready` says when it can be used. */
async function open(path, { ready = 'Boolean(window.mzDemo)', before = '', wait = 20000 } = {}) {
    const tab = await (await fetch(`${debug}/json/new?about:blank`, { method: 'PUT' })).json();
    const ws = new WebSocket(tab.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
    let id = 0;
    const pending = new Map(), errors = [];
    ws.onmessage = (e) => {
        const m = JSON.parse(e.data);
        if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
        if (m.id && pending.has(m.id)) { pending.get(m.id)(m.result ?? m); pending.delete(m.id); }
    };
    const send = (method, params = {}) => new Promise((resolve) => { pending.set(++id, resolve); ws.send(JSON.stringify({ id, method, params })); });
    const run = async (expression) => {
        const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
        if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? 'evaluation failed');
        return r.result?.value;
    };
    await send('Page.enable');
    await send('Runtime.enable');
    await send('Page.addScriptToEvaluateOnNewDocument', { source: `localStorage.clear(); ${before}` });   // the checks share one Chrome, and so its storage
    await send('Page.navigate', { url: origin + path });
    let up = false;
    for (let t = 0; t < wait && !up; t += 100) { up = await run(ready).catch(() => false); if (!up) await sleep(100); }
    // a mouse and a keyboard: what Chrome does with them is what it does with a person's
    const mouse = (type, x, y, more = {}) => send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1, ...more });
    /** Press at the first point, go through the others, let go. */
    async function drag(points) {
        const [[x, y]] = points, [lastX, lastY] = points.at(-1);
        await mouse('mouseMoved', x, y, { button: 'none', buttons: 0 });
        await mouse('mousePressed', x, y);
        for (const [a, b] of points.slice(1)) await mouse('mouseMoved', a, b);
        await mouse('mouseReleased', lastX, lastY);
        await sleep(60);
    }
    /** Click the middle of an element (an expression), scrolled into view. */
    async function click(element) {
        const at = await run(`(() => { const el = ${element}; el.scrollIntoView({ block: 'center' }); const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()`);
        await drag([at]);
    }
    const CODES = { z: 90, y: 89, ArrowRight: 39, Backspace: 8, Enter: 13 };
    /** One key, with modifiers (`meta`, `ctrl`, `shift`) and the editing command the browser gives it on a Mac. */
    async function key(k, { meta = false, ctrl = false, shift = false, command } = {}) {
        const about = { key: shift && k.length === 1 ? k.toUpperCase() : k, code: k.length === 1 ? `Key${k.toUpperCase()}` : k, windowsVirtualKeyCode: CODES[k], modifiers: (ctrl ? 2 : 0) + (meta ? 4 : 0) + (shift ? 8 : 0) };
        await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...about, ...(command ? { commands: [command] } : {}) });
        await send('Input.dispatchKeyEvent', { type: 'keyUp', ...about });
        await sleep(30);
    }
    const type = async (text) => { for (const c of text) await send('Input.dispatchKeyEvent', { type: 'char', text: c }); await sleep(30); };
    return { up, errors, run, send, drag, click, key, type, async close() { ws.close(); await fetch(`${debug}/json/close/${tab.id}`); } };
}

// ---- the checks --------------------------------------------------------------
let passed = 0;
const failed = [];
async function check(name, body) {
    if (ONLY && !name.toLowerCase().includes(ONLY)) return;
    const pages = [];
    try {
        await body(async (...a) => { const p = await open(...a); pages.push(p); return p; });
        passed++;
        console.log(`✓ ${name}`);
    } catch (e) {
        failed.push(name);
        console.log(`✗ ${name}\n    ${e.message.split('\n').join('\n    ')}`);
    }
    slow.clear();
    for (const p of pages) await p.close();
}
function same(actual, expected, what) {
    if (JSON.stringify(actual) !== JSON.stringify(expected)) throw new Error(`${what}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
}
const link = (page, def) => `/${DIR}/${page}?picture=test&preview=480#${Buffer.from(JSON.stringify(def)).toString('base64url')}`;
const PAGES = ['editor.html', 'filters.html'];
/** In the page: does this canvas show anything but black? */
const lit = '(canvas) => { const c = Object.assign(document.createElement("canvas"), { width: 40, height: 40 }).getContext("2d"); c.drawImage(canvas, 0, 0, 40, 40); return c.getImageData(0, 0, 40, 40).data.some((v, i) => i % 4 !== 3 && v > 40); }';

// Every word and number of a link, trying to be markup: an image that fails to load runs its onerror.
const MARK = '"><img src=x onerror="window.hacked=1"><svg onload="window.hacked=1">';
const HOSTILE = {
    name: `N${MARK}`, author: `A${MARK}`, description: `D${MARK}`,
    steps: [
        { filter: { name: `n${MARK}`, author: `a${MARK}`, description: `d${MARK}`, params: { cx: { default: 0.5, min: 0, max: 1, label: `l${MARK}` }, tint: [1, 0, 0], k: 0.5 },
            notes: [`note ${MARK}`, '[link](javascript:window.hacked=1) ![pic](x" onerror="window.hacked=1)', { param: 'k' }, `$x^2$ {{${MARK}}} $"${MARK}"$`],
            color: 'rgb * cx * tint * k' }, with: { cx: MARK, tint: MARK, k: MARK } },
        { filter: { params: { dx: { default: 0.5, min: 0, max: 1 } }, color: 'rgb * dx' }, with: { dx: MARK } },                       // no name: its math is its title
        { filter: { images: { mask: { description: MARK } }, color: 'mix(source, rgb, luma(mask))' }, with: { mask: { zoom: MARK, place: MARK } } },
        { filter: { graphics: { title: { type: 'text', text: MARK } }, color: 'mix(rgb, title, alpha(title))' }, with: { title: { size: MARK, text: 5 } } },
    ],
};
for (const page of PAGES) {
    await check(`a hostile link runs nothing: ${page}`, async (open) => {
        const p = await open(link(page, HOSTILE));
        if (!p.up) throw new Error(`the page did not come up: ${p.errors.join(' | ')}`);
        await sleep(300);
        same(await p.run('[window.hacked ?? null, document.querySelectorAll("img[src=x], svg[onload], [onerror], a[href^=javascript]").length]'), [null, 0], 'ran, elements made');
        same(await p.run('mzDemo.chain.steps.map((s) => s.with)'), [{}, {}, {}, {}], 'settings of the wrong kind');
        same(await p.run('mzDemo.compiled.passes.map((q) => q.values)'), [{ cx: 0.5, tint: [1, 0, 0], k: 0.5 }, { dx: 0.5 }, {}, {}], 'the knobs start at their defaults');
        same(await p.run('document.querySelector("#steps .title b").textContent'), `n${MARK}`, 'the name, as text');
        same(await p.run('document.querySelector("#pictures .hint").textContent'), MARK, 'the picture\'s description, as text');
        same(p.errors, [], 'errors');
    });
    await check(`hostile and broken saved filters, listed as text: ${page}`, async (open) => {
        const list = [HOSTILE, null, 5, { name: 'Broken' }, { name: 'Old', format: 'other/9', color: 'rgb' }, { name: 'Fine', color: '1 - rgb' }];
        const p = await open(`/${DIR}/${page}?picture=test&preview=480`, { before: `localStorage.setItem('qblur', ${JSON.stringify(JSON.stringify(list))})` });
        if (!p.up) throw new Error(`the page did not come up: ${p.errors.join(' | ')}`);
        const names = await p.run('[...document.querySelectorAll("#saved li b")].map((b) => b.textContent)');
        same(names, page === 'editor.html' ? [`N${MARK}`, 'Fine'] : [`N${MARK}`, 'unnamed', 'unnamed', 'Broken', 'Old', 'Fine'], 'the names');
        await p.run('[...document.querySelectorAll("#saved li:first-child button")].find((b) => b.textContent === "Add").click()');
        await sleep(300);
        same(await p.run('[window.hacked ?? null, document.querySelectorAll("img[src=x], svg[onload], [onerror]").length, document.getElementById("error").textContent]'), [null, 0, ''], 'ran, elements made, error');
        same(p.errors, [], 'errors');
    });
    await check(`a setting of the wrong kind in a link: the page works, the knob at its default: ${page}`, async (open) => {
        const p = await open(link(page, { steps: [{ filter: { params: { tint: [1, 0, 0] }, color: 'rgb * tint' }, with: { tint: 0.5 } }] }));
        if (!p.up) throw new Error(`the page did not come up: ${p.errors.join(' | ')}`);
        same(await p.run('[mzDemo.compiled.passes[0].values.tint, document.getElementById("error").textContent, document.querySelector("#steps input[type=color]").value]'), [[1, 0, 0], '', '#ff0000'], 'the color, the error, its knob');
        if (!(await p.run('document.getElementById("help-body").children.length')) && page === 'filters.html') throw new Error('the help was not drawn');
    });
    await check(`a link says it came from one; the page's own address, reloaded, doesn't: ${page}`, async (open) => {
        const p = await open(link(page, { steps: [{ name: 'Theirs', color: '1 - rgb' }] }));
        const note = '[!document.getElementById("fork-note").hidden, mzDemo.chain.steps[0].filter.name]';
        same(await p.run(note), [true, 'Theirs'], 'the note, the filter');
        await sleep(300);                                          // (the address is written a moment after the filter)
        await p.run('window.before = true; location.reload()');
        for (let i = 0; i < 100 && !(await p.run('!window.before && Boolean(window.mzDemo)').catch(() => false)); i++) await sleep(100);
        same(await p.run(note), [false, 'Theirs'], 'the note after a reload, the filter');
    });
    await check(`a link that is not a filter: the page opens as it would without one, and says so: ${page}`, async (open) => {
        for (const hash of ['nonsense', Buffer.from('{"steps":[{"filter":{"color":5}}]}').toString('base64url'), Buffer.from('null').toString('base64url')]) {
            const p = await open(`/${DIR}/${page}?picture=test&preview=480#${hash}`);
            if (!p.up) throw new Error(`the page did not come up: ${p.errors.join(' | ')}`);
            same(await p.run('[Boolean(mzDemo.compiled && mzDemo.runner), mzDemo.chain.steps.length, document.getElementById("error").textContent.startsWith("The link is not a filter")]'), [true, page === 'editor.html' ? 1 : 0, true], 'compiled, steps, said so');
            same(p.errors, [], 'errors');
        }
    });
}
for (const app of ['avatar', 'move', 'text']) {
    await check(`a hostile link and saved filter in a small app: ${app}`, async (open) => {
        const p = await open(`/${DIR}/${app}/#${Buffer.from(JSON.stringify(HOSTILE)).toString('base64url')}`, { ready: 'Boolean(window.qblurApp)', before: `localStorage.setItem('qblur', ${JSON.stringify(JSON.stringify([HOSTILE, null, { name: 'Fine', color: '1 - rgb' }]))})` });
        if (!p.up) throw new Error(`the page did not come up: ${p.errors.join(' | ')}`);
        await sleep(300);
        same(await p.run('[window.hacked ?? null, document.querySelectorAll("img[src=x], svg[onload], [onerror]").length]'), [null, 0], 'ran, elements made');
        if (app === 'avatar') same(await p.run('qblurApp.STYLES.filter((s) => s.yours).map((s) => s.name)'), [`N${MARK}`, 'Fine'], 'the styles');
        else same(await p.run('[...document.querySelectorAll("#your-filter option")].map((o) => o.textContent)'), ['none', `N${MARK} (from the link)`, 'Fine'], 'the menu');
        same(p.errors, [], 'errors');
    });
    await check(`a link whose filter does not compile leaves the small app working, and says so: ${app}`, async (open) => {
        const p = await open(`/${DIR}/${app}/#${Buffer.from('{"name":"Bad","color":"rgb * nothere"}').toString('base64url')}`, { ready: 'Boolean(window.qblurApp && qblurApp.view.compiled)' });
        if (!p.up) throw new Error(`the page did not come up: ${p.errors.slice(0, 2).join(' | ').slice(0, 300)}`);
        same(p.errors, [], 'errors');
        if (!/doesn't work here/.test(await p.run('document.getElementById("status").textContent'))) throw new Error('nothing said');
        if (!(await p.run(`(${lit})(qblurApp.view.canvas)`))) throw new Error('the picture is black');
    });
}

// ---- the picture that was chosen last ----
// A photo's decode() can be held back: `await slowly(ms, () => choose())` makes the next one take that long.
const SLOW_DECODE = `{ const decode = HTMLImageElement.prototype.decode; let hold = 0; window.holdNext = (ms) => { hold = ms; };
    HTMLImageElement.prototype.decode = async function () { const ms = hold; hold = 0; await decode.call(this); if (ms) await new Promise((r) => setTimeout(r, ms)); }; }`;
/** In the page: a PNG file w × h of one color. */
const MAKE_FILE = `window.makeFile = async (name, w, h, color = '#c02040') => { const c = Object.assign(document.createElement('canvas'), { width: w, height: h }); const g = c.getContext('2d'); g.fillStyle = color; g.fillRect(0, 0, w, h); return new File([await new Promise((r) => c.toBlob(r, 'image/png'))], name, { type: 'image/png' }); };
    window.chooseFile = (file) => { const d = new DataTransfer(); d.items.add(file); const input = document.getElementById('file'); input.files = d.files; input.dispatchEvent(new Event('change')); };`;
await check('photos: the one chosen last stays, however long the others take', async (open) => {
    const p = await open(`/${DIR}/editor.html?picture=test&preview=480`, { before: SLOW_DECODE + MAKE_FILE });
    await sleep(300);
    const photos = await p.run('[...document.getElementById("photo").options].map((o) => o.text)');
    const still = photos.flatMap((t, i) => (i && !/video/.test(t) ? [i] : [])), clip = photos.findIndex((t) => /\(video\)/.test(t));
    const shown = '[document.getElementById("photo").selectedOptions[0].text, mzDemo.media.kind, mzDemo.media.source?.src?.split("/").pop() ?? ""]';
    const choose = (i) => `{ const c = document.getElementById("photo"); c.selectedIndex = ${i}; window.last = c.onchange(); }`;
    await p.run(`holdNext(700); ${choose(still[0])} ${choose(still[1])} window.last`);
    await sleep(1000);
    const [text, kind] = await p.run(shown);
    same([text, kind], [photos[still[1]], 'image'], 'a slow photo, then a quick one');
    if (clip > 0) {
        slow.set('.mp4', 700);
        await p.run(`${choose(clip)} ${choose(still[0])} window.last`);
        await sleep(1500);
        same((await p.run(shown)).slice(0, 2), [photos[still[0]], 'image'], 'a slow video, then a photo');
        slow.clear();
    }
    await p.run(`holdNext(700); ${choose(still[1])} makeFile('mine.png', 30, 20).then((f) => chooseFile(f))`);
    await sleep(1200);
    same(await p.run('[mzDemo.media.width, mzDemo.media.height]'), [30, 20], 'a slow photo, then a file');
    await p.run(`holdNext(700); ${choose(still[1])} document.getElementById('test-picture').onclick()`);
    await sleep(1000);
    same(await p.run('mzDemo.media.kind'), 'test', 'a slow photo, then the test picture');
    same(p.errors, [], 'errors');
});
await check('photos in the small apps: the one chosen last stays', async (open) => {
    const move = await open(`/${DIR}/move/`, { ready: 'Boolean(window.qblurApp)', before: SLOW_DECODE + MAKE_FILE });
    await move.run(`holdNext(700); { const s = document.getElementById('sample'); s.selectedIndex = 1; s.onchange(); } makeFile('mine.png', 30, 20).then((f) => chooseFile(f))`);
    await sleep(1200);
    same(await move.run('[qblurApp.state.picture.width, qblurApp.state.picture.height, document.getElementById("sample").value]'), [30, 20, ''], 'move');
    const home = await open(`/${DIR}/`, { ready: 'Boolean(window.qblurHome && qblurHome.view)', before: SLOW_DECODE + MAKE_FILE });
    await home.run(`(async () => { const [a, b] = [await makeFile('a.png', 90, 20), await makeFile('b.png', 30, 20)]; holdNext(500); await Promise.all([qblurHome.useFile(a), qblurHome.useFile(b)]); })()`);
    same(await home.run('[qblurHome.view.canvas.width, qblurHome.view.canvas.height]'), [30, 20], 'home');
});

// ---- downloads are what is on screen ----
/** In the page: the mean color and alpha of a download, and of the preview. */
const EXPORTED = `window.exported = async (format = 'png') => { const r = await mzDemo.exporter.produce(format); const b = await createImageBitmap(r.blob, { premultiplyAlpha: 'none' }); const c = Object.assign(document.createElement('canvas'), { width: b.width, height: b.height }).getContext('2d'); c.drawImage(b, 0, 0); const d = c.getImageData(0, 0, b.width, b.height).data; const m = [0, 0, 0, 0]; for (let i = 0; i < d.length; i++) m[i % 4] += d[i]; return m.map((v) => Math.round(v / (d.length / 4))); };`;
const near = (a, b, by, what) => { if (a.some((v, i) => Math.abs(v - b[i]) > by)) throw new Error(`${what}: expected about ${JSON.stringify(b)}, got ${JSON.stringify(a)}`); };
await check('a download follows a knob, an opacity and t', async (open) => {
    const p = await open(link('editor.html', { steps: [{ params: { cx: { default: 1, min: 0, max: 1 } }, color: 'rgb * cx' }] }), { before: EXPORTED });
    const full = await p.run('exported()');
    await p.run(`document.getElementById('export-estimate').onclick()`);
    if (!/PNG \d/.test(await p.run(`document.getElementById('export-sizes').textContent`))) throw new Error('no sizes estimated');
    await p.run(`{ const i = document.querySelector('#steps .knob-block input[type=range]'); i.value = '0.5'; i.dispatchEvent(new Event('input')); }`);
    near(await p.run('exported()'), [...full.slice(0, 3).map((v) => v / 2), 255], 2, 'after its knob is dragged to half');
    near(await p.run('exported("auto")'), [...full.slice(0, 3).map((v) => v / 2), 255], 4, 'the same, format chosen automatically');
    await sleep(300);
    same(await p.run(`document.getElementById('export-sizes').textContent`), '', 'the old filter\'s sizes');
    await p.run('mzDemo.setOpacity(mzDemo.chain.steps[0], 0.5)');
    near(await p.run('exported()'), [...full.slice(0, 3).map((v) => v * 0.75), 255], 2, 'after its opacity is halved');
    await p.run(`document.getElementById('play').checked = false; mzDemo.loadChain({ steps: ['if t > 100 then 1 else 0'] }); mzDemo.setT(0); mzDemo.draw()`);
    near(await p.run('exported()'), [0, 0, 0, 255], 0, 'at t = 0');
    await p.run('mzDemo.setT(200); mzDemo.draw()');
    near(await p.run('exported()'), [255, 255, 255, 255], 0, 'at t = 200');
    const version = 'mzDemo.exporter.produce("png").then((a) => mzDemo.exporter.produce("png").then((b) => a.blob.size === b.blob.size))';
    same(await p.run(version), true, 'twice with nothing changed');
});
await check('half-transparent pixels keep their color in a download', async (open) => {
    const p = await open(link('editor.html', { steps: ['rgb'] }), { before: EXPORTED });
    const full = await p.run('exported()');
    await p.run(`mzDemo.loadChain({ steps: ['(r, g, b, 0.5)'] })`);
    near(await p.run('exported()'), [...full.slice(0, 3), 128], 2, 'the download');
});

// ---- the graphics context taken away ----
for (const [page, view, ready] of [['', 'qblurHome.view', 'Boolean(window.qblurHome && qblurHome.view)'], ['text/', 'qblurApp.view', 'Boolean(window.qblurApp)'], ['avatar/', 'qblurApp.view', 'Boolean(window.qblurApp)'], ['move/', 'qblurApp.view', 'Boolean(window.qblurApp)']]) {
    await check(`the graphics context lost and given back: ${page || 'home'}`, async (open) => {
        const p = await open(`/${DIR}/${page}`, { ready });
        if (!p.up) throw new Error(`the page did not come up: ${p.errors.join(' | ')}`);
        await p.run(`window.lose = ${view}.canvas.getContext('webgl').getExtension('WEBGL_lose_context'); lose.loseContext()`);
        await sleep(500);
        same(await p.run(`[${view}.engine, (${lit})(${view}.canvas), ${view}.canvas.hidden]`), ['cpu', true, false], 'while it is gone: engine, drawn, hidden');
        await p.run('lose.restoreContext()');
        await sleep(700);
        same(await p.run(`[${view}.engine, (${lit})(${view}.canvas), ${view}.canvas.hidden]`), ['gpu', true, false], 'given back: engine, drawn, hidden');
        same(p.errors, [], 'errors');
    });
}
await check('the graphics context lost and given back: the editor', async (open) => {
    const p = await open(link('editor.html', { steps: ['1 - rgb'] }));
    const before = await p.run('mzDemo.stats().mean');
    await p.run(`window.lose = mzDemo.gl.getExtension('WEBGL_lose_context'); lose.loseContext()`);
    await sleep(300);
    await p.run('lose.restoreContext()');
    await sleep(500);
    same(await p.run('[mzDemo.engine, mzDemo.stats().mean, document.getElementById("error").textContent]'), ['gpu', before, ''], 'engine, mean, error');
});

// ---- very long, thin pictures ----
for (const [w, h] of [[4, 6000], [6000, 3], [1, 1]]) {
    await check(`a picture ${w} × ${h}`, async (open) => {
        const p = await open(`/${DIR}/editor.html?picture=test&preview=480`, { before: MAKE_FILE });
        await p.run(`mzDemo.loadChain({ steps: ['1 - rgb'] }); makeFile('thin.png', ${w}, ${h}).then((f) => chooseFile(f))`);
        await sleep(700);
        same(await p.run('mzDemo.media.width'), w, 'opened');
        const got = await p.run('(async () => { const r = await mzDemo.exporter.produce("png"); const s = document.getElementById("source"); return [s.width, s.height, r.width, r.height, mzDemo.stats().mean > 0, document.getElementById("error").textContent]; })()');
        const k = Math.min(1, 480 / w, 360 / h), big = Math.min(1, 4096 / Math.max(w, h)), size = (v, by) => Math.max(1, Math.round(v * by));
        same(got, [size(w, k), size(h, k), size(w, big), size(h, big), true, ''], 'preview, download, drawn, error');
        same(p.errors, [], 'errors');
        const move = await open(`/${DIR}/move/`, { ready: 'Boolean(window.qblurApp)', before: MAKE_FILE });
        await move.run(`makeFile('thin.png', ${w}, ${h}).then((f) => chooseFile(f))`);
        await sleep(700);
        same(await move.run('Math.min(qblurApp.view.canvas.width, qblurApp.view.canvas.height) >= 1 && qblurApp.state.picture.width <= 720'), true, 'move');
        same(move.errors, [], 'errors in move');
    });
}

// ---- names GLSL refuses ----
/** In the page: every word as a knob and as a picture, on the GPU, against the CPU; what is wrong, as text. */
const NAMES = `(words, version) => {
    const MZ = window.MathZetta, W = 8, H = 6, out = [];
    const canvas = Object.assign(document.createElement('canvas'), { width: W, height: H });
    const gl = canvas.getContext(version === 300 ? 'webgl2' : 'webgl', { preserveDrawingBuffer: true, premultipliedAlpha: false });
    const picture = (seed) => { const d = new Uint8ClampedArray(W * H * 4); for (let i = 0; i < d.length; i++) d[i] = i % 4 === 3 ? 255 : (i * seed) % 256; return new ImageData(d, W, H); };
    const main = picture(37), other = picture(59);
    for (const word of words) for (const [kind, def] of [['a knob', { params: { [word]: { default: 0.6, min: 0, max: 1 } }, color: 'rgb * ' + word }], ['a color', { params: { [word]: [1, 0.5, 0.2] }, color: { rgb: 'rgb * ' + word } }],
        ['a picture', { images: { [word]: {} }, color: 'mix(rgb, ' + word + ', 0.4)' }], ['text', { graphics: { [word]: { type: 'rect', w: 0.5, h: 0.5 } }, color: 'mix(rgb, ' + word + ', alpha(' + word + '))' }]]) {
        let compiled;
        try { compiled = MZ.compileFilter(def, { version }); } catch { continue; }                    // a word the format or MathZetta keeps for itself
        try {
            const gpu = MZ.createFilterRunner(gl, compiled), cpu = MZ.createCpuRunner(compiled);
            for (const r of [gpu, cpu]) { r.setImage(main); for (const n of Object.keys(compiled.images)) r.setImage(n, other); for (const k of Object.keys(compiled.graphics)) r.setImage(k, other); }
            gpu.draw({ t: 0 });
            const px = new Uint8Array(W * H * 4), want = cpu.draw({ t: 0 }).data;
            gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px);
            let off = 0;
            for (let y = 0; y < H; y++) for (let i = 0; i < W * 4; i++) if (Math.abs(px[(H - 1 - y) * W * 4 + i] - want[y * W * 4 + i]) > 2) off++;
            if (off) out.push(word + ' as ' + kind + ': ' + off + ' bytes differ from the CPU');
            gpu.dispose();
        } catch (e) { out.push(word + ' as ' + kind + ': ' + e.message.split('\\n')[0]); }
    }
    return out;
}`;
const ODD = ['k__1', 'k__', 'gl_x', 'gl_FragCoord', 'webgl_x', 'mz_seed', 'mz_opacity', 'mz_p', 'mz_sq', 'mz_px_source', 'mz_name_half', 'halfway', 'cx'];
for (const version of [100, 300]) {
    await check(`names GLSL refuses run on the GPU, as on the CPU: GLSL ES ${version === 300 ? '3.0' : '1.0'}`, async (open) => {
        const p = await open(`/${DIR}/editor.html?picture=test&preview=480`);
        const words = [...GLSL_WORDS, ...(version === 300 ? GLSL_WORDS_300 : GLSL_WORDS_100), ...ODD];
        same(await p.run(`(${NAMES})(${JSON.stringify(words)}, ${version})`), [], 'problems');
        same(await p.run(`(mzDemo.loadChain({ steps: [{ params: { half: { default: 0.5, min: 0, max: 1 } }, color: 'rgb * half' }] }), [mzDemo.engine, mzDemo.compiled.passes[0].values])`), ['gpu', { half: 0.5 }], 'in the editor');
    });
}

// ---- undo and redo ----
/** In the page: `now()`, what an undo must bring back — the filter, the knobs as drawn, the link, the picture's pixels. */
const NOW = `window.now = () => ({ link: location.hash, json: document.getElementById('json').value, hrefs: document.querySelector('.to-filters').href,
    knobs: [...document.querySelectorAll('#steps input:not([type=file]), #steps select, #steps textarea')].map((i) => (i.type === 'checkbox' ? i.checked : i.value)),
    titles: [...document.querySelectorAll('#steps .title')].map((t) => t.textContent), folded: [...document.querySelectorAll('#steps .fold')].map((f) => f.getAttribute('aria-expanded')),
    pixels: mzDemo.stats(), source: [document.getElementById('source').width, document.getElementById('source').height], error: document.getElementById('error').textContent });
  window.buttons = () => ['undo', 'redo'].map((id) => { const b = document.getElementById(id); return b.disabled ? null : b.getAttribute('aria-label'); });`;
/** A page of its own at a desktop's size, still (t = 0), with the undo helpers. */
async function openToUndo(open, page, def, { size = [1400, 900], before = '' } = {}) {
    const p = await open(link(page, def), { before: `${NOW}${MAKE_FILE}${before}` });
    if (!p.up) throw new Error(`the page did not come up: ${p.errors.join(' | ')}`);
    await p.send('Emulation.setDeviceMetricsOverride', { width: size[0], height: size[1], deviceScaleFactor: 1, mobile: false });
    await p.run(`document.getElementById('play').checked = false; mzDemo.setT(0); mzDemo.draw()`);
    await sleep(300);
    p.now = () => p.run('now()');
    p.buttons = () => p.run('buttons()');
    p.steps = () => p.run('mzDemo.past.steps');
    return p;
}
const TWO = { steps: [{ name: 'Half', params: { k: { default: 1, min: 0, max: 1 }, cx: { default: 1, min: 0, max: 1 } }, color: 'rgb * k * cx' }, { name: 'Flip', color: '1 - rgb' }] };
const slider = (n) => `document.querySelectorAll('#steps li')[${Math.floor(n)}].querySelectorAll('input[type=range]')[${Math.round((n % 1) * 10)}]`;
/** Along a slider, from where it is (a fraction of it) to another, in small moves. */
async function slide(p, element, from, to) {
    const [x, y, w] = await p.run(`(() => { const el = ${element}; el.scrollIntoView({ block: 'center' }); const r = el.getBoundingClientRect(); return [r.left, r.top + r.height / 2, r.width]; })()`);
    const at = (f) => [x + 8 + (w - 16) * f, y];
    await p.drag(Array.from({ length: 31 }, (_, i) => at(from + (to - from) * i / 30)));
}
/** In the page: how many frames showed Undo ready to be pressed. */
const LIT = `;window.lit = 0; (function look() { const b = document.getElementById('undo'); if (b && !b.disabled) window.lit++; requestAnimationFrame(look); })();`;
for (const page of PAGES) {
    await check(`undo: off when the page opens, its own first photo is nothing to undo: ${page}`, async (open) => {
        const p = await open(link(page, TWO).replace('picture=test', ''), { before: `${NOW}${LIT}` });
        for (let i = 0; i < 40 && !(await p.run('mzDemo.media.photo === "0"')); i++) await sleep(100);
        await sleep(700);
        same([await p.run('mzDemo.media.photo'), await p.run('buttons()'), await p.run('mzDemo.past.steps'), await p.run('window.lit'), p.errors], ['0', [null, null], 0, 0, []], 'photo, buttons, steps, frames with Undo on, errors');
    });
    await check(`undo: a slider drag is one step, back and forth with the buttons and the keys: ${page}`, async (open) => {
        const p = await openToUndo(open, page, TWO);
        const states = [await p.now()], length = await p.run('history.length');
        same([await p.buttons(), await p.steps()], [[null, null], 0], 'at first');
        await slide(p, slider(0), 1, 0.3);                           // k: an Inline Math slider
        states.push(await p.now());
        await slide(p, slider(0.1), 1, 0.6);                         // cx: a plain one
        states.push(await p.now());
        await slide(p, slider(1), 1, 0.5);                           // opacity of the second step
        await sleep(250);
        states.push(await p.now());
        same([await p.steps(), await p.buttons()], [3, ['Undo: Flip: opacity', null]], 'three drags');
        if (new Set(states.map((s) => s.pixels.mean)).size !== 4) throw new Error('the drags did not change the picture');
        // (the address follows a drag a moment later)
        for (const s of states) delete s.link, delete s.hrefs, delete s.json;
        const look = async () => { const { link: l, hrefs, json, ...rest } = await p.now(); return rest; };
        await p.click(`document.getElementById('undo')`);
        same(await look(), states[2], 'undone with the button');
        await p.key('z', { meta: true });
        same(await look(), states[1], 'with Cmd+Z');
        await p.key('z', { ctrl: true });
        same(await look(), states[0], 'with Ctrl+Z');
        same(await p.run('[mzDemo.chain.steps.map((s) => [s.with, s.opacity]), JSON.parse(atob(location.hash.slice(1).replace(/-/g, "+").replace(/_/g, "/"))).steps.map((s) => s.with ?? null)]'), [[[{}, 1], [{}, 1]], [null, null]], 'the filter, and the one in the address');
        await sleep(900);                                            // nothing the page does by itself is a change
        same([await p.steps(), await p.buttons()], [0, [null, 'Redo: Half: k']], 'all undone');
        await p.key('z', { meta: true });
        same(await look(), states[0], 'nothing more to undo');
        await p.key('z', { meta: true, shift: true });
        same(await look(), states[1], 'redone with Shift+Cmd+Z');
        await p.key('y', { ctrl: true });
        same(await look(), states[2], 'with Ctrl+Y');
        await p.click(`document.getElementById('redo')`);
        same(await look(), states[3], 'with the button');
        same([await p.run('[history.length, history.state.qblur]'), p.errors], [[length, 'own'], []], 'the browser\'s history, errors');
    });
    await check(`undo: a step taken away comes back as it was, folded too; moved, turned off, cleared: ${page}`, async (open) => {
        const p = await openToUndo(open, page, TWO);
        await p.click(`document.querySelectorAll('#steps .fold')[1]`);
        await slide(p, slider(0), 1, 0.3);
        await sleep(300);
        const before = await p.now();
        same(before.folded, ['true', 'false'], 'the second step is folded');
        const back = async (what, says) => {
            same((await p.buttons())[0], `Undo: ${says}`, `the button after ${what}`);
            await p.key('z', { meta: true });
            same(await p.now(), before, `${what}, undone`);
        };
        await p.click(`document.querySelectorAll('#steps [data-act=remove]')[1]`);
        same((await p.now()).titles, ['Half'], 'removed');
        await back('removing a step', 'remove Flip');
        await p.key('z', { meta: true, shift: true });
        same((await p.now()).titles, ['Half'], 'removed again (redo)');
        await p.key('z', { meta: true });
        await p.click(`document.querySelectorAll('#steps [data-act=down]')[0]`);
        same((await p.now()).titles, ['Flip', 'Half'], 'moved');
        await back('moving a step', 'the order of the steps');
        await p.click(`document.querySelectorAll('#steps .on')[1]`);
        await sleep(200);
        await back('turning a step off', 'turn Flip off');
        await p.run(`document.getElementById('library-section').open = true; document.querySelector('.lib-group').open = true`);
        await p.click(`[...document.querySelectorAll('.lib-group li button')].find((b) => b.textContent === 'Add')`);
        same((await p.now()).titles.length, 3, 'added from the library');
        await p.click(`[...document.querySelectorAll('.lib-group li button')].find((b) => b.textContent === 'Add')`);
        same(await p.steps(), 3, 'the drag, and two filters added');
        await p.key('z', { meta: true });
        await p.key('z', { meta: true });
        same(await p.now(), before, 'both undone');
        await p.click(`document.getElementById('start-over')`);
        await p.click(`document.querySelector('dialog[open] .ss-btn-primary')`);
        await sleep(600);
        same((await p.now()).titles, [], 'cleared');
        await back('clearing', 'clear the filter');
        // a new change: what had been undone is gone
        await slide(p, slider(0), 0.3, 0.8);
        same((await p.buttons())[1], null, 'redo after a new change');
        same(p.errors, [], 'errors');
    });
    await check(`undo: typing keeps the browser's own; what was typed is one step after it: ${page}`, async (open) => {
        const p = await openToUndo(open, page, { steps: [{ graphics: { title: { type: 'text', text: 'Hi' } }, color: 'mix(rgb, title, alpha(title))' }] });
        const words = `document.querySelector('#steps .graphic textarea')`, text = `[${words}.value, mzDemo.chain.steps[0].with.title?.text ?? 'Hi']`;
        await p.click(words);
        await p.run(`${words}.setSelectionRange(2, 2)`);
        await p.type(' there');
        await sleep(700);                                            // (thinking about it is not a new step)
        await p.type(', you');
        same(await p.run(text), ['Hi there, you', 'Hi there, you'], 'typed');
        same([await p.steps(), await p.run(`document.getElementById('undo').disabled`)], [0, false], 'not over yet, but it can be undone');
        await p.key('z', { meta: true, command: 'undo' });
        const [typed, drawn] = await p.run(text);
        if (typed === 'Hi there, you' || typed !== drawn || !(await p.run(`document.activeElement === ${words}`))) throw new Error(`Cmd+Z in the box: ${typed} / ${drawn}`);
        await p.type('!!');
        await p.click(`document.getElementById('undo')`);
        same(await p.run(text), ['Hi', 'Hi'], 'the Undo button: all of it');
        await p.click(`document.getElementById('redo')`);
        same(await p.run(text), [`${typed}!!`, `${typed}!!`], 'and Redo');
        same(p.errors, [], 'errors');
    });
}
await check('undo: arrow keys on a slider, one step for a run of them; the keyboard stays on the slider', async (open) => {
    const p = await openToUndo(open, 'editor.html', TWO);
    await p.run(`${slider(0.1)}.focus()`);
    await p.run(`${slider(0.1)}.value = 0.5; ${slider(0.1)}.dispatchEvent(new Event('input', { bubbles: true }))`);
    await sleep(700);
    for (let i = 0; i < 5; i++) await p.key('ArrowRight');
    await sleep(700);
    const cx = 'mzDemo.chain.steps[0].with.cx ?? 1', focus = `document.activeElement === ${slider(0.1)}`;
    if (!((await p.run(cx)) > 0.5)) throw new Error('the arrow keys did not move it');
    same(await p.steps(), 2, 'steps');
    await p.key('z', { meta: true });
    same(await p.run(`[${cx}, ${focus}]`), [0.5, true], 'undone, still on the slider');
    await p.key('z', { meta: true });
    same(await p.run(`[${cx}, ${focus}]`), [1, true], 'undone again');
});
await check('undo: strokes, one at a time; "remove last stroke" beside it', async (open) => {
    const p = await openToUndo(open, 'editor.html', { steps: ['rgb'] });
    await p.run(`document.getElementById('view-both').click()`);
    await p.click(`document.getElementById('tab-tools')`);
    await p.run(`document.getElementById('text-section').open = true`);
    await p.click(`document.getElementById('add-brush')`);
    await p.run('scrollTo(0, 0)');
    await sleep(700);                                                // (the page scrolls to the new step, smoothly)
    await p.run('scrollTo(0, 0)');
    await sleep(100);
    const box = await p.run(`(() => { const r = document.getElementById('source').getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; })()`);
    const at = (x, y) => [box[0] + box[2] * x, box[1] + box[3] * y], strokes = `(Object.values(mzDemo.chain.steps[1]?.with ?? {})[0]?.strokes ?? []).length`;
    const draw = (y) => p.drag(Array.from({ length: 12 }, (_, i) => at(0.2 + i * 0.05, y)));
    const paint = `[${strokes}, document.getElementById('input').classList.contains('painting')]`;
    for (const y of [0.3, 0.5, 0.7]) await draw(y);
    same([await p.run(paint), await p.steps()], [[3, true], 4], 'the brush and three strokes');
    await p.key('z', { meta: true });
    same(await p.run(paint), [2, true], 'one undone, the brush still in hand');
    await draw(0.9);
    same([await p.run(paint), (await p.buttons())[1]], [[3, true], null], 'and drawn anew');
    const button = (text) => `[...document.querySelectorAll('#steps button')].find((b) => b.textContent === '${text}')`;
    await p.run(`{ const i = [...document.querySelectorAll('#steps .graphic .knob')].find((k) => k.textContent.startsWith('size')).querySelector('input'); i.value = 0.1; i.dispatchEvent(new Event('input', { bubbles: true })); }`);
    await p.click(button('remove last stroke'));
    same(await p.run(paint), [2, true], '"remove last stroke", with something else done since');
    await p.key('z', { meta: true });
    same([await p.run(paint), (await p.buttons())[0]], [[3, true], 'Undo: Brush strokes: size'], 'Undo puts it back');
    for (let i = 0; i < 6; i++) await p.key('z', { meta: true });
    same([await p.run(paint), await p.run('mzDemo.chain.steps.length')], [[0, false], 1], 'the brush too: nothing is being painted');
    for (let i = 0; i < 3; i++) await p.key('z', { meta: true, shift: true });
    same([await p.run(strokes), await p.run('mzDemo.chain.steps.length')], [2, 2], 'redone: the brush and two strokes');
    same(p.errors, [], 'errors');
});
await check('undo: the selection — picked points, a fill, the refine brush — and the tab where it shows', async (open) => {
    const p = await openToUndo(open, 'editor.html', { steps: ['mix(rgb, 1 - rgb, selected)'] });
    const state = `(() => { const s = mzDemo.selection.state; return [s.points.length, s.closed, s.seeds.length, Boolean(s.extra), document.getElementById('select-invert').checked, mzDemo.workspace.tab]; })()`;
    const none = await p.run('mzDemo.stats().mean');
    await p.click(`document.getElementById('tab-tools')`);
    await p.run(`document.getElementById('view-both').click(); document.getElementById('select-panel').open = true; scrollTo(0, 0)`);
    await p.click(`document.getElementById('select-trace')`);
    await p.run('scrollTo(0, 0)');
    const box = await p.run(`(() => { const r = document.getElementById('source').getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; })()`);
    const tap = (x, y) => p.drag([[box[0] + box[2] * x, box[1] + box[3] * y]]);
    for (const [x, y] of [[0.1, 0.1], [0.5, 0.1], [0.5, 0.5]]) await tap(x, y);
    same([await p.run(state), await p.steps()], [[3, false, 0, false, false, 'tools'], 3], 'three points');
    await p.key('z', { meta: true });
    same((await p.run(state))[0], 2, 'one taken back');
    await tap(0.4, 0.6);
    await p.key('Enter');
    await sleep(100);
    const traced = await p.run('mzDemo.stats().mean');
    same((await p.run(state)).slice(0, 2), [3, true], 'closed');
    if (traced === none) throw new Error('the selection changed nothing');
    await p.click(`document.getElementById('select-clear')`);
    await p.click(`document.getElementById('select-fill')`);
    await p.run('scrollTo(0, 0)');
    await tap(0.7, 0.2);
    await p.click(`document.getElementById('select-invert')`);
    await p.click(`document.getElementById('select-refine')`);
    await p.run('scrollTo(0, 0)');
    await p.drag([0.2, 0.25, 0.3, 0.35].map((x) => [box[0] + box[2] * x, box[1] + box[3] * 0.8]));
    same([await p.run(state), (await p.buttons())[0]], [[0, false, 0, true, true, 'tools'], 'Undo: the selection'], 'painted');
    await p.click(`document.getElementById('tab-filter')`);
    await p.key('z', { meta: true });
    same(await p.run(state), [0, false, 1, false, true, 'tools'], 'undone, on the tab where it shows');
    await p.key('z', { meta: true });
    await p.key('z', { meta: true });
    await p.key('z', { meta: true });
    same([await p.run(state), await p.run('mzDemo.stats().mean')], [[3, true, 0, false, false, 'tools'], traced], 'the traced outline again');
    same(p.errors, [], 'errors');
});
await check('a sharper or faster preview keeps the selection, and is no step', async (open) => {
    const p = await open(`/${DIR}/editor.html?picture=test`, { before: NOW + MAKE_FILE });
    await p.run(`makeFile('large.png', 1200, 900).then((f) => chooseFile(f))`);
    await sleep(800);                                                // (a step of its own)
    await p.run(`{ const w = document.getElementById('source').width, h = document.getElementById('source').height; mzDemo.selection.trace([[0, 0], [w / 2, 0], [w / 2, h - 1], [0, h - 1]].map((q) => q.map(Math.round))); }`);
    await sleep(700);
    // how much of the picture is selected, %, and the preview's width
    const covered = `(() => { const c = mzDemo.selection.hasSelection() && mzDemo.selection.maskCanvas(100, 75).getContext('2d').getImageData(0, 0, 100, 75).data; let n = 0; for (let i = 0; i < c.length; i += 4) n += c[i] / 255; return [Math.round(n / 75), document.getElementById('source').width]; })()`;
    const size = async (v) => { await p.run(`{ const s = document.getElementById('preview-size'); s.value = '${v}'; s.dispatchEvent(new Event('change', { bubbles: true })); }`); await sleep(100); };
    await size(960);
    const steps = await p.run('mzDemo.past.steps'), [half] = await p.run(covered);
    near([half], [50], 3, 'half of it');
    for (const [v, w] of [[480, 480], [1440, 1200], [960, 960]]) {
        await size(v);
        const [now, width] = await p.run(covered);
        near([now], [half], 1, `selected at ${v}`);
        same([width, await p.run('mzDemo.past.steps')], [w, steps], 'the preview, steps');
    }
    // a change after it says what it is, though the selection is another one in pixels
    await p.run('mzDemo.exporter.setCrop({ x: 0.1, y: 0.1, w: 0.5, h: 0.5 })');
    await sleep(700);
    await size(480);
    same((await p.run('buttons()'))[0], 'Undo: the crop', 'the button');
    await p.key('z', { meta: true });
    same([await p.run('buttons()'), await p.run('mzDemo.exporter.state.crop')], [['Undo: the selection', 'Redo: the crop'], null], 'the crop undone');
    await p.key('z', { meta: true });
    same(await p.run(covered), [0, 480], 'undone');
    await p.key('z', { meta: true, shift: true });
    const [again] = await p.run(covered);
    near([again], [half], 1, 'redone: made at 960, on a preview of 480');
    same(p.errors, [], 'errors');
});
await check('undo: the crop and the download options', async (open) => {
    const p = await openToUndo(open, 'editor.html', { steps: ['rgb'] });
    await p.click(`document.getElementById('tab-export')`);
    await p.run('scrollTo(0, 0)');
    const box = await p.run(`(() => { const r = document.getElementById('out').getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; })()`);
    await p.drag([0.2, 0.3, 0.4, 0.5, 0.6].map((f) => [box[0] + box[2] * f, box[1] + box[3] * f]));
    const crop = `(() => { const c = mzDemo.exporter.state.crop; return c && [c.x, c.w].map((v) => Math.round(v * 20) / 20); })()`, boxes = `['crop-w', 'export-width', 'export-preset', 'export-format', 'export-bg-row'].map((id) => { const e = document.getElementById(id); return id === 'export-bg-row' ? e.hidden : e.value; })`;
    same([await p.run(crop), await p.steps()], [[0.2, 0.4], 1], 'a crop, dragged');
    const [cropped] = await p.run(boxes);
    await p.run(`{ const s = document.getElementById('export-preset'); s.value = 'half'; s.dispatchEvent(new Event('change', { bubbles: true })); }`);
    await sleep(50);
    await p.run(`{ const s = document.getElementById('export-format'); s.value = 'png'; s.dispatchEvent(new Event('change', { bubbles: true })); }`);
    await sleep(50);
    same([(await p.run(boxes)).slice(1), await p.steps()], [['160', 'half', 'png', true], 3], 'half the size, PNG');
    await p.click(`document.getElementById('tab-filter')`);
    await p.key('z', { meta: true });
    await p.key('z', { meta: true });
    same([await p.run(boxes), await p.run(crop), await p.run('mzDemo.workspace.tab')], [[cropped, '320', 'original', 'auto', false], [0.2, 0.4], 'export'], 'both undone');
    await p.key('z', { meta: true });
    same([await p.run(crop), await p.run(`document.getElementById('crop-box').hidden`), await p.run(boxes)], [null, true, ['320', '320', 'original', 'auto', false]], 'the crop too');
    await p.key('z', { meta: true, shift: true });
    same(await p.run('mzDemo.exporter.produce("png").then((r) => [r.width, r.height])'), [128, 96], 'a download after a redo');
    same(p.errors, [], 'errors');
});
await check('undo: another photo, with the selection made on the one before; a clip; a GIF', async (open) => {
    // which object URLs are still good
    const p = await openToUndo(open, 'editor.html', { steps: ['1 - rgb'] }, { before: `{ const { createObjectURL, revokeObjectURL } = URL; window.urls = new Set(); URL.createObjectURL = (b) => { const u = createObjectURL.call(URL, b); if (b.type.startsWith('video/')) urls.add(u); return u; }; URL.revokeObjectURL = (u) => { urls.delete(u); revokeObjectURL.call(URL, u); }; }` });
    await p.run('mzDemo.testPicture()');                             // (drawn once more: a canvas read from before is drawn in by other means, a shade off)
    const shown = '[mzDemo.media.kind, mzDemo.media.width, document.getElementById("source").width, document.getElementById("photo").value, mzDemo.selection.hasSelection()]';
    await p.run(`mzDemo.selection.wandAt(150, 40)`);
    await sleep(600);
    const first = await p.run('mzDemo.stats().mean');
    await p.run(`makeFile('mine.png', 200, 100).then((f) => chooseFile(f))`);
    await sleep(300);
    same(await p.run(shown), ['image', 200, 200, 'test', false], 'a file');
    await sleep(500);
    same([await p.steps(), (await p.buttons())[0]], [2, 'Undo: the picture'], 'one step');
    const mine = await p.run('mzDemo.stats().mean');
    await p.key('z', { meta: true });
    same([await p.run(shown), await p.run('mzDemo.stats().mean')], [['test', 320, 320, 'test', true], first], 'the test picture and what was selected on it');
    await p.key('z', { meta: true, shift: true });
    same([await p.run(shown), await p.run('mzDemo.stats().mean')], [['image', 200, 200, 'test', false], mine], 'the file again, its object URL long gone');
    // one chosen, and undone before it has come: it stays away
    const options = await p.run('[...document.getElementById("photo").options].map((o) => o.text)'), clip = options.findIndex((t) => /\(video\)/.test(t));
    const choose = (i) => `{ const c = document.getElementById("photo"); c.selectedIndex = ${i}; c.dispatchEvent(new Event('change', { bubbles: true })); }`;
    slow.set('/photos/', 500);
    await p.run(choose(1));
    await sleep(50);
    await p.key('z', { meta: true });
    await sleep(900);
    same(await p.run(shown), ['test', 320, 320, 'test', true], 'undo while a photo loads');
    slow.clear();
    if (clip > 0) {
        await p.run(choose(clip));
        for (let i = 0; i < 50 && (await p.run('mzDemo.media.kind')) !== 'video'; i++) await sleep(100);
        await sleep(700);
        same([(await p.run(shown))[0], await p.steps(), await p.run('urls.size')], ['video', 2, 1], 'a clip');
        await p.key('z', { meta: true });
        same([(await p.run(shown))[0], await p.run('urls.size'), await p.run('mzDemo.runner !== null')], ['test', 1, true], 'undone, its address kept for redo');
        await p.key('z', { meta: true, shift: true });
        await sleep(300);
        same([(await p.run(shown))[0], await p.run('mzDemo.media.source.readyState >= 2 && mzDemo.media.source.error === null')], ['video', true], 'redone: it can be read');
        same(await p.run('mzDemo.pauseAt(3).then(() => mzDemo.currentFrame())'), 3, 'and stepped through');
        await p.key('z', { meta: true });
        await p.run('mzDemo.addStep("rgb")');
        await sleep(700);
        same([await p.run('urls.size'), (await p.buttons())[1]], [0, null], 'nothing can go to it any more: let go');
    }
    // a GIF of two frames, tracked by hand
    await p.run(`(async () => { const { GIFEncoder, quantize, applyPalette } = mzDemo.gifenc, enc = GIFEncoder();
        for (const x of [10, 14]) { const c = Object.assign(document.createElement('canvas'), { width: 60, height: 40 }).getContext('2d'); c.fillStyle = '#124'; c.fillRect(0, 0, 60, 40); c.fillStyle = '#fc3'; c.fillRect(x, 10, 20, 16);
          const d = c.getImageData(0, 0, 60, 40).data, palette = quantize(d, 8); enc.writeFrame(applyPalette(d, palette), 60, 40, { palette, delay: 100 }); }
        enc.finish(); mzDemo.loadGif(enc.bytes().buffer); await mzDemo.pauseAt(0); mzDemo.selection.trace([[10, 10], [29, 10], [29, 25], [10, 25]]); })()`);
    await sleep(700);
    const keys = '[mzDemo.track?.tracker.keyframes.size ?? null, mzDemo.selection.hasSelection(), mzDemo.media.kind]', from = await p.steps();
    await p.run(`document.getElementById('track-key').onclick()`);
    await sleep(700);
    same([await p.run(keys), (await p.steps()) - from], [[1, false, 'gif'], 1], 'a keyframe takes the selection');
    await p.run(`document.getElementById('track-run').onclick()`);
    await sleep(700);
    same(await p.run('mzDemo.track.tracker.results.map((r) => r && r.from)'), ['key', 'forward'], 'tracked');
    await p.key('z', { meta: true });
    same([await p.run(keys), await p.run('mzDemo.track.tracker.results.map((r) => r && r.from)')], [[1, false, 'gif'], ['key', null]], 'tracking undone');
    await p.key('z', { meta: true });
    same(await p.run(keys), [null, true, 'gif'], 'the keyframe undone: the selection is back');
    await p.key('z', { meta: true, shift: true });
    await p.key('z', { meta: true, shift: true });
    same([await p.run(keys), await p.run('mzDemo.track.tracker.results.map((r) => r && r.from)')], [[1, false, 'gif'], ['key', 'forward']], 'and redone');
    for (let i = 0; i < 20; i++) await p.key('z', { meta: true });
    same((await p.run(shown)).slice(0, 2), ['test', 320], 'all the way back');
    same(p.errors, [], 'errors');
});
await check('undo: the page\'s first photo is not a step, and what was done while it loaded can be undone on it', async (open) => {
    slow.set('/photos/', 1500);
    const p = await open(`/${DIR}/editor.html?preview=480#${Buffer.from(JSON.stringify(TWO)).toString('base64url')}`, { ready: 'Boolean(window.MathZetta) && document.querySelectorAll("#steps li").length > 1', before: NOW });
    await p.run(`{ const i = document.querySelectorAll('#steps li')[1].querySelector('input[type=range]'); i.value = 0.5; i.dispatchEvent(new Event('input', { bubbles: true })); }`);
    for (let i = 0; i < 80 && !(await p.run('Boolean(window.mzDemo)')); i++) await sleep(100);
    await sleep(800);
    same(await p.run('[mzDemo.media.kind, mzDemo.past.steps, mzDemo.chain.steps[1].opacity]'), ['image', 1, 0.5], 'the photo, one step');
    await p.key('z', { ctrl: true });
    same(await p.run('[mzDemo.media.kind, mzDemo.past.steps, mzDemo.chain.steps[1].opacity, ...buttons()]'), ['image', 0, 1, null, 'Redo: Flip: opacity'], 'undone, on the photo');
});
await check('undo: Back and a reload open what was on screen after an undo; an example is one step', async (open) => {
    const p = await openToUndo(open, 'editor.html', TWO);
    const length = await p.run('history.length'), note = '[document.getElementById("fork-note").hidden, document.getElementById("example-how").hidden, mzDemo.chain.steps.map((s) => s.filter.name ?? null), mzDemo.media.kind]';
    const first = await p.run(note);
    same(first, [false, true, ['Half', 'Flip'], 'test'], 'a link');
    await p.click(`document.querySelectorAll('#example-list button')[2]`);
    for (let i = 0; i < 50 && (await p.run('document.getElementById("example-how").hidden')); i++) await sleep(100);
    await sleep(700);
    const example = await p.run(note);
    same([example.slice(0, 2), await p.steps()], [[true, false], 1], 'an example: its photo, its filter and its explanation');
    await p.key('z', { meta: true });
    same(await p.run(note), first, 'undone: the note about the link, the filter, the picture');
    await p.key('z', { meta: true, shift: true });
    same(await p.run(note), example, 'redone');
    await p.key('z', { meta: true });
    same(await p.run('history.length'), length, 'entries in the browser\'s history');
    await p.run('window.before = true; location.reload()');
    for (let i = 0; i < 100 && !(await p.run('!window.before && Boolean(window.mzDemo)').catch(() => false)); i++) await sleep(100);
    same(await p.run('[mzDemo.chain.steps.map((s) => s.filter.name), document.getElementById("fork-note").hidden, ...buttons()]'), [['Half', 'Flip'], true, null, null], 'reloaded: the filter as it was, no note, nothing to undo');
    await p.run(`location.href = document.querySelector('.to-filters').href`);
    for (let i = 0; i < 100 && !(await p.run('document.body.dataset.mode === "write" && Boolean(window.mzDemo)').catch(() => false)); i++) await sleep(100);
    await p.run('history.back()');
    for (let i = 0; i < 100 && !(await p.run('document.body.dataset.mode === "use" && Boolean(window.mzDemo)').catch(() => false)); i++) await sleep(100);
    same(await p.run('mzDemo.chain.steps.map((s) => s.filter.name)'), ['Half', 'Flip'], 'Back from the filters page');
});
await check('undo: every library filter and every example, added, undone and redone: the same filter and the same pixels', async (open) => {
    const p = await openToUndo(open, 'editor.html', { steps: ['rgb'] });
    const wrong = await p.run(`(async () => {
        const D = mzDemo, out = [], wait = (ms) => new Promise((r) => setTimeout(r, ms));
        D.testPicture();
        // (the filter as JSON: Chrome drops some of this many changes of the address in a row)
        const look = async () => { D.setT(0); await D.bindGraphics(); D.draw(); return JSON.stringify([document.getElementById('json').value, D.compiled?.passes.map((q) => q.values), D.media.kind === 'video' ? 'moving' : D.stats()]); };
        const commit = () => { dispatchEvent(new Event('pointerup')); return wait(0).then(() => wait(5)); };
        const trip = async (name, change) => {
            const before = await look(), steps = D.past.steps;
            await change(); await commit();
            const after = await look();
            if (D.past.steps !== steps + 1) out.push(name + ': ' + (D.past.steps - steps) + ' steps');
            D.undo(); if (await look() !== before) out.push(name + ': not undone');
            await commit(); if (D.past.steps !== steps) out.push(name + ': the page changed by itself after the undo');
            D.redo(); if (await look() !== after) out.push(name + ': not redone');
            D.undo();
        };
        for (const def of D.BUILTIN) await trip(def.name, () => D.addStep(def));
        document.getElementById('play').checked = false;
        for (const example of D.EXAMPLES) await trip(example.id, async () => { await D.showExample(example); D.setT(0); });
        return out;
    })()`);
    same([wrong, p.errors], [[], []], 'problems, errors');
});
await check('undo on a phone: the buttons fit and are big enough to tap', async (open) => {
    for (const page of PAGES) {
        const p = await openToUndo(open, page, TWO, { size: [390, 800] });
        await slide(p, slider(0), 1, 0.4);
        await p.run('scrollTo(0, 0)');
        const got = await p.run(`['undo', 'redo'].map((id) => { const r = document.getElementById(id).getBoundingClientRect(); return [r.left >= 0 && r.right <= 390, r.width >= 40, r.height >= 24]; }).concat([document.documentElement.scrollWidth])`);
        same(got, [[true, true, true], [true, true, true], 390], `inside the page, wide, high; the page's width: ${page}`);
        await p.click(`document.getElementById('undo')`);
        same(await p.run('mzDemo.chain.steps[0].with'), {}, 'undone');
    }
});

console.log(`\n${passed} passed, ${failed.length} failed`);
await finish(failed.length ? 1 : 0);
