/** Aturan teka-teki ruangan rahasia (tanpa tampilan, dipakai juga oleh uji otomatis). */

/** menekan lilin `i` membalik nyala lilin itu dan tetangga kiri-kanannya */
export const pressCandle = (lit: readonly number[], i: number): number[] => lit.map((v, k) => (Math.abs(k - i) <= 1 ? 1 - v : v));
export const allLit = (lit: readonly number[]): boolean => lit.every(Boolean);

/** lilin yang perlu ditekan agar semuanya menyala, sesedikit mungkin; null bila mustahil */
export function solveCandles(lit: readonly number[]): number[] | null {
  let best: number[] | null = null;
  for (let mask = 0; mask < 1 << lit.length; mask++) {
    const press = lit.map((_, k) => k).filter((k) => mask & (1 << k));
    if ((!best || press.length < best.length) && allLit(press.reduce(pressCandle, [...lit]))) best = press;
  }
  return best;
}

/** jumlah angka yang sudah benar di tempatnya */
export const rightDigits = (code: readonly number[], answer: readonly number[]): number => code.filter((v, k) => v === answer[k]).length;

/** injak lempeng `i`: urutan baru, atau kosong lagi bila salah */
export function stepPlate(done: readonly number[], i: number, answer: readonly number[]): { done: number[]; ok: boolean } {
  return answer[done.length] === i ? { done: [...done, i], ok: true } : { done: [], ok: false };
}
