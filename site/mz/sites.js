/**
 * The MathZetta family of sites: where each one lives and what is on it. A domain is written in
 * urls.js (this file reads it from there): mathzetta.com, inlinemath.com, qblur.com, tabdn.com and calculusvideos.com are final;
 * a site whose domain isn't gets a stand-in `url` and `placeholder: true`; a site that isn't public
 * yet is `unlisted: true`. Every page, header, footer and the "used for" list on MathZetta's home
 * read their links from here.
 *
 *   import { SITES, site, pageUrl, showcase } from 'mathzetta-sites';
 *   pageUrl('code', 'server')   →  'https://tabdn.com/server/'
 *
 * A site: { id, name, url, tagline, placeholder?, unlisted?, external?, pages: [ { id, name, path, what, uses? } ] }.
 *   path      relative to the site's url ('' is the site's home), or a full address for a page served
 *             elsewhere (none now; tabdn's hosted tables are listed on tabdn.com's tables.html): pageHref()
 *   what      what a visitor can do there (the site's own index and the headers use it)
 *   uses      how it uses MathZetta — the pages with one appear on MathZetta's home as examples
 *   under     the id of the page it is reached from: left out of the site's menus (the sidebar marks
 *             that page instead), still in the sitemap and MathZetta's examples
 *   unlisted  not public yet: its own pages mount the chrome as usual, but the family menu, the
 *             footers and MathZetta's home leave it out until the flag goes
 *   look      'shioh': the site's frame is the Shioh sidebar (chrome.js), not the shared header and footer
 *   logo      the sidebar's picture instead of the name: { src, width, height }, beside chrome.js — or, with
 *             `own: true`, at the site's root
 *   made      what the sidebar says after "Made with MathZetta" (default: MathZetta's tagline)
 *   menu      extra links in the site's menu that aren't pages: [ { after: page id, name, path, what } ]
 *   homeName  what the menu calls the home page (default: Home)
 *   external  built on MathZetta but a separate project: shown among the examples on MathZetta's
 *             home, not in the family menu or the footers (it doesn't use this chrome)
 */

import { MATHZETTA_URL, SITE_URLS, EXTERNAL_URLS } from './urls.js';
export { MATHZETTA_URL, SITE_URLS };
export const MATHZETTA_TAGLINE = 'Parse math in any notation and convert it to LaTeX, code, speech, and more.';
export const SOURCE_URL = 'https://github.com/triplelog/mathzetta';

// a stand-in for a site whose domain isn't chosen: change the URL here, nothing else
const placeholder = (name) => `https://${name}.mathzetta.com/`;

