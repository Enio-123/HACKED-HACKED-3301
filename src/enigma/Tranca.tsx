import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent, type ReactNode } from 'react';
import '@fontsource/courier-prime/latin-400.css';
import '@fontsource/courier-prime/latin-700.css';
import '@fontsource/im-fell-english/latin-400.css';
import '@fontsource/vt323/latin-400.css';
import '@fontsource/noto-sans-runic/runic-400.css';
import luzUrl from './arte/mascara-luz.webp';
import { estragar, estragarJa, quebrarAcento } from './motor/estrago';
import { carregarImagem, dormir, quieto } from './motor/base';
import { Muro } from './motor/muro';
import { Som } from './motor/som';
import { Cigarra } from './Cigarra';
import { FundoBits } from './FundoBits';
import { Janela } from './Janela';
import { AVISOS, ERROU, LETREIRO, PES, SAUDACAO, TEXTOS } from './falas';
import { Chapa } from './etapas/Chapa';
import { Gente } from './etapas/Gente';
import { Nome } from './etapas/Nome';
import { Numero } from './etapas/Numero';
import { Quadrado } from './etapas/Quadrado';
import { Sinal } from './etapas/Sinal';
import type { EstadoEnigma, EtapaAtual, FonteEnigma } from './tipos';
import './enigma.css';

type Fase = 'falha' | 'montando' | 'resgate' | 'passando' | 'cigarra' | 'nome' | 'livre';

export interface PropsTranca {
  estado: EstadoEnigma;
  fonte: FonteEnigma;
  aoMudar: (e: EstadoEnigma) => void;
  /** nomes que formam a máscara */
  nomes: string[];
  /** pula a queda do app pra quem já viu nesta rodada */
  jaViu: boolean;
  /** quem já aceitou o desafio volta direto pras portas */
  direto?: boolean;
  aoVer: () => void;
  aoEncarar?: () => void;
  /** o app de verdade: o evento estraga uma cópia dele, nunca o original */
  vitima: () => HTMLElement | null;
  acesso: 'responde' | 'entrar' | 'sem-acesso';
  entrar: () => void;
  aoSair: () => void;
  /** o que vem depois de tudo, no fim da coluna */
  rodape?: ReactNode;
}

const ROMANOS = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'];
const PORTAS = ['', 'one door', 'two doors', 'three doors', 'four doors', 'five doors', 'six doors'];

