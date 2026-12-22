import { useState } from 'react';
import { fmtDataCurta, fmtHora } from '../../lib/datas';
import { ligarEnigma, painelEnigma, type PainelEnigma, type PortaNoPainel } from '../../lib/enigma';
import { mensagemErro } from '../../lib/erros';
import { useAtualizacaoPeriodica, useCarga } from '../../lib/usarCarga';
import { CaixaErro, Carregando, Vazio } from '../../ui/comum';
import { usePortao } from '../../ui/Portao';
import { useToast } from '../../ui/toast';

const quando = (iso: string) => `${fmtDataCurta(iso)}, ${fmtHora(iso)}`;

/** Só o dono abre: liga e desliga o evento e acompanha as portas. */
export function EnigmaDono() {
  const { dados, erro, carregando, recarregar } = useCarga(painelEnigma, []);
  const { conferir, espiar } = usePortao();
  const { avisar } = useToast();
  const [mudando, setMudando] = useState(false);
  useAtualizacaoPeriodica(() => void recarregar(true), 15_000, dados?.ligado === true);

  if (carregando) return <Carregando linhas={3} />;
  if (erro || !dados) return <CaixaErro mensagem={erro ?? 'Algo deu errado. Tente de novo.'} tentar={() => void recarregar()} />;

  const mudar = async (ligar: boolean) => {
    const pergunta = ligar
      ? 'Ligar agora? O app fecha pra todo mundo, menos pra você, até alguém abrir a última porta ou você desligar aqui.'
      : 'Desligar e devolver o app pra todo mundo? As portas já abertas não ficam guardadas.';
    if (!window.confirm(pergunta)) return;
    setMudando(true);
    try {
      await ligarEnigma(ligar);
      avisar(ligar ? 'Ligado. Só você está com o app aberto.' : 'Desligado. O app voltou pra todo mundo.');
      await Promise.all([recarregar(true), conferir()]);
    } catch (e) {
      avisar(mensagemErro(e), true);
    } finally {
      setMudando(false);
    }
  };

  return (
    <>
      <section className="cartao form" aria-labelledby="t-cicada">
        <div className="secao-titulo">
          <h2 id="t-cicada">Cicada 3301</h2>
          <span className={`selo${dados.ligado ? ' selo-vermelho' : ''}`}>{dados.ligado ? 'Ligado' : 'Desligado'}</span>
        </div>
        <p className="muted">{situacao(dados)}</p>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {dados.ligado ? (
            <>
              <button type="button" className="btn btn-primario" disabled={mudando} onClick={() => void mudar(false)}>Desligar e devolver o app</button>
              <button type="button" className="btn btn-secundario" onClick={espiar}>Ver a tela deles</button>
            </>
          ) : (
            <button type="button" className="btn btn-primario" disabled={mudando || dados.portas.length === 0} onClick={() => void mudar(true)}>Ligar</button>
          )}
        </div>
      </section>

      <section className="secao" aria-labelledby="t-portas">
        <h2 id="t-portas">Portas</h2>
        {dados.portas.length === 0 ? (
          <Vazio titulo="As portas ainda não foram carregadas" />
        ) : (
          <div className="lista">
            {dados.portas.map((p, i) => (
              <div key={p.n} className="linha">
                <div className="linha-corpo">
                  <div className="linha-titulo">{p.n}. {p.titulo}</div>
                  <div className="linha-sub">{andamento(p, dados, i === 0 || dados.portas[i - 1].por !== null)}</div>
                </div>
                {p.erros > 0 && <span className="muted pequeno">{p.erros} {p.erros === 1 ? 'erro' : 'erros'}</span>}
              </div>
            ))}
          </div>
        )}
      </section>
    </>
  );
}

function situacao(d: PainelEnigma): string {
  if (d.ligado) return `Ligado desde ${quando(d.ligado_em!)}. O app está fechado pra todo mundo, menos pra você, e só volta quando alguém abrir a última porta ou quando você desligar.`;
  if (d.aberto_em) {
    const quem = d.nome && d.nome !== d.aberto_nick ? `${d.nome} (${d.aberto_nick})` : d.aberto_nick;
    return `Resolvido por ${quem} em ${quando(d.aberto_em)}. O app voltou pra todo mundo, e a pessoa ganhou a conquista e ${d.premio_pr} PR.`;
  }
  return 'O app está normal pra todo mundo. Ao ligar, ele fecha pra todos, menos pra você, até alguém abrir a última porta.';
}

function andamento(p: PortaNoPainel, d: PainelEnigma, anteriorAberta: boolean): string {
  if (p.por && p.em) return `Aberta por ${p.por} em ${quando(p.em)}`;
  if (d.ligado && anteriorAberta) return p.pessoas === 0 ? 'É a da vez' : `É a da vez, ${p.pessoas} ${p.pessoas === 1 ? 'pessoa já errou' : 'pessoas já erraram'}`;
  return 'Fechada';
}
