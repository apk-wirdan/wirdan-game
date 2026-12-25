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
  level: number | null; missions_done: number | null; blocked: number;
}
interface Blocked { sub: string; email: string; name: string | null }
interface Log { id: number; player_id: string; name: string; email: string | null; at: number; type: string; detail: string | null; original: string | null; zone: ZoneId | null; x: number | null; z: number | null }

const root = document.getElementById('admin')!;
const LIVE_MS = 5000;
const PLAYERS_MS = 30_000;

const when = (t: number | null) => (t ? new Date(t).toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—');
const zoneName = (z: string | null) => ZONES[z as ZoneId]?.nameId ?? '—';
const place = (x: number, z: number, zone: string | null) => `${zoneName(zone)}<small>x ${Math.round(x)}, z ${Math.round(z)}</small>`;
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
  lapor: (l) => `🚩 <b>dilaporkan</b>: ${esc(l.detail ?? '')}`,
  chat: (l) => `💬 ${esc(l.detail ?? '')}${l.original ? `<span class="orig">Teks asli: ${esc(l.original)}</span>` : ''}`,
};

class SignedOut extends Error {}
async function get<T>(path: string, method = 'GET'): Promise<T> {
  const r = await fetch(path, { method, cache: 'no-store' });
  if (r.status === 401 || r.status === 403) throw new SignedOut();
  if (!r.ok) throw new Error((await r.json().catch(() => null) as { error?: string } | null)?.error ?? `Server menjawab ${r.status}`);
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
    <header><h1>Panel Admin</h1><div><span class="muted">${esc(email)}</span><button id="chat-clear" class="danger">🧹 Bersihkan chat</button><a class="btn" href="/">Ke game</a><button id="out">Keluar</button></div></header>
    <p id="err" class="err" role="alert" hidden></p>
    <p id="note" class="on" role="status" hidden></p>
    <section class="panel"><div class="head"><h2>Pemain <span class="muted" id="count"></span></h2>
      <input id="q" type="search" placeholder="Cari nama, email, alamat" aria-label="Cari pemain"></div>
      <div class="scroll"><table><thead><tr><th>Pemain</th><th>Umur</th><th>Alamat</th><th>Status</th><th>Lokasi</th><th>Misi terakhir</th><th>Kemajuan</th><th>Tindakan</th></tr></thead><tbody id="rows"></tbody></table></div></section>
    <section class="panel" id="blocked-box" hidden><div class="head"><h2>Akun diblokir <span class="muted" id="blocked-count"></span></h2></div><ul class="logs" id="blocked"></ul></section>
    <div class="cols">
      <section class="panel"><div class="head"><h2>Lokasi pemain</h2></div><canvas id="map"></canvas></section>
      <section class="panel"><div class="head"><h2 id="log-title">Log semua pemain</h2>
        <div class="tools"><button id="all" hidden>Semua pemain</button>
        <select id="type" aria-label="Jenis log"><option value="">Semua</option><option value="misi">Misi</option><option value="chat">Chat</option><option value="lapor">Laporan pemain</option><option value="disensor">Chat disensor</option><option value="pindah">Pindah lokasi</option><option value="masuk">Masuk</option><option value="keluar">Keluar</option><option value="daftar">Daftar</option></select>
        <button id="clear" class="danger" disabled>🧹 Bersihkan log</button></div></div>
        <p id="log-note" class="on" role="status" hidden></p>
        <div id="bio"></div>
        <div class="scroll"><ul class="logs" id="logs"></ul><button id="more" hidden style="margin-top:10px">Muat lebih banyak</button></div></section>
    </div>
    <dialog id="clear-box" class="panel" aria-labelledby="clear-title"><h2 id="clear-title">Bersihkan log</h2>
      <p>Pemain: <b id="clear-who"></b><br>Jenis: <b id="clear-type"></b></p>
      <label>Hapus catatan <select id="clear-days"><option value="0">semuanya</option><option value="7">lebih lama dari 7 hari</option><option value="30">lebih lama dari 30 hari</option><option value="90">lebih lama dari 90 hari</option></select></label>
      <p id="clear-count" aria-live="polite"></p>
      <p class="muted">Yang dihapus hanya catatan log dan tidak bisa dikembalikan. Akun, biodata, koin, dan progres misi tetap ada.</p>
      <div class="tools"><button id="clear-no">Batal</button><button id="clear-yes" class="danger" disabled>Hapus</button></div></dialog>
    <dialog id="ask" class="panel" aria-labelledby="ask-title"><h2 id="ask-title"></h2><p id="ask-text"></p>
      <label id="ask-extra"><input type="checkbox" id="ask-check"> <span id="ask-label"></span></label>
      <p id="ask-err" class="err" role="alert"></p>
      <div class="tools"><button id="ask-no">Batal</button><button id="ask-yes" class="danger"></button></div></dialog>`;
  const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
  let players: Row[] = [];
  let blocked: Blocked[] = [];
  let live = new Map<string, PublicPlayer>();
  let rects: MapRect[] = [];
  let logs: Log[] = [];
  let selected = '';
  /** permintaan log terbaru; jawaban yang lebih lama diabaikan */
  let logTicket = 0;
  let rowsHtml = '';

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
    const html = shown.map((p) => {
      const l = live.get(p.id);
      const current = l?.mission && l.mission !== p.mission_id;
      return `<tr data-player="${esc(p.id)}" tabindex="0" class="${p.id === selected ? 'sel' : ''}">
        <td><b>${esc(p.name)}</b><small>${esc(p.email)}</small><small>Daftar ${when(p.created_at)}</small></td>
        <td>${p.age}</td><td class="address">${esc(p.address)}</td>
        <td>${l ? '<span class="on">● Online</span>' : `<span class="off">Offline</span><small>${when(p.seen_at)}</small>`}${p.blocked ? '<small class="err">⛔ Diblokir</small>' : ''}</td>
        <td>${l ? place(l.x, l.z, zoneAt(l.x, l.z, l.y)) : p.x !== null && p.z !== null ? place(p.x, p.z, p.zone) : '—'}</td>
        <td>${current ? mission(l!.mission, l!.step, false, null) : mission(p.mission_id, l?.step ?? p.mission_step ?? 0, p.mission_state === 'done', p.mission_at)}</td>
        <td>Lv ${p.level ?? 1}<small>${p.missions_done ?? 0} misi selesai</small></td>
        <td><div class="tools"><button data-act="${p.blocked ? 'unblock' : 'block'}">${p.blocked ? 'Buka blokir' : 'Blokir'}</button><button data-act="delete" class="danger">Hapus</button></div></td></tr>`;
    }).join('') || `<tr><td colspan="8" class="muted">${players.length ? 'Tidak ada pemain yang cocok.' : 'Belum ada pemain yang mendaftar.'}</td></tr>`;
    // hanya digambar ulang bila berubah, supaya tombol yang sedang ditekan tidak terganti
    if (html !== rowsHtml) $('rows').innerHTML = rowsHtml = html;
  };
  /** posisi sekarang (online) atau terakhir (offline) di dalam kota */
  const spot = (p: Row) => {
    const l = live.get(p.id);
    if (l) return { x: l.x, z: l.z, zone: zoneAt(l.x, l.z, l.y) as string };
    return p.x !== null && p.z !== null ? { x: p.x, z: p.z, zone: p.zone } : null;
  };
  const drawLive = () => {
    const p = players.find((x) => x.id === selected);
    drawMap($<HTMLCanvasElement>('map'), rects, null, 0, p ? spot(p) : null, [...live.values()]);
  };
  /** kartu biodata pemain yang dipilih, di atas log-nya */
  const drawBio = () => {
    const p = players.find((x) => x.id === selected);
    if (!p) { $('bio').innerHTML = ''; return; }
    const at = spot(p), on = live.has(p.id);
    const row = (k: string, v: string) => `<dt>${k}</dt><dd>${v}</dd>`;
    $('bio').innerHTML = `<dl class="bio">${row('Nama', esc(p.name))}${row('Email', esc(p.email))}${row('Umur', `${p.age} tahun`)}${row('Alamat', esc(p.address))}
      ${row('Terdaftar', when(p.created_at))}${row('Status', on ? '<span class="on">● Online</span>' : `Offline, terakhir ${when(p.seen_at)}`)}
      ${row(on ? 'Lokasi sekarang' : 'Lokasi terakhir', at ? `${place(at.x, at.z, at.zone)}<small>Ditandai ★ di peta</small>` : 'Belum pernah masuk kota')}</dl>`;
  };
  const drawLogs = () => {
    $<HTMLButtonElement>('clear').disabled = !logs.length;
    $('logs').innerHTML = logs.map((l) => `<li><time>${when(l.at)}</time><button class="who" data-player="${esc(l.player_id)}" title="Lihat biodata">${esc(l.name)}</button> ${LOG_TEXT[l.type]?.(l) ?? esc(l.type)}
      <small>${l.email ? `✉ ${esc(l.email)}` : ''}${l.x !== null && l.z !== null ? ` · 📍 ${zoneName(l.zone)} (x ${Math.round(l.x)}, z ${Math.round(l.z)})` : ''}</small></li>`).join('') || '<li class="muted">Belum ada catatan.</li>';
  };

  const loadPlayers = () => guard(async () => {
    [players, blocked] = await Promise.all([get<Row[]>('/api/admin/players'), get<Blocked[]>('/api/admin/blocked')]);
    drawRows();
    drawBio();
    $('blocked-box').hidden = !blocked.length;
    $('blocked-count').textContent = String(blocked.length);
    $('blocked').innerHTML = blocked.map((b) => `<li class="blocked"><span><b>${esc(b.name ?? 'Data sudah dihapus')}</b><small>✉ ${esc(b.email)}</small></span><button data-sub="${esc(b.sub)}">Buka blokir</button></li>`).join('');
  });
  const loadLive = () => guard(async () => {
    live = new Map((await get<PublicPlayer[]>('/api/admin/live')).map((p) => [p.id, p]));
    if ([...live.keys()].some((id) => !players.some((p) => p.id === id))) await loadPlayers();
    drawRows();
    drawBio();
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
    drawBio();
    drawLive();
    void loadLogs();
  };

  // ---------- bersihkan log (sesuai pemain & jenis yang sedang ditampilkan) ----------
  const box = $<HTMLDialogElement>('clear-box'), yes = $<HTMLButtonElement>('clear-yes'), days = $<HTMLSelectElement>('clear-days');
  /** saringan saat dialog dibuka, supaya yang dihapus persis yang tertulis di dialog */
  let clearing = { player: '', type: '', upto: '' };
  let countTicket = 0;
  const clearQuery = () => new URLSearchParams({ ...clearing, days: days.value });
  const countClear = async () => {
    const ticket = ++countTicket;
    yes.disabled = true;
    $('clear-count').textContent = 'Menghitung…';
    try {
      const { count } = await get<{ count: number }>(`/api/admin/logs/count?${clearQuery()}`);
      if (ticket !== countTicket) return;
      $('clear-count').innerHTML = count ? `<b>${count.toLocaleString('id-ID')} catatan</b> akan dihapus.` : 'Tidak ada catatan yang cocok.';
      yes.textContent = count ? `Hapus ${count.toLocaleString('id-ID')} catatan` : 'Hapus';
      yes.disabled = !count;
    } catch (e) {
      if (e instanceof SignedOut) { location.reload(); return; }
      if (ticket === countTicket) $('clear-count').textContent = `Gagal menghitung (${(e as Error).message}). Tutup lalu coba lagi.`;
    }
  };
  $('clear').onclick = () => {
    if (!logs.length) return;
    const type = $<HTMLSelectElement>('type');
    clearing = { player: selected, type: type.value, upto: String(logs[0].id) };
    $('clear-who').textContent = players.find((p) => p.id === selected)?.name ?? 'semua pemain';
    $('clear-type').textContent = type.value ? type.selectedOptions[0].text : 'semua jenis';
    $('log-note').hidden = true;
    days.value = '0';
    box.showModal();
    void countClear();
  };
  days.onchange = () => void countClear();
  $('clear-no').onclick = () => box.close();
  yes.onclick = async () => {
    yes.disabled = days.disabled = true;
    try {
      const { deleted } = await get<{ deleted: number }>(`/api/admin/logs?${clearQuery()}`, 'DELETE');
      box.close();
      $('log-note').textContent = `${deleted.toLocaleString('id-ID')} catatan log dihapus.`;
      $('log-note').hidden = false;
      logs = [];
      await loadLogs();
    } catch (e) {
      if (e instanceof SignedOut) { location.reload(); return; }
      $('clear-count').textContent = `Log gagal dihapus (${(e as Error).message}). Coba lagi.`;
      yes.disabled = false;
    } finally { days.disabled = false; }
  };

  // ---------- hapus / blokir pemain & bersihkan chat ----------
  const note = (text: string) => { $('note').textContent = text; $('note').hidden = false; };
  const askBox = $<HTMLDialogElement>('ask'), askYes = $<HTMLButtonElement>('ask-yes'), askCheck = $<HTMLInputElement>('ask-check');
  /** dialog konfirmasi; `text` & `check` boleh HTML yang sudah aman, `run` mengembalikan pesan sukses */
  const ask = (o: { title: string; text: string; yes: string; check?: string; checked?: boolean; run: (checked: boolean) => Promise<string> }) => {
    $('ask-title').textContent = o.title;
    $('ask-text').innerHTML = o.text;
    $('ask-extra').hidden = !o.check;
    $('ask-label').innerHTML = o.check ?? '';
    askCheck.checked = !!o.checked;
    $('ask-err').textContent = $('note').textContent = '';
    askYes.textContent = o.yes;
    askYes.disabled = false;
    askYes.onclick = async () => {
      askYes.disabled = true;
      try {
        note(await o.run(!!o.check && askCheck.checked));
        askBox.close();
      } catch (e) {
        if (e instanceof SignedOut) { location.reload(); return; }
        $('ask-err').textContent = `Gagal: ${(e as Error).message}`;
        askYes.disabled = false;
      }
    };
    askBox.showModal();
  };
  $('ask-no').onclick = () => askBox.close();
  const refresh = async () => { logs = []; await Promise.all([loadPlayers(), loadLogs()]); await loadLive(); };
  const unblock = (sub: string, name: string) => ask({
    title: 'Buka blokir', text: `<b>${esc(name)}</b> akan bisa masuk ke game lagi.`, yes: 'Buka blokir',
    run: async () => { await get(`/api/admin/blocked?sub=${encodeURIComponent(sub)}`, 'DELETE'); await refresh(); return `Blokir ${name} sudah dibuka.`; },
  });
  const act = (kind: string, p: Row) => {
    const who = `<b>${esc(p.name)}</b> (${esc(p.email)})`, url = `/api/admin/players/${p.id}`;
    if (kind === 'unblock') {
      const b = blocked.find((x) => x.email === p.email);
      if (b) unblock(b.sub, p.name);
    } else if (kind === 'block') ask({
      title: 'Blokir pemain', yes: 'Blokir',
      text: `${who} langsung dikeluarkan dari game dan tidak bisa masuk lagi sampai blokir dibuka. Data dan progresnya tetap disimpan.`,
      run: async () => { await get(`${url}/block`, 'POST'); await refresh(); return `${p.name} sudah diblokir.`; },
    });
    else ask({
      title: 'Hapus pemain', yes: 'Hapus permanen',
      text: `Biodata, koin, kostum, progres misi, log, dan cadangan save milik ${who} dihapus permanen dan tidak bisa dikembalikan.`,
      check: 'Blokir juga, supaya akun ini tidak bisa mendaftar lagi', checked: !!p.blocked,
      run: async (block) => {
        await get(`${url}${block ? '?block=1' : ''}`, 'DELETE');
        if (selected === p.id) select(p.id);
        await refresh();
        return `${p.name} sudah dihapus${block ? ' dan diblokir' : ''}.`;
      },
    });
  };
  $('blocked').onclick = (e) => {
    const b = blocked.find((x) => x.sub === (e.target as HTMLElement).closest<HTMLElement>('[data-sub]')?.dataset.sub);
    if (b) unblock(b.sub, b.name ?? b.email);
  };
  $('chat-clear').onclick = () => guard(async () => {
    const n = await get<{ game: number; log: number }>('/api/admin/chat');
    ask({
      title: 'Bersihkan chat', yes: 'Bersihkan',
      text: `<b>${n.game} pesan</b> di kotak chat game dihapus, juga dari layar semua pemain yang online.`,
      check: `Hapus juga <b>${n.log.toLocaleString('id-ID')} catatan chat</b> di log admin (tidak bisa dikembalikan)`, checked: true,
      run: async (log) => {
        const r = await get<{ game: number; log: number }>(`/api/admin/chat${log ? '?log=1' : ''}`, 'DELETE');
        await refresh();
        return `Chat dibersihkan: ${r.game} pesan di game${log ? ` dan ${r.log.toLocaleString('id-ID')} catatan di log` : ''}.`;
      },
    });
  });

  $('out').onclick = () => void logout().then(() => location.reload());
  $('q').oninput = drawRows;
  $('type').onchange = () => { logs = []; void loadLogs(); };
  $('all').onclick = () => select(selected);
  $('more').onclick = () => void loadLogs(true);
  const pick = (e: Event) => {
    const btn = (e.target as HTMLElement).closest<HTMLElement>('[data-act]');
    if (btn) {
      const p = players.find((x) => x.id === btn.closest<HTMLElement>('[data-player]')!.dataset.player);
      if (p && e.type === 'click') act(btn.dataset.act!, p); // Enter pada tombol sudah menghasilkan klik
      return;
    }
    const id = ((e.target as HTMLElement).closest('[data-player]') as HTMLElement | null)?.dataset.player;
    if (id) select(id);
  };
  $('rows').addEventListener('click', pick);
  $('rows').addEventListener('keydown', (e) => { if (e.key === 'Enter') pick(e); });
  // klik nama di log = buka biodatanya (tetap terbuka bila sudah dipilih)
  $('logs').addEventListener('click', (e) => {
    const id = (e.target as HTMLElement).closest<HTMLElement>('[data-player]')?.dataset.player;
    if (id && id !== selected) select(id);
  });
  addEventListener('resize', drawLive);

  void loadPlayers().then(loadLive);
  void loadLogs();
  setInterval(() => { if (!document.hidden) { void loadLive(); void loadLogs(); } }, LIVE_MS);
  setInterval(() => { if (!document.hidden) void loadPlayers(); }, PLAYERS_MS);
  // tata letak kota diambil dari dunia 3D yang sama dengan game, jadi peta selalu cocok
  void import('../world/city').then(({ buildCity }) => { rects = buildCity().map; drawLive(); });
}

start().catch(() => { root.innerHTML = '<div class="panel login"><h1>Server belum bisa dihubungi</h1><p>Muat ulang halaman ini sebentar lagi.</p></div>'; });