export function Tranca(p: PropsTranca) {
  const { estado, fonte, aoMudar, nomes, jaViu, direto = false, aoVer, aoEncarar, vitima, acesso, entrar, aoSair, rodape } = p;
  const vencedor = estado.vencedor;
  const fim = !vencedor ? null : estado.pedeNome ? 'nome' : 'livre';
  const [fase, setFase] = useState<Fase>(fim ?? (direto ? 'cigarra' : jaViu ? 'montando' : 'falha'));
  const [avisos, setAvisos] = useState(0);
  const [sobrou, setSobrou] = useState(true);
  const porta = estado.atual?.n ?? estado.etapas.length;
  const copia = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const bicho = useRef<HTMLDivElement>(null);
  const tela = useRef<HTMLDivElement>(null);
  const muro = useRef<Muro | null>(null);
  const som = useMemo(() => new Som(), []);
  const faseRef = useRef(fase);
  faseRef.current = fase;
  // Só valem na montagem: mudar depois não refaz a abertura.
  const inicial = useRef({ nomes, jaViu, abre: !direto && !fim, aoVer, vitima });

  // ---------------------------------------------------------------- o app cai
  useEffect(() => {
    let vivo = true;
    const ini = inicial.current;
    if (!ini.abre) return () => som.fechar();
    const imagem = carregarImagem(luzUrl).catch(() => null);
    const alvo = ini.vitima()?.cloneNode(true) as HTMLElement | undefined;
    const raiz = copia.current!;
    if (alvo) raiz.replaceChildren(...alvo.childNodes);
    (async () => {
      if (!ini.jaViu && !quieto()) {
        await dormir(1100);
        if (!vivo) return;
        som.falha();
        await estragar(raiz, () => vivo, (i) => {
          if (i >= 9 && i % 3 === 0) {
            setAvisos((n) => Math.min(n + 1, AVISOS.length));
            som.bipe();
          }
        });
        if (!vivo) return;
        await dormir(1200);
      } else estragarJa(raiz);
      const mascara = await imagem;
      if (!vivo) return;
      setAvisos(0);
      setFase('montando');
      ini.aoVer();
      await dormir(30);
      if (!vivo || !canvas.current) return;
      const m = new Muro(canvas.current, ini.nomes, mascara);
      muro.current = m;
      if (quieto()) m.mostrar('mascara');
      else {
        som.despejo();
        await m.correr(ini.jaViu ? 500 : 1500);
        await m.revelar('mascara', ini.jaViu ? 600 : 1200);
      }
      if (vivo && faseRef.current === 'montando') setFase('resgate');
    })();
    return () => {
      vivo = false;
      muro.current?.destruir();
      muro.current = null;
      som.fechar();
    };
  }, [som]);

  useEffect(() => {
    if (fase !== 'resgate' || quieto()) return;
    return muro.current?.vigiar();
  }, [fase]);

  // O nome da aba também cai junto.
  useEffect(() => {
    const antes = document.title;
    document.title = `HACKED BY ${TEXTOS.nome.toUpperCase()}`;
    return () => {
      document.title = antes;
    };
  }, []);

  const encarar = async () => {
    som.ligar();
    aoEncarar?.();
    setFase('passando');
    const m = muro.current;
    if (m && !quieto()) {
      som.despejo();
      await m.revelar('cigarra', 800);
      await dormir(700);
      if (!muro.current) return;
    }
    setFase('cigarra');
  };

  // ---------------------------------------------------------------- alguém abriu a última porta
  const soltar = useCallback(() => {
    setFase('livre');
    som.livre();
  }, [som]);
  useEffect(() => {
    if (fim === 'nome') setFase('nome');
    else if (fim) soltar();
  }, [fim, soltar]);

  const lampada = useCallback((aceso: boolean) => {
    bicho.current?.classList.toggle('acesa', aceso);
  }, []);

  // Porta nova começa do topo, pra ninguém perder a troca.
  useEffect(() => {
    tela.current?.scrollTo(0, 0);
  }, [porta]);

  const pagina = fase === 'montando' || fase === 'resgate' || fase === 'passando';
  const quantas = estado.etapas.length;
  const largo = window.innerWidth >= 760;

  return (
    <div className={`enigma fase-${fase}`} data-porta={fase === 'cigarra' ? porta : undefined} role="dialog" aria-modal="true" aria-label="This app has been hacked" lang="en" translate="no">
      {(fase === 'falha' || pagina) && <div ref={copia} className="enigma-app" inert aria-hidden="true" />}

      {fase === 'falha' &&
        AVISOS.slice(0, avisos).map((a, i) => (
          <Janela key={i} titulo={a.titulo} botoes={a.botoes} x={`${4 + i * 5}%`} y={`${12 + i * 8.5}%`}>
            <p className="eg-aviso">{a.texto}</p>
          </Janela>
        ))}

      {pagina && (
        <section className="enigma-pagina" aria-hidden={fase !== 'resgate'}>
          <canvas ref={canvas} className="enigma-muro" aria-hidden="true" />
          {fase === 'resgate' && (
            <>
              <div className="ep-texto">
                <h1>
                  <span>THIS APP GOT</span> <span className="ep-pisca">HACKED</span>
                </h1>
                <p className="ep-por">hacked by {TEXTOS.nome}</p>
                <p>ranking, lineups, cups, x1: all ours</p>
                <p className="ep-lixo">this {quebrarAcento('app’s')} security is garbage.</p>
                <p className="ep-paga">to give it back: {TEXTOS.preco}</p>
                <p className="ep-paga">CRYPTO ONLY. wallet: undefined</p>
                <p>we dont take pix, IOUs or vbucks</p>
                <p>or somebody opens the {quantas === 1 ? 'door' : `${quantas} doors`}</p>
                <button type="button" onClick={encarar}>Take the challenge</button>
                <p className="ep-html">&lt;!- end of page -&gt;</p>
              </div>
              <p className="ep-letreiro" aria-hidden="true">
                <span>{LETREIRO}{LETREIRO}</span>
              </p>
              {sobrou && (
                <Janela
                  titulo={AVISOS[0].titulo}
                  botoes={AVISOS[0].botoes}
                  x={largo ? '70%' : '54%'}
                  y={largo ? '79%' : '1%'}
                  aoFechar={() => {
                    som.ligar();
                    som.bipe();
                    setSobrou(false);
                  }}
                >
                  <p className="eg-aviso">{AVISOS[0].texto}</p>
                </Janela>
              )}
            </>
          )}
        </section>
      )}

      {fase === 'cigarra' && (
        <div className="enigma-cigarra" ref={tela}>
          {porta === 3 && <FundoBits porta={porta} />}
          <div className="cg-coluna">
            <header className="cg-topo" ref={bicho}>
              <h1>{TEXTOS.nome}</h1>
              <Cigarra />
              <p className="cg-comeco">the beginning</p>
            </header>
            <Portas estado={estado} fonte={fonte} aoMudar={aoMudar} som={som} lampada={lampada} acesso={acesso} entrar={entrar} assina={TEXTOS.assina} />
            {rodape}
          </div>
        </div>
      )}

      {fase === 'nome' && (
        <Nome
          titulo={TEXTOS.nome}
          assinar={async (nome) => {
            await fonte.assinar(nome);
            aoMudar(await fonte.estado());
          }}
          sair={soltar}
        />
      )}

      {fase === 'livre' && (
        <section className="enigma-livre">
          <Cigarra />
          <div>
            <h1>The app is back</h1>
            <p>{vencedor} opened the last door. Nothing was deleted and nothing left this app.</p>
            <p>The cicada went back underground.</p>
            <button type="button" onClick={aoSair}>Enter the app</button>
          </div>
        </section>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ as portas

function Portas({ estado, fonte, aoMudar, som, lampada, acesso, entrar, assina }: {
  estado: EstadoEnigma;
  fonte: FonteEnigma;
  aoMudar: (e: EstadoEnigma) => void;
  som: Som;
  lampada: (a: boolean) => void;
  acesso: PropsTranca['acesso'];
  entrar: () => void;
  assina: string;
}) {
  const atual = estado.atual;
  const quantas = estado.etapas.length;
  const portas = PORTAS[quantas] ?? `${quantas} doors`;

  return (
    <>
      {atual?.n === 1 && (
        <div className="cg-saudacao">
          {SAUDACAO.map((f, i) => (
            <p key={i} style={{ '--i': i } as CSSProperties}>{f.replace('{portas}', portas)}</p>
          ))}
          <p className="cg-assina" style={{ '--i': SAUDACAO.length } as CSSProperties}>{assina}</p>
        </div>
      )}

      <ol className="cg-portas" aria-label="Doors of the challenge">
        {estado.etapas.map((e) => {
          const situacao = e.resolvida ? 'aberta' : e.n === atual?.n ? 'agora' : 'fechada';
          return (
            <li key={e.n} className={situacao}>
              <span className="cg-romano">{ROMANOS[e.n - 1]}</span>
              <span className="cg-quem">{e.resolvida ? e.por ?? 'open' : situacao === 'agora' ? 'now' : 'closed'}</span>
            </li>
          );
        })}
      </ol>

      {atual && (
        <EtapaTela key={atual.n} etapa={atual} quantas={quantas} fonte={fonte} aoMudar={aoMudar} som={som} lampada={lampada} acesso={acesso} entrar={entrar} />
      )}

      {estado.eliminados.length > 0 && (
        <div className="cg-eliminados">
          <h3>Eliminated by the cicada at this door</h3>
          <ul>
            {estado.eliminados.map((e) => (
              <li key={e.nick}>
                <span>{e.nick}</span>
                <span>{e.vezes === 1 ? 'once' : `${e.vezes} times`}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}

function EtapaTela({ etapa, quantas, fonte, aoMudar, som, lampada, acesso, entrar }: {
  etapa: EtapaAtual;
  quantas: number;
  fonte: FonteEnigma;
  aoMudar: (e: EstadoEnigma) => void;
  som: Som;
  lampada: (a: boolean) => void;
  acesso: PropsTranca['acesso'];
  entrar: () => void;
}) {
  const [resposta, setResposta] = useState('');
  const [fala, setFala] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [volta, setVolta] = useState(0);
  const [, tique] = useState(0);
  const erros = useRef(0);
  const falta = Math.max(0, Math.ceil((volta - Date.now()) / 1000));

  useEffect(() => {
    if (volta <= Date.now()) return;
    const r = window.setInterval(() => tique((v) => v + 1), 500);
    const f = window.setTimeout(() => window.clearInterval(r), volta - Date.now() + 600);
    return () => {
      window.clearInterval(r);
      window.clearTimeout(f);
    };
  }, [volta]);

  const responder = async (texto: string): Promise<boolean> => {
    if (!texto.trim() || enviando || falta > 0) return false;
    som.ligar();
    setEnviando(true);
    try {
      const r = await fonte.responder(etapa.n, texto);
      if (r.certo) {
        som.certo();
        aoMudar(await fonte.estado());
        return true;
      }
      som.errado();
      setFala(r.fala ?? ERROU[erros.current++ % ERROU.length]);
      if (r.espera > 0) setVolta(Date.now() + r.espera * 1000);
      void fonte.estado().then(aoMudar).catch(() => undefined);
    } catch (e) {
      setFala(e instanceof Error && e.message ? e.message : 'Could not send it. Try again.');
    } finally {
      setEnviando(false);
    }
    return false;
  };

  return (
    <section className={`cg-etapa tipo-${etapa.tipo}`} aria-label={`Door ${etapa.n} of ${quantas}`}>
      <p className="cg-conta">Door {etapa.n} of {quantas}</p>
      <div className="cg-caixa">
        <h2>{etapa.titulo}</h2>
        <p className="cg-texto">{etapa.texto}</p>
        {etapa.tipo === 'sinal' && <Sinal dados={etapa.dados} som={som} lampada={lampada} />}
        {etapa.tipo === 'chapa' && <Chapa dados={etapa.dados} />}
        {etapa.tipo === 'quadrado' && <Quadrado dados={etapa.dados} etapa={etapa.n} fonte={acesso === 'responde' ? fonte : null} />}
        {etapa.tipo === 'numero' && <Numero dados={etapa.dados} />}
        {etapa.tipo === 'gente' && acesso === 'responde' && (
          <Gente dados={etapa.dados} etapa={etapa.n} fonte={fonte} som={som} travado={enviando || falta > 0} espera={falta} responder={responder} />
        )}
        {acesso === 'responde' && etapa.tipo !== 'gente' && (
          <form
            className="cg-resposta"
            onSubmit={(ev: FormEvent) => {
              ev.preventDefault();
              void responder(resposta);
            }}
          >
            <label htmlFor="enigma-resposta">What does the cicada want to hear?</label>
            <div>
              <input
                id="enigma-resposta"
                value={resposta}
                onChange={(e) => setResposta(e.target.value)}
                autoComplete="off"
                autoCapitalize="characters"
                autoCorrect="off"
                spellCheck={false}
                maxLength={120}
              />
              <button type="submit" className="cg-botao" disabled={enviando || falta > 0 || !resposta.trim()}>
                {enviando ? 'Listening' : falta > 0 ? `Wait ${falta} s` : 'Answer'}
              </button>
            </div>
          </form>
        )}
        {acesso === 'entrar' && (
          <div className="cg-resposta">
            <p className="cg-nota">Anyone can look. Only Rayo members can answer.</p>
            <button type="button" className="cg-botao" onClick={entrar}>Sign in with Discord to answer</button>
          </div>
        )}
        {acesso === 'sem-acesso' && <p className="cg-nota">The staff has not opened your access. You can look, but you cannot answer.</p>}
        <p className="cg-fala" role="status">{fala || '\u00a0'}</p>
      </div>
      <p className="cg-pe" aria-hidden="true">{PES[(etapa.n - 1) % PES.length]}</p>
    </section>
  );
}
