import type { DLine, Option } from '../game/data/missions';

export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

const svg = (body: string) => `<svg viewBox="0 0 32 32" fill="none" stroke="#1d1a2b" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
export const ICON = {
  list: svg('<path d="M10 8h16M10 16h16M10 24h16"/><circle cx="5" cy="8" r="1.6" fill="#1d1a2b"/><circle cx="5" cy="16" r="1.6" fill="#1d1a2b"/><circle cx="5" cy="24" r="1.6" fill="#1d1a2b"/>'),
  music: svg('<path d="M12 24V7l14-3v17" fill="none"/><ellipse cx="8.5" cy="24" rx="3.8" ry="3" fill="#1d1a2b"/><ellipse cx="22.5" cy="21" rx="3.8" ry="3" fill="#1d1a2b"/>'),
  shirt: svg('<path d="M11 4l-7 4 3 6 3-1.5V28h12V12.5l3 1.5 3-6-7-4c-1 2.5-3 3.5-5 3.5S12 6.5 11 4z" fill="#9fc5e8"/>'),
  book: svg('<path d="M4 6c4-1 8-1 12 2 4-3 8-3 12-2v20c-4-1-8-1-12 2-4-3-8-3-12-2z" fill="#f3e2b8"/><path d="M16 8v20"/>'),
  map: svg('<path d="M4 8l7-3 10 3 7-3v19l-7 3-10-3-7 3z" fill="#c7f0c2"/><path d="M11 5v19M21 8v19"/>'),
  gear: svg('<circle cx="16" cy="16" r="4.5"/><path d="M16 3v4M16 25v4M3 16h4M25 16h4M6.8 6.8l2.8 2.8M22.4 22.4l2.8 2.8M6.8 25.2l2.8-2.8M22.4 9.6l2.8-2.8"/>'),
  speaker: svg('<path d="M5 12h5l7-6v20l-7-6H5z" fill="#1d1a2b"/><path d="M21 11c2 2 2 8 0 10M24 8c4 4 4 12 0 16"/>'),
  jump: svg('<path d="M16 26V8M8 15l8-8 8 8"/>'),
  hand: svg('<path d="M10 17V8a2 2 0 014 0v7M14 14V6a2 2 0 014 0v8M18 14V8a2 2 0 014 0v10c0 6-4 10-9 10-4 0-6-3-8-6l-2-4a2 2 0 013-2l3 3"/>'),
  run: svg('<circle cx="20" cy="5" r="2.6" fill="#1d1a2b"/><path d="M8 14l5-4 6 1 3 6 5 1M13 10l-2 9-5 6M19 17l-3 6 4 5"/>'),
  car: svg('<path d="M4 20v-4l4-1 4-6h9l4 6 3 1v4z" fill="#f4b41a"/><path d="M13 15h10"/><circle cx="10" cy="21" r="3" fill="#fffdf6"/><circle cx="23" cy="21" r="3" fill="#fffdf6"/>'),
  people: svg('<circle cx="11" cy="10" r="4.5" fill="#9fc5e8"/><circle cx="22" cy="12" r="3.8" fill="#f4b41a"/><path d="M3 26c0-6 4-9 8-9s8 3 8 9z" fill="#9fc5e8"/><path d="M21 19c5-1 8 2 8 7h-7"/>'),
  coin: '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="#f4c430" stroke="#1d1a2b" stroke-width="2.2"/><path d="M12 7v10M9.5 9.5h4a1.8 1.8 0 010 3.5h-3a1.8 1.8 0 000 3.5h4" stroke="#1d1a2b" stroke-width="1.8" fill="none"/></svg>',
  arrow: '<svg viewBox="0 0 40 40" width="40" height="40" aria-hidden="true"><path d="M20 4l10 26-10-6-10 6z" fill="#e9a23b" stroke="#1d1a2b" stroke-width="2.6" stroke-linejoin="round"/></svg>',
};

export interface Speaker { name: string; role?: string; seed: number }

export class Hud {
  root: HTMLElement;
  private el: Record<string, HTMLElement> = {};
  showId = false;
  dialogOpen = false;
  private promptHtml = '';
  private advance: (() => void) | null = null;
  private choiceHandler: ((i: number) => void) | null = null;
  onSpeak: (text: string, seed: number) => void = () => {};
  /** sebuah kalimat mulai diucapkan `who` */
  onLine: (who: string, text: string) => void = () => {};
  onUiClick: () => void = () => {};

  constructor(root: HTMLElement) {
    this.root = root;
    root.insertAdjacentHTML('beforeend', `
      <div id="hud" class="fixed inset-0 pointer-events-none z-10" style="display:none">
        <div class="absolute left-3 top-3 flex flex-col gap-2 pointer-events-auto" style="max-width:min(300px,60vw)">
          <div class="paper px-3 py-2 flex items-center gap-3">
            <div class="font-head text-[22px] leading-none" id="lvl">Lv 1</div>
            <div class="flex-1"><div class="bar"><i id="xpbar" style="width:0%"></i></div><div class="text-[14px] opacity-70" id="xptext">0 / 100 XP</div></div>
            <div class="flex items-center gap-1 text-[20px]">${ICON.coin}<span id="coins">0</span></div>
          </div>
          <div class="paper px-3 py-1 text-[16px]" id="zone"></div>
          <div id="parcels" class="flex flex-col gap-2 mt-1"></div>
          <div id="vnote"></div>
        </div>
        <div class="absolute left-1/2 top-3 -translate-x-1/2 flex flex-col items-center" id="compass-wrap" style="display:none">
          <div class="compass" id="compass">${ICON.arrow}</div>
          <div class="paper px-2 text-[15px]" id="compass-label"></div>
          <div class="paper" id="goal" style="display:none"></div>
          <div class="paper" id="ride-chip" style="display:none"><span id="ride-arrow">${ICON.arrow}</span><span id="ride-label"></span></div>
        </div>
        <div class="absolute right-3 top-3 flex items-start gap-3 pointer-events-auto">
          <div id="checklist" class="paper paper-tilt"></div>
          <button class="icon-btn" id="btn-list" title="Checklist (Q)" aria-label="Checklist">${ICON.list}</button>
        </div>
        <div class="absolute right-3 bottom-3 flex flex-col gap-3 pointer-events-auto" id="side-btns">
          <button class="icon-btn" id="btn-music" title="Music" aria-label="Music">${ICON.music}</button>
          <button class="icon-btn" id="btn-wardrobe" title="Wardrobe (B)" aria-label="Wardrobe">${ICON.shirt}</button>
          <button class="icon-btn" id="btn-notebook" title="Notebook (N)" aria-label="Notebook">${ICON.book}</button>
          <button class="icon-btn" id="btn-map" title="Map (M)" aria-label="Map">${ICON.map}</button>
          <button class="icon-btn" id="btn-dance" title="Dance · Joget (J)" aria-label="Dance" aria-expanded="false" aria-controls="dance-menu"><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#1d1a2b" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="13" cy="4" r="2.2"/><path d="M5 5l4 4h6l4-4M12 9l-1 5 4 3-1 5M11 14l-5 2 1 5"/></svg></button>
          <button class="icon-btn" id="btn-settings" title="Settings" aria-label="Settings">${ICON.gear}</button>
        </div>
        <div class="paper pointer-events-auto" id="dance-menu" role="group" aria-label="Gaya joget" hidden></div>
        <div class="pointer-events-auto" id="prompt" style="display:none"></div>
        <div class="absolute right-24 bottom-6 flex gap-3 pointer-events-auto" id="touch-btns" style="display:none">
          <button class="icon-btn" id="btn-ride" style="display:none" aria-label="Vehicle" title="Vehicle (G)">${ICON.car}<span class="kbd">G</span></button>
          <button class="icon-btn" id="btn-invite" style="display:none" aria-label="Invite a rider" title="Invite players to ride · Ajak menumpang (H)">${ICON.people}<span class="kbd">H</span></button>
          <button class="icon-btn" id="btn-run" aria-label="Run">${ICON.run}<span class="kbd">Shift</span></button>
          <button class="icon-btn" id="btn-act" aria-label="Interact">${ICON.hand}<span class="kbd" id="kbd-act">F</span></button>
          <button class="icon-btn" id="btn-jump" aria-label="Jump">${ICON.jump}<span class="kbd">Spasi</span></button>
        </div>
        <div class="absolute left-1/2 -translate-x-1/2 flex flex-col items-center gap-2" id="toasts"></div>
        <div class="paper pointer-events-auto" id="invite" style="display:none"></div>
        <div class="absolute left-1/2 -translate-x-1/2 bottom-3 pointer-events-auto" id="dialog-wrap" style="display:none">
          <div id="dialog" class="paper"></div>
        </div>
        <div id="keys-help" style="display:none"></div>
      </div>
      <div id="joy-base"><div id="joy-knob"></div></div>
      <div id="modal-root"></div>
    `);
    for (const id of ['hud', 'lvl', 'xpbar', 'xptext', 'coins', 'zone', 'parcels', 'vnote', 'compass-wrap', 'compass', 'compass-label', 'goal', 'ride-chip', 'ride-arrow', 'ride-label', 'invite', 'btn-invite', 'checklist', 'prompt', 'toasts', 'dialog-wrap', 'dialog', 'modal-root', 'touch-btns', 'keys-help', 'side-btns'])
      this.el[id] = document.getElementById(id)!;
    this.el.dialog.addEventListener('click', (e) => {
      const t = e.target as HTMLElement;
      if (t.closest('[data-act="speak"]')) { this.onSpeak((this.el.dialog.dataset.text ?? ''), Number(this.el.dialog.dataset.seed ?? 0)); return; }
      if (t.closest('[data-act="id"]')) { this.showId = !this.showId; this.el.dialog.querySelector('.id-line')?.toggleAttribute('hidden', !this.showId); t.closest('[data-act="id"]')!.classList.toggle('on', this.showId); return; }
      const opt = t.closest('[data-opt]') as HTMLElement | null;
      if (opt && this.choiceHandler) { this.choiceHandler(Number(opt.dataset.opt)); return; }
      if (this.advance && !this.choiceHandler) this.advance();
    });
  }

  /** daftar gaya joget; `on` = gaya yang sedang dimainkan */
  setDance(open: boolean, styles: { id: string; name: string; note: string }[], on: string | null): void {
    const m = this.get('dance-menu');
    m.hidden = !open;
    if (open) m.innerHTML = `<div class="font-head text-[20px] leading-none">Dance! <span class="opacity-70 text-[16px]">Pilih gaya joget</span></div><div class="dance-list">${styles.map((s) => `<button class="ink-btn${s.id === on ? ' primary' : ''}" data-dance="${s.id}" title="${s.note}" aria-pressed="${s.id === on}">${s.name}</button>`).join('')}${on ? '<button class="ink-btn" data-dance="">Berhenti</button>' : ''}</div>`;
    const b = this.get('btn-dance');
    b.classList.toggle('on', open || !!on);
    b.setAttribute('aria-expanded', String(open));
  }

  get(id: string): HTMLElement { return this.el[id] ?? document.getElementById(id)!; }

  show(): void { this.el.hud.style.display = ''; }

  setTouch(on: boolean): void {
    this.el['touch-btns'].style.display = 'flex';
    this.el['touch-btns'].classList.toggle('desk', !on);
    this.el['keys-help'].style.display = 'none';
  }

  setStats(level: number, cur: number, next: number, coins: number): void {
    this.el.lvl.textContent = `Lv ${level}`;
    this.el.xpbar.style.width = `${Math.min(100, (cur / next) * 100)}%`;
    this.el.xptext.textContent = `${cur} / ${next} XP`;
    this.el.coins.textContent = String(coins);
  }

  /** keterangan tombol bawah dihapus; hanya label kecil tombol bicara yang diperbarui */
  setKeysHelp(talkKey: string): void { const k = document.getElementById('kbd-act'); if (k) k.textContent = talkKey; }
  setZone(html: string): void { this.el.zone.innerHTML = html; }

  setChecklist(html: string): void { this.el.checklist.innerHTML = html; }
  toggleChecklist(force?: boolean): boolean {
    const hidden = this.el.checklist.classList.toggle('hidden-panel', force === undefined ? undefined : !force);
    return !hidden;
  }

  setPrompt(key: string | null, text = ''): void {
    const p = this.el.prompt;
    const on = !!key && !this.dialogOpen;
    p.style.display = on ? '' : 'none';
    this.el.hud.classList.toggle('has-prompt', on); // di HP: chat bergeser naik memberi tempat
    if (!on) { this.promptHtml = ''; return; }
    const html = `<button class="paper" id="prompt-btn"><span class="prompt-key">${esc(key!)}</span><span>${esc(text)}</span></button>`;
    if (html !== this.promptHtml) { this.promptHtml = html; p.innerHTML = html; this.el.hud.style.setProperty('--prompt-h', `${p.offsetHeight}px`); }
  }

  setParcels(list: { label: string; labelId: string }[], hints: boolean): void {
    this.el.parcels.innerHTML = list.map((p) => `<div class="tag">${esc(p.label)}${hints ? `<div class="text-[14px] mt-1 opacity-70 italic">${esc(p.labelId)}</div>` : ''}</div>`).join('');
  }

  setVoiceNote(html: string): void { this.el.vnote.innerHTML = html; }

  setCompass(angle: number | null, label = ''): void {
    this.el['compass-wrap'].style.display = 'flex';
    this.el.compass.style.display = angle === null ? 'none' : '';
    this.el['compass-label'].style.display = label ? '' : 'none';
    if (angle !== null) this.el.compass.style.transform = `rotate(${angle}rad)`;
    this.el['compass-label'].textContent = label;
  }

  private goalHtml = '';
  /** keterangan langkah misi (Inggris + Indonesia) di bawah panah */
  setGoal(html: string): void {
    if (html === this.goalHtml) return;
    this.goalHtml = html;
    this.el.goal.innerHTML = html;
    this.el.goal.style.display = html ? '' : 'none';
  }

  /** arah ke kendaraan milik pemain yang sedang terparkir */
  setRideChip(angle: number | null, label = ''): void {
    this.el['ride-chip'].style.display = angle === null ? 'none' : '';
    if (angle === null) return;
    this.el['ride-arrow'].style.transform = `rotate(${angle}rad)`;
    this.el['ride-label'].textContent = label;
  }

  private inviteTimer = 0;
  /** ajakan menumpang dari pemain lain; `null` = tutup */
  setInvite(html: string | null, ms = 0, onAnswer: (yes: boolean) => void = () => {}): void {
    const p = this.el.invite;
    clearTimeout(this.inviteTimer);
    p.style.display = html ? '' : 'none';
    this.answer = html ? (yes) => { this.setInvite(null); onAnswer(yes); } : null;
    if (!html) return;
    p.innerHTML = `<div>${html}</div><div class="flex gap-2 mt-2"><button class="ink-btn primary" data-yes>Naik (Y)</button><button class="ink-btn" data-no>Tidak (X)</button></div>`;
    p.onclick = (e) => { const t = e.target as HTMLElement; if (t.closest('[data-yes]')) this.answer?.(true); else if (t.closest('[data-no]')) this.answer?.(false); };
    this.inviteTimer = window.setTimeout(() => this.answer?.(false), ms);
  }
  /** menjawab ajakan lewat keyboard */
  answer: ((yes: boolean) => void) | null = null;

  toast(html: string, ms = 2600): void {
    const t = document.createElement('div');
    t.className = 'paper toast';
    t.innerHTML = html;
    // selalu di bawah panah & keterangan misi
    const c = this.el['compass-wrap'].getBoundingClientRect();
    this.el.toasts.style.top = `${c.height && c.top < innerHeight / 3 ? Math.max(96, c.bottom + 8) : 172}px`;
    this.el.toasts.appendChild(t);
    setTimeout(() => t.remove(), ms);
    while (this.el.toasts.children.length > 4) this.el.toasts.firstElementChild!.remove();
  }

  // ---------- dialog ----------
  private renderLine(sp: Speaker, line: DLine, extra = ''): void {
    const d = this.el.dialog;
    d.dataset.text = line[0];
    d.dataset.seed = String(sp.seed);
    d.innerHTML = `
      <div class="flex items-center justify-between gap-2 flex-wrap">
        <div><span class="name">${esc(sp.name)}</span>${sp.role ? `<span class="role">${esc(sp.role)}</span>` : ''}</div>
        <div class="flex gap-2"><button class="mini" data-act="speak" aria-label="Listen">${ICON.speaker.replace('<svg', '<svg width="20" height="20"')}</button><button class="mini ${this.showId ? 'on' : ''}" data-act="id" title="Terjemahan Indonesia">ID</button></div>
      </div>
      <div class="mt-1">${esc(line[0])}</div>
      <div class="id-line" ${this.showId ? '' : 'hidden'}>${esc(line[1])}</div>
      ${extra}`;
  }

  async say(sp: (line: DLine) => Speaker, lines: DLine[], autoVoice: boolean): Promise<void> {
    this.openDialog();
    for (const line of lines) {
      const s = sp(line);
      this.renderLine(s, line, `<div class="text-right text-[15px] opacity-60 mt-1">tap / E ▸</div>`);
      this.onLine(s.name, line[0]);
      if (autoVoice) this.onSpeak(line[0], s.seed);
      await new Promise<void>((res) => { this.advance = () => { this.onUiClick(); res(); }; });
    }
    this.advance = null;
    this.closeDialog();
  }

  /**
   * Pilihan ganda sebagai JAWABAN KARAKTER: setiap opsi tampil sebagai balon ucapan
   * Wira. Setelah dipilih, Wira mengucapkannya (teks + suara), lalu lawan bicara menanggapi.
   */
  async choose(
    s: Speaker, q: DLine, options: Option[], autoVoice: boolean,
    onWrong: (o: Option) => void, onRight: (o: Option, firstTry: boolean) => void,
    ans?: { who: Speaker; fmt?: (t: string) => string; onSay?: (text: string) => void },
  ): Promise<void> {
    this.openDialog();
    let tries = 0;
    const fmt = ans?.fmt ?? ((t: string) => t);
    const order = options.map((_, i) => i);
    for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
    const render = (feedback = '', bad = -1) => {
      const who = ans?.who.name ?? 'You';
      const head = `<div class="answer-head"><span class="ava">${esc(who.slice(0, 1))}</span>What does <b>${esc(who)}</b> say? <span class="opacity-60">· Pilih jawaban ${esc(who)}</span></div>`;
      const btns = order.map((oi, k) => `<button class="say-btn ${oi === bad ? 'bad' : ''}" data-opt="${oi}"><span class="num">${k + 1}</span><span>“${esc(fmt(options[oi].t))}”</span></button>`).join('');
      this.renderLine(s, q, `${feedback}${head}<div class="say-list">${btns}</div>`);
    };
    render();
    this.onLine(s.name, q[0]);
    if (autoVoice) this.onSpeak(q[0], s.seed);
    await new Promise<void>((resolve) => {
      const handler = (i: number) => {
        const o = options[i];
        tries++;
        this.choiceHandler = null; // cegah klik ganda selama Wira berbicara
        const said = fmt(o.t);
        if (ans) {
          this.renderLine(ans.who, [said, 'Jawaban ' + ans.who.name], `<div class="text-right text-[15px] opacity-60 mt-1">…</div>`);
          this.onLine(ans.who.name, said);
          if (autoVoice) this.onSpeak(said, ans.who.seed);
          ans.onSay?.(said);
        }
        setTimeout(() => {
          if (o.ok) {
            onRight(o, tries === 1);
            resolve();
          } else {
            this.onLine(s.name, o.r[0]);
            onWrong(o);
            render(`<div class="card mt-2 text-[17px]" style="background:#fff1f0"><b>${esc(s.name)}:</b> ${esc(o.r[0])}<div class="text-[15px] italic opacity-70">${esc(o.r[1])}</div></div>`, i);
            this.choiceHandler = handler;
          }
        }, ans ? Math.min(2600, 900 + said.length * 28) : 0);
      };
      this.choiceHandler = handler;
    });
    this.choiceHandler = null;
    this.closeDialog();
  }

  /** dipanggil dari keyboard: E/Spasi = lanjut, 1-3 = pilih */
  key(k: string): boolean {
    if (!this.dialogOpen) return false;
    if (this.choiceHandler && /^[1-4]$/.test(k)) {
      const btn = this.el.dialog.querySelectorAll('[data-opt]')[Number(k) - 1] as HTMLElement | undefined;
      btn?.click();
      return true;
    }
    if (this.advance && (k === 'e' || k === 'f' || k === ' ' || k === 'enter')) { this.advance(); return true; }
    return true;
  }

  private openDialog(): void { this.dialogOpen = true; this.el['dialog-wrap'].style.display = ''; this.setPrompt(null); }
  private closeDialog(): void { this.dialogOpen = false; this.el['dialog-wrap'].style.display = 'none'; }

  // ---------- modal ----------
  modal(html: string, onClick?: (t: HTMLElement, close: () => void) => void): () => void {
    const root = this.el['modal-root'];
    root.innerHTML = `<div class="modal-wrap"><div class="modal paper" role="dialog">${html}</div></div>`;
    const close = () => { root.innerHTML = ''; };
    root.firstElementChild!.addEventListener('click', (e) => {
      const t = e.target as HTMLElement;
      if (t.classList.contains('modal-wrap') || t.closest('[data-close]')) { this.onUiClick(); close(); return; }
      onClick?.(t, close);
    });
    return close;
  }
  get modalOpen(): boolean { return this.el['modal-root'].childElementCount > 0; }
  closeModal(): void { this.el['modal-root'].innerHTML = ''; }
}
