import type { World } from './world';

export interface Env {
  DB: D1Database;
  WORLD: DurableObjectNamespace<World>;
  BUCKET?: R2Bucket;
  /** Client ID dari Google Cloud Console (bukan rahasia) */
  GOOGLE_CLIENT_ID?: string;
  /** email admin, dipisah koma (Secret) */
  ADMIN_EMAILS?: string;
  /** domain email yang boleh mendaftar, dipisah koma; kosong = hanya gmail.com */
  ALLOWED_EMAIL_DOMAINS?: string;
  /** kata tambahan untuk filter chat, dipisah koma */
  BLOCKED_WORDS?: string;
  MAX_PLAYERS?: string;
  ADMIN_TOKEN?: string;
  /** "1" = login tanpa Google, hanya di localhost (isi di .dev.vars) */
  DEV_LOGIN?: string;
}
