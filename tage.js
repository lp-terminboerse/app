// Rechnen mit Kalendertagen als Text (JJJJ-MM-TT). Ob ein Tag wählbar ist, sagt immer der Kern.
export const MONATE = ['Jänner', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
export const WT = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'];
const zwei = n => String(n).padStart(2, '0');
const utc = iso => new Date(iso + 'T00:00:00Z');
export const iso = (j, m, t) => `${j}-${zwei(m)}-${zwei(t)}`;
export const plus = (d, n) => { const x = utc(d); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
export const wochentag = d => utc(d).getUTCDay() || 7; // 1 = Montag
export const tageIm = ym => new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5, 7), 0)).getUTCDate();
export const monatPlus = (ym, n) => { const i = +ym.slice(0, 4) * 12 + +ym.slice(5, 7) - 1 + n; return `${Math.floor(i / 12)}-${zwei(i % 12 + 1)}`; };
export const alleTage = ym => Array.from({ length: tageIm(ym) }, (_, i) => `${ym}-${zwei(i + 1)}`);
export const kw = d => { const do_ = plus(d, 4 - wochentag(d)); return 1 + Math.floor((utc(do_) - utc(do_.slice(0, 4) + '-01-01')) / 6048e5); };
export const heute = (jetzt = new Date()) => { const t = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Vienna', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(jetzt).map(p => [p.type, p.value])); return `${t.year}-${t.month}-${t.day}`; };
export const monatName = ym => `${MONATE[+ym.slice(5, 7) - 1]} ${ym.slice(0, 4)}`;
export const kurz = d => `${WT[wochentag(d) - 1].slice(0, 2)}, ${+d.slice(8)}. ${MONATE[+d.slice(5, 7) - 1]}`;
export const lang = d => `${WT[wochentag(d) - 1]}, ${+d.slice(8)}. ${MONATE[+d.slice(5, 7) - 1]} ${d.slice(0, 4)}`;
