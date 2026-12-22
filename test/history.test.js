import { suite, test, eq } from './harness.js';
import { keep, createHistory, createRecorder, takesText, whatChanged } from '../demo/history.js';
import { fitSelection } from '../demo/livewire.js';

const same = (a, b, label = '') => eq(a === b, true, label);

suite('undo: what a state holds (demo/history.js)', () => {
    test('a copy that later changes to the original can\'t reach', () => {
        const live = { steps: [{ with: { k: 1, tint: [1, 0, 0] } }], name: 'A' };
        const kept = keep(live);
        eq(kept, live);
        live.steps[0].with.k = 2;
        live.steps[0].with.tint[1] = 1;
        live.steps.push({});
        eq(kept, { steps: [{ with: { k: 1, tint: [1, 0, 0] } }], name: 'A' });
    });
    test('nothing changed: the state before, itself', () => {
        const before = keep({ a: [1, { b: 'x' }], c: null, d: NaN, e: undefined });
        same(keep({ a: [1, { b: 'x' }], c: null, d: NaN, e: undefined }, before), before);
    });
    test('something changed: only the way to it is new', () => {
        const strokes = Array.from({ length: 50 }, (_, i) => ({ points: [[i, 0, 0, 1], [i, 1, 9, 1]] }));
        const before = keep({ brush: { strokes, size: 1 }, other: { k: 1 } });
        const after = keep({ brush: { strokes: [...strokes, { points: [[0, 0, 0, 1]] }], size: 1 }, other: { k: 1 } }, before);
        same(after.other, before.other, 'the other part');
        eq(after.brush.strokes.length, 51);
        strokes.forEach((_, i) => same(after.brush.strokes[i], before.brush.strokes[i], `stroke ${i}`));
    });
    test('masks and pictures are never copied', () => {
        const mask = new Uint8Array(9), picture = new (class Picture {})();
        const kept = keep({ mask, picture, list: [mask] });
        same(kept.mask, mask);
        same(kept.picture, picture);
        same(kept.list[0], mask);
    });
    test('the order of the keys is a change: knobs are shown in it', () => {
        const before = keep({ a: 1, b: 2 });
        const after = keep({ b: 2, a: 1 }, before);
        eq(after === before, false);
        eq(Object.keys(after), ['b', 'a']);
        eq(keep({ a: 1 }, before), { a: 1 });
        eq(keep([1], [1, 2]), [1]);
        eq(keep([], {}), []);
    });
});

suite('undo: the history (demo/history.js)', () => {
    test('back, forth, and a new change after going back', () => {
        const h = createHistory('a');
        eq([h.present, h.previous, h.next, h.undo(), h.redo()], ['a', null, null, null, null]);
        for (const s of ['b', 'c', 'd']) h.record(s);
        eq([h.undo(), h.undo(), h.present, h.previous, h.next], ['c', 'b', 'b', 'a', 'c']);
        eq([h.redo(), h.redo(), h.redo()], ['c', 'd', null]);
        h.undo();
        h.record('e');
        eq([h.next, h.undo(), h.undo(), h.undo()], [null, 'c', 'b', 'a']);
    });
    test('a state like the present one is no step, and leaves redo alone', () => {
        const h = createHistory({ n: 1 }, { same: (a, b) => a.n === b.n });
        h.record({ n: 2 });
        h.undo();
        eq(h.record({ n: 1, note: 'x' }), false);
        eq([h.present, h.steps, h.next], [{ n: 1, note: 'x' }, 0, { n: 2 }]);
        h.replaceAll((s) => ({ ...s, photo: true }));
        eq([h.present, h.redo()], [{ n: 1, note: 'x', photo: true }, { n: 2, photo: true }]);
    });
    test('a limit on the steps: the oldest go', () => {
        const h = createHistory(0, { limit: 3 });
        for (let i = 1; i <= 10; i++) h.record(i);
        eq([h.steps, h.undo(), h.undo(), h.undo(), h.undo()], [3, 9, 8, 7, null]);
    });
    test('a budget for big things: counted once, and not when they are on screen', () => {
        const [a, b, c] = ['a', 'b', 'c'].map((name) => ({ name }));
        const h = createHistory({ photo: a, k: 0 }, { budget: 100, weigh: (s) => [[s.photo, 60]] });
        for (let k = 1; k < 20; k++) h.record({ photo: a, k });
        eq(h.steps, 19, 'one photo under them all');
        h.record({ photo: b, k: 0 });
        eq(h.steps, 20, 'the photo before fits');
        h.record({ photo: c, k: 0 });                                // a and b together don't
        eq([h.steps, h.previous.photo.name, h.some((s) => s.photo === a)], [1, 'b', false]);
        const big = createHistory({ photo: a }, { budget: 10, weigh: (s) => [[s.photo, 60]] });
        big.record({ photo: a, k: 1 });
        eq(big.steps, 1, 'the one on screen is not the history\'s');
        big.record({ photo: b });
        eq(big.steps, 0, 'too big to go back to');
    });
});

