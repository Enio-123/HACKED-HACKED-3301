import type { Vulto } from '../tipos';

/** Desenha quadros de um bit num canvas do tamanho exato da grade; o CSS amplia e dá as duas cores. */
export class TelaVulto {
  readonly quadros: number;
  private readonly bytes: Uint8Array;
  private readonly porLinha: number;
  private readonly img: ImageData;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly claro: Uint8ClampedArray;
  private readonly escuro: Uint8ClampedArray;
  private ultimo = -1;

  constructor(canvas: HTMLCanvasElement, private readonly v: Vulto) {
    this.bytes = Uint8Array.from(atob(v.dados), (c) => c.charCodeAt(0));
    this.porLinha = v.l / 8;
    this.quadros = Math.floor(this.bytes.length / (this.porLinha * v.a));
    canvas.width = v.l;
    canvas.height = v.a;
    this.ctx = canvas.getContext('2d')!;
    this.img = this.ctx.createImageData(v.l, v.a);
    const css = getComputedStyle(canvas);
    this.claro = this.lerCor(css.color);
    this.escuro = this.lerCor(css.backgroundColor);
  }

  private lerCor(cor: string): Uint8ClampedArray {
    this.ctx.fillStyle = cor;
    this.ctx.fillRect(0, 0, 1, 1);
    return this.ctx.getImageData(0, 0, 1, 1).data;
  }

  desenhar(i: number) {
    if (i === this.ultimo || i < 0 || i >= this.quadros) return;
    this.ultimo = i;
    const { l, a } = this.v;
    const px = this.img.data;
    let o = i * this.porLinha * a;
    let k = 0;
    for (let y = 0; y < a; y++) {
      for (let c = 0; c < l; c += 8) {
        const b = this.bytes[o++];
        for (let bit = 7; bit >= 0; bit--) {
          const cor = (b >> bit) & 1 ? this.claro : this.escuro;
          px[k++] = cor[0];
          px[k++] = cor[1];
          px[k++] = cor[2];
          px[k++] = 255;
        }
      }
    }
    this.ctx.putImageData(this.img, 0, 0);
  }
}
