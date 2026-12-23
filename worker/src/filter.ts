/**
 * Filter kata kurang pantas (Indonesia, beberapa bahasa daerah, Inggris).
 * Dijalankan di server sehingga tidak bisa dilewati dari browser.
 * Kata yang kena diganti bintang; sisa pesan tetap terkirim.
 */

/** Dicocokkan di mana pun di dalam kata (aman karena tidak muncul di kata wajar). */
const ROOTS = [
  'anjing', 'anjir', 'anjrit', 'bangsat', 'bajingan', 'brengsek', 'keparat', 'kontol', 'memek', 'ngentot', 'entot',
  'ngewe', 'jancuk', 'jancok', 'dancok', 'pantek', 'pukimak', 'goblok', 'goblog', 'tolol', 'pelacur', 'lonte', 'bokep',
  'jembut', 'colmek', 'kampret', 'sialan', 'bacot',
  'fuck', 'bitch', 'asshole', 'motherf', 'nigger', 'nigga', 'whore', 'bastard', 'pussy', 'bullshit',
];

/** Dicocokkan hanya sebagai kata utuh, karena bisa menjadi bagian kata wajar (tai → pantai, asu → masuk). */
const WORDS = [
  'anjay', 'anjg', 'anj', 'ajg', 'asu', 'babi', 'bgst', 'bgsd', 'bego', 'bejat', 'bencong', 'bodoh', 'idiot', 'dongo',
  'cok', 'cuk', 'coli', 'itil', 'kntl', 'mmk', 'ngtd', 'ngentd', 'gblk', 'gblg', 'jablay', 'jablai', 'kimak', 'perek', 'peler',
  'pepek', 'puki', 'sange', 'tai', 'taik', 'telaso', 'tetek', 'titit', 'toket', 'sundal', 'mesum', 'cabul', 'bugil',
  'ass', 'shit', 'shitty', 'cunt', 'dick', 'cock', 'slut', 'porn', 'porno', 'sex', 'sexy', 'seks', 'penis', 'vagina', 'rape',
  'stupid', 'moron', 'retard', 'wtf', 'stfu',
];

/** akhiran yang sering menempel pada kata utuh: asunya, taimu, babilah */
const SUFFIX = '(?:nya|mu|ku|lah|kau|lu|s)?';

const LOOKALIKE: Record<string, string> = {
  '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '8': 'b', '9': 'g', '@': 'a', '$': 's', '!': 'i', '|': 'i', '€': 'e',
  'а': 'a', 'е': 'e', 'і': 'i', 'о': 'o', 'с': 'c', 'р': 'p', 'у': 'y', 'х': 'x', 'ѕ': 's', 'к': 'k', 'т': 't', 'м': 'm', 'н': 'n',
};

/** "ass" → a+s{2,} : huruf yang dipanjangkan tetap kena, huruf ganda tetap wajib ganda */
function stretch(word: string): string {
  return (word.match(/(.)\1*/g) ?? []).map((run) => {
    const ch = run[0].replace(/[^a-z]/g, '');
    return ch ? (run.length > 1 ? `${ch}{${run.length},}` : `${ch}+`) : '';
  }).join('');
}

/** seluruh huruf jadi latin kecil; `symbols` = simbol seperti @ dan ! dibaca sebagai huruf */
function letters(raw: string, symbols: boolean): string {
  let out = '';
  let hasLetter = false;
  for (const c of raw.normalize('NFKD').toLowerCase()) {
    if (c >= 'a' && c <= 'z') { out += c; hasLetter = true; continue; }
    const m = LOOKALIKE[c];
    if (!m) continue;
    const symbol = !/[\p{L}\d]/u.test(c);
    if (symbol && !symbols) continue;
    if (/\p{L}/u.test(c)) hasLetter = true;
    out += m;
  }
  return hasLetter ? out : ''; // angka biasa ("455") bukan kata
}

const INVISIBLE = /[\u00ad\u034f\u061c\u115f\u1160\u17b4\u17b5\u180b-\u180e\u200b-\u200f\u2028-\u202e\u2060-\u206f\u3164\ufe00-\ufe0f\ufeff\uffa0]/g;

/** buang karakter kontrol & tak terlihat, rapikan spasi */
export function cleanText(raw: unknown, max: number): string {
  const s = String(raw ?? '').replace(INVISIBLE, '').replace(/\p{Cc}/gu, ' ').replace(/\s+/g, ' ').trim();
  return [...s].slice(0, max).join('').trim();
}

export type Filter = (text: string) => { text: string; flagged: boolean };

/** `extra` = kata tambahan milik admin, dipisah koma (variabel BLOCKED_WORDS) */
export function makeFilter(extra = ''): Filter {
  const more = extra.toLowerCase().split(',').map((w) => w.replace(/[^a-z]/g, '')).filter((w) => w.length > 1);
  const root = new RegExp(ROOTS.map(stretch).join('|'));
  const word = new RegExp(`^(?:${[...WORDS, ...more].map(stretch).join('|')})${SUFFIX}$`);
  const bad = (raw: string) => [letters(raw, true), letters(raw, false)].some((l) => l !== '' && (root.test(l) || word.test(l)));
  const mask = (s: string) => '*'.repeat(Math.max(3, [...s].length));

  return (text) => {
    let flagged = false;
    const hit = (s: string) => { flagged = true; return mask(s); };
    // huruf yang dieja terpisah: "a n j i n g", "a.n.j.i.n.g"
    let out = text.replace(/(?<![\p{L}\d])[\p{L}\d@$!](?:[\s._*\-/,]+[\p{L}\d@$!](?![\p{L}\d])){2,}/gu, (s) => (bad(s) ? hit(s) : s));
    out = out.replace(/\S+/g, (token, at: number) => {
      if (/^\*+$/.test(token)) return token;
      // "Tai Chi" adalah olahraga di taman, bukan umpatan
      if (/^tai$/i.test(token) && /^\s+chi\b/i.test(out.slice(at + token.length))) return token;
      const parts = token.replace(/[\p{L}\d@$!]+/gu, (p) => (bad(p) ? hit(p) : p));
      return parts === token && bad(token) ? hit(token) : parts;
    });
    return { text: out, flagged };
  };
}
