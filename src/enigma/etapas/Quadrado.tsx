import { useEffect, useMemo, useRef, useState } from 'react';
import { TelaVulto } from '../motor/vulto';
import type { FonteEnigma, Vulto } from '../tipos';

/** Um pedaço de chuvisco parado, só pra cobrir as casas. */
function chuvisco(): string {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d')!;
  const i = x.createImageData(64, 64);
  for (let p = 0; p < i.data.length; p += 4) {
    const v = Math.random() < 0.5 ? [0, 26, 0] : [0, 92, 0];
    i.data.set([...v, 255], p);
  }
  x.putImageData(i, 0, 0);
  return c.toDataURL();
}

/** O número só existe enquanto se mexe: parado, cada quadro é ruído puro. Sem `fonte`, quem olha não pode pedir os números. */
export function Quadrado({ dados, etapa, fonte }: { dados: { casas: (string | null)[]; runas: string }; etapa: number; fonte: FonteEnigma | null }) {
  const [casa, setCasa] = useState(() => dados.casas.indexOf(null));
  const [erro, setErro] = useState(false);
  const [vez, setVez] = useState(0);
  const tela = useRef<HTMLCanvasElement>(null);
  const guardados = useRef(new Map<number, Vulto>());
  const fundo = useMemo(chuvisco, []);

  useEffect(() => {
    if (!fonte) return;
    let vivo = true;
    let quadro = 0;
    setErro(false);
    (async () => {
      let v = guardados.current.get(casa);
      if (!v) {
        v = await fonte.ver(etapa, casa);
        guardados.current.set(casa, v);
      }
      if (!vivo || !tela.current) return;
      const t = new TelaVulto(tela.current, v);
      const t0 = performance.now();
      const passo = () => {
        t.desenhar(Math.floor(((performance.now() - t0) / 1000) * v.fps) % t.quadros);
        quadro = requestAnimationFrame(passo);
      };
      passo();
    })().catch(() => vivo && setErro(true));
    return () => {
      vivo = false;
      cancelAnimationFrame(quadro);
    };
  }, [casa, etapa, fonte, vez]);

  return (
    <div className="cg-quadrado">
      <p className="cg-runas" aria-label="A sentence in runes">{dados.runas}</p>
      <div className="cg-mesa">
        <div className="cg-tela">
          <canvas
            ref={tela}
            role="img"
            aria-label={fonte ? 'Moving static with a hidden number' : 'Static'}
            style={fonte ? undefined : { backgroundImage: `url(${fundo})` }}
          />
          {erro && (
            <button type="button" className="cg-link" onClick={() => setVez((v) => v + 1)}>
              The static never arrived. Try again
            </button>
          )}
        </div>
        <div className="cg-grade" role="group" aria-label="Five by five square">
          {dados.casas.map((c, i) =>
            c === null ? (
              <button
                key={i}
                type="button"
                className={i === casa ? 'agora' : ''}
                aria-pressed={i === casa}
                aria-label={`Row ${Math.floor(i / 5) + 1}, column ${(i % 5) + 1}`}
                style={{ backgroundImage: `url(${fundo})`, backgroundPosition: `${(i * 37) % 64}px ${(i * 53) % 64}px` }}
                onClick={() => setCasa(i)}
              />
            ) : (
              <span key={i} aria-label={`Row ${Math.floor(i / 5) + 1}, column ${(i % 5) + 1}: rune`}>{c}</span>
            ),
          )}
        </div>
      </div>
      {fonte && <p className="cg-nota">Tap a cell to see its number. Keep paper close.</p>}
    </div>
  );
}
