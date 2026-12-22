import { suite, test, eq } from './harness.js';
import { compileFilter, validateFilter, normalizeFilter, LIBRARY } from '../src/index.js';
import { settled } from '../demo/settings.js';
import { turns } from '../demo/turns.js';

const tinted = { params: { tint: [1, 0, 0], k: { default: 0.5, min: 0, max: 1 } }, color: 'rgb * tint * k' };
const withOf = (settings, filter = tinted) => settled({ steps: [{ filter, with: settings }] }).steps[0].with;

suite('settings from a link or from storage (demo/settings.js)', () => {
    test('what a knob takes is kept, numbers as numbers', () => {
        eq(withOf({ k: 0.3, tint: [0, 1, 0.5] }), { k: 0.3, tint: [0, 1, 0.5] });
        eq(withOf({ k: '0.3', tint: ['0', '1', '0.5'] }), { k: 0.3, tint: [0, 1, 0.5] });
        eq(withOf({ k: 7 }), { k: 7 });                              // past the slider's end is still a number: a chain may want it
    });
    test('the wrong kind is left out, so the knob starts at its default', () => {
        for (const k of ['"><img src=x onerror=alert(1)>', '', ' ', null, true, [0.3], {}, 'NaN']) eq(withOf({ k }), {});
        for (const tint of [0.5, '#ff0000', null, [1, 0], [1, 0, 'x'], [1, 0, null], { 0: 1, 1: 0, 2: 0, length: 3 }]) eq(withOf({ tint }), {});
        const made = compileFilter(settled({ steps: [{ filter: tinted, with: { tint: 0.5, k: [1, 2, 3] } }] }));
        eq(made.passes[0].values, { tint: [1, 0, 0], k: 0.5 });
    });
    test('pictures and graphics: their settings, or none', () => {
        const masked = { images: { mask: {} }, color: 'mix(source, rgb, luma(mask))' };
        eq(withOf({ mask: { zoom: '2', place: 'fit' } }, masked), { mask: { place: 'fit', zoom: 2 } });
        for (const mask of [3, 'fit', [1], { zoom: 'big' }, { place: 'left' }, { nope: 1 }]) eq(withOf({ mask }, masked), {});
        const titled = { graphics: { title: { type: 'text', text: 'Hi' } }, color: 'mix(rgb, title, alpha(title))' };
        eq(withOf({ title: { text: 'Bye' } }, titled), { title: { text: 'Bye' } });
        for (const title of ['Bye', 5, null, { text: 5 }, { size: 'big' }, { nope: 1 }]) eq(withOf({ title }, titled), {});
    });
    test('at every depth of a chain, without changing the filter it was given', () => {
        const def = normalizeFilter({ steps: [{ filter: { name: 'Inner', steps: [{ filter: tinted, with: { tint: 'red', k: '0.2' } }] }, with: { k: {} } }] });
        const before = JSON.stringify(def);
        const out = settled(def);
        eq(out.steps[0].with, {});
        eq(out.steps[0].filter.steps[0].with, { k: 0.2 });
        eq(JSON.stringify(def), before);
        eq(validateFilter(out), []);
    });
    test('a setting for a knob that is not there stays, and compiling names it', () => {
        eq(withOf({ nope: 1 }), { nope: 1 });
        eq(validateFilter(settled({ steps: [{ filter: tinted, with: { nope: 1 } }] })).length, 1);
    });
    test('the library comes through as it is', () => {
        for (const def of LIBRARY) eq(settled(def), normalizeFilter(def), def.name);
    });
    test('two filters in a chain with a knob of one name, a number and a color: a setting is the first one\'s', () => {
        const chain = { steps: [{ params: { k: 0.5 }, color: 'rgb * k' }, { params: { k: [1, 0, 0] }, color: 'rgb * k' }] };
        const values = (settings) => compileFilter({ steps: [{ filter: chain, with: settings }] }).passes.map((p) => p.values.k);
        eq(values({ k: 0.25 }), [0.25, [1, 0, 0]]);
        eq(values({}), [0.5, [1, 0, 0]]);
    });
});

suite('the latest of several choices (demo/turns.js)', () => {
    test('a turn is over once another is taken, and only then', () => {
        const choosing = turns(), other = turns();
        const first = choosing();
        eq(first(), true);
        other();
        eq(first(), true);
        const second = choosing();
        eq([first(), second()], [false, true]);
    });
});
