import type { World } from './world';

export interface Env {
  DB: D1Database;
  WORLD: DurableObjectNamespace<World>;
  BUCKET?: R2Bucket;
  /** konfigurasi web app Firebase (bukan rahasia) */
  FIREBASE_API_KEY?: string;
  FIREBASE_PROJECT_ID?: string;
  /** email admin, dipisah koma (Secret) */
  ADMIN_EMAILS?: string;
  /** domain email yang boleh mendaftar, dipisah koma; kosong = hanya gmail.com */
  ALLOWED_EMAIL_DOMAINS?: string;
  /** kata tambahan untuk filter chat, dipisah koma */
  BLOCKED_WORDS?: string;
  MAX_PLAYERS?: string;
  ADMIN_TOKEN?: string;
  /** aplikasi Play Store: ID aplikasi + sidik jari SHA-256 sertifikatnya (dipisah koma) */
  ANDROID_PACKAGE?: string;
  ANDROID_CERT_SHA256?: string;
  /** email yang tampil di halaman kebijakan privasi */
  CONTACT_EMAIL?: string;
  /** "1" = login tanpa Google, hanya di localhost (isi di .dev.vars) */
  DEV_LOGIN?: string;
}
