/**
 * Input: keyboard (WASD / panah), mouse (seret = putar kamera, roda = zoom),
 * dan layar sentuh (joystick virtual kiri, seret kanan = kamera).
 */
export class Input {
  moveX = 0;
  moveZ = 0;
  run = false;
  camDX = 0;
  camDY = 0;
  zoom = 0;
  enabled = true;
  lastCamInput = 0;
  /** 'asde': panah = jalan, A/D = putar kamera, S/E = kamera turun/naik, F/Enter = bicara.
   *  'wasd': WASD/panah = jalan, E/Enter = bicara (skema klasik). */
  scheme: 'asde' | 'wasd' = 'asde';
  /** input kamera dari keyboard: yaw +1 = kiri, pitch +1 = naik */
  camKeyYaw = 0;
  camKeyPitch = 0;
  private keys = new Set<string>();
  private jumpQueued = false;
  private actQueued = false;
  private joyId: number | null = null;
  private joyOrigin = { x: 0, y: 0 };
  private joyVec = { x: 0, y: 0 };
  private camPointer: number | null = null;
  private camLast = { x: 0, y: 0 };
  private touchRun = false;
  readonly isTouch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
  onKey: (key: string) => void = () => {};

  constructor(canvas: HTMLCanvasElement, private joyBase: HTMLElement, private joyKnob: HTMLElement) {
    addEventListener('keydown', (e) => {
      if (['INPUT', 'TEXTAREA'].includes((e.target as HTMLElement)?.tagName)) return;
      const k = e.key.toLowerCase();
      if (!this.keys.has(k)) {
        if (k === ' ') this.jumpQueued = true;
        if (k === 'enter' || k === 'f' || (k === 'e' && this.scheme === 'wasd')) this.actQueued = true;
        this.onKey(k);
      }
      this.keys.add(k);
      if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'tab'].includes(k)) e.preventDefault();
    });
    addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
    addEventListener('blur', () => this.keys.clear());

    canvas.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'touch' && e.clientX < innerWidth * 0.45 && this.joyId === null) {
        this.joyId = e.pointerId;
        this.joyOrigin = { x: e.clientX, y: e.clientY };
        this.joyVec = { x: 0, y: 0 };
        this.joyBase.style.display = 'block';
        this.joyBase.style.left = `${e.clientX}px`;
        this.joyBase.style.top = `${e.clientY}px`;
        this.joyKnob.style.transform = 'translate(-50%,-50%)';
      } else if (this.camPointer === null) {
        this.camPointer = e.pointerId;
        this.camLast = { x: e.clientX, y: e.clientY };
      }
      canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener('pointermove', (e) => {
      if (e.pointerId === this.joyId) {
        const dx = e.clientX - this.joyOrigin.x, dy = e.clientY - this.joyOrigin.y;
        const len = Math.hypot(dx, dy), max = 55;
        const k = len > max ? max / len : 1;
        this.joyVec = { x: (dx * k) / max, y: (dy * k) / max };
        this.joyKnob.style.transform = `translate(calc(-50% + ${dx * k}px), calc(-50% + ${dy * k}px))`;
      } else if (e.pointerId === this.camPointer) {
        this.camDX += e.clientX - this.camLast.x;
        this.camDY += e.clientY - this.camLast.y;
        this.camLast = { x: e.clientX, y: e.clientY };
        this.lastCamInput = performance.now();
      }
    });
    const end = (e: PointerEvent) => {
      if (e.pointerId === this.joyId) {
        this.joyId = null;
        this.joyVec = { x: 0, y: 0 };
        this.joyBase.style.display = 'none';
      }
      if (e.pointerId === this.camPointer) this.camPointer = null;
    };
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);
    canvas.addEventListener('wheel', (e) => { this.zoom += Math.sign(e.deltaY); e.preventDefault(); }, { passive: false });
  }

  pressJump(): void { this.jumpQueued = true; }
  pressAct(): void { this.actQueued = true; }
  /** lepaskan semua tombol (mis. saat mulai mengetik di chat) */
  releaseKeys(): void { this.keys.clear(); }
  toggleRun(): boolean { this.touchRun = !this.touchRun; return this.touchRun; }

  consumeJump(): boolean { const j = this.jumpQueued; this.jumpQueued = false; return j && this.enabled; }
  consumeAct(): boolean { const a = this.actQueued; this.actQueued = false; return a; }

  update(): void {
    const k = this.keys;
    let x = 0, z = 0;
    const wasd = this.scheme === 'wasd';
    if (k.has('w') || k.has('arrowup')) z -= 1;
    if ((wasd && k.has('s')) || k.has('arrowdown')) z += 1;
    if ((wasd && k.has('a')) || k.has('arrowleft')) x -= 1;
    if ((wasd && k.has('d')) || k.has('arrowright')) x += 1;
    this.camKeyYaw = 0;
    this.camKeyPitch = 0;
    if (!wasd && this.enabled) {
      this.camKeyYaw = (k.has('a') ? 1 : 0) - (k.has('d') ? 1 : 0);
      this.camKeyPitch = (k.has('e') ? 1 : 0) - (k.has('s') ? 1 : 0);
      if (this.camKeyYaw || this.camKeyPitch) this.lastCamInput = performance.now();
    }
    x += this.joyVec.x;
    z += this.joyVec.y;
    const len = Math.hypot(x, z);
    if (len > 1) { x /= len; z /= len; }
    this.moveX = this.enabled ? x : 0;
    this.moveZ = this.enabled ? z : 0;
    const joyLen = Math.hypot(this.joyVec.x, this.joyVec.y);
    this.run = k.has('shift') || this.touchRun || joyLen > 0.92;
  }
}
