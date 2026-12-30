/** Pembagian area kota. Tanpa Three.js agar bisa dipakai juga oleh Worker dan panel admin. */
export type ZoneId = 'downtown' | 'harbor' | 'park' | 'office' | 'kampung' | 'funfair' | 'school' | 'station' | 'zoo' | 'garden' | 'snow' | 'tunnel' | 'seaworld';

export const ZONES: Record<ZoneId, { name: string; nameId: string; theme: string; color: string; center: [number, number]; /** di bawah tanah: tidak digambar di peta kota */ under?: boolean; /** ketinggian lantainya bila bukan di permukaan */ y?: number }> = {
  downtown: { name: 'City Center', nameId: 'Pusat Kota', theme: 'Daily Life', color: '#e07a5f', center: [0, 0] },
  harbor: { name: 'Harbor', nameId: 'Pelabuhan', theme: 'Travel & Directions', color: '#3d8fc4', center: [10, 60] },
  park: { name: 'Hill Park', nameId: 'Taman Bukit', theme: 'Nature & Idioms', color: '#4f9d5a', center: [-50, -75] },
  office: { name: 'Café & Office District', nameId: 'Distrik Kafe & Kantor', theme: 'Work & Social', color: '#8a5a44', center: [70, -30] },
  kampung: { name: 'Residential Kampung', nameId: 'Kampung Warga', theme: 'Neighbors & Home', color: '#c27c4a', center: [126, 12] },
  funfair: { name: 'Funfair', nameId: 'Taman Ria', theme: 'Fun & Games', color: '#d63384', center: [126, -72] },
  school: { name: 'Sunrise School', nameId: 'Sekolah', theme: 'School & Sports', color: '#1d4e89', center: [-126, -72] },
  station: { name: 'Cable Car Station', nameId: 'Stasiun Kereta Gantung', theme: 'Time & Schedules', color: '#6d597a', center: [-80, -18] },
  zoo: { name: 'City Zoo', nameId: 'Kebun Binatang', theme: 'Animals & Comparisons', color: '#b5651d', center: [-126, 2] },
  garden: { name: 'Flower Garden', nameId: 'Taman Bunga', theme: 'Flowers & Weather', color: '#b5446e', center: [-126, 42] },
  snow: { name: 'Snowy Mountains', nameId: 'Pegunungan Salju', theme: 'Winter & Wild Animals', color: '#2f6f9f', center: [-292, 21] },
  tunnel: { name: 'Underground Tunnel', nameId: 'Trowongan Bawah Tanah', theme: 'Mystery & Courage', color: '#5a3d7a', center: [6, -40], under: true, y: -40 },
  seaworld: { name: 'Sea World', nameId: 'Sea World Bawah Laut', theme: 'Ocean Life', color: '#0f8fb8', center: [0, 57], under: true, y: -14 },
};

/** true bila ketinggian `y` berada di trowongan bawah tanah, bukan di kota */
export const isUnder = (y: number): boolean => y < -20;
/** lapisan dunia: kota, Sea World di bawah pelabuhan, atau trowongan. Tangga Sea World baru dihitung `sea` setelah turun 4 m */
export type Layer = 'city' | 'sea' | 'tunnel';
export const layerAt = (y: number): Layer => (isUnder(y) ? 'tunnel' : y < -4 ? 'sea' : 'city');

export function zoneAt(x: number, z: number, y = 0): ZoneId {
  if (y < -4) return isUnder(y) ? 'tunnel' : 'seaworld';
  if (x < -152.6) return 'snow';
  if (x > 100) return z < -42.4 ? 'funfair' : 'kampung';
  if (x < -100) return z < -42.4 ? 'school' : z < 12.5 ? 'zoo' : 'garden';
  if (x < -61 && z > -32 && z < -5) return 'station'; // sudut barat laut Pusat Kota
  if (z > 44) return 'harbor';
  if (z < -46 && x < 2) return 'park';
  if (x > 44 || z < -46) return 'office';
  return 'downtown';
}

/** batas dunia (meter), sama dengan bingkai peta */
export const WORLD_BOUNDS = { x0: -462, x1: 154, z0: -161, z1: 137 };