/** A clock for createRecorder: `run(ms)` lets that much time pass. */
function clock() {
    let now = 0, id = 0;
    const waiting = new Map();
    return {
        setTimeout: (f, ms) => { waiting.set(++id, { f, at: now + ms }); return id; },
        clearTimeout: (k) => waiting.delete(k),
        run(ms) {
            const end = now + ms;
            for (;;) {
                const [next] = [...waiting].filter(([, t]) => t.at <= end).sort((p, q) => p[1].at - q[1].at);
                if (!next) break;
                waiting.delete(next[0]);
                now = next[1].at;
                next[1].f();
            }
            now = end;
        },
    };
}

suite('undo: when a change is a step (demo/history.js)', () => {
    const setup = () => {
        const timers = clock(), page = { value: 0, busy: false }, steps = [];
        const recorder = createRecorder({ commit: () => steps.push(page.value), busy: () => page.busy, timers, wait: 500 });
        return { timers, page, steps, recorder, change(v) { page.value = v; recorder.changed(); } };
    };
    test('a drag is one step, however long it takes, when it is let go', () => {
        const { timers, page, steps, recorder, change } = setup();
        page.busy = true;
        for (let v = 1; v <= 300; v++) { change(v); timers.run(10); }
        timers.run(5000);                                            // held still
        change(301);
        eq(steps, []);
        page.busy = false;
        recorder.finished();
        timers.run(0);
        eq(steps, [301]);
        timers.run(5000);
        eq(steps, [301]);
    });
    test('a click: at once, with what its handler changes', () => {
        const { timers, steps, recorder, change } = setup();
        recorder.finished();                                         // (heard before the button's own handler)
        change(1);
        timers.run(0);
        recorder.finished();
        change(2);
        timers.run(0);
        eq(steps, [1, 2]);
        recorder.finished();                                         // a click that changes nothing
        timers.run(1000);
        eq(steps, [1, 2]);
    });
    test('anything else (arrow keys): when it has been quiet for a while', () => {
        const { timers, steps, change } = setup();
        for (let v = 1; v <= 5; v++) { change(v); timers.run(100); }
        eq(steps, []);
        timers.run(500);
        change(9);
        timers.run(500);
        eq(steps, [5, 9]);
    });
    test('flush: now; forget: never', () => {
        const { timers, page, steps, recorder, change } = setup();
        page.busy = true;
        change(1);
        eq([recorder.pending, recorder.flush(), recorder.pending, recorder.flush(), steps], [true, true, false, false, [1]]);
        change(2);
        recorder.forget();
        page.busy = false;
        timers.run(5000);
        eq([steps, recorder.pending], [[1], false]);
    });
    test('the browser\'s own undo is for text', () => {
        const input = (type) => ({ tagName: 'INPUT', type });
        for (const el of [{ tagName: 'TEXTAREA' }, input('text'), input('search'), input('number'), { tagName: 'DIV', isContentEditable: true }]) eq(takesText(el), true, el.type ?? el.tagName);
        for (const el of [null, {}, input('range'), input('checkbox'), input('color'), input('file'), input('radio'), { tagName: 'SELECT', type: 'select-one' }, { tagName: 'BUTTON', type: 'button' }, { tagName: 'TEXTAREA', readOnly: true }]) eq(takesText(el), false, el?.type ?? 'nothing');
    });
});

