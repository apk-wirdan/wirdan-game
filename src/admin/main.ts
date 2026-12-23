import './admin.css';
import { fetchMe, logout, signIn } from '../net/account';
import type { PublicPlayer } from '../net/protocol';
import { MISSION_BY_ID } from '../game/data/missions';
import { ZONES, zoneAt, type ZoneId } from '../world/zones';
import { drawMap } from '../ui/map';
import { esc } from '../ui/hud';
import type { MapRect } from '../world/city';

interface Row {
  id: string; name: string; email: string; address: string; age: number; created_at: number;
  zone: ZoneId | null; x: number | null; z: number | null; seen_at: number | null;
  mission_id: string | null; mission_step: number | null; mission_state: string | null; mission_at: number | null;
  level: number | null; missions_done: number | null;
}
interface Log { id: number; player_id: string; name: string; at: number; type: string; detail: string | null; original: string | null; zone: ZoneId | null; x: number | null; z: number | null }

const root = document.getElementById('admin')!;
const LIVE_MS = 5000;
const PLAYERS_MS = 30_000;

const when = (t: number | null) => (t ? new Date(t).toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—');
const zoneName = (z: string | null) => ZONES[z as ZoneId]?.nameId ?? '—';
const place = (x: number, z: number) => `${zoneName(zoneAt(x, z))}<small>x ${Math.round(x)}, z ${Math.round(z)}</small>`;
const title = (id: string | null) => (id ? MISSION_BY_ID[id]?.title ?? id : '—');

function mission(id: string | null, step: number, done: boolean, at: number | null): string {
  if (!id) return '—';
  const total = MISSION_BY_ID[id]?.steps.length;
  return `${esc(title(id))}<small>${done ? 'Selesai' : `Langkah ${Math.min(step + 1, total ?? step + 1)}${total ? ` dari ${total}` : ''}`}${at ? ` · ${when(at)}` : ''}</small>`;
}

const LOG_TEXT: Record<string, (l: Log) => string> = {
  daftar: () => 'mendaftar',
  masuk: (l) => `masuk ke game di ${zoneName(l.zone)}`,
  keluar: (l) => `keluar dari ${zoneName(l.zone)}`,
  pindah: (l) => `pindah ke ${zoneName(l.zone)}`,
  misi_mulai: (l) => `mengerjakan misi <b>${esc(title(l.detail))}</b>`,
  misi_selesai: (l) => `menyelesaikan misi <b>${esc(title(l.detail))}</b> 🎉`,
  chat: (l) => `💬 ${esc(l.detail ?? '')}${l.original ? `<span class="orig">Teks asli: ${esc(l.original)}</span>` : ''}`,
};

class SignedOut extends Error {}
async function get<T>(path: string): Promise<T> {
  const r = await fetch(path, { cache: 'no-store' });
  if (r.status === 401 || r.status === 403) throw new SignedOut();
  if (!r.ok) throw new Error(`Server menjawab ${r.status}`);
  return await r.json() as T;
}

async function start(): Promise<void> {
  const me = await fetchMe();
  if (!me.session) {
    root.innerHTML = '<div class="panel login"><h1>Panel Admin</h1><p>Masuk dengan akun Google yang terdaftar sebagai admin.</p><div data-signin></div></div>';
    await signIn(root.querySelector<HTMLElement>('[data-signin]')!, me);
    return start();
  }
  if (!me.session.admin) {
    root.innerHTML = `<div class="panel login"><h1>Bukan admin</h1><p>${esc(me.session.email)} tidak ada di daftar ADMIN_EMAILS.</p><button data-out>Ganti akun</button> <a class="btn" href="/">Ke game</a></div>`;
    root.querySelector('[data-out]')!.addEventListener('click', () => void logout().then(() => location.reload()));
    return;
  }
  dashboard(me.session.email);
}

function dashboard(email: string): void {
  root.innerHTML = `
    <header><h1>Panel Admin</h1><div><span class="muted">${esc(email)}</span><a class="btn" href="/">Ke game</a><button id="out">Keluar</button></div></header>
    <p id="err" class="err" role="alert" hidden></p>
    <section class="panel"><div class="head"><h2>Pemain <span class="muted" id="count"></span></h2>
      <input id="q" type="search" placeholder="Cari nama, email, alamat" aria-label="Cari pemain"></div>
      <div class="scroll"><table><thead><tr><th>Pemain</th><th>Umur</th><th>Alamat</th><th>Status</th><th>Lokasi</th><th>Misi terakhir</th><th>Kemajuan</th></tr></thead><tbody id="rows"></tbody></table></div></section>
    <div class="cols">
      <section class="panel"><div class="head"><h2>Lokasi pemain online</h2></div><canvas id="map"></canvas></section>
      <section class="panel"><div class="head"><h2 id="log-title">Log semua pemain</h2>
        <div style="display:flex;gap:8px"><button id="all" hidden>Semua pemain</button>
        <select id="type" aria-label="Jenis log"><option value="">Semua</option><option value="misi">Misi</option><option value="chat">Chat</option><option value="disensor">Chat disensor</option><option value="pindah">Pindah lokasi</option><option value="masuk">Masuk</option><option value="keluar">Keluar</option><option value="daftar">Daftar</option></select></div></div>
        <div class="scroll"><ul class="logs" id="logs"></ul><button id="more" hidden style="margin-top:10px">Muat lebih banyak</button></div></section>
    </div>`;
  const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
  let players: Row[] = [];
  let live = new Map<string, PublicPlayer>();
  let rects: MapRect[] = [];
  let logs: Log[] = [];
  let selected = '';
  /** permintaan log terbaru; jawaban yang lebih lama diabaikan */
  let logTicket = 0;

  const guard = async (job: () => Promise<void>) => {
    try { await job(); $('err').hidden = true; } catch (e) {
      if (e instanceof SignedOut) { location.reload(); return; }
      $('err').hidden = false;
      $('err').textContent = `Data gagal diperbarui (${(e as Error).message}). Dicoba lagi otomatis.`;
    }
  };

  const drawRows = () => {
    const q = $<HTMLInputElement>('q').value.trim().toLowerCase();
    const shown = players.filter((p) => !q || `${p.name} ${p.email} ${p.address}`.toLowerCase().includes(q))
      .sort((a, b) => Number(live.has(b.id)) - Number(live.has(a.id)));
    $('count').textContent = `${live.size} online dari ${players.length}`;
    $('rows').innerHTML = shown.map((p) => {
      const l = live.get(p.id);
      const current = l?.mission && l.mission !== p.mission_id;
      return `<tr data-player="${esc(p.id)}" tabindex="0" class="${p.id === selected ? 'sel' : ''}">
        <td><b>${esc(p.name)}</b><small>${esc(p.email)}</small><small>Daftar ${when(p.created_at)}</small></td>
        <td>${p.age}</td><td class="address">${esc(p.address)}</td>
        <td>${l ? '<span class="on">● Online</span>' : `<span class="off">Offline</span><small>${when(p.seen_at)}</small>`}</td>
        <td>${l ? place(l.x, l.z) : p.x !== null && p.z !== null ? place(p.x, p.z) : '—'}</td>
        <td>${current ? mission(l!.mission, l!.step, false, null) : mission(p.mission_id, l?.step ?? p.mission_step ?? 0, p.mission_state === 'done', p.mission_at)}</td>
        <td>Lv ${p.level ?? 1}<small>${p.missions_done ?? 0} misi selesai</small></td></tr>`;
    }).join('') || `<tr><td colspan="7" class="muted">${players.length ? 'Tidak ada pemain yang cocok.' : 'Belum ada pemain yang mendaftar.'}</td></tr>`;
  };
  const drawLive = () => drawMap($<HTMLCanvasElement>('map'), rects, null, 0, null, [...live.values()]);
  const drawLogs = () => {
    $('logs').innerHTML = logs.map((l) => `<li><time>${when(l.at)}</time><b>${esc(l.name)}</b> ${LOG_TEXT[l.type]?.(l) ?? esc(l.type)}</li>`).join('') || '<li class="muted">Belum ada catatan.</li>';
  };

  const loadPlayers = () => guard(async () => { players = await get<Row[]>('/api/admin/players'); drawRows(); });
  const loadLive = () => guard(async () => {
    live = new Map((await get<PublicPlayer[]>('/api/admin/live')).map((p) => [p.id, p]));
    if ([...live.keys()].some((id) => !players.some((p) => p.id === id))) await loadPlayers();
    drawRows();
    drawLive();
  });
  /** `older` = tambah halaman berikutnya; tanpa itu hanya mengambil yang terbaru */
  const loadLogs = (older = false) => guard(async () => {
    const ticket = ++logTicket;
    const q = new URLSearchParams({ player: selected, type: $<HTMLSelectElement>('type').value });
    if (older && logs.length) q.set('before', String(logs[logs.length - 1].id));
    const page = await get<Log[]>(`/api/admin/logs?${q}`);
    if (ticket !== logTicket) return;
    if (older) logs.push(...page);
    else if (page.length && logs.some((l) => l.id === page[page.length - 1].id)) logs = [...page, ...logs.filter((l) => l.id < page[page.length - 1].id)];
    else logs = page;
    if (older || logs.length <= 100) $('more').hidden = page.length < 100;
    drawLogs();
  });
  const select = (id: string) => {
    selected = id === selected ? '' : id;
    const p = players.find((x) => x.id === selected);
    $('log-title').textContent = p ? `Log ${p.name}` : 'Log semua pemain';
    $('all').hidden = !p;
    logs = [];
    drawRows();
    void loadLogs();
  };

  $('out').onclick = () => void logout().then(() => location.reload());
  $('q').oninput = drawRows;
  $('type').onchange = () => { logs = []; void loadLogs(); };
  $('all').onclick = () => select(selected);
  $('more').onclick = () => void loadLogs(true);
  const pick = (e: Event) => { const id = ((e.target as HTMLElement).closest('[data-player]') as HTMLElement | null)?.dataset.player; if (id) select(id); };
  $('rows').addEventListener('click', pick);
  $('rows').addEventListener('keydown', (e) => { if (e.key === 'Enter') pick(e); });
  addEventListener('resize', drawLive);

  void loadPlayers().then(loadLive);
  void loadLogs();
  setInterval(() => { if (!document.hidden) { void loadLive(); void loadLogs(); } }, LIVE_MS);
  setInterval(() => { if (!document.hidden) void loadPlayers(); }, PLAYERS_MS);
  // tata letak kota diambil dari dunia 3D yang sama dengan game, jadi peta selalu cocok
  void import('../world/city').then(({ buildCity }) => { rects = buildCity().map; drawLive(); });
}

start().catch(() => { root.innerHTML = '<div class="panel login"><h1>Server belum bisa dihubungi</h1><p>Muat ulang halaman ini sebentar lagi.</p></div>'; });
