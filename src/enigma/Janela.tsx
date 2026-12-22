import { useRef, type PointerEvent as Toque, type ReactNode } from 'react';

/** Uma janela de sistema velho. Dá pra arrastar pelo título e fechar de verdade. */
export function Janela({ titulo, x, y, children, botoes = [], aoFechar }: {
  titulo: string;
  x: string;
  y: string;
  children: ReactNode;
  botoes?: string[];
  aoFechar?: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const pega = useRef<{ x: number; y: number; dx: number; dy: number } | null>(null);
  const pegar = (e: Toque) => {
    if ((e.target as HTMLElement).closest('button')) return;
    const m = pega.current;
    pega.current = { x: e.clientX, y: e.clientY, dx: m?.dx ?? 0, dy: m?.dy ?? 0 };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const levar = (e: Toque) => {
    const p = pega.current;
    if (!p || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
    p.dx += e.clientX - p.x;
    p.dy += e.clientY - p.y;
    p.x = e.clientX;
    p.y = e.clientY;
    if (ref.current) ref.current.style.translate = `${p.dx}px ${p.dy}px`;
  };
  return (
    <div ref={ref} className="eg-janela" style={{ left: x, top: y }}>
      <div className="eg-barra" onPointerDown={pegar} onPointerMove={levar}>
        <span>{titulo}</span>
        <button type="button" aria-label="Close" onClick={aoFechar} disabled={!aoFechar}>×</button>
      </div>
      {children}
      {botoes.length > 0 && (
        <div className="eg-botoes">
          {botoes.map((b, i) => (
            <button key={i} type="button" onClick={aoFechar}>{b}</button>
          ))}
        </div>
      )}
    </div>
  );
}
