import { useCallback, useEffect, useRef, useState } from 'react';
import { Cigarra } from '../Cigarra';
import type { Som } from '../motor/som';
import { TelaVulto } from '../motor/vulto';
import type { FonteEnigma } from '../tipos';

type Momento = 'parado' | 'chamando' | 'passando' | 'digitar' | 'morreu' | 'falhou';

/**
 * A prova ao vivo: letras que só existem em movimento, com código novo a cada vez e prazo curto.
 * Só contam as que a cigarra canta (a luz dela acende junto, pra quem está sem som).
 */
export function Gente({ dados, etapa, fonte, som, travado, espera, responder }: {
  dados: { alfabeto: string; passam: number; valem: number; segundos: number };
  etapa: number;
  fonte: FonteEnigma;
  som: Som;
  travado: boolean;
  espera: number;
  responder: (r: string) => Promise<boolean>;
}) {
  const [momento, setMomento] = useState<Momento>('parado');
  const [letras, setLetras] = useState('');
  const [quantas, setQuantas] = useState(0);
  const tela = useRef<HTMLCanvasElement>(null);
  const perto = useRef<HTMLDivElement>(null);
  const barra = useRef<HTMLSpanElement>(null);
  const parar = useRef<(() => void) | null>(null);
  const caixa = useRef<HTMLDivElement>(null);
  const valendo = momento === 'passando' || momento === 'digitar';

  useEffect(() => () => parar.current?.(), []);

  const chamar = async () => {
    parar.current?.();
    som.ligar();
    setLetras('');
    setQuantas(0);
    setMomento('chamando');
    // chuvisco e teclas precisam caber juntos na tela: a prova corre contra o relógio
    caixa.current?.scrollIntoView({ block: 'nearest' });
    try {
      const v = await fonte.ver(etapa, 0);
      const s = v.sinal;
      if (!s || !tela.current) throw new Error();
      const t = new TelaVulto(tela.current, v);
      const passo = s.dura + s.vazio;
      const t0 = performance.now();
      let quadro = 0;
      let cantada = -1;
      let vista = -1;
      let fim = false;
      const canto = s.canta.map((c, i) => (c ? som.chiar((i * passo + s.vazio) / v.fps, s.dura / v.fps) : null));
      parar.current = () => {
        cancelAnimationFrame(quadro);
        canto.forEach((c) => c?.());
        perto.current?.classList.remove('acesa');
        parar.current = null;
      };
      const volta = () => {
        const seg = (performance.now() - t0) / 1000;
        const q = Math.floor(seg * v.fps);
        if (barra.current) barra.current.style.transform = `scaleX(${Math.max(0, 1 - seg / s.segundos)})`;
        if (seg >= s.segundos) {
          parar.current?.();
          setMomento('morreu');
          return;
        }
        if (q < t.quadros) {
          t.desenhar(q);
          const i = Math.floor(q / passo);
          const dentro = q % passo >= s.vazio;
          if (dentro && i !== vista) {
            vista = i;
            setQuantas(i + 1);
          }
          const acesa = dentro && s.canta[i] ? i : -1;
          if (acesa !== cantada) {
            cantada = acesa;
            perto.current?.classList.toggle('acesa', acesa >= 0);
          }
        } else if (!fim) {
          fim = true;
          perto.current?.classList.remove('acesa');
          setMomento('digitar');
        }
        quadro = requestAnimationFrame(volta);
      };
      setMomento('passando');
      quadro = requestAnimationFrame(volta);
    } catch {
      setMomento('falhou');
    }
  };

  const por = useCallback((l: string) => setLetras((v) => (v.length < dados.valem ? v + l : v)), [dados.valem]);
  const tirar = useCallback(() => setLetras((v) => v.slice(0, -1)), []);

  useEffect(() => {
    if (!valendo) return;
    const tecla = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const l = e.key.toUpperCase();
      if (l === 'BACKSPACE') tirar();
      else if (l.length === 1 && dados.alfabeto.includes(l)) por(l);
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  }, [valendo, dados.alfabeto, por, tirar]);

  const mandar = async () => {
    const certo = await responder(letras);
    if (certo) return;
    parar.current?.();
    setMomento('morreu');
  };

  return (
    <div className="cg-gente" ref={caixa}>
      <div className="cg-olho">
        <div className={`cg-canto${valendo ? ' cantando' : ''}`} ref={perto}>
          <Cigarra />
        </div>
        <div className="cg-tela quadrada">
          <canvas ref={tela} role="img" aria-label="Moving static with hidden letters" />
          {!valendo && (
            <div className="cg-chamar">
              {momento === 'morreu' && <p>That signal died.</p>}
              {momento === 'falhou' && <p>The signal never arrived.</p>}
              <button type="button" className="cg-botao" onClick={chamar} disabled={momento === 'chamando' || espera > 0}>
                {momento === 'chamando' ? 'Calling' : espera > 0 ? `Wait ${espera} s` : momento === 'parado' ? 'Call the signal' : 'Call another'}
              </button>
            </div>
          )}
        </div>
        <div className="cg-prazo" aria-hidden="true">
          <span ref={barra} />
        </div>
      </div>
      <div className="cg-teclas" aria-disabled={!valendo}>
        <p className="cg-casas" aria-live="polite" aria-label={`Letters chosen: ${letras || 'none'}`}>
          {Array.from({ length: dados.valem }, (_, i) => (
            <span key={i}>{letras[i] ?? ''}</span>
          ))}
        </p>
        <div>
          {[...dados.alfabeto].map((l) => (
            <button key={l} type="button" onClick={() => por(l)} disabled={!valendo || letras.length >= dados.valem}>
              {l}
            </button>
          ))}
        </div>
        <div className="cg-mandar">
          <button type="button" className="cg-link" onClick={tirar} disabled={!valendo || !letras}>Erase</button>
          <button type="button" className="cg-botao" onClick={mandar} disabled={!valendo || travado || letras.length < dados.valem}>
            Answer
          </button>
        </div>
        <p className="cg-nota">{valendo ? `Signal ${quantas} of ${dados.passam}` : `Each signal lasts ${dados.segundos} seconds and never repeats.`}</p>
      </div>
    </div>
  );
}
