# Changelog

## 0.3.1

In the library: settings in the filter format, and names on the GPU. The rest is the site's.

- **Security, the site's editor and filters page:** a link or a saved filter could run script in the page: a knob's
  value (`with`) was written into the page's markup. Everything a filter says (names, authors, descriptions, labels,
  values, math) now goes on the page as text and properties. Links made before open as they did.
- A link or a saved filter with a setting of the wrong kind (a number for a color, text for a number) opens with that
  knob at its default (`demo/settings.js`); the filters page stopped working on one. A link that can't be read always
  leaves a working page, and one unreadable saved filter no longer hides the others.
- Names GLSL reserves (`half`, `input`, `output`, `flat`, `k__1` …) work on the GPU: the shader calls them something else
  (`pass.glslNames`), where the filter used to run on the CPU without a word. Every other filter's shader is unchanged,
  to the letter.
- A chain with two filters whose knobs share a name, one a number and one a color, compiles: a setting for that name is
  the first one's, and the other keeps its default.
- The editor: a download is always what is on screen (after a knob was dragged, an opacity changed or time moved it could
  be the picture before); half-transparent pixels keep their color in downloads and GIFs; a photo still loading when
  another is chosen no longer replaces it; very long, thin pictures (4 × 6000) are drawn instead of vanishing.
