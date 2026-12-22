import { useEffect, useRef, useState } from 'react';
import { CLAVE } from '../arte/clave';
import { Cigarra } from '../Cigarra';
import type { Som } from '../motor/som';

const LINHAS = [40, 60, 80, 100, 120];
/** Altura de cada nota na pauta: zero é o primeiro espaço, e cada degrau sobe meia casa. */
const altura = (nota: number) => 110 - nota * 10;

/** Etapa de som e luz: a cigarra canta, pisca e a nota acende na pauta, tudo no mesmo ritmo. */
export function Sinal({ dados, som, lampada }: {
  dados: { pulsos: number[]; notas: number[]; unidade: number };
  som: Som;
  lampada: (aceso: boolean) => void;
}) {
  const [tocando, setTocando] = useState(false);
  const [devagar, setDevagar] = useState(false);
  const parar = useRef<(() => void) | null>(null);
  const perto = useRef<HTMLDivElement>(null);
  const nota = useRef<SVGEllipseElement>(null);

  useEffect(() => () => parar.current?.(), []);

  const acender = (i: number | null) => {
    const aceso = i !== null;
    perto.current?.classList.toggle('acesa', aceso);
    lampada(aceso);
    const n = nota.current;
    if (!n) return;
    n.style.opacity = aceso ? '1' : '0';
    if (aceso) n.setAttribute('transform', `translate(${112 + (i / Math.max(1, dados.notas.length - 1)) * 384} ${altura(dados.notas[i])}) rotate(-20)`);
  };

  const tocar = () => {
    if (parar.current) {
      parar.current();
      return;
    }
    const canto = som.cantar(dados.pulsos, dados.unidade * (devagar ? 2 : 1), dados.notas);
    const inicio = performance.now() + 120;
    let quadro = 0;
    let antes: number | null = null;
    let i = 0;
    const fim = () => {
      cancelAnimationFrame(quadro);
      canto.parar();
      acender(null);
      parar.current = null;
      setTocando(false);
    };
    const volta = () => {
      const t = (performance.now() - inicio) / 1000;
      if (t > canto.duracao + 0.3) return fim();
      while (i < canto.trechos.length && t > canto.trechos[i][1]) i++;
      const agora = i < canto.trechos.length && t >= canto.trechos[i][0] ? i : null;
      if (agora !== antes) {
        antes = agora;
        acender(agora);
      }
      quadro = requestAnimationFrame(volta);
    };
    parar.current = fim;
    setTocando(true);
    quadro = requestAnimationFrame(volta);
  };

  return (
    <div className="cg-sinal">
      <div className={`cg-canto${tocando ? ' cantando' : ''}`} ref={perto}>
        <Cigarra />
        <svg className="cg-pauta" viewBox="0 0 520 156" role="img" aria-label="A staff with a treble clef. The note lights up while the cicada sings.">
          {LINHAS.map((y) => (
            <line key={y} x1="0" x2="520" y1={y} y2={y} />
          ))}
          <path d={CLAVE} transform="translate(26 13.3) scale(0.08)" />
          <ellipse ref={nota} rx="13" ry="9.6" style={{ opacity: 0 }} />
        </svg>
      </div>
      <button type="button" className="cg-botao" onClick={tocar}>
        {tocando ? 'Stop the song' : 'Hear the song'}
      </button>
      <button type="button" className="cg-link" aria-pressed={devagar} disabled={tocando} onClick={() => setDevagar(!devagar)}>
        {devagar ? 'Speed: slow' : 'Speed: normal'}
      </button>
      <p className="cg-nota">No sound? The light and the staff follow along.</p>
    </div>
  );
}