suite('undo: what the buttons say (demo/history.js)', () => {
    const step = (name, more = {}) => ({ filter: { name, color: 'rgb' }, with: {}, opacity: 1, ...more });
    const state = (steps, more = {}) => ({ steps, ids: steps.map((_, i) => i + 1), filter: {}, pictures: {}, media: 1, selection: {}, track: null, out: { crop: null }, ...more });
    const blur = step('Blur'), sepia = step('Sepia');
    const base = state([blur, sepia]);
    const says = (after, before = base) => { const { what, tab } = whatChanged(before, { ...before, ...after }); return `${what} (${tab})`; };
    test('steps', () => {
        eq(says({ steps: [blur, sepia, step('Fade')], ids: [1, 2, 3] }), 'add Fade (filter)');
        eq(says({ steps: [sepia], ids: [2] }), 'remove Blur (filter)');
        eq(says({ steps: [], ids: [] }), 'clear the filter (filter)');
        eq(says({ steps: [sepia, blur], ids: [2, 1] }), 'the order of the steps (filter)');
        eq(says({ steps: [step('Fade')], ids: [3] }), 'the filter (filter)');
        eq(says({ steps: [step('Fade')], ids: [3], media: 2 }), 'the picture and the filter (filter)');
    });
    test('a step\'s settings', () => {
        const to = (more) => says({ steps: [blur, { ...sepia, ...more }] });
        eq(to({ skip: true }), 'turn Sepia off (filter)');
        eq(to({ opacity: 0.5 }), 'Sepia: opacity (filter)');
        eq(to({ with: { amount: 2 } }), 'Sepia: amount (filter)');
        eq(to({ filter: { name: 'Sepia', color: '1 - rgb' } }), 'edit Sepia (filter)');
        const drawn = state([step('Brush', { with: { b: { size: 1, strokes: [] } } })]);
        eq(says({ steps: [{ ...drawn.steps[0], with: { b: { ...drawn.steps[0].with.b, strokes: [1] } } }] }, drawn), 'Brush: strokes (filter)');
        eq(says({ steps: [{ ...sepia, with: { mask: { zoom: 2 } } }] }, state([sepia])), 'Sepia: zoom (filter)');
    });
    test('the rest', () => {
        eq(says({ media: 2, selection: {}, out: { crop: null } }), 'the picture (null)');
        eq(says({ filter: {} }), 'the name (filter)');
        eq(says({ pictures: {} }), 'another picture (filter)');
        eq(says({ selection: {} }), 'the selection (tools)');
        eq(says({ track: {}, selection: {} }), 'following the selection (tools)');
        eq(says({ out: { crop: { x: 0 } } }), 'the crop (export)');
        eq(says({ out: { crop: null, format: 'png' } }), 'a download option (export)');
    });
});

suite('a selection on a preview of another size (demo/livewire.js)', () => {
    const kept = { w: 4, h: 3, points: [[0, 0, 'edge'], [3, 0], [3, 2, 'auto']], seeds: [[1, 1]], colors: [[1, 2, 3]], feather: 2,
        segments: [Int32Array.of(0, 1, 2, 3), Int32Array.of(3, 7, 11)], wand: Uint8Array.of(1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1), extra: null, preview: null };
    test('points, outline and masks at the same places; the border stays the border', () => {
        const big = fitSelection(kept, 7, 5);
        eq([big.w, big.h, big.points, big.seeds, big.colors, big.feather], [7, 5, [[0, 0, 'edge'], [6, 0], [6, 4, 'auto']], [[2, 2]], [[1, 2, 3]], 2]);
        eq(big.segments.map((s) => [...s]), [[0, 2, 4, 6], [6, 20, 34]]);
        eq([big.wand.length, big.wand[0], big.wand[34], big.wand[17], big.extra], [35, 1, 1, 0, null]);
        eq(fitSelection(big, 4, 3), kept, 'and back');
    });
    test('the same size: itself; a picture one pixel wide', () => {
        same(fitSelection(kept, 4, 3), kept);
        eq(fitSelection(kept, 1, 1).points, [[0, 0, 'edge'], [0, 0], [0, 0, 'auto']]);
        eq([...fitSelection({ ...kept, w: 1, h: 1, points: [], seeds: [], segments: [], wand: Uint8Array.of(1) }, 2, 2).wand], [1, 1, 1, 1]);
    });
});
