// Erkennt Tage im Text der Einteilungsmail und in der Word-Bekanntgabe. Läuft nur am Gerät, nichts davon wird verschickt.
// Es wird nicht geraten: Was nicht eindeutig ist, kommt als "unklar" zurück und wird nicht übernommen.
import { MONATE, iso, wochentag, tageIm, monatPlus, alleTage, kw } from './tage.js';

const glatt = s => String(s || '').normalize('NFC').toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss').replace(/[\u2010-\u2015\u2212]/g, '-').replace(/\s+/g, ' ').trim();
const MON = new Map(); MONATE.forEach((n, i) => { MON.set(glatt(n), i + 1); });
[['januar', 1], ['janner', 1], ['jan', 1], ['jaen', 1], ['feber', 2], ['feb', 2], ['febr', 2], ['marz', 3], ['mrz', 3], ['apr', 4], ['jun', 6], ['jul', 7], ['aug', 8], ['sep', 9], ['sept', 9], ['okt', 10], ['nov', 11], ['dez', 12]].forEach(([n, i]) => MON.set(n, i));
const TAG = new Map(); ['montag', 'dienstag', 'mittwoch', 'donnerstag', 'freitag', 'samstag', 'sonntag'].forEach((n, i) => { TAG.set(n, i + 1); TAG.set(n.slice(0, 2), i + 1); }); TAG.set('sonnabend', 6);
const zitat = z => (z.length > 150 ? z.slice(0, 150) + '…' : z);

/* ---------- Einteilungsmail ---------- */
/** vorgabe: Monat (JJJJ-MM), falls nur Tageszahlen eingefügt wurden. Ergebnis: {monat, tage, unklar}, {fehler} oder {monatFehlt}. */
export function einteilungLesen(text, vorgabe) {
  const t = String(text || '').normalize('NFC').replace(/\r/g, '').replace(/\u00a0/g, ' ').replace(/[*_]/g, '').replace(/^[ \t]*(?:>[ \t]*)+/gm, '');
  if (!t.trim()) return { fehler: 'Bitte zuerst den Mailtext einfügen.' };
  const mm = /im\s+Monat\s+([\p{L}]+)\s+(\d{4})/iu.exec(t), start = /eingeteilt\s*:/i.exec(t); let monat = vorgabe, rest = t;
  if (mm) { const m = MON.get(glatt(mm[1])); if (!m) return { fehler: `Den Monat „${mm[1]}“ kenne ich nicht.` }; monat = iso(mm[2], m, 1).slice(0, 7); }
  if (start) rest = t.slice(start.index + start[0].length);
  else if (mm || !/^\s*(?:samstags?pr|\d)/i.test(t)) return { fehler: 'Das sieht nicht nach der Einteilungsmail aus: Ich finde „eingeteilt:“ nicht.' };
  if (!monat) return { monatFehlt: true };
  const tage = new Set(), unklar = [];
  for (const roh of rest.split('\n')) {
    const z = roh.trim(); if (!z) continue;
    const sa = /^samstags?pr(?:ü|ue)fung(?:en)?\s*:?\s*(.*)$/i.exec(z), l = sa ? sa[1] : z; if (!l) continue;
    if (!/^\d/.test(l)) { if (sa) unklar.push(zitat(z)); break; } // erste Textzeile: Ende der eigenen Tage. Die Tage danach sucht das Amt noch.
    const zahlen = l.replace(/\bund\b/gi, ',').split(/[\s,;]+/).filter(x => x && x !== '.').map(x => {
      const e = /^(\d{1,2})(?:\.(?:(\d{1,2})\.?(\d{4})?)?)?$/.exec(x); if (!e || (e[2] && +e[2] !== +monat.slice(5)) || (e[3] && e[3] !== monat.slice(0, 4))) return 0;
      const d = +e[1]; return d >= 1 && d <= tageIm(monat) && (!sa || wochentag(iso(monat.slice(0, 4), +monat.slice(5), d)) === 6) ? d : 0; });
    if (zahlen.includes(0)) { unklar.push(zitat(z)); if (/\p{L}/u.test(l.replace(/\bund\b/gi, ''))) break; continue; }
    zahlen.forEach(d => tage.add(iso(monat.slice(0, 4), +monat.slice(5), d)));
  }
  if (!tage.size && !unklar.length) return { fehler: 'Ich finde nach „eingeteilt:“ keine Tageszahlen.' };
  return { monat, tage: [...tage].sort(), unklar };
}

