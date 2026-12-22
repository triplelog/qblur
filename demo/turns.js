/**
 * Which of several loadings is the latest. A photo takes as long as it takes: choose one, then another while the first
 * is still coming, and the first must not replace the second when it arrives. No DOM: test/settings.test.js.
 *
 *   const choosing = turns();
 *   const mine = choosing();                 // each choice takes a turn…
 *   const photo = await load(url);
 *   if (!mine()) return;                     // …and is over once another has been taken
 */
export function turns() {
    let latest = 0;
    return () => { const turn = ++latest; return () => turn === latest; };
}
