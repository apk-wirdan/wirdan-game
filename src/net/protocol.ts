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
  /** menumpang di kendaraan pemain ini (id pemilik) dan nomor joknya */
  on?: string | null;
  seat?: number;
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
  /** ajak pemain di dekat kendaraan untuk menumpang; terima ajakan; turun dari kendaraan orang lain */
  | { t: 'invite' }
  | { t: 'board'; id: string }
  | { t: 'alight' }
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
  /** ajakan menumpang dari pemilik kendaraan */
  | { t: 'invite'; id: string; name: string; ride: string }
  | { t: 'invited'; n: number; full: boolean }
  /** pemain `id` duduk di kendaraan `on` (null = turun) */
  | { t: 'seat'; id: string; on: string | null; seat: number }
  | { t: 'chat'; msg: ChatMessage }
  /** ganti isi kotak chat (admin membersihkan chat / menghapus pemain) */
  | { t: 'history'; chat: ChatMessage[] }
  | { t: 'notice'; kind: 'filtered' | 'slow' | 'reported' | 'report_failed' | 'board_failed' };

export const ANIMS = ['Idle', 'Walk', 'Run', 'Jump', 'Interact', 'Sit', 'Talk', 'Drive', 'Ski',
  // joget (urutan & nama sama dengan DANCES di engine/dance.ts)
  'Goyang', 'HipHop', 'Robot', 'Shuffle', 'Floss', 'Disko', 'Ombak', 'Nusantara'];
/** alasan laporan yang bisa dipilih pemain */
export const REPORT_REASONS = { chat: 'Chat kasar atau tidak pantas', ganggu: 'Mengganggu atau mengancam', pribadi: 'Meminta data pribadi', nama: 'Nama tidak pantas' } as const;
export type ReportReason = keyof typeof REPORT_REASONS;
export const MAX_CHAT = 160;
/** batas ketinggian pemain: trowongan bawah tanah … puncak kereta gantung */
export const Y_RANGE = [-46, 130] as const;

/** jarak pemain yang bisa diajak menumpang, jarak naik setelah menerima, dan umur ajakan */
export const INVITE_RANGE = 12, BOARD_RANGE = 25, INVITE_MS = 25_000;

/** kode penutupan WebSocket khusus game */
export const CLOSE_REPLACED = 4001;
export const CLOSE_FULL = 4002;
export const CLOSE_BLOCKED = 4003;
export const CLOSE_DELETED = 4004;
