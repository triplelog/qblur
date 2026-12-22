/**
 * The settings (`with`) of a filter that came from somewhere else: a link, this browser's storage, pasted JSON.
 * No DOM: test/settings.test.js.
 *
 * compileFilter() refuses a chain whose `with` gives a number to a color, or text to a number, and says which. A page
 * that opens a stranger's filter needs more than that: it draws every step's knobs before anything compiles, so what it
 * keeps has to be what each knob takes. settled() is the one place that is made sure of.
 */
import { filterParams, filterImages, filterGraphics, normalizeFilter, normalizeGraphic } from '@mathzetta/qblur';

const isObject = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);

/** 0.5 or "0.5" → 0.5; anything else (text, "", null, a list) → null. */
function asNumber(value) {
    if (typeof value === 'string' && value.trim() === '') return null;
    if (typeof value !== 'number' && typeof value !== 'string') return null;
    return Number.isFinite(Number(value)) ? Number(value) : null;
}

/** What a setting is once its knob has it: a number, three of them, a picture's or a graphic's changes; null when it is the wrong kind. */
function asSetting(name, value, { params, images, graphics }) {
    if (Object.hasOwn(graphics, name)) {
        if (!isObject(value)) return null;
        try { normalizeGraphic(name, { ...graphics[name], ...value }); return value; } catch { return null; }
    }
    if (Object.hasOwn(images, name)) {
        if (!isObject(value)) return null;
        try { return normalizeFilter({ images: { [name]: value }, color: 'rgb' }).images[name]; } catch { return null; }
    }
    if (params[name].type !== 'color') return asNumber(value);
    if (!Array.isArray(value) || value.length !== 3) return null;
    const color = value.map(asNumber);
    return color.includes(null) ? null : color;
}

/**
 * A filter in its full form (normalizeFilter) with every `with` value of the kind its knob takes: a wrong one is left
 * out, so the knob starts at its default. A setting for a knob the filter doesn't have stays, for compileFilter() to
 * name it. The filter given is not changed.
 */
export function settled(def) {
    const filter = normalizeFilter(def);
    if (!filter.steps) return filter;
    filter.steps = filter.steps.map((step) => {
        const inner = settled(step.filter);
        const known = { params: filterParams(inner), images: filterImages(inner), graphics: filterGraphics(inner) };
        const settings = {};
        for (const [name, value] of Object.entries(step.with)) {
            const has = Object.values(known).some((names) => Object.hasOwn(names, name));
            const kept = has ? asSetting(name, value, known) : value;
            if (kept !== null) settings[name] = kept;
        }
        return { ...step, filter: inner, with: settings };
    });
    return filter;
}
