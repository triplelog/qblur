# CLAUDE.md — qblur

Image filters written as math: the filter document format (params,
pictures, chains), its compiler to WebGL passes, and the runner. Depends on
`mathzetta/glsl` (which stays in MathZetta: `toGLSL`, `filterShader`).

```bash
npm install      # links ../mathzetta/packages/mathzetta (the public library workspace)
npm test         # format, compiler, sharing — no browser
npm run serve    # http://localhost:8016/demo/ (the home page; the editor is demo/editor.html)
npm run check    # every library filter through real WebGL in headless Chrome (SwiftShader); exits 1 on a failure
npm run check:cpu       # …plus the CPU runner on the same pictures, compared pixel by pixel (≤0.5% of channels off by >4/255)
npm run check:nowebgl   # Chrome without WebGL: the editor must fall back to the CPU
npm run build           # site/ — demo/app.js bundled (via the page's import map) with MathZetta; deployable as is
npm run check:site      # build, then the checks against site/
npm run check:docs      # every example in docs/library.md run (pages in Chrome against dist/, `js node` blocks in Node); build first
npm run check:apps      # the small apps (profile picture, make it move, fancy text) each doing its job; --site for site/
```

## Where things are

- `src/format.js` — normalize / validate / compile a filter; JSON and share links.
- `src/runtime.js` — WebGL runner (textures, passes, live params).
- `demo/index.html` + `demo/home.js` — the home page, light on purpose: one example (the 50 KB `photos/home.jpg`, a line of math,
  a few filters to try — `PRESETS`, compiled by test/examples.test.js —, "Show the original", "Expand", "Use your own photo or video"
  (or a file dropped on the picture: a photo up to 1600 px, which Download saves; a video's frames at 960 px), then links: "Open this
  filter in the editor" (the math as a link), the small apps, the library. No Inline Math, no object model, no library list.
  A filter's old link (`qblur.com/#…`) is sent on to `editor.html#…` by the script in its <head>: keep it. `window.qblurHome` is for the checks.
- `demo/editor.html` + `demo/app.js` — the editor; `window.MathZetta` and `window.mzDemo` are set there for `tools/check.mjs`.
  **Two pages, one editor** (decided 2026-11-20): editor.html (`data-mode="use"`) puts filters on a picture — choose one (saved or
  library: Use / Add), tune its knobs (a step shows knobs and notes, not its math or Edit), select & draw, download; the picture
  gets the room. `demo/filters.html` (`data-mode="write"`) writes them — each step opens editing, name/author/Save, JSON and import,
  "Add a new filter", the cheat sheet, the saved filters (Open/Add/Copy link/Delete), the library — with the controls the wide
  column, the preview beside them, and no tabs. It is **made from editor.html** by `node tools/filters-page.mjs` (the build runs it;
  test/pages.test.js fails when it is stale): never edit filters.html. The page's CSS hides `.write-only` / `.use-only`; app.js
  reads `WRITE`. "Edit this filter" (`.to-filters`) and "Use it in the editor" (`#to-editor`) carry the filter as a link, and the
  sample picture through sessionStorage (`qblur-handoff`, which also skips the "came from a link" note). Both mount the shell
  with `wide: true`: no sidebar column, the nav a bar across the top.
  A dashboard (decided 2026-11-20): the **stage** (`#stage`: the original and the result) beside the controls, which are three tabs
  (Filter / Select & draw / Download). `demo/workspace.js` runs it: what is shown (Result / Both / Original, `body.view-*`), the
  pictures' size on screen (`--frame-w` on `#frames`, as large as the stage and the window allow; the stage is sticky from 1180px),
  **Expand** (`body.stage-expanded`: the stage over the whole window, the rest inert, Esc closes), the tabs (the Download tab holds
  `#export` open, so a drag on the result crops only there; the tools' tab brings the original back), and `#preview-size` — the
  preview's own pixels: 480 × 360 "fast" (phones, the CPU), 960 × 720 "sharp" (the default with WebGL), 1440 × 1080; changing it
  fits the picture again and keeps the selection (`fitSelection`), but starts tracking over. `?preview=480` fixes it: tools/check.mjs passes it, so the checks' pixels don't move.
  **Undo / redo** (`#undo`, `#redo`, Cmd/Ctrl+Z) on both pages: `demo/history.js` (no DOM; test/history.test.js) keeps the states.
  In app.js `take()` is what a state is, `show()` puts one back, and everything that edits the filter, the photo, the selection,
  the tracking, the crop or a download option must call `changed()`. One gesture is one step (`createRecorder`). What the page does
  by itself (its first photo, a selection fitted to another size) is no step: `settle()`. Never write into a mask or a picture in
  place: the states point at them. A new picture goes on screen through `showMedia()`, a step is known by `idOf(step)`, not by its
  object, and the browser's own `history` is something else: ours is `past`.
  The Filter tab is one card: the steps (each folds away: name,
  math, its page of knobs and notes, opacity, "Save this step" / "Copy its link"), a rule, "Add a new filter" (math, the saved
  filters, the library — folded, a fold per group, a line per filter; the built-in filters have no author), a rule, the examples.
  A brush's strokes are drawn as lines over the original (`#strokes-overlay`, `drawStrokeOverlay()`) until "hide strokes". A step's knobs are Inline Math variables: each is a line (`cutoff := [[0..1 step
  0.01 = 0.5]]`, `[[3]]` a box, `[[2 | 4 | 8]]` a menu, `#ff8800` a color) drawn live by `@mathzetta/inlinemath/markdown`
  (`renderMarkdownInto`, one `createVariables()` store per step, so its notes' `{{k}}` follow the knobs); names Inline Math reads
  as products (`cx`, `dx`) get a plain slider. The lines, the page's order and saving a step on its own are `demo/knobs.js`
  (no DOM, test/knobs.test.js); in the format they are a param's `options` / `input: "box"` and a filter's `notes`.
  A step shows its math (a textarea that grows; Enter applies), its knobs and its notes; its **Edit** toggle (`editing`, on for a
  step written in "Add a new filter") shows the editing parts: name and author, each knob's line, the add buttons, a note's tools.
  On phones the page opens on the result alone (the Result view) until Both is asked for or a panel that draws on the original opens.
  Saved filters: localStorage "qblur" (a list of filters). A link (#…) opens as a fork, with a note saying whose it was. `still` (no video/GIF, and no pass uses `t`, `random` or brush strokes — `compileCpuPass(p).uses`)
  hides `.when-moving` (time, record, GIF) and stops the redraw loop. Panels are `<details class="panel" data-remember>` (open state kept).
  Keep every element id: app.js, export.js and tools/check.mjs find things by id.
  `demo/help.js` is the cheat sheet and `explain()` (errors → hints); test/help.test.js checks its sections against the guide's headings.
  `demo/photos/index.json` lists the default photos. `demo/gif.js` decodes GIFs (tested against gifenc, which encodes "Save as GIF").
- Dev dependencies: rollup (the build), gifenc (bundled into site/app.js), @mathzetta/inlinemath (the knobs and notes; from jsDelivr on the site, its CSS too), onnxruntime-web and @mediapipe/tasks-vision (NOT bundled: the dev import map points at node_modules, the build copies its WASM files into site/ort/), onnxruntime-node (test/ai.test.js). The package itself has none. The object models (demo/models/: RF-DETR Small and Nano, MobileSAM, MagicTouch 1 and 2; all Apache-2.0, see NOTICE): only MobileSAM is in git — the others are git-ignored for their size, and demo/models/README.md says how to get them — the site ships only `SHIPPED_MODELS` (demo/ai.js: MobileSAM — the editor's "find objects" and the profile picture's person, guessed from two clicks where a portrait's subject is, then the user's clicks; every site file must stay under Cloudflare Pages' 25 MiB, which RF-DETR Small's 39 MB isn't); `npm run build` copies just its file, LICENSE and its NOTICE paragraph to site/models/, and onnxruntime-web to site/ort/. The others (and MediaPipe, which only MagicTouch used) are for comparing in demo/: the model menu shows them there, and only there. `tools/export-model.py` remakes the ONNX ones; `tools/compare-ai.mjs` compares them; `npm run check:ai` / `npm run test:ai` run them.
- **Color splash (`demo/splash/`) is on hold** (2026-11-22): kept in demo/, but not built (`ON_HOLD` in tools/build.mjs removes site/splash/),
  linked, checked, in the registry (mathzetta-sites' sites.js has a comment where it was) or in check-sites.mjs. Bringing it back = undoing those.
- None of the small apps has a heading cell: each page's h1 is its picture card's band (`.stage > h1.band`), and none has a lead.
- The small apps: `demo/avatar/`, `demo/splash/`, `demo/move/`, `demo/text/` — one page each with a few choices, for people who want one thing done
  (a profile picture — the person outlined by MobileSAM from a guess, then marks: a toggle under the photo (Move / Mark me /
  Mark not me: a point per click, shown as dots — few points work best; the decoder costs ~20 ms for 1 point or 30 — / Keep as is:
  painted areas (`state.lock`, `state.kept`) keep the outline they had, whatever the model answers later); each style and background shows its knobs
  (a Strength % slider, colors, sizes: `knobs` on STYLES / BACKGROUNDS, the filter's params, so no recompile); Glow and "Sharp near
  you" use `away`; it opens on the Cap Anson card (`anson_profile.jpg`, from the Library of Congress, its outline made from
  `personPoints`, see demo/photos/README.md); or, background None and shape Cut-out, a transparent sticker with an outline drawn by the filter (`outline` picture);
  a color splash; a moving GIF (speed and how much can be per-pixel formulas: `withFormulas` swaps every `t` / `amount` in the motion's math); Ken Burns is a camera — `crop` round a center that follows a path the user draws on the picture (`demo/path.js`: smoothed, evenly spaced, eased; no DOM, test/path.test.js), at a zoom that is the user's formula of `p` (0 → 1 along the path and back, once over the length saved, so the GIF loops) and `t`; cx, cy, p are knobs set every frame); fancy text — the words drawn by the page as masks `fill`/`border`/`glow`, colored by one filter whose
  letter and border colors are user formulas spliced into it (only ever parsed as math), with `pattern` a picture). They share `demo/kit.js` (open a picture, the sample photos, `createView` = a filter
  on the GPU or CPU, download, GIF) and `demo/apps.css`; the avatar uses `ai.js` (MobileSAM, `base` = the folder above) for the person.
  The build bundles each into `site/<app>/`. They are pages of the qblur site in `mathzetta-sites/src/sites.js` and in
  `tools/deploy/check-sites.mjs`. `window.qblurApp` is for the checks; `SHOT_READY="Boolean(window.qblurApp)"` lets tools/shot.mjs open them.
- The look: the **Shioh style** (decided 2026-11-01, updated to the new base 2026-11-06) — three files in demo/:
  `shioh-style.css` (the style's base, copied **unchanged** from the shioh-style skill's assets: updating the look is replacing
  this file; theme = its defaults: the Shioh pastels, navy accent, black background), `site-theme.css` (loaded after it: qblur's
  own layer — maps the family's `--mz-*` variables onto the style, so the pages' own CSS follows, and makes each part of a page
  a cell; pictures, code and wide tables on white) and `shioh.js` (the phone menu, `ssToast()`, `ssConfirm()`; loaded `defer`
  last in <body>; plus the one-line `ss-js` script in <head>). The frame — the sidebar with qblur's pages, "Made with MathZetta",
  the other sites, Privacy · Terms; on phones a bar with a Menu button and a footer cell — is the family's `mountChrome`
  (mathzetta-sites, the registry's `look: 'shioh'`), called with `bare: true` (qblur's controls are its own) and, on the editor
  and the filters page, `wide: true` (the sidebar a bar across the top, the footer cell at every width). The build writes it into
  each page's HTML (mathzetta-sites' `prerenderSite`). Copy confirmations are toasts (`ssToast`), not text in the page. Fonts:
  Montserrat and Open Sans, served by the site (`mz/fonts/`). Muted text is too light on the raspberry cell (`.ss-p5`), which
  uses the full ink. What a script fills in later (tiles, the pictures, the credit) keeps its room in CSS: the end of `apps.css`,
  and the `.frames:not([style])` rules in editor.html.
- Head tags: `head()` in tools/build.mjs gives every built page its canonical address, og:/twitter: tags with its card
  (`demo/share/<page>.jpg`, 1200 × 630) and the icons (`demo/favicon.svg`, `favicon.ico`, `apple-touch-icon.png`), from the page's
  own <title> and description (the guide pages' descriptions are in build.mjs). It also adds schema.org JSON-LD (`schema`:
  `webApp()` for the editor and the apps, SoftwareSourceCode for library.html) and `LOAD_FAILED`, an inline script that shows a
  "Reload" notice when a <script> fails to load (a module whose jsDelivr import fails fires "error" at its element). mathzetta-sites'
  `preloadSite` follows each page's imports at build time and writes them as `<link rel="modulepreload">` after the import map. The site's
  bundles are minified like dist/. Titles put the topic first ("Privacy · qblur"); the sitemap's `<lastmod>` is each page's last
  git change. On phones the editor's result floats in a corner (`#output.pip`, app.js) once scrolled past, so the knobs show their effect. `node tools/share-cards.mjs` remakes the cards
  (each page's result, captured, with the logo). The icons and `demo/logo.png` (the home page's and the share cards' logo) are the portfolio's
  `branding/final/qblur`, copied unchanged — updating the branding is replacing them. `site/_headers` keeps models/, ort/, photos/ and share/ cached (Cloudflare Pages).
- The guide on the site is docs/filters.md without its `<!-- dev -->…<!-- /dev -->` parts (`forSite` in tools/markdown.mjs):
  repo paths, npm scripts and the API stay on GitHub. Keep new developer-only paragraphs inside such markers.
- The profile-picture page has no heading cell (its h1 is the picture card's band) and so no lead; its only example is Cap Anson
  (`"profile": true` in demo/photos/index.json). Its Style card has two tabs, You and Background; the background is drawn by a second
  view (`backView`: the foreground's style, or with "Same style as you" off one of its own, then the background's step) and laid under
  the person by `COMPOSITE` (picture `back`, through the outline). The shape is in the picture card; fixing the outline (the tools,
  "show marks", off by default) is a folded <details>, and folding it goes back to Move.
- The profile-picture page's opening sample has its outline worked out ahead (`"person"` in demo/photos/index.json,
  `node tools/person-outline.mjs anson_profile.jpg` remakes it), so the model downloads only for the user's own photo or marks.
- License: MIT, Copyright (c) 2025-2026 Robert Wilcox (LICENSE, every bundle's banner, README's License section). The build
  writes `site/THIRD-PARTY-NOTICES.txt` and `site/ort/LICENSE` for what the site serves that isn't qblur's (gifenc, ONNX Runtime
  Web, the model, the photos): keep it in step when adding someone else's code or files.
- Site essentials: `docs/privacy.md` and `docs/terms.md`, rendered by the build as privacy.html and terms.html like the guide;
  their `{{KEY}}`s are filled from `docs/site-details.json` (the owner's name, email, dates…; empty = still `{{KEY}}`, and the
  "Draft" note goes when none is left);
  `demo/404.html` (the shioh-style skill's self-contained 404 with the limerick prompt, filled for qblur: its SITE block lists home, a few pages and the MathZetta link; theme block = the base's colors; absolute addresses: the host serves it at any depth); robots.txt and sitemap.xml generated from the registry.
- The owner's words are on Claude UI's **Content** page (project qblur): docs/site-details.json (pattern fields, one per key),
  the site's intro and "On your own site" blurb (both on the home page now) and the home page's lead (between `<!-- claude-ui:begin/end … -->` lines in
  demo/index.html — keep the markers; the apps' leads went with their heading cells), each page's meta description, and privacy.md / terms.md whole.
- `src/library.js` — `LIBRARY`, the built-in filters (tested by test/library.test.js). The editor opens on "Color circle" (still, so no redraw loop).
- The package's three entries, each with its .d.ts (test/types.test.js checks every export is declared): `@mathzetta/qblur` (src/index.js),
  `@mathzetta/qblur/apply` (src/apply.js: `applyFilter` from src/apply-filter.js — pictures over `maxSize`, 4096 GPU / 2048 CPU, scaled down
  first — and saving: save.js, png.js) and `@mathzetta/qblur/element` (src/element.js, `<qblur-image>`). dist/: qblur.js (the main entry),
  qblur-apply.js, qblur-element.js; the classic scripts carry all of it on window.QBlur.
- `src/graphics.js` — text/rect/ellipse graphics: validated in the format (`graphics`), drawn by the page (or `renderGraphics`) into frame-sized pictures. Each pass's graphic is bound under its own key (`pass.bind`: `title` → `title~2`), unlike pictures, which are shared by name.
- `src/distance.js` — `away`, each pixel's distance from the selection in pixels (a value of the language, like `selected`; the GLSL
  is mathzetta's filterShader, the CPU's src/cpu.js): the runners make its picture from each `selection` they're given, only for
  a filter that uses it (`deriveAway`, wrapping setImage; an exact distance transform at ≤512 px, ~12 ms). Encoded white = 0.
- **The user's filters in the small apps** (`demo/kit.js`: `yourFilters()` — saved on the filters page, localStorage "qblur", plus
  one in the page's `#…` link —, `knobsOf`, `showKnobs`, `yourFilterPicker`, `view.knobsAt(path, values)` so their knob names
  can't touch the page's own): the profile picture shows them as style tiles (dashed); Make it move and Fancy text (and the held Color splash)
  as a "Your filter" step after their own (Fancy text puts its transparency back after it, and its letters are the selection).
  The filters page's "or in …" links (`.to-app`, app.js updateShare) carry the current filter to each.
- `src/strokes.js` — brush strokes: a `strokes` graphic re-rasterized per frame by its own dab rasterizer (channels are data: alpha coverage, red age, green passes/4, blue progress), uploaded as ImageData (a canvas would premultiply the channels away). The page calls `updateStrokes()` in draw(), export and GIF frames.
- `demo/tracker.js` — tracking (no DOM, test/tracker.test.js). The page feeds it frames from a second copy of the video (seeked; videos from the list are loaded as blobs so seeking works on any server) or the GIF's frames. tools/send-file.mjs gives the local servers byte ranges.
- `demo/examples.js` — the guided examples (data); test/examples.test.js compiles them, tools/check.mjs runs them in the page.
- `tools/shot.mjs` — `node tools/shot.mjs "/site/editor.html" "<js>" out.png` for a look at the page (`SHOT_SIZE=390x800` for a phone, `SHOT_READY` for a page without `mzDemo`).
- `docs/filters.md` — the guide to what an expression can use (`px py rgb gray`, neighborhoods, geometry, several pictures).
- `docs/library.md` — the library on other people's pages: the CDN (jsDelivr: `cdn.jsdelivr.net/npm/@mathzetta/qblur@0.1/…`, also in README.md;
  `node tools/check-docs.mjs --cdn` runs the examples from there), builds, GPU/CPU/Node, knobs, video, pictures, text, sharing,
  every export. Blocks fenced ```` ```html runnable ```` / ```` ```js node ```` are run by `npm run check:docs`: keep them working.
  The build renders it as site/library.html (the editor's "On your own site" links it). `dist/cpu-worker.js` ships beside the bundles
  for drawAsync; from another origin cpu-runner.js starts it through a blob: module, and falls back to draw() if workers can't start.

- `src/cpu.js` + `src/cpu-helpers.js` + `src/cpu-runner.js` + `src/cpu-worker.js` — the CPU runner: each pass compiled to typed straight-line JS (one local per vector component), neighborhood planes computed once per pass by bands of rows; `src/auto.js` chooses: the GPU whenever WebGL is available (shaders compile once per filter), the CPU without it or when asked.

## Rules

- The CPU and GPU must give the same pixels: a change to the filter language (mathzetta's render/glsl.js) needs the matching change in src/cpu.js / cpu-helpers.js, then `npm run check:cpu`.
- Generated CPU code passes `checkGeneratedJs` (variables /^\$\w+$/, indexable /^\$[A-Z]/, no strings) before `new Function` — keep every generated name `$`-prefixed and never splice user text into it.

- Changing what an expression can do (new helper, new value) usually means a change in `mathzetta/src/render/glsl.js` first; keep the two in step and run `npm run check`.
- The filter format is frozen at `mathzetta-filter/1` (docs/filters.md, "Format stability"): add, never change or remove; a breaking change is a new format with a converter in `readFilter`.
- After changing demo/ or src/, `npm run build` so site/ matches (it is committed).
