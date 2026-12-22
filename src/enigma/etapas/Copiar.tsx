import { useState } from 'react';

export function Copiar({ texto, rotulo = 'Copy' }: { texto: string; rotulo?: string }) {
  const [msg, setMsg] = useState('');
  return (
    <button
      type="button"
      className="cg-link"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(texto);
          setMsg('Copied');
        } catch {
          setMsg('Could not copy. Press and hold the text.');
        }
        setTimeout(() => setMsg(''), 1800);
      }}
    >
      <span aria-live="polite">{msg || rotulo}</span>
    </button>
  );
}
