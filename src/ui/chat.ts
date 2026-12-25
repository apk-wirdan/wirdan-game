import { MAX_CHAT, type ChatMessage } from '../net/protocol';
import { esc } from './hud';

/** Kotak obrolan di kiri bawah. Isi pesan sudah disaring server; di sini hanya ditampilkan. */
export class ChatBox {
  private box: HTMLElement;
  private log: HTMLElement;
  private input: HTMLInputElement;
  private count: HTMLElement;
  private unread = 0;
  /** mengembalikan false bila belum tersambung */
  onSend: (text: string) => boolean = () => false;
  onFocus: () => void = () => {};
  onBlur: () => void = () => {};
  onPlayers: () => void = () => {};
  /** nama pemain lain di chat diketuk */
  onPlayer: (id: string, name: string) => void = () => {};
  /** pesan dari pemain yang diblokir tidak ditampilkan */
  hidden: (id: string) => boolean = () => false;

  constructor(root: HTMLElement, private myId: () => string) {
    root.insertAdjacentHTML('afterbegin', `<div id="chat" class="pointer-events-auto">
      <div class="chat-body paper" id="chat-body">
        <div class="chat-log" id="chat-log" role="log" aria-live="polite"></div>
        <form id="chat-form"><input id="chat-input" class="field" maxlength="${MAX_CHAT}" autocomplete="off" enterkeyhint="send" placeholder="Tulis pesan… (T)" aria-label="Pesan chat"><button class="mini" aria-label="Kirim">➤</button></form>
      </div>
      <div class="flex gap-2">
        <button class="mini" id="btn-chat" aria-expanded="true">💬 Chat <b id="chat-unread" hidden></b></button>
        <button class="mini" id="btn-players">👥 <span id="chat-count">1</span> online</button>
      </div></div>`);
    const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
    this.box = $('chat');
    this.log = $('chat-log');
    this.input = $<HTMLInputElement>('chat-input');
    this.count = $('chat-count');
    $('chat-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const text = this.input.value.trim();
      if (text && !this.onSend(text)) { this.system('Belum tersambung ke server. Pesan belum terkirim.'); return; }
      this.input.value = '';
      this.input.blur();
    });
    this.input.addEventListener('focus', () => this.onFocus());
    this.input.addEventListener('blur', () => this.onBlur());
    this.input.addEventListener('keydown', (e) => { if (e.key === 'Escape') this.input.blur(); });
    this.log.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('.chat-name');
      if (b) this.onPlayer(b.dataset.id!, b.dataset.name!);
    });
    $('btn-chat').addEventListener('click', () => this.toggle());
    $('btn-players').addEventListener('click', () => this.onPlayers());
  }

  toggle(open = this.box.classList.contains('closed')): void {
    this.box.classList.toggle('closed', !open);
    document.getElementById('btn-chat')!.setAttribute('aria-expanded', String(open));
    if (open) { this.unread = 0; this.log.scrollTop = this.log.scrollHeight; }
    this.badge();
  }

  focus(): void { this.toggle(true); this.input.focus(); }
  setCount(n: number): void { this.count.textContent = String(n); }

  /** ganti isi dengan riwayat dari server (saat tersambung / tersambung ulang) */
  history(list: ChatMessage[]): void { this.log.innerHTML = ''; for (const m of list) this.add(m, false); }

  add(m: ChatMessage, live = true): void {
    if (this.hidden(m.id)) return;
    const mine = m.id === this.myId();
    this.line(mine ? `<b class="mine">${esc(m.name)}:</b> ${esc(m.text)}`
      : `<button type="button" class="chat-name" data-id="${esc(m.id)}" data-name="${esc(m.name)}" title="Laporkan / blokir">${esc(m.name)}:</button> ${esc(m.text)}`);
    if (live && !mine && this.box.classList.contains('closed')) { this.unread++; this.badge(); }
  }

  /** buang pesan seorang pemain dari layar */
  forget(id: string): void { this.log.querySelectorAll<HTMLElement>('.chat-name').forEach((b) => { if (b.dataset.id === id) b.parentElement!.remove(); }); }

  system(text: string): void { this.line(`<i>${esc(text)}</i>`); }

  private line(html: string): void {
    const atEnd = this.log.scrollTop + this.log.clientHeight >= this.log.scrollHeight - 30;
    const d = document.createElement('div');
    d.innerHTML = html;
    this.log.appendChild(d);
    while (this.log.children.length > 80) this.log.firstElementChild!.remove();
    if (atEnd) this.log.scrollTop = this.log.scrollHeight;
  }

  private badge(): void {
    const b = document.getElementById('chat-unread')!;
    b.hidden = !this.unread;
    b.textContent = `(${this.unread})`;
  }
}
