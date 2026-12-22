import { useEffect, useRef } from 'react';
import { sorteio } from './motor/base';

/** O binário do fundo é uma frase de verdade, em ASCII. Quem traduzir ganha exatamente nada. */
const FRASE = 'Parabens, voce traduziu o fundo. Nao serve pra nada. Volta pro enigma. ';

export function FundoBits({ porta }: { porta: number }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const cv = ref.current!;
    const ctx = cv.getContext('2d')!;
    const bits = [...FRASE].map((c) => c.charCodeAt(0).toString(2).padStart(8, '0')).join('');
    const quieto = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let col = 0;
    let lin = 0;
    let luz: Float32Array = new Float32Array(0);
    let passoX = 10;
    let passoY = 26;
    let dpr = 1;
    const cor = getComputedStyle(cv).getPropertyValue('--bit').trim() || '#3a948e';

    const letra = (i: number) => {
      const c = i % col;
      const l = Math.floor(i / col);
      ctx.clearRect(c * passoX, l * passoY, passoX, passoY);
      ctx.globalAlpha = 0.1 + luz[i] * 0.42;
      ctx.fillStyle = cor;
      ctx.fillText(bits[i % bits.length], c * passoX + 1, l * passoY + passoY * 0.72);
    };

    const montar = () => {
      const r = cv.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      cv.width = Math.round(r.width * dpr);
      cv.height = Math.round(r.height * dpr);
      const largo = r.width > 700;
      passoX = largo ? 12 : 9.5;
      passoY = largo ? 34 : 26;
      col = Math.ceil(r.width / passoX);
      lin = Math.ceil(r.height / passoY);
      const ale = sorteio(17);
      luz = new Float32Array(col * lin);
      let v = 0.5;
      for (let i = 0; i < luz.length; i++) {
        if (ale() < 0.35) v = ale();
        luz[i] = v * v;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.font = `${largo ? 19 : 15}px ui-monospace, "SFMono-Regular", Menlo, Consolas, "Roboto Mono", monospace`;
      ctx.clearRect(0, 0, r.width, r.height);
      for (let i = 0; i < luz.length; i++) letra(i);
    };
    montar();
    const obs = new ResizeObserver(montar);
    obs.observe(cv);
    const relogio = quieto
      ? 0
      : window.setInterval(() => {
          if (document.hidden) return;
          for (let k = 0; k < luz.length / 45; k++) {
            const i = Math.floor(Math.random() * luz.length);
            luz[i] = Math.random() ** 2;
            letra(i);
          }
        }, 140);
    return () => {
      obs.disconnect();
      window.clearInterval(relogio);
    };
  }, [porta]);

  return <canvas ref={ref} className="enigma-bits" aria-hidden="true" />;
}
