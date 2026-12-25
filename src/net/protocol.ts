/** Pesan WebSocket antara game dan server dunia (worker/src/world.ts). Berkas ini murni tipe + konstanta. */

export interface Outfit { jacket: string; hat: string; bag: string; shoes: string; /** kendaraan yang sedang dikemudikan pemain ini (kosong = berjalan kaki) */ ride?: string }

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
  | { t: 'chat'; text: string }
  /** laporkan pemain lain ke admin */
  | { t: 'report'; id: string; reason: ReportReason };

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
  | { t: 'notice'; kind: 'filtered' | 'slow' | 'reported' | 'report_failed' };

export const ANIMS = ['Idle', 'Walk', 'Run', 'Jump', 'Interact', 'Sit', 'Talk', 'Drive'];
/** alasan laporan yang bisa dipilih pemain */
export const REPORT_REASONS = { chat: 'Chat kasar atau tidak pantas', ganggu: 'Mengganggu atau mengancam', pribadi: 'Meminta data pribadi', nama: 'Nama tidak pantas' } as const;
export type ReportReason = keyof typeof REPORT_REASONS;
export const MAX_CHAT = 160;
/** batas ketinggian pemain: trowongan bawah tanah … puncak kereta gantung */
export const Y_RANGE = [-46, 60] as const;

/** kode penutupan WebSocket khusus game */
export const CLOSE_REPLACED = 4001;
export const CLOSE_FULL = 4002;
export const CLOSE_BLOCKED = 4003;
export const CLOSE_DELETED = 4004;