- **Undo and redo** in the editor and on the filters page: two buttons over the picture, Cmd/Ctrl+Z, Shift+Cmd/Ctrl+Z and
  Ctrl+Y. They cover the filter (steps, knobs, opacity, math, notes, words, strokes, its name), the pictures it uses, the
  photo, the selection (picked points, fills, the brush, the AI's proposals), the tracking, the crop and the download options.
  A drag or a stroke is one step, and so is what is typed in a box (where Cmd/Ctrl+Z stays the browser's). The link in the
  address follows, without new entries in the browser's history. 100 steps, fewer when they hold more than 128 MB of photos,
  GIFs and masks that are no longer on screen (`demo/history.js`).
- The editor: another preview size keeps the selection (it was cleared); a brush's "undo stroke" is now "remove last stroke";
  Backspace while tracing over a playing clip no longer fails; the same file can be opened twice in a row.
- The home page and the small apps draw on the CPU while the browser has taken the graphics context away, and go back to
  the GPU when it is given back (they stayed black); Fancy text works without WebGL; a filter of yours that doesn't
  compile is said so in the profile picture instead of stopping the page.
- `npm run test:browser` checks all of this in Chrome, undo with real mouse and key events.

## 0.3.0

- **`away`** in filters: how far each pixel is from the selection, in pixels (0 inside it, and everywhere when nothing
  is selected). The runners make it from the `selection` picture themselves, only for a filter that uses it: the exact
  Euclidean distance transform (Felzenszwalb & Huttenlocher), measured at most `AWAY_SIZE` (512) on the long side.
  New exports for making it elsewhere: `awayPicture`, `encodeAway`, `distanceTo`, `awayFromChannels`, `usesAway`,
  `AWAY_SIZE`. Needs mathzetta 1.5.0 (`away` in `filterShader`): the peer range is now `^1.5.0`.
- Two built-in filters use it: "Glow round the selection" and "Blur away from the selection".
- The site: Color splash is on hold (its code stays in `demo/splash/`, unlisted); the profile picture, Make it move
  and Fancy text apps were reworked, with a shared `kit.js`; a new sample portrait.

## 0.2.0

- American spelling everywhere people read it (color, gray, center, neighborhood, math, license…): the docs, the
  site's pages, messages and errors, and the built-in filters' names and groups (`Color & tone`, "Color circle",
  "Color reveal brush", "Color spotlight"). **Breaking:** the British names are gone, not aliased: `encodePng`
  and `encodeGif` take `colors` only (`colours` is ignored) and `encodePng`'s result has `colors` only; the types
  `Colour` / `ColourSpace` are `Color` / `ColorSpace`; a built-in filter asked for by name (`applyFilter`,
  `<qblur-image filter>`) needs its new name ("Color circle"). The filter format is unchanged (its keys were
  already `color`).
- The CPU runner reads what the next MathZetta's shaders read: `arcsec`, `arccsc` and `arccot` (as `acos(1/x)`,
  `asin(1/x)` and `π/2 − atan x`), degrees (`30°`, which the GPU already took and the CPU called an unknown name),
  and evaluation bars (`\left[F\right]_a^b`, F at b minus F at a).
- …and `⇒` / `⇔` (`\Rightarrow`, `\iff`), and membership in set-builder notation (`r \in \{x \mid x > 0.4\}`).
- The CPU runner takes the empty set: `r ∈ ∅` is false and `r ∉ ∅` true, as on the GPU (it built `()` and threw a
  SyntaxError).
- The site: Copy link / Copy JSON are off while there are no steps (they threw); where the clipboard is refused, the
  text shows in a box to copy by hand on both pages; play / pause also pauses a GIF, and its label (and the tracking
  panel's) follows; a video or picture that can't be read says so, and the old one's object URL is let go; the file
  choosers are reachable by keyboard; the home page's handlers wait for its photo, and only a filter's link
  (`#…`, not `#main`) is sent on to the editor; storage blocked by the browser no longer stops the editor.
- The site (not the package): the editor has its own page, `editor.html`, laid out as a dashboard — the pictures on a
  stage that takes the room the window has (Result / Both / Original, **Expand** over the whole window, a sharper
  preview: up to 960 × 720, or 1440 × 1080 when asked), beside the controls as tabs. The home page is now one small
  example that opens in the editor; a filter's old link (`qblur.com/#…`) is sent on to the editor.
- The site: writing filters has its own page, `filters.html` (the steps' math, knobs and notes, a smaller preview,
  saving, importing, the library and the cheat sheet), and the editor is for using them: choose one (saved or from
  the library), tune its knobs, select and draw, download — "Edit this filter" and "Use it in the editor" carry the
  filter (and the sample picture) between the two. Both pages are the same editor (`demo/app.js`, `data-mode`);
  `filters.html` is made from `editor.html` by `tools/filters-page.mjs`. They have no sidebar column (the site's nav is
  a bar across the top), so the pictures get the width. **Expand** fills the window again (the pictures were held to
  the 200 px minimum: an expanded stage's height was counted as its bars). The home page's example takes your own photo
  or video (or a file dropped on it), and Download saves a photo's result. New branding: the logo in the sidebar and
  on the link-preview cards, new icons; the profile-picture sample is a photo now, not a painting.

## 0.1.2

Fixes from a review before this release. Needs MathZetta 1.2 (the peer range is `^1.2.0`).

- **The CPU gives the shader's pixels again.** `round` takes a half away from zero (`round(-2.5)` is −3, as
  MathZetta 1.2's shaders round), and `50%` is 0.5 on the CPU too (it was "unknown name").
- **Names every object has are ordinary names.** A knob, picture or graphic called `constructor`, `toString` or
  `valueOf` works (a knob so named had the value NaN, and a picture was refused); an unknown name or function
  so called is refused as unknown, not by a later error.
- **Text is not maths.** A quoted string in a filter is refused on the GPU as it was on the CPU (it was
  written into the shader, which then failed to compile).
- **A filter built to stall the page is stopped.** At most 256 passes and 64 graphics; brush strokes stop
  painting after a few hundred frames' worth of work in one call (a point far outside the frame, or the
  largest brush crossing it thousands of times, froze the page for minutes); a very long `options` list no
  longer overflows the stack.
- **`drawAsync`:** calls made before the workers are up share one pool (two pools were started, one was never
  closed, and a call could fail); `dispose()` during a draw ends that draw with an error instead of leaving
  it waiting for ever; a picture is copied to shared memory once, not on every draw.
- **WebGL:** shaders are freed once their program is linked, and when a pass does not compile the passes
  compiled before it are freed too (each filter left two shader objects per pass behind).
- A font's CSS is fetched without cookies or a referrer. `encodePng` refuses a size that isn't whole pixels
  or data too short for it.
- More npm keywords (image-processing, canvas, gif, web-component …).

## 0.1.1

No change to the code. The licence names its holder (`Copyright (c) 2025-2026 Robert Wilcox`; 0.1.0's said
"MathZetta Contributors"), and every bundle's banner says whose it is and its licence, MathZetta's too.
The README has a Licence section, and it and docs/library.md no longer say the package isn't on npm yet.
## 0.1.0 — first release

The filter format, its compiler and two runners that give the same pixels.

- **The format, `mathzetta-filter/1`** (frozen: later versions add, never change or remove): a filter is
  maths over a pixel, or a JSON document with a name, an author, knobs (`params`: numbers, colours, menus,
  boxes), notes, other pictures (`images`, each placed), text and shapes and brush strokes (`graphics`), a
  colour space, or `steps` — a chain of other filters with their own settings and opacity, which nests and
  keeps its authors' names. `normalizeFilter`, `validateFilter`, `compileFilter`; sharing as JSON or a link
  (`filterToJSON`, `filterToLink`, `readFilter`). A filter is only maths: running someone else's is safe (a text's font, if it names one, is fetched).
- **`applyFilter(picture, filter, { params, t, images, engine, canvas, maxSize })`** (`@mathzetta/qblur/apply`, `dist/qblur-apply.js`): the one call — a filter in any
  form (maths, a document, JSON, a link, a compiled filter, or a built-in filter's name) on an `<img>`,
  `<video>`, canvas, ImageData or `{ data, width, height }`; a 2D canvas back in a page, the picture in Node. Pictures over 4096 px on the long side (2048 on the CPU)
  are scaled down first; `maxSize` sets the limit.
- **`<qblur-image>`** (`@mathzetta/qblur/element`, `dist/qblur-element.js`): a picture with a filter on it as an HTML
  element; attributes `src`, `filter`, `params`, `t`, `animate`, `engine`, `alt`, `crossorigin`.
- **Runners**: WebGL 1 and 2 (`createFilterRunner`; 8-bit, half or float textures between passes) and plain
  JavaScript (`createCpuRunner`; browsers and Node, `drawAsync` over workers for big pictures, generated
  code checked before it runs); `createRunner` picks the GPU when it can.
- **Saving**: `toBlob` (PNG written by the package — indexed when there are few colours — so it works in
  Node; JPEG and WebP in a browser), `encodeGif` (with gifenc passed in), `encodePng` — in `@mathzetta/qblur/apply`.
- **79 built-in filters** in `LIBRARY`, in seven `GROUPS`.
- **Text, shapes and brush strokes** drawn into frame-sized pictures (`renderGraphics`, `rasterizeStrokes`),
  with web fonts and separate shadow layers.
- **Builds** on jsDelivr/unpkg: an ES module and a classic script, each with MathZetta inside or without
  it, a GPU-only core, the element, and the CPU worker. TypeScript declarations for the package and the
  element. MIT; no dependencies (MathZetta 1.x is a peer).
