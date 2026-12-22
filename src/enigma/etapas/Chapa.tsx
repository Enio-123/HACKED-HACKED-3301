import { useEffect, useRef } from 'react';
import { sorteio } from '../motor/base';

/**
 * Etapa visual: uma chapa de impressão no escuro. A chapa inteira é espelhada, algumas letras
 * estão de cabeça pra baixo e o corte marca o pé de cada peça. Só existe o que a luz toca:
 * fora dela nada é desenhado, então uma foto da tela leva só um pedaço.
 */
export function Chapa({ dados }: { dados: { linhas: { letras: string; virada: string }[]; pares: [number, number][] } }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const cv = ref.current!;
    const x = cv.getContext('2d')!;
    const inteira = document.createElement('canvas');
    const colunas = Math.max(...dados.linhas.map((l) => l.letras.length));
    let vivo = true;
    let W = 0;
    let H = 0;
    let dpr = 1;
    let raio = 60;
    let zoom = 1;
    let quadro = 0;
    const luz = { x: 0.82, y: 0.2, ax: 0.82, ay: 0.2 };
    let mexeu = false;

    const forjar = () => {
      W = cv.parentElement!.clientWidth;
      if (!W) return;
      dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      const largo = W > 520;
      zoom = largo ? 1.12 : 1.55;
      raio = largo ? 92 : 68;
      const vao = largo ? 4 : 2;
      const beira = largo ? 34 : 24;
      const pw = Math.min(40, (W - beira * 2 - vao * (colunas - 1)) / colunas);
      const ph = pw * 1.42;
      const passo = ph + vao * 2;
      const topo = beira * 0.8;
      H = topo * 2 + dados.linhas.length * passo - vao * 2;
      const total = pw * colunas + vao * (colunas - 1);
      const esq = (W - total) / 2;
      const k = dpr * zoom;
      inteira.width = Math.round(W * k);
      inteira.height = Math.round(H * k);
      cv.width = Math.round(W * dpr);
      cv.height = Math.round(H * dpr);
      cv.style.height = `${H}px`;
      const c = inteira.getContext('2d')!;
      c.setTransform(k, 0, 0, k, 0, 0);
      c.fillStyle = '#26211c';
      c.fillRect(0, 0, W, H);
      c.textAlign = 'center';
      c.textBaseline = 'alphabetic';
      const ale = sorteio(1623);
      dados.linhas.forEach((l, li) => {
        const cy = topo + li * passo + ph / 2;
        // a contagem das linhas fica do lado em que a leitura começa
        c.fillStyle = '#8d7c63';
        c.font = `${beira * 0.5}px "IM Fell English", serif`;
        c.fillText(String(li + 1), esq + total + beira * 0.52, cy + beira * 0.18);
        for (let n = 0; n < colunas; n++) {
          const letra = l.letras[n];
          // Espelha tudo: a primeira letra fica na ponta direita.
          const cx = esq + total - (n * (pw + vao) + pw / 2);
          c.save();
          c.translate(cx, cy);
          if (letra === undefined || letra === ' ') {
            c.fillStyle = '#1f1b17';
            c.fillRect(-pw / 2, -ph * 0.34, pw, ph * 0.68);
            c.restore();
            continue;
          }
          c.scale(-1, 1);
          if (l.virada[n] === '1') c.rotate(Math.PI);
          const tom = 62 + Math.round(ale() * 12);
          c.fillStyle = `rgb(${tom}, ${tom - 7}, ${tom - 17})`;
          c.fillRect(-pw / 2, -ph / 2, pw, ph);
          c.fillStyle = '#26211c';
          c.beginPath();
          c.arc(0, ph / 2, pw * 0.17, Math.PI, 0);
          c.fill();
          c.fillStyle = '#f0e2c8';
          c.font = `${pw * 1.12}px "IM Fell English", Georgia, serif`;
          c.fillText(letra, 0, ph * 0.22, pw * 0.96);
          c.restore();
        }
      });
      iluminar();
    };

    const iluminar = () => {
      if (!W) return;
      const lx = luz.x * W;
      const ly = luz.y * H;
      x.setTransform(1, 0, 0, 1, 0, 0);
      x.clearRect(0, 0, cv.width, cv.height);
      x.save();
      x.setTransform(dpr, 0, 0, dpr, 0, 0);
      x.beginPath();
      x.arc(lx, ly, raio, 0, Math.PI * 2);
      x.clip();
      x.translate(lx, ly);
      x.scale(zoom, zoom);
      x.translate(-lx, -ly);
      x.drawImage(inteira, 0, 0, W, H);
      x.restore();
      x.setTransform(dpr, 0, 0, dpr, 0, 0);
      const g = x.createRadialGradient(lx, ly, raio * 0.5, lx, ly, raio);
      g.addColorStop(0, 'rgba(20, 17, 14, 0)');
      g.addColorStop(1, 'rgba(20, 17, 14, 1)');
      x.fillStyle = g;
      x.beginPath();
      x.arc(lx, ly, raio + 1, 0, Math.PI * 2);
      x.fill();
    };

    const andar = () => {
      quadro = 0;
      const dx = luz.ax - luz.x;
      const dy = luz.ay - luz.y;
      if (Math.abs(dx) + Math.abs(dy) < 0.0005) return;
      luz.x += dx * 0.32;
      luz.y += dy * 0.32;
      iluminar();
      quadro = requestAnimationFrame(andar);
    };
    const ir = (nx: number, ny: number) => {
      luz.ax = Math.min(1, Math.max(0, nx));
      luz.ay = Math.min(1, Math.max(0, ny));
      if (!quadro) quadro = requestAnimationFrame(andar);
    };
    const seguir = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' && e.buttons === 0 && e.type === 'pointermove') return;
      mexeu = true;
      const r = cv.getBoundingClientRect();
      // No dedo, a luz fica um pouco acima pra mão não tampar.
      const sobe = e.pointerType === 'touch' ? 46 : 0;
      ir((e.clientX - r.left) / r.width, (e.clientY - sobe - r.top) / r.height);
    };
    const teclar = (e: KeyboardEvent) => {
      const d = { ArrowLeft: [-0.04, 0], ArrowRight: [0.04, 0], ArrowUp: [0, -0.06], ArrowDown: [0, 0.06] }[e.key];
      if (!d) return;
      e.preventDefault();
      mexeu = true;
      ir(luz.ax + d[0], luz.ay + d[1]);
    };
    // Um passeio curto no começo mostra que a luz anda.
    let passo = 0;
    const passeio = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      ? 0
      : window.setInterval(() => {
          if (mexeu || passo > 3) return window.clearInterval(passeio);
          const p = [[0.55, 0.3], [0.3, 0.55], [0.6, 0.75], [0.82, 0.2]][passo++];
          ir(p[0], p[1]);
        }, 900);

    cv.addEventListener('pointermove', seguir);
    cv.addEventListener('pointerdown', seguir);
    cv.addEventListener('keydown', teclar);
    forjar();
    void document.fonts.load('30px "IM Fell English"').then(() => vivo && forjar());
    const obs = new ResizeObserver(forjar);
    obs.observe(cv.parentElement!);
    return () => {
      vivo = false;
      obs.disconnect();
      window.clearInterval(passeio);
      cancelAnimationFrame(quadro);
      cv.removeEventListener('pointermove', seguir);
      cv.removeEventListener('pointerdown', seguir);
      cv.removeEventListener('keydown', teclar);
    };
  }, [dados]);

  return (
    <div className="cg-chapa">
      <div>
        <canvas ref={ref} tabIndex={0} role="img" aria-label="A printing plate in the dark. Drag the light, or use the arrow keys, to see the letters: they are mirrored, some are upside down, and a notch marks the foot of each one." />
      </div>
      <p className="cg-nota">Drag the light across the plate.</p>
      <p className="cg-pares">
        {dados.pares.map(([l, n], i) => (
          <span key={i}>{l}.{n}</span>
        ))}
      </p>
    </div>
  );
}
