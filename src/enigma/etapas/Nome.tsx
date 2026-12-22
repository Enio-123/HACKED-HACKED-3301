import { useState, type CSSProperties, type FormEvent } from 'react';
import { Cigarra } from '../Cigarra';
import { FIM } from '../falas';

const TAMANHO_NOME = 24;

/** Depois da última porta, a cigarra quer saber quem foi. O app já voltou pra todo mundo, então dá pra sair sem dizer. */
export function Nome({ titulo, assinar, sair }: { titulo: string; assinar: (nome: string) => Promise<void>; sair: () => void }) {
  const [nome, setNome] = useState('');
  const [fala, setFala] = useState('');
  const [enviando, setEnviando] = useState(false);

  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    const limpo = nome.replace(/\s+/g, ' ').trim();
    if (!limpo || enviando) return;
    setEnviando(true);
    try {
      await assinar(limpo);
    } catch (erro) {
      setFala(erro instanceof Error && erro.message ? erro.message : 'Could not send it. Try again.');
      setEnviando(false);
    }
  };

  return (
    <div className="enigma-cigarra">
      <div className="cg-coluna">
        <header className="cg-topo">
          <h1>{titulo}</h1>
          <Cigarra />
          <p className="cg-comeco">the end</p>
        </header>
        <div className="cg-saudacao">
          {FIM.map((f, i) => (
            <p key={i} style={{ '--i': i } as CSSProperties}>{f}</p>
          ))}
        </div>
        <form className="cg-resposta cg-nome" onSubmit={enviar}>
          <label htmlFor="enigma-nome">What is your name?</label>
          <div>
            <input
              id="enigma-nome"
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              autoComplete="off"
              autoCapitalize="words"
              autoCorrect="off"
              spellCheck={false}
              maxLength={TAMANHO_NOME}
            />
            <button type="submit" className="cg-botao" disabled={enviando || !nome.trim()}>
              {enviando ? 'Signing' : 'Sign'}
            </button>
          </div>
          <p className="cg-nota">Everyone in the Rayo app will see it.</p>
          <p className="cg-fala" role="status">{fala || '\u00a0'}</p>
          <button type="button" className="cg-link" onClick={sair}>Leave without a name</button>
        </form>
      </div>
    </div>
  );
}
