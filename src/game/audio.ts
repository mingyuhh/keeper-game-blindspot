// 효과음: 음원 파일 없이 WebAudio 오실레이터로 합성
type ToneOpts = { type?: OscillatorType; vol?: number; to?: number; delay?: number };

const MASTER_VOLUME = 0.22;

class Sfx {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private muted = false;

  /** 브라우저 정책상 사용자 입력(클릭·키) 안에서 한 번 호출해야 소리가 난다 */
  unlock() {
    try {
      if (!this.ctx) {
        this.ctx = new AudioContext();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.muted ? 0 : MASTER_VOLUME;
        this.master.connect(this.ctx.destination);
      }
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    } catch {
      this.ctx = null;
      this.master = null;
    }
  }

  setMuted(m: boolean) {
    this.muted = m;
    if (this.master) this.master.gain.value = m ? 0 : MASTER_VOLUME;
  }

  private tone(freq: number, dur: number, o: ToneOpts = {}) {
    const ctx = this.ctx;
    const out = this.master;
    if (!ctx || !out || this.muted || ctx.state !== 'running') return;
    const t0 = ctx.currentTime + (o.delay ?? 0);
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = o.type ?? 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(o.vol ?? 0.4, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g).connect(out);
    osc.start(t0);
    osc.stop(t0 + dur + 0.03);
  }

  start() {
    this.tone(440, 0.1, { type: 'triangle', vol: 0.3 });
    this.tone(880, 0.16, { type: 'triangle', vol: 0.3, delay: 0.08 });
  }
  alert(level: number) {
    this.tone(760 + level * 520, 0.07, { type: 'square', vol: 0.16 });
  }
  jump() {
    this.tone(320, 0.12, { type: 'triangle', vol: 0.22, to: 560 });
  }
  land() {
    this.tone(150, 0.09, { type: 'sine', vol: 0.3, to: 70 });
  }
  levelUp() {
    [523.25, 659.25, 783.99].forEach((f, i) => this.tone(f, 0.2, { type: 'triangle', vol: 0.28, delay: i * 0.09 }));
  }
  guard() {
    // 호루라기 두 번
    this.tone(1800, 0.16, { type: 'sine', vol: 0.22, to: 2100 });
    this.tone(1800, 0.22, { type: 'sine', vol: 0.22, to: 2200, delay: 0.2 });
  }
  pickup() {
    // 맑게 올라가는 두 음
    this.tone(988, 0.12, { type: 'triangle', vol: 0.3 });
    this.tone(1480, 0.2, { type: 'triangle', vol: 0.3, delay: 0.07 });
  }
  shadow() {
    // 그림자 물약: 스르륵 가라앉는 소리
    this.tone(1100, 0.4, { type: 'sine', vol: 0.26, to: 160 });
    this.tone(1650, 0.3, { type: 'triangle', vol: 0.12, to: 260, delay: 0.05 });
  }
  unshadow() {
    // 그림자가 풀림: 짧게 올라가는 소리
    this.tone(280, 0.16, { type: 'triangle', vol: 0.2, to: 640 });
  }
  speed() {
    // 스피드 물약: 빠르게 치고 올라가는 소리
    this.tone(420, 0.22, { type: 'sawtooth', vol: 0.14, to: 1500 });
    this.tone(840, 0.18, { type: 'triangle', vol: 0.22, to: 2200, delay: 0.06 });
  }
  slowed() {
    // 스피드가 풀림: 짧게 내려가는 소리
    this.tone(900, 0.16, { type: 'triangle', vol: 0.18, to: 380 });
  }
  jam() {
    // CCTV 교란기: 지직거리는 전파 소리 뒤로 전원이 내려가는 소리
    for (let i = 0; i < 5; i++) this.tone(1300 + (i % 2) * 900, 0.045, { type: 'square', vol: 0.09, delay: i * 0.05 });
    this.tone(700, 0.42, { type: 'sawtooth', vol: 0.12, to: 90, delay: 0.2 });
  }
  unjam() {
    // 꺼졌던 CCTV 가 다시 켜짐: 짧은 기동음 두 번
    this.tone(520, 0.08, { type: 'square', vol: 0.1 });
    this.tone(780, 0.12, { type: 'square', vol: 0.1, delay: 0.1 });
  }
  win() {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) =>
      this.tone(f, i === 3 ? 0.5 : 0.18, { type: 'triangle', vol: 0.3, delay: i * 0.11 }),
    );
  }
  escape() {
    // 출구를 나서는 순간: 빠르게 올라가는 다섯 음
    [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) =>
      this.tone(f, i === 4 ? 0.6 : 0.14, { type: 'triangle', vol: 0.28, delay: i * 0.07 }),
    );
  }
  caught() {
    this.tone(920, 0.55, { type: 'sawtooth', vol: 0.28, to: 210 });
    this.tone(620, 0.65, { type: 'square', vol: 0.14, to: 140, delay: 0.1 });
  }
}

export const sfx = new Sfx();
