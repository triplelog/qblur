/**
 * Undo and redo for the editor. No DOM: test/history.test.js. app.js takes the page's state and puts one back; this keeps
 * the states between, and says when a change is over.
 *
 *   const past = createHistory(take(), { same, weigh, budget });
 *   const recorder = createRecorder({ commit: () => past.record(take()), busy: () => aButtonIsDown });
 *   recorder.changed();               // something changed, maybe not for the last time (a slider being dragged)
 *   recorder.finished();              // the button was let go, a click happened: what has changed is one step
 *   recorder.flush(); show(past.undo());
 *
 * A state is plain data plus references: numbers, text, lists and objects are copied by keep(), which gives back the
 * last state's own part where nothing changed, so a hundred states of a long drawing hold its strokes once; masks (typed
 * arrays), pictures and clips are never copied, only pointed at.
 */

const isPlain = (v) => v !== null && typeof v === 'object' && [Object.prototype, null].includes(Object.getPrototypeOf(v));
const alike = (a, b) => a === b || (a !== a && b !== b);           // (NaN is NaN)

/** A copy of `value` that later changes to it can't reach; whatever equals its place in `before` is `before`'s own. */
export function keep(value, before) {
    if (Array.isArray(value)) {
        const was = Array.isArray(before) ? before : null;
        const copy = value.map((v, i) => keep(v, was?.[i]));
        return was && was.length === copy.length && copy.every((v, i) => alike(v, was[i])) ? was : copy;
    }
    if (!isPlain(value)) return value;
    const was = isPlain(before) ? before : null;
    const keys = Object.keys(value), had = was ? Object.keys(was) : [];
    const copy = Object.fromEntries(keys.map((k) => [k, keep(value[k], was && Object.hasOwn(was, k) ? was[k] : undefined)]));
    // (their order counts: a filter's knobs are shown in the order of its params)
    return was && had.length === keys.length && keys.every((k, i) => k === had[i] && alike(copy[k], was[k])) ? was : copy;
}

/**
 * The states, the one on screen among them.
 *
 *   limit    how many steps back it goes
 *   same     (a, b) → would undoing from b to a change nothing worth a step?
 *   weigh    (state) → [[object, bytes], …]: the big things it points at
 *   budget   bytes of those that only the history holds; past it the oldest states go
 */
export function createHistory(first, { limit = 100, same = Object.is, weigh = () => [], budget = Infinity } = {}) {
    let states = [first];
    let at = 0;
    /** What the states before this one keep alive that this one doesn't, each thing counted once. */
    function weight() {
        const here = new Set(weigh(states[at]).map(([thing]) => thing));
        const held = new Map(states.slice(0, at).flatMap(weigh).filter(([thing]) => !here.has(thing)));
        return [...held.values()].reduce((sum, bytes) => sum + bytes, 0);
    }
    return {
        get present() { return states[at]; },
        /** The states undo() and redo() would go to; null when there is none. */
        get previous() { return states[at - 1] ?? null; },
        get next() { return states[at + 1] ?? null; },
        get steps() { return at; },
        /** The page changed: a step, unless it is as it was. What had been undone can't be redone after it. */
        record(state) {
            if (same(states[at], state)) { states[at] = state; return false; }
            states = [...states.slice(0, at + 1), state];
            at += 1;
            while (at > 0 && (at > limit || weight() > budget)) { states.shift(); at -= 1; }
            return true;
        },
        /** Every state, changed: not a step (the page's first photo arriving under what was done meanwhile). */
        replaceAll(change) { states = states.map(change); },
        undo() { return at > 0 ? states[--at] : null; },
        redo() { return at < states.length - 1 ? states[++at] : null; },
        some: (test) => states.some(test),
    };
}

/**
 * When is a change a step? When whoever makes it is done: the slider let go, the text box left, the click over; for the
 * rest (arrow keys on a slider, a photo that arrives) when nothing more has changed for `wait` ms.
 *
 *   commit   records the state now
 *   busy     () → is a change being made at this moment (a button down, a text box typed in)?
 */
