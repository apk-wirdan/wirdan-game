/** Pesan WebSocket antara game dan server dunia (worker/src/world.ts). Berkas ini murni tipe + konstanta. */

export interface Outfit { jacket: string; hat: string; bag: string; shoes: string }

/** Data pemain yang boleh dilihat pemain lain (tanpa email, alamat, dan umur). */
export interface PublicPlayer {
  id: string;
  name: string;
  x: number; y: number; z: number;
  /** arah hadap (radian) */ r: number;
  /** nama klip animasi */ a: string;
  outfit: Outfit;
  mission: string | null;
  step: number;
}

export interface ChatMessage { id: string; name: string; text: string; at: number }

export type MissionEvent = 'start' | 'step' | 'done';

/** [id, x, y, z, r, animasi] */
export type MoveRow = [string, number, number, number, number, string];

export type ClientMessage =
  | { t: 'hello'; x: number; y: number; z: number; r: number; outfit: Outfit; mission: string | null; step: number }
  | { t: 'move'; x: number; y: number; z: number; r: number; a: string }
  | { t: 'outfit'; outfit: Outfit }
  | { t: 'mission'; id: string; step: number; ev: MissionEvent }
  /** minta server memilihkan misi yang paling sedikit dikerjakan pemain lain */
  | { t: 'claim'; ids: string[] }
  | { t: 'chat'; text: string };

export type ServerMessage =
  | { t: 'welcome'; id: string; players: PublicPlayer[]; chat: ChatMessage[] }
  | { t: 'join'; player: PublicPlayer }
  | { t: 'leave'; id: string }
  | { t: 'moves'; rows: MoveRow[] }
  | { t: 'outfit'; id: string; outfit: Outfit }
  | { t: 'mission'; id: string; mission: string | null; step: number }
  | { t: 'assign'; mission: string | null }
  | { t: 'chat'; msg: ChatMessage }
  /** ganti isi kotak chat (admin membersihkan chat / menghapus pemain) */
  | { t: 'history'; chat: ChatMessage[] }
  | { t: 'notice'; kind: 'filtered' | 'slow' };

export const ANIMS = ['Idle', 'Walk', 'Run', 'Jump', 'Interact', 'Sit', 'Talk'];
export const MAX_CHAT = 160;

/** kode penutupan WebSocket khusus game */
export const CLOSE_REPLACED = 4001;
export const CLOSE_FULL = 4002;
export const CLOSE_BLOCKED = 4003;
export const CLOSE_DELETED = 4004;
