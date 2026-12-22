/**
 * Names a filter may use and GLSL may not.
 *
 * `{ "params": { "half": 2 }, "color": "rgb / half" }` is a fine filter, and on the CPU it runs; but `half` is a
 * reserved word in GLSL, so its shader didn't compile and the page fell back to the CPU without a word. Such a name
 * is called something else inside the shader alone: the filter, its links and its JSON, `pass.values` and the CPU
 * runner keep the name its author wrote (`pass.glslNames` says what the shader calls it). Every other filter's shader
 * is what it always was, to the letter.
 *
 * The words are the ones WebGL's shader compiler (ANGLE, in every browser) refuses as a variable's name;
 * test/browser.mjs tries them all.
 */

const list = (text) => new Set(text.trim().split(/\s+/));
/** Refused in both versions (and two the shader has already: the macro MZ_INFINITY and the uniform mz_opacity). */
export const GLSL_WORDS = list(`
    asm class union enum typedef template this goto switch default inline noinline volatile public static extern external
    interface flat long short double half unsigned superp input output invariant sizeof cast namespace using
    hvec2 hvec3 hvec4 dvec2 dvec3 dvec4 fvec2 fvec3 fvec4 ivec2 ivec3 ivec4 bvec2 bvec3 bvec4
    sampler1D sampler3D sampler1DShadow sampler2DShadow sampler2DRect sampler3DRect sampler2DRectShadow samplerCube samplerExternalOES
    image1DShadow image2DShadow image1DArrayShadow image2DArrayShadow GL_ES MZ_INFINITY mz_opacity`);
/** In GLSL ES 1.0 (WebGL 1) only. */
export const GLSL_WORDS_100 = list('packed');
/** In GLSL ES 3.0 (WebGL 2) only; fragColor is what the shader calls its result there. */
export const GLSL_WORDS_300 = list(`
    layout centroid smooth case coherent restrict readonly writeonly resource atomic_uint noperspective patch sample subroutine
    common partition active filter fragColor uint uvec2 uvec3 uvec4 mat2x2 mat2x3 mat2x4 mat3x2 mat3x3 mat3x4 mat4x2 mat4x3 mat4x4
    isampler2D isampler3D isamplerCube isampler2DArray usampler2D usampler3D usamplerCube usampler2DArray sampler2DArray samplerCubeShadow sampler2DArrayShadow
    image1D image2D image3D imageCube iimage1D iimage2D iimage3D iimageCube uimage1D uimage2D uimage3D uimageCube
    image1DArray image2DArray iimage1DArray iimage2DArray uimage1DArray uimage2DArray imageBuffer iimageBuffer uimageBuffer
    sampler1DArray sampler1DArrayShadow isampler1D isampler1DArray usampler1D usampler1DArray isampler2DRect usampler2DRect
    samplerBuffer isamplerBuffer usamplerBuffer sampler2DMS isampler2DMS usampler2DMS sampler2DMSArray isampler2DMSArray usampler2DMSArray`);

/** Would this name be refused in `shader`, the text made with it? Two underscores and the prefixes are GLSL's and WebGL's own; an `mz_` name may be one of MathZetta's helpers. */
function refused(name, version, shader) {
    if (GLSL_WORDS.has(name) || (version === 300 ? GLSL_WORDS_300 : GLSL_WORDS_100).has(name)) return true;
    if (name.includes('__') || /^(gl|webgl)_/.test(name)) return true;
    return name.startsWith('mz_') && new RegExp(`(?<!uniform )\\b(?:float|bool|vec[234]) ${name}\\b`).test(shader);
}

/** `{ half: 'mz_name_half' }` for the names of a filter that its shader can't use; null when there are none (almost always). */
export function shaderNames(names, version, shader) {
    const bad = names.filter((name) => refused(name, version, shader));
    if (!bad.length) return null;
    const taken = new Set(names), out = {};
    for (const name of bad) {
        let other = `mz_name_${name.replace(/_+/g, '_')}`;
        while (taken.has(other)) other += 'x';
        taken.add(other);
        out[name] = other;
    }
    return out;
}

/** The expression(s) with those names changed: whole words, or right after a number (`2half` is 2 · half). */
export function renameIn(color, names) {
    const word = new RegExp(`(?<=(?<![A-Za-z0-9_])\\d*)(?:${Object.keys(names).join('|')})(?![A-Za-z0-9_])`, 'g');
    const swap = (text) => text.replace(word, (name) => names[name]);
    return typeof color === 'string' ? swap(color) : Object.fromEntries(Object.entries(color).map(([channel, text]) => [channel, swap(text)]));
}
