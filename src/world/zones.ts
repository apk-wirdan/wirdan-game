/** Pembagian area kota. Tanpa Three.js agar bisa dipakai juga oleh Worker dan panel admin. */
export type ZoneId = 'downtown' | 'harbor' | 'park' | 'office' | 'kampung' | 'funfair' | 'school' | 'station';

export const ZONES: Record<ZoneId, { name: string; nameId: string; theme: string; color: string; center: [number, number] }> = {
  downtown: { name: 'City Center', nameId: 'Pusat Kota', theme: 'Daily Life', color: '#e07a5f', center: [0, 0] },
  harbor: { name: 'Harbor', nameId: 'Pelabuhan', theme: 'Travel & Directions', color: '#3d8fc4', center: [10, 60] },
  park: { name: 'Hill Park', nameId: 'Taman Bukit', theme: 'Nature & Idioms', color: '#4f9d5a', center: [-50, -75] },
  office: { name: 'Café & Office District', nameId: 'Distrik Kafe & Kantor', theme: 'Work & Social', color: '#8a5a44', center: [70, -30] },
  kampung: { name: 'Residential Kampung', nameId: 'Kampung Warga', theme: 'Neighbors & Home', color: '#c27c4a', center: [126, 12] },
  funfair: { name: 'Funfair', nameId: 'Taman Ria', theme: 'Fun & Games', color: '#d63384', center: [126, -72] },
  school: { name: 'Sunrise School', nameId: 'Sekolah', theme: 'School & Sports', color: '#1d4e89', center: [-126, -72] },
  station: { name: 'Train Station', nameId: 'Stasiun Kereta', theme: 'Time & Schedules', color: '#6d597a', center: [-126, 12] },
};

export function zoneAt(x: number, z: number): ZoneId {
  if (x > 100) return z < -42.4 ? 'funfair' : 'kampung';
  if (x < -100) return z < -42.4 ? 'school' : 'station';
  if (z > 44) return 'harbor';
  if (z < -46 && x < 2) return 'park';
  if (x > 44 || z < -46) return 'office';
  return 'downtown';
}

/** batas dunia (meter), sama dengan bingkai peta */
export const WORLD_BOUNDS = { x0: -154, x1: 154, z0: -102, z1: 104 };
