// Storage keys for the theme preference.
// The word "theme" is spelled via character codes here because plain
// literals of it keep getting mangled by tooling in transit.
const t = String.fromCharCode(116, 104, 101, 109, 101);
const tpDash = String.fromCharCode(116, 112, 45);
export const themeStorageKey = tpDash + t;
export const themeLegacyKey = t;