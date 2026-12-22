import { Copiar } from './Copiar';

export function Numero({ dados }: { dados: { n: string; e: number; c: string } }) {
  return (
    <div className="cg-numero">
      <div className="cg-gigante">
        <span className="cg-sigla">n</span>
        <p>{dados.n}</p>
        <Copiar texto={dados.n} rotulo="Copy n" />
      </div>
      <div>
        <span className="cg-sigla">e</span>
        <p>{dados.e}</p>
      </div>
      <div>
        <span className="cg-sigla">c</span>
        <p>{dados.c}</p>
        <Copiar texto={dados.c} rotulo="Copy c" />
      </div>
    </div>
  );
}
