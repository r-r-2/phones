export const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
export const D = (s) => (reduceMotion ? Math.min(s, 0.25) : s);
export const DEG = Math.PI / 180;
/** Index `i` on a ring of `n`: runs past either end come round again. */
export const wrap = (i, n) => ((i % n) + n) % n;
export const isSmallScreen = () => matchMedia('(max-width: 900px)').matches;
