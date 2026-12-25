/** Pemain yang diblokir oleh pemain ini. Disimpan di perangkat; chat-nya tidak ditampilkan. */
const KEY = 'wirdan-muted';

function load(): Record<string, string> {
  try { return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, string> ?? {}; } catch { return {}; }
}
const list = load();
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(list)); } catch { /* penyimpanan diblokir */ } };

export const isMuted = (id: string): boolean => Object.hasOwn(list, id);
export const mutedPlayers = (): [string, string][] => Object.entries(list);
export function mute(id: string, name: string): void { list[id] = name; save(); }
export function unmute(id: string): void { delete list[id]; save(); }