/* ---------- Word-Bekanntgabe ---------- */
const GRUND = /^(?:keine zeit|nicht (?:einteilen|moeglich|verfuegbar|da|im dienst)|(?:den )?ganze[nr] tag|(?:erholungs|sonder|pflege|rest|kurz)?urlaub(?:stage?)?|dienstreise|dienstlich|dienst|reise|krankenstand|krank|kur|reha|arzttermin|arzt|fortbildung|weiterbildung|ausbildung|schulung|seminar|kurs|tagung|messe|besprechung|termin|privat|verhindert|verhinderung|abwesend|abwesenheit|zeitausgleich|za|hochzeit|geburtstag|begraebnis|ganztaegig|ganztags|wegen|bitte|danke)(?![a-z])/;
const FUELL = /^(?:vom|von|am|den|dem|der|die|das|in|zum|einschliesslich|inklusive|inkl)(?![a-z])\.?/;
const LEER = /^(?:keine(?: (?:einschraenkung(?:en)?|verhinderung(?:en)?|sperren?|tage|termine))?|nichts|[-./x ]+)$/;
function zerlegen(s) {
  const b = []; let r = s, m; const nimm = re => { m = re.exec(r); if (m) r = r.slice(m[0].length); return !!m; };
  while (r) {
    if (nimm(/^[\s()]+/) || nimm(/^:(?!\d)/) || nimm(/^[.!](?=\s|$)/)) continue;
    if (nimm(GRUND)) b.push({ t: 'grund' });
    else if (nimm(/^(?:der |die |das |den )?(?:ganze[nrs]?|gesamte[nrs]?|komplette[nrs]?) (?:monat ?)?([a-z]*)/)) { const x = m[1] ? MON.get(m[1]) : 0; if (x === undefined || (!m[1] && !m[0].includes('monat'))) return null; b.push({ t: 'monat', m: x }); }
    else if (nimm(/^bis (?:zum )?(?:monatsende|ende des monats|ende monat)(?![a-z])/)) b.push({ t: 'bis' }, { t: 'ende' });
    else if (nimm(/^(20\d\d)-(\d{1,2})-(\d{1,2})(?!\d)/)) b.push({ t: 'tag', d: +m[3], m: +m[2], j: +m[1] });
    else if (nimm(/^(\d{1,2})([/-])(\d{1,2})\2(20\d\d)(?!\d)/)) b.push({ t: 'tag', d: +m[1], m: +m[3], j: +m[4] });
    else if (nimm(/^(\d{1,2})\s?\.\s?(\d{1,2})\s?\.\s?(20\d\d)(?!\d)/) || nimm(/^(\d{1,2})\.(\d{1,2})\.(\d\d)(?!\d|\s?\.)/)) b.push({ t: 'tag', d: +m[1], m: +m[2], j: +m[3] % 2000 + 2000 });
    else if (nimm(/^(\d{1,2})\s?\.\s?(\d{1,2})(?!\d)\s?\.?/)) b.push({ t: 'tag', d: +m[1], m: +m[2] });
    else if ((m = /^(\d{1,2})\s?\.?\s?([a-z]+)\.?(?: ?(20\d\d)(?!\d))?/.exec(r)) && MON.has(m[2])) { b.push({ t: 'tag', d: +m[1], m: MON.get(m[2]), j: +m[3] || 0 }); r = r.slice(m[0].length); }
    else if (nimm(/^(\d{1,2})(?!\d)\s?\.?/)) b.push({ t: 'tag', d: +m[1] });
    else if (nimm(/^(?:kw|kalenderwochen?)(?![a-z])\.?/)) b.push({ t: 'kw' });
    else if (nimm(/^(?:jede[nrs]?|alle)(?![a-z])/)) b.push({ t: 'jeden' });
    else if (nimm(/^bis(?![a-z])/)) b.push({ t: 'bis' });
    else if (nimm(/^-/)) b.push({ t: 'bis', strich: true });
    else if (nimm(/^ab(?![a-z])/)) b.push({ t: 'ab' });
    else if (nimm(/^(?:[,;+&/]|(?:und|sowie|u)(?![a-z])\.?)/)) b.push({ t: 'und' });
    else if (nimm(FUELL)) continue;
    else if (nimm(/^([a-z]+)\.?/)) { const w = m[1]; if (TAG.has(w)) b.push({ t: 'wt', w: TAG.get(w) }); else if (/tag[es]$/.test(w) && TAG.has(w.slice(0, -1))) b.push({ t: 'wt', w: TAG.get(w.slice(0, -1)), viele: true, s: w.endsWith('s') }); else return null; }
    else return null;
  }
  return b;
}
/** Eine Zeile unter "Nicht einteilen": null = unklar, sonst {tage, ausserhalb}. */
export function zeileLesen(roh, monat) {
  const s = glatt(roh).replace(/^[*•·>▪➢-]+\s*(?=\S)/, ''); if (!s || LEER.test(s)) return { tage: [], leer: true };
  let b = zerlegen(s); if (!b) return null;
  b = b.filter((x, i) => !(x.strich && (!b[i - 1] || !b[i + 1] || b[i - 1].t === 'grund' || b[i + 1].t === 'grund'))).filter(x => x.t !== 'grund');
  if (!b.some(x => x.t !== 'und')) return null;
  // Jeden Montag, montags, alle Freitage
  const eintr = []; const J = +monat.slice(0, 4), M = +monat.slice(5), erster = monat + '-01', letzter = iso(J, M, tageIm(monat));
  const art = i => b[i]?.t;
  for (let i = 0; i < b.length; i++) {
    if (art(i) === 'jeden' || (art(i) === 'wt' && b[i].s)) {
      const l = []; let k = i;
      for (;;) { if (art(k) === 'jeden') k++; if (art(k) !== 'wt') break; l.push(b[k++].w); if (art(k) === 'und' && (art(k + 1) === 'jeden' || (art(k + 1) === 'wt' && art(k + 2) !== 'tag'))) k++; else break; }
      if (!l.length) return null; b.splice(i, k - i, { t: 'jeden', l, fertig: true });
    } else if (art(i) === 'wt' && b[i].viele) return null;
  }
  // Kalenderwochen: KW 6, KW 6 bis 8, KW 6 und 7, 6. KW
  for (let i = 0; i < b.length; i++) {
    if (art(i) !== 'kw') continue; const blank = k => art(k) === 'tag' && !b[k].m, l = []; let k = i + 1, von = i;
    if (blank(k)) { l.push(b[k++].d); for (;;) { if (!['und', 'bis'].includes(art(k))) break; let n = k + 1; if (art(n) === 'kw') n++; if (!blank(n) || art(n + 1) === 'kw') break; if (art(k) === 'bis') { if (b[n].d <= l.at(-1)) return null; for (let w = l.at(-1) + 1; w < b[n].d; w++) l.push(w); } l.push(b[n].d); k = n + 1; } }
    else if (i === 1 && blank(0)) { l.push(b[0].d); von = 0; } else return null;
    if (l.some(w => w < 1 || w > 53)) return null; b.splice(von, k - von, { t: 'woche', l }); i = von;
  }
  // Wochentag gehört zum Datum daneben und muss stimmen.
  for (let i = 0; i < b.length; i++) {
    if (art(i) !== 'wt') continue; const frei = k => art(k) === 'tag' && !b[k].w;
    const z = frei(i + 1) ? i + 1 : frei(i - 1) ? i - 1 : art(i + 1) === 'und' && frei(i + 2) ? i + 2 : -1; if (z < 0) return null;
    b[z].w = b[i].w; if (z === i + 2) b.splice(i, 2); else b.splice(i, 1); i--;
  }
  const dat = b.filter(x => x.t === 'tag');
  dat.forEach((x, i) => { x.blank = !x.m; x.mon = x.m || (dat.slice(i + 1).find(q => q.m) || dat.slice(0, i).reverse().find(q => q.m))?.m || M; });
  for (const x of dat) {
    if (x.mon < 1 || x.mon > 12) return null; const j = x.mon - M > 6 ? J - 1 : x.mon - M < -6 ? J + 1 : J;
    if (x.d < 1 || x.d > tageIm(iso(j, x.mon, 1)) || (x.j && x.j !== j)) return null;
    x.iso = iso(j, x.mon, x.d); if (x.w && x.w !== wochentag(x.iso)) return null;
  }
  let vor = null; // vor: letzter Eintrag, wenn kein Trenner dazwischen steht
  for (let i = 0; i < b.length;) {
    if (art(i) === 'und') { vor = null; i++; continue; }
    let e; const ende = k => (art(k) === 'ende' ? letzter : art(k) === 'tag' ? b[k].iso : null);
    if (art(i) === 'tag' && art(i + 1) === 'bis') { e = { von: b[i].iso, bis: ende(i + 2) }; i += 3; }
    else if (art(i) === 'tag') { e = { von: b[i].iso, bis: b[i].iso, einzeln: true, blank: b[i].blank }; i++; }
    else if (art(i) === 'ab' && art(i + 1) === 'tag') { if (art(i + 2) === 'bis') { e = { von: b[i + 1].iso, bis: ende(i + 3) }; i += 4; } else { e = { von: b[i + 1].iso, bis: letzter }; i += 2; } }
    else if (art(i) === 'bis' && !b[i].strich && !eintr.length && art(i + 1) === 'tag') { e = { von: erster, bis: b[i + 1].iso }; i += 2; }
    else if (art(i) === 'woche') { e = { p: d => b0.l.includes(kw(d)) }; const b0 = b[i++]; }
    else if (art(i) === 'jeden' && b[i].l) { const l = b[i++].l; e = { jeden: true, p: d => l.includes(wochentag(d)) }; }
    else if (art(i) === 'monat') { const m = b[i++].m; e = { monat: true, p: () => !m || m === M }; }
    else return null;
    if (!e.p && (!e.bis || e.von > e.bis)) return null;
    if (vor && !(e.einzeln && vor.einzeln && e.blank === vor.blank)) return null; // ohne Trenner nur Tag an Tag
    eintr.push(e); vor = e;
  }
  if (eintr.length > 1 && (eintr.some(e => e.monat) || (eintr.some(e => e.jeden) && eintr.some(e => !e.jeden && !e.einzeln)))) return null;
  const tage = new Set(); let ausserhalb = false;
  for (const e of eintr) { const t = alleTage(monat).filter(e.p || (d => d >= e.von && d <= e.bis)); if (!t.length || (e.von && (e.von < erster || e.bis > letzter))) ausserhalb = true; t.forEach(d => tage.add(d)); }
  return { tage: [...tage].sort(), ausserhalb };
}
/** Liest Name, Monat und die Zeilen unter "Nicht einteilen". Alles andere wird nicht angesehen. */
export function bekanntgabeLesen(text, heute) {
  const t = String(text || '').normalize('NFC').replace(/\r/g, ''), kopf = /nicht\s+einteilen\s*:?/i.exec(t);
  if (!kopf || !(/terminbekanntgabe/i.test(t) || /name\s+de[sr]\s+pr(?:ü|ue)fer/i.test(t))) return { fehler: 'Das sieht nicht nach der Terminbekanntgabe ans Verkehrsamt aus.' };
  const feld = (a, e) => { const p = a.exec(t); if (!p) return ''; let r = t.slice(p.index + p[0].length); const q = r.search(e); if (q >= 0) r = r.slice(0, q); return (r.split('\n').find(z => z.trim()) || '').trim().slice(0, 100); };
  const name = feld(/name\s+de[sr]\s+pr(?:ü|ue)fer[^:\n]*:?/i, /f(?:ü|ue)r\s+den\s+monat|nicht\s+einteilen/i);
  const m = glatt(feld(/f(?:ü|ue)r\s+den\s+monat[^:\n]*:|f(?:ü|ue)r\s+den\s+monat/i, /nicht\s+einteilen|name\s+de[sr]\s+pr/i));
  const mon = new Set((m.match(/[a-z]+/g) || []).map(w => MON.get(w)).filter(Boolean)), z = /^(\d{1,2})\s?(?:[./-]\s?(?:20\d\d)?)?$/.exec(m); if (!mon.size && z && z[1] >= 1 && z[1] <= 12) mon.add(+z[1]);
  if (mon.size !== 1) return { name, fehler: mon.size ? 'Im Formular stehen mehrere Monate. Bitte pro Monat ein eigenes Formular.' : 'Ich finde im Formular keinen Monat.' };
  let monat; for (let i = -5; i <= 6; i++) { const x = monatPlus(heute.slice(0, 7), i); if (mon.has(+x.slice(5))) monat = x; }
  const jahr = /\b20\d\d\b/.exec(m)?.[0]; if (jahr && jahr !== monat.slice(0, 4)) return { name, fehler: `Im Formular steht das Jahr ${jahr}. Das passt nicht, bitte prüfen.` };
  let rest = t.slice(kopf.index + kopf[0].length); const e = rest.search(/zusatz\s*-?\s*informationen?/i); if (e >= 0) rest = rest.slice(0, e);
  const tage = new Set(), unklar = [], ausserhalb = [];
  for (const roh of rest.split('\n')) { const l = roh.replace(/\s+/g, ' ').trim(); if (!l) continue; const r = zeileLesen(l, monat); if (!r) unklar.push(zitat(l)); else { r.tage.forEach(d => tage.add(d)); if (r.ausserhalb) ausserhalb.push(zitat(l)); } }
  return { name, monat, tage: [...tage].sort(), unklar, ausserhalb };
}
const TITEL = new Set(['ing', 'dipl', 'dr', 'ddr', 'mag', 'di', 'fh', 'msc', 'bsc', 'ba', 'ma', 'mba', 'phd', 'bed', 'med', 'prof', 'herr', 'frau']);
const teile = s => String(s || '').normalize('NFC').toLowerCase().replace(/ß/g, 'ss').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/([aou])e/g, '$1').split(/[^a-z]+/).filter(w => w.length > 1 && !TITEL.has(w));
/** Könnte das derselbe Name sein? Nachname allein genügt, Umlaute, Titel und Reihenfolge sind egal. */
export const namePasst = (a, b) => { const x = teile(a), y = teile(b); return !x.length || x.every(w => y.includes(w)) || y.every(w => x.includes(w)); };