export const SITES = [
    {
        id: 'math', name: 'MathZetta', url: MATHZETTA_URL, tagline: MATHZETTA_TAGLINE, look: 'shioh',
        logo: { src: 'logos/mathzetta.png', width: 595, height: 105 },   // beside chrome.js (from the portfolio's branding/final/mathzetta/logo.png)
        pages: [
            { id: 'home', name: 'MathZetta', path: '', what: 'Overview, live demo, and API' },
            { id: 'playground', name: 'Playground', path: 'demos/', what: 'Type math and inspect the postfix, tree, and every output' },
            { id: 'convert', name: 'Convert', path: 'convert/', what: 'Convert between plain math, LaTeX, JavaScript, Python, SQL, Excel, and GLSL',
                uses: 'Runs every output format at once and parses each one back to verify it matches.' },
            { id: 'operators', name: 'Operators', path: 'demos/operations.html', what: 'Every supported operator with live examples' },
            { id: 'quiz', name: 'Postfix quiz', path: 'quiz.html', what: 'Practice converting expressions to postfix one step at a time',
                uses: 'Uses the operator table for precedence and checks every answer with parse().' },
            { id: 'rules', name: 'CAS rules', path: 'cas/', what: 'Explore and edit the YAML simplification and derivative rules behind MathZetta CAS',
                uses: 'Rewrites postfix expressions with editable YAML rules for simplification and derivatives.' },
            { id: 'api', name: 'API', path: 'api.html', what: 'Full API reference with editable live examples' },
            { id: 'cdn', name: 'CDN', path: 'cdn.html', what: 'Pick the outputs you need and get a jsDelivr script tag or import map' },
            { id: 'tests', name: 'Test runner', path: 'demos/test-runner.html', what: 'Run the test suite in your browser' },
        ],
    },
    {
        // the Inline Math library's site
        id: 'inlinemath', name: 'Inline Math', url: SITE_URLS.inlinemath, look: 'shioh',
        logo: { src: 'logo.png', width: 647, height: 108, own: true },
        made: 'it reads the math you type here', homeName: 'Draw math',
        menu: [{ after: 'home', name: 'Gallery', path: '#gallery-card', what: 'Every kind of math Inline Math draws, each input editable' }],   // a card of the home page, so not a page (or in the sitemap)
        tagline: 'Render math with plain HTML and CSS — every part clickable, styleable, and animatable.',
        pages: [
            { id: 'home', name: 'Inline Math', path: '', what: 'Live demos, step animations, and a gallery of rendered math',
                uses: 'Renders anything MathZetta parses, with node IDs tied to speech segments and CAS steps.' },
            { id: 'docs', name: 'Get started', path: 'docs.html', what: 'Install via npm or CDN, rendering options, live views, Markdown, and CAS' },
            { id: 'markdown', name: 'Markdown', path: 'markdown.html', what: 'Write Markdown with math, calculated blocks, and reusable variables' },
            { id: 'cas', name: 'CAS', path: 'cas.html', what: 'Simplify, solve, differentiate, and integrate with step-by-step math' },
            { id: 'print', name: 'Printables', path: 'print.html', what: 'Create printable quizzes and worksheets with answer keys and solutions' },
        ],
    },
    {
        // tabdn: data tables only — a CSV becomes a .com table server ("the tabdn server" in public; tabc is its
        // name in the source only, and the old address /tabc/ redirects), tables in the browser (tabview),
        // the examples. sqldn, pyslots and the Sheets sidebar are kept in their repos but are off this site
        // (pyslots' charts are on Ball Monitor, below).
        id: 'code', name: 'tabdn', url: SITE_URLS.code, look: 'shioh',
        logo: { src: 'logos/tabdn.png', width: 340, height: 95 },   // beside chrome.js (from the portfolio's branding/final/tabdn/logo.png); the sidebar shows it instead of the name
        tagline: 'Fast, searchable data tables from any CSV — in the browser or as a single-file server, filtered with math.',
        pages: [
            { id: 'home', name: 'tabdn', path: '', what: 'Overview and demos' },
            { id: 'server', name: 'Build a table server', path: 'server/', what: 'Turn a CSV into a single-file server that filters, sorts, and groups millions of rows',
                uses: 'Compiles math filters into the server’s query engine using mathzetta/formulas.' },
            { id: 'generator', name: 'Make an embeddable table', path: 'tabview/generator/', what: 'Turn any CSV into a standalone table you can paste into your site',
                uses: 'Compiles column formulas into fast JavaScript loops right in the browser.' },
            { id: 'tables', name: 'Hosted tables', path: 'tables.html', what: 'Live tables served by tabdn, including full Retrosheet baseball stats' },
            { id: 'examples', name: 'Tables in a web page', path: 'examples/', what: '2025 batting and pitching stats running completely in your browser' },
            { id: 'tabview', name: 'Table demo', path: 'tabview/demo/', under: 'examples', what: 'Interactive baseball stats: filter, add columns, group, pivot, and export to Excel' },
            { id: 'displays', name: 'Custom displays', path: 'displays.html', what: 'The same formulas and sliders driving a world map and a grid of product cards' },
            { id: 'weather', name: 'Population and weather', path: 'examples/population-and-weather/', under: 'displays', what: 'Explore a world map colored by your own climate formulas and matching regions',
                uses: 'Compiles formulas into checked JavaScript functions and runs them across 41,141 map cells.' },
            { id: 'grocery', name: 'A grocery aisle', path: 'examples/grocery/', under: 'displays', what: 'Browse 3,000 US grocery products as cards you can filter and sort with formulas',
                uses: 'Uses tabview’s card layout with formula filters, sliders, and sorting.' },
            { id: 'help', name: 'Help', path: 'help.html', what: 'Guide to writing filters, adding columns, grouping, exporting, and hosting' },
            { id: 'hosting', name: 'Host your table', path: 'hosting.html', what: 'Join the waitlist for hosted tabdn tables' },
        ],
    },
    {
        // qblur's site
        id: 'qblur', name: 'qblur', url: SITE_URLS.qblur, look: 'shioh',
        logo: { src: 'logo.png', width: 279, height: 122, own: true },
        made: 'every filter here is math it reads',
        tagline: 'Image filters powered by math.',
        pages: [
            { id: 'home', name: 'qblur', path: '', what: 'Try math-based image filters live, then open them in the editor',
                uses: 'Compiles pixel formulas into WebGL shaders with mathzetta/glsl, plus a CPU fallback.' },
            { id: 'editor', name: 'Editor', path: 'editor.html', what: 'Apply and chain filters, tweak sliders, mask or draw on your photo, and export' },
            { id: 'filters', name: 'Filters', path: 'filters.html', what: 'Write your own image filters with math, add sliders, and share them as a link' },
            { id: 'avatar', name: 'Profile picture', path: 'avatar/', what: 'Turn any photo into a styled profile picture with a blurred, replaced, or removed background' },
            // Color splash (splash/) is on hold: its code stays in qblur/demo/splash/, unbuilt and unlinked
            { id: 'move', name: 'Make it move', path: 'move/', what: 'Animate a photo with waves, ripples, zoom, or glitch effects and export as GIF or video' },
            { id: 'text', name: 'Fancy text', path: 'text/', what: 'Style text as an image with gold, chrome, fire, photo fills, or custom math formulas' },
            { id: 'guide', name: 'Guide', path: 'guide.html', what: 'How to write custom filters' },
            { id: 'library', name: 'On your site', path: 'library.html', what: 'Add qblur filters to your own site with a single CDN script' },
        ],
    },
    {
        // Calculus Videos (calcvidnew: one page and its narration server; live since 2026-11-30)
        id: 'videos', name: 'Calculus Videos', url: SITE_URLS.videos, look: 'shioh',
        tagline: 'Any derivative, integral, limit or equation worked out step by step, as a narrated video.',
        pages: [
            { id: 'home', name: 'Calculus Videos', path: '', what: 'Type a derivative, an integral, a limit or an equation and watch it worked out step by step, narrated',
                uses: 'Every video is made with MathZetta: MathZetta CAS works out the steps, Inline Math draws them, and mathzetta/speech ties each spoken word to the part of the math it describes.' },
        ],
    },
    {
        // not public yet (mathtutor stays private for now): its pages mount the chrome,
        // the rest of the family doesn't link it
        id: 'learn', name: 'Learn', url: placeholder('learn'), placeholder: true, unlisted: true,
        tagline: 'Practice with explained steps.',
        pages: [
            { id: 'practice', name: 'Practice', path: '', what: 'algebra practice that names the mistake, with classes and reports for teachers',
                uses: 'every step a student types is read by MathZetta and matched against the course’s rules; mastered steps are done for them' },
        ],
    },
    {
        // a separate project (../../simplewebapps/onemorestation): an example of use, not a family site
        id: 'train', name: 'One More Station', url: EXTERNAL_URLS.train, external: true,
        tagline: 'A train-network game on a real map.',
        pages: [
            { id: 'home', name: 'One More Station', path: '', what: 'build a network, run the trains',
                uses: 'the game’s numbers come from formulas written as math, read and evaluated by MathZetta' },
            { id: 'help', name: 'How to play', path: 'help.html', what: 'the rules' },
        ],
    },
    {
        // a separate project (../other/ballmonitor): sports forecasts; its Python charts are pyslots'
        // embeddable form (ballmonitor scripts/sync-charts.sh copies it in)
        id: 'ballmonitor', name: 'Ball Monitor', url: EXTERNAL_URLS.ballmonitor, external: true,
        tagline: 'Sports odds in plain numbers.',
        pages: [
            { id: 'charts', name: 'Baseball charts', path: '#/charts', what: 'charts of 150 years of baseball seasons, from formulas you write; Python runs in your browser',
                uses: 'each formula fills a slot of a Python (matplotlib) program as a checked Python function (mathzetta/python), drawn as math while you type' },
        ],
    },
];

