/** Kendaraan milik pemain: dibeli di Lemari, tersimpan di save akun masing-masing (bukan milik bersama). */
export interface Seat { x: number; y: number; z: number }
export interface VehicleDef {
  id: string;
  kind: 'moto' | 'car';
  model: 'matic' | 'sport' | 'cabrio' | 'jeep';
  name: string;
  nameId: string;
  color: string;
  price: number;
  /** kecepatan biasa & saat tombol lari ditekan (m/s) */
  speed: number;
  boost: number;
  /** jari-jari kapsul tabrakan & setengah panjang badan */
  radius: number;
  half: number;
  /** titik duduk pengemudi: tinggi akar karakter & geser ke depan */
  seat: Seat;
  /** jok penumpang (pemain lain yang diajak); penumpang tidak bisa mengemudi */
  back: Seat[];
}

const moto = { kind: 'moto', radius: 0.42, half: 0.95 } as const;
const car = { kind: 'car', radius: 0.85, half: 2 } as const;
export const VEHICLES: VehicleDef[] = [
  { ...moto, id: 'moto_matic', model: 'matic', name: 'Red Scooter', nameId: 'Motor matik merah', color: '#d62828', price: 600, speed: 10, boost: 13, seat: { x: 0, y: 0.36, z: -0.26 }, back: [{ x: 0, y: 0.38, z: -0.72 }] },
  { ...moto, id: 'moto_sport', model: 'sport', name: 'Blue Sport Bike', nameId: 'Motor sport biru', color: '#1d6fd0', price: 850, speed: 12, boost: 16, seat: { x: 0, y: 0.4, z: -0.28 }, back: [{ x: 0, y: 0.43, z: -0.74 }] },
  { ...car, id: 'car_cabrio', model: 'cabrio', name: 'Yellow Convertible', nameId: 'Mobil atap terbuka kuning', color: '#f4b41a', price: 1200, speed: 12, boost: 16, seat: { x: -0.4, y: 0.16, z: -0.45 }, back: [{ x: 0.4, y: 0.16, z: -0.45 }, { x: 0.4, y: 0.2, z: -1.24 }, { x: -0.4, y: 0.2, z: -1.24 }] },
  { ...car, id: 'car_jeep', model: 'jeep', name: 'Green Jeep', nameId: 'Mobil jip hijau', color: '#4f7d4a', price: 1500, speed: 12, boost: 17, seat: { x: -0.4, y: 0.36, z: -0.35 }, back: [{ x: 0.4, y: 0.36, z: -0.35 }, { x: 0.4, y: 0.4, z: -1.2 }, { x: -0.4, y: 0.4, z: -1.2 }] },
];
export const VEHICLE_BY_ID: Record<string, VehicleDef> = Object.fromEntries(VEHICLES.map((v) => [v.id, v]));

/** beli kendaraan; false bila koin kurang atau sudah dimiliki */
export function buyVehicle(s: { coins: number; vehicles: string[]; vehicle: string | null }, v: VehicleDef): boolean {
  if (s.vehicles.includes(v.id) || s.coins < v.price) return false;
  s.coins -= v.price;
  s.vehicles.push(v.id);
  s.vehicle = v.id;
  return true;
}
