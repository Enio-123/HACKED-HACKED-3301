import { CIGARRA } from '../arte/cigarra';
import { dormir, sorteio } from './base';

export type Figura = 'nada' | 'mascara' | 'cigarra';

/** Do fundo quase apagado até o branco: seis degraus só, como num terminal. */
const TONS = ['#000', '#242424', '#5c5c5c', '#949494', '#d0d0d0', '#fff'];
const FUNDOS = ['', '', '#0b0b0b', '#1b1b1b', '#2f2f2f', '#474747'];
const LETRA = 'bold {t}px "Courier New", "Courier Prime", Courier, monospace';
const LIXO = '#%&@$/\\|?!=+';

/**
 * Uma parede com os nomes despejados em letra de máquina, sem espaço nem capricho.
 * A máscara e a cigarra não são imagens: é a luz de cada letra que muda.
 */
export class Muro {
  private readonly ctx: CanvasRenderingContext2D;
  private readonly fluxo: string;
  private readonly ale = sorteio(3301);
  private cols = 0;
  private lins = 0;
  private cw = 4;
  private ch = 7;
  private W = 0;
  private H = 0;
  private desce = 0;
  private atual: Figura = 'nada';
  private luz: Uint8Array = new Uint8Array(0);
  private tortas: Int8Array = new Int8Array(0);
  private vivo = true;
  private readonly obs: ResizeObserver;

  constructor(private readonly canvas: HTMLCanvasElement, nomes: string[], private readonly mascara: HTMLImageElement | null) {
    this.ctx = canvas.getContext('2d')!;
    const base = nomes.length ? nomes : ['RAYO', 'CICADA 3301'];
    let s = '';
    while (s.length < 40000) s += `${base[Math.floor(this.ale() * base.length)].toUpperCase()} `;
    this.fluxo = s;
    this.medir();
    this.obs = new ResizeObserver(() => {
      const r = canvas.getBoundingClientRect();
      if (Math.abs(r.width - this.W) > 1 || Math.abs(r.height - this.H) > 1) this.medir();
    });
    this.obs.observe(canvas);
  }

  private medir() {
    const r = this.canvas.getBoundingClientRect();
    if (!r.width || !r.height) return;
    this.W = r.width;
    this.H = r.height;
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    this.canvas.width = Math.round(r.width * dpr);
    this.canvas.height = Math.round(r.height * dpr);
    const t = r.width > 620 ? 9 : 7;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.ctx.font = LETRA.replace('{t}', String(t));
    this.ctx.textBaseline = 'alphabetic';
    this.cw = this.ctx.measureText('0'.repeat(40)).width / 40;
    this.ch = t;
    this.cols = Math.ceil(r.width / this.cw);
    this.lins = Math.ceil(r.height / this.ch);
    // Umas poucas linhas ficam tortas pra sempre: ninguém conferiu.
    this.tortas = Int8Array.from({ length: this.lins }, () => (this.ale() < 0.06 ? Math.round((this.ale() - 0.5) * 9) : 0));
    this.luz = this.iluminar(this.atual);
    this.pintar();
  }

  /** A luz de cada letra pra formar a figura, de 1 (fundo) a 5. */
  private iluminar(f: Figura): Uint8Array {
    const n = this.cols * this.lins;
    const luz = new Uint8Array(n).fill(1);
    if (f === 'nada' || (f === 'mascara' && !this.mascara)) return luz;
    const o = document.createElement('canvas');
    o.width = this.cols;
    o.height = this.lins;
    const c = o.getContext('2d', { willReadFrequently: true })!;
    c.imageSmoothingQuality = 'high';
    c.scale(1 / this.cw, 1 / this.ch);
    if (f === 'mascara') {
      const empe = this.W < this.H;
      const h = this.H * (empe ? 0.76 : 0.98);
      const w = (h * 352) / 700;
      c.drawImage(this.mascara!, (this.W - w) / 2 - (empe ? 0 : this.W * 0.18), this.H * 0.005, w, h);
    } else {
      const w = Math.min(this.W * 0.94, 640);
      c.translate((this.W - w) / 2, this.H * 0.3);
      c.scale(w / 1296, w / 1296);
      c.fillStyle = '#fff';
      for (const d of [CIGARRA.esquerda, CIGARRA.direita, CIGARRA.corpo]) c.fill(new Path2D(d), 'evenodd');
    }
    const px = c.getImageData(0, 0, this.cols, this.lins).data;
    for (let i = 0; i < n; i++) {
      const v = Math.min(1, (px[i * 4] / 255) * (f === 'mascara' ? 2.1 : 1)) ** 0.85;
      luz[i] = Math.max(1, Math.min(5, Math.round(v * 5)));
    }
    return luz;
  }

