/** Os sete degraus da pauta, de baixo pra cima, a partir do primeiro espaço. */
const NOTAS = [349.23, 392, 440, 493.88, 523.25, 587.33, 659.26];

/**
 * Sons do enigma, todos feitos na hora com Web Audio (nenhum arquivo).
 * O navegador só libera som depois de um toque: antes disso, tudo aqui vira silêncio.
 */
export class Som {
  private ctx: AudioContext | null = null;
  private mestre: GainNode | null = null;

  /** Chame dentro de um toque ou clique. */
  ligar(): AudioContext | null {
    if (!this.ctx) {
      const C = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!C) return null;
      this.ctx = new C();
      this.mestre = this.ctx.createGain();
      this.mestre.gain.value = 0.8;
      this.mestre.connect(this.ctx.destination);
    }
    void this.ctx.resume();
    return this.ctx;
  }

  get pronto() {
    return this.ctx?.state === 'running';
  }

  /**
   * Agenda o canto da cigarra: positivo = som, negativo = pausa (em unidades).
   * Cada som cresce e corta de repente, como uma gravação tocada de trás pra frente,
   * na altura da sua nota (duas oitavas acima da pauta, onde uma cigarra canta).
   * Devolve quando começa, os trechos com som e como parar.
   */
  cantar(pulsos: number[], unidadeMs: number, notas: number[] = []) {
    const ctx = this.ligar();
    const inicio = (ctx?.currentTime ?? 0) + 0.12;
    const trechos: [number, number][] = [];
    let t = 0;
    for (const p of pulsos) {
      const d = (Math.abs(p) * unidadeMs) / 1000;
      if (p > 0) trechos.push([t, t + d]);
      t += d;
    }
    let parar = () => {};
    if (ctx && this.mestre) {
      const saida = ctx.createGain();
      saida.gain.value = 0;
      const tom = ctx.createOscillator();
      tom.type = 'sine';
      tom.frequency.value = 3301;
      // o tremido que faz soar como inseto, sem atrapalhar quem decodifica por programa
      const tremor = ctx.createOscillator();
      tremor.type = 'sawtooth';
      tremor.frequency.value = 47;
      const prof = ctx.createGain();
      prof.gain.value = 0.32;
      const corpo = ctx.createGain();
      corpo.gain.value = 0.68;
      tremor.connect(prof).connect(corpo.gain);
      tom.connect(corpo).connect(saida).connect(this.mestre);
      const g = saida.gain;
      trechos.forEach(([a, b], i) => {
        if (notas[i] !== undefined) tom.frequency.setValueAtTime(NOTAS[notas[i]] * 4, inicio + a - 0.004);
        g.setValueAtTime(0.05, inicio + a);
        g.exponentialRampToValueAtTime(0.32, inicio + b - 0.006);
        g.linearRampToValueAtTime(0, inicio + b);
      });
      tom.start(inicio);
      tremor.start(inicio);
      tom.stop(inicio + t + 0.1);
      tremor.stop(inicio + t + 0.1);
      parar = () => {
        g.cancelScheduledValues(ctx.currentTime);
        g.setTargetAtTime(0, ctx.currentTime, 0.01);
        tom.stop(ctx.currentTime + 0.06);
        tremor.stop(ctx.currentTime + 0.06);
      };
    }
    return { trechos, duracao: t, parar };
  }

  /** Um chiado contínuo de cigarra, marcado pra daqui a `atraso` segundos. Devolve como parar. */
  chiar(atraso: number, dur: number) {
    const ctx = this.ligar();
    if (!ctx || !this.mestre) return () => {};
    const t = ctx.currentTime + atraso;
    const tom = ctx.createOscillator();
    tom.type = 'sawtooth';
    tom.frequency.value = 3301;
    const tremor = ctx.createOscillator();
    tremor.type = 'square';
    tremor.frequency.value = 33;
    const prof = ctx.createGain();
    prof.gain.value = 0.5;
    const corpo = ctx.createGain();
    corpo.gain.value = 0.5;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.16, t + 0.08);
    g.gain.setValueAtTime(0.16, t + dur - 0.12);
    g.gain.linearRampToValueAtTime(0, t + dur);
    tremor.connect(prof).connect(corpo.gain);
    tom.connect(corpo).connect(g).connect(this.mestre);
    for (const o of [tom, tremor]) {
      o.start(t);
      o.stop(t + dur + 0.02);
    }
    return () => {
      const agora = ctx.currentTime;
      if (agora > t + dur) return;
      g.gain.cancelScheduledValues(agora);
      g.gain.setTargetAtTime(0, agora, 0.01);
      for (const o of [tom, tremor]) o.stop(Math.max(agora, t) + 0.06);
    };
  }

  private ruido(dur: number, freq: number, q: number, vol: number, atraso = 0) {
    const ctx = this.ctx;
    if (!ctx || !this.mestre || ctx.state !== 'running') return;
    const n = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, n, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
    const f = ctx.createBufferSource();
    f.buffer = buf;
    const filtro = ctx.createBiquadFilter();
    filtro.type = 'bandpass';
    filtro.frequency.value = freq;
    filtro.Q.value = q;
    const g = ctx.createGain();
    g.gain.value = vol;
    f.connect(filtro).connect(g).connect(this.mestre);
    f.start(ctx.currentTime + atraso);
  }

  private nota(freq: number, dur: number, vol: number, atraso = 0, tipo: OscillatorType = 'sine', ate?: number) {
    const ctx = this.ctx;
    if (!ctx || !this.mestre || ctx.state !== 'running') return;
    const t = ctx.currentTime + atraso;
    const o = ctx.createOscillator();
    o.type = tipo;
    o.frequency.setValueAtTime(freq, t);
    if (ate) o.frequency.exponentialRampToValueAtTime(ate, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0005, t + dur);
    o.connect(g).connect(this.mestre);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  falha() {
    this.ruido(0.09, 1800, 0.7, 0.5);
    this.ruido(0.16, 400, 0.8, 0.5, 0.05);
  }

  /** O aviso de erro de uma janela. */
  bipe() {
    this.nota(784, 0.16, 0.16, 0, 'square', 760);
    this.nota(523, 0.3, 0.14, 0.1, 'square');
  }

  despejo() {
    for (let i = 0; i < 14; i++) this.ruido(0.12 + Math.random() * 0.2, 700 + Math.random() * 3800, 3, 0.16, i * 0.12 + Math.random() * 0.08);
    this.nota(52, 2.6, 0.4, 0.1, 'sine', 38);
  }

  errado() {
    this.nota(150, 0.32, 0.3, 0, 'square', 62);
    this.ruido(0.12, 900, 1, 0.3);
  }

  certo() {
    [392, 587, 784].forEach((f, i) => this.nota(f, 0.7, 0.16, i * 0.09, 'triangle'));
  }

  livre() {
    [262, 392, 523, 784, 1047].forEach((f, i) => this.nota(f, 1.5, 0.15, 0.25 + i * 0.12, 'triangle'));
    this.nota(65, 2.2, 0.35, 0.1);
  }

  fechar() {
    void this.ctx?.close();
    this.ctx = null;
    this.mestre = null;
  }
}