export function createRecorder({ commit, busy = () => false, wait = 500, timers = globalThis }) {
    let pending = false;
    let soon = false;                                                // finished(): whatever this event's handlers change is over with it
    let timer = null;
    const set = (ms) => { timers.clearTimeout(timer); timer = timers.setTimeout(due, ms); };
    function flush() {
        timers.clearTimeout(timer);
        soon = false;
        if (!pending) return false;
        pending = false;
        commit();
        return true;
    }
    function due() { if (pending && !soon && busy()) set(wait); else flush(); }
    return {
        changed() { pending = true; if (!soon) set(wait); },
        finished() { soon = true; set(0); },
        /** Now, whatever is going on; was there anything? */
        flush,
        /** The page was put back to a state of the history: nothing of that is a change. */
        forget() { pending = false; soon = false; timers.clearTimeout(timer); },
        get pending() { return pending; },
    };
}

/** Does the browser keep an undo of its own here (typing)? Cmd/Ctrl+Z is its, then. */
export function takesText(el) {
    if (!el) return false;
    if (el.isContentEditable) return true;
    if (el.readOnly) return false;
    return el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && !/^(button|checkbox|color|file|image|radio|range|reset|submit)$/.test(el.type));
}

/**
 * What changed from one state of the editor (app.js's take()) to the next: `what`, for the buttons ("Undo: add Blur"),
 * and `tab`, where on the page it shows (null: on the picture). `named(filter)` is what the page calls a step.
 */
export function whatChanged(a, b, named = (filter) => filter.name ?? 'a step') {
    const picture = a.media !== b.media;
    if (a.steps !== b.steps) {
        const what = stepsChanged(a, b, named);
        return { what: picture ? `the picture and ${what}` : what, tab: 'filter' };
    }
    if (picture) return { what: 'the picture', tab: null };
    if (a.filter !== b.filter) return { what: 'the name', tab: 'filter' };
    if (a.pictures !== b.pictures) return { what: 'another picture', tab: 'filter' };
    if (a.track !== b.track) return { what: 'following the selection', tab: 'tools' };
    if (a.selection !== b.selection) return { what: 'the selection', tab: 'tools' };
    return { what: a.out.crop !== b.out.crop ? 'the crop' : 'a download option', tab: 'export' };
}

function stepsChanged(a, b, named) {
    const name = (state, id) => named(state.steps[state.ids.indexOf(id)].filter);
    const added = b.ids.filter((id) => !a.ids.includes(id)), gone = a.ids.filter((id) => !b.ids.includes(id));
    if (added.length && gone.length) return 'the filter';
    if (added.length) return added.length > 1 ? 'the filter' : `add ${name(b, added[0])}`;
    if (gone.length) return gone.length > 1 ? 'clear the filter' : `remove ${name(a, gone[0])}`;
    if (b.ids.some((id, i) => id !== a.ids[i])) return 'the order of the steps';
    const changed = b.steps.findIndex((step, i) => step !== a.steps[i]);
    const from = a.steps[changed], to = b.steps[changed], step = named(to.filter);
    if (Boolean(from.skip) !== Boolean(to.skip)) return `turn ${step} ${to.skip ? 'off' : 'on'}`;
    if (from.filter !== to.filter) return `edit ${step}`;
    if (from.opacity !== to.opacity) return `${step}: opacity`;
    const differs = (was, now) => Object.keys({ ...was, ...now }).find((k) => was?.[k] !== now?.[k]);
    const knob = differs(from.with, to.with);
    // text, a shape, a brush or another picture: which of its settings
    const setting = isPlain(from.with[knob] ?? to.with[knob]) ? differs(from.with[knob], to.with[knob]) : knob;
    return `${step}: ${setting}`;
}