/** A site by id, or undefined. */
export const site = (id) => SITES.find((s) => s.id === id);

/** The pages a site's menus list: not its home, not the ones `under` another. */
export const menuPages = (s) => s.pages.filter((p) => p.path !== '' && !p.under);

/**
 * The sites whose host (Cloudflare) serves help.html at /help and sends /help.html there: a full address on them is
 * written short. A relative link keeps the file's name, so it works on any local server; the build shortens those
 * (tools/addresses.mjs).
 */
export const SHORT_SITES = new Set(['math', 'inlinemath', 'code', 'qblur'].map((id) => SITE_URLS[id]));
/** A page's address from `base` (a site's url, or a relative base): 'help.html' → 'https://tabdn.com/help', './help.html'. */
export const address = (base, path) => base + (SHORT_SITES.has(base) ? path.replace(/\.html$/, '') : path);

/** A page's link from `base` (the site's url, or a relative base): its address, or the path itself when it is a full one. */
export const pageHref = (base, p) => (/^https?:\/\//.test(p.path) ? p.path : address(base, p.path));

/** A page's full URL: the site's url + the page's path. */
export function pageUrl(siteId, pageId = 'home') {
    const s = site(siteId);
    if (!s) throw new Error(`no site ${siteId}`);
    const p = s.pages.find((x) => x.id === pageId);
    if (!p) throw new Error(`no page ${pageId} on ${siteId}`);
    return pageHref(s.url, p);
}

/** The pages that show what MathZetta is used for, with their site: MathZetta's home lists them (not an unlisted site's). */
export const showcase = () => SITES.filter((s) => !s.unlisted).flatMap((s) => s.pages.filter((p) => p.uses).map((p) => ({ ...p, site: s, url: pageHref(s.url, p) })));