  private linha(r: number, luz = this.luz, torta = this.tortas[r], lixo = false) {
    const { ctx, cols, cw, ch } = this;
    const y = r * ch;
    const ini = ((r + this.desce) * (cols + 3)) % (this.fluxo.length - cols);
    ctx.fillStyle = TONS[0];
    ctx.fillRect(0, y, this.W, ch);
    let c = 0;
    while (c < cols) {
      const n = luz[r * cols + c];
      let f = c + 1;
      while (f < cols && luz[r * cols + f] === n) f++;
      const x = (c + torta) * cw;
      if (FUNDOS[n]) {
        ctx.fillStyle = FUNDOS[n];
        ctx.fillRect(x, y, (f - c) * cw + 0.3, ch);
      }
      ctx.fillStyle = TONS[n];
      let t = this.fluxo.slice(ini + c, ini + f);
      if (lixo) t = [...t].map(() => LIXO[Math.floor(Math.random() * LIXO.length)]).join('');
      ctx.fillText(t, x, y + ch * 0.8);
      c = f;
    }
  }

  private pintar() {
    for (let r = 0; r < this.lins; r++) this.linha(r);
  }

  mostrar(f: Figura) {
    this.atual = f;
    this.luz = this.iluminar(f);
    this.pintar();
  }

  /** O despejo: linhas e linhas de nomes subindo, mais rápido do que dá pra ler. */
  async correr(ms: number) {
    const t0 = performance.now();
    const cheia = new Uint8Array(this.cols * this.lins);
    for (let i = 0; i < cheia.length; i++) cheia[i] = i % this.cols < this.cols * 0.96 ? 3 : 1;
    this.luz = cheia;
    while (this.vivo && performance.now() - t0 < ms) {
      const k = 3 + Math.floor(Math.random() * 6);
      this.ctx.save();
      this.ctx.setTransform(1, 0, 0, 1, 0, 0);
      const dpr = this.canvas.width / this.W;
      this.ctx.drawImage(this.canvas, 0, -Math.round(k * this.ch * dpr));
      this.ctx.restore();
      this.desce += k;
      for (let r = Math.max(0, this.lins - k - 1); r < this.lins; r++) this.linha(r, cheia, 0);
      await dormir(34);
    }
  }

  /** Troca a figura linha por linha, fora de ordem, com lixo no caminho. */
  async revelar(f: Figura, ms: number) {
    this.atual = f;
    this.luz = this.iluminar(f);
    const ordem = Array.from({ length: this.lins }, (_, i) => i);
    for (let i = ordem.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [ordem[i], ordem[j]] = [ordem[j], ordem[i]];
    }
    const passos = Math.max(1, Math.round(ms / 70));
    const porPasso = Math.ceil(ordem.length / passos);
    for (let p = 0; p < passos && this.vivo; p++) {
      for (const r of ordem.slice(p * porPasso, (p + 1) * porPasso)) if (r < this.lins) this.linha(r);
      for (const r of ordem.slice((p + 1) * porPasso, (p + 1) * porPasso + 6)) if (r < this.lins) this.linha(r, this.luz, Math.round((Math.random() - 0.5) * 24), true);
      await dormir(70);
    }
    if (this.vivo) this.pintar();
  }

  /** Falhas soltas enquanto a página fica aberta. Devolve como parar. */
  vigiar(): () => void {
    let mexidas: number[] = [];
    let conta = 0;
    const r = window.setInterval(() => {
      if (document.hidden) return;
      for (const l of mexidas) if (l < this.lins) this.linha(l);
      mexidas = [];
      conta++;
      const q = Math.random();
      if (conta % 26 < 2) {
        const de = Math.floor(Math.random() * this.lins * 0.6);
        const desvio = Math.round((Math.random() - 0.5) * 30);
        for (let i = 0; i < 9; i++) mexidas.push(de + i);
        for (const l of mexidas) if (l < this.lins) this.linha(l, this.luz, desvio);
      } else if (q < 0.4) {
        for (let i = 0; i < 1 + q * 6; i++) mexidas.push(Math.floor(Math.random() * this.lins));
        for (const l of mexidas) this.linha(l, this.luz, Math.round((Math.random() - 0.5) * 12), q < 0.12);
      }
    }, 120);
    return () => window.clearInterval(r);
  }

  destruir() {
    this.vivo = false;
    this.obs.disconnect();
  }
}
