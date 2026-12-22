/** Sorteio que dá sempre a mesma sequência pra mesma semente. */
export function sorteio(semente: number) {
  let s = semente >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function carregarImagem(src: string): Promise<HTMLImageElement> {
  return new Promise((ok, erro) => {
    const im = new Image();
    im.onload = () => ok(im);
    im.onerror = () => erro(new Error('imagem não carregou'));
    im.src = src;
  });
}

export const dormir = (ms: number) => new Promise<void>((ok) => setTimeout(ok, ms));
export const quieto = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