/* ---------- Word-Datei öffnen ---------- */
const HOECHSTENS = 5e6;
/** Text einer .docx-Datei, ein Absatz pro Zeile. */
export async function docxText(datei) {
  const nein = t => { throw Object.assign(new Error(t), { art: 'fehler' }); };
  if (datei.size > HOECHSTENS) nein('Die Datei ist zu groß.');
  if (typeof DecompressionStream === 'undefined') nein('Dein Browser ist dafür zu alt. Bitte trag die Tage im Kalender selbst ein.');
  try {
    const u = new Uint8Array(await datei.arrayBuffer()), v = new DataView(u.buffer); let e = u.length - 22; while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
    let p = v.getUint32(e + 16, true);
    for (let i = v.getUint16(e + 10, true); i > 0; i--) {
      const nl = v.getUint16(p + 28, true), name = new TextDecoder().decode(u.subarray(p + 46, p + 46 + nl));
      if (name === 'word/document.xml') {
        const l = v.getUint32(p + 42, true), a = l + 30 + v.getUint16(l + 26, true) + v.getUint16(l + 28, true), roh = u.slice(a, a + v.getUint32(p + 20, true));
        const strom = v.getUint16(p + 10, true) === 0 ? new Blob([roh]).stream() : new Blob([roh]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
        const les = strom.getReader(), dec = new TextDecoder(); let xml = '', n = 0; for (;;) { const { done, value } = await les.read(); if (done) break; if ((n += value.length) > 4 * HOECHSTENS) throw 0; xml += dec.decode(value, { stream: true }); }
        return xmlText(xml + dec.decode());
      }
      p += 46 + nl + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
    }
  } catch { /* unten */ }
  return nein('Die Datei lässt sich nicht lesen. Es muss eine Word-Datei mit der Endung .docx sein.');
}
function xmlText(xml) {
  const d = new DOMParser().parseFromString(xml, 'application/xml'); if (d.querySelector('parsererror')) throw 0; let t = '';
  const geh = k => { for (const c of k.children) { const n = c.localName; if (n === 'Fallback') continue; if (n === 't') t += c.textContent; else if (n === 'tab') t += ' '; else if (n === 'br' || n === 'cr') t += '\n'; else if (n === 'noBreakHyphen') t += '-'; else { geh(c); if (n === 'p') t += '\n'; } } };
  geh(d); return t.replace(/\u00a0/g, ' ');
}
