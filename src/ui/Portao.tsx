import {
  Component, createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode,
} from 'react';
import type { Tranca as TipoTranca } from '../enigma/Tranca';
import { useBase } from '../lib/base';
import { cena, estadoEnigma, fonteEnigma, guardar, juntar, lerGuardado, type EstadoNoApp, type Guardado } from '../lib/enigma';
import { entrarComDiscord, useSessao } from '../lib/sessao';
import { useAtualizacaoPeriodica } from '../lib/usarCarga';
import { procurarVersao } from '../lib/versao';

/** Quanto esperar pela resposta do banco antes de abrir o app assim mesmo. */
const ESPERA_ESTADO = 3000;
/** Quanto esperar pelo arquivo do evento antes de fechar o app com a tela simples. */
const ESPERA_EVENTO = 12000;

interface PortaoCtx {
  /** pergunta de novo ao banco se o evento está ligado */
  conferir: () => Promise<void>;
  /** o dono olha o que todo mundo está vendo */
  espiar: () => void;
}

const Ctx = createContext<PortaoCtx>({ conferir: async () => {}, espiar: () => {} });
export const usePortao = () => useContext(Ctx);

/**
 * Fica entre o app e quem usa. Com o evento ligado, mostra as portas no lugar do app, que continua montado por baixo.
 * Sem resposta do banco, o app abre normal. Com o evento ligado ninguém passa: se a tela dele não carregar ou quebrar
 * neste aparelho, entra uma simples no lugar.
 */
export function Portao({ children }: { children: ReactNode }) {
  const { sessao, recarregarEu } = useSessao();
  const { membros, carregando: carregandoBase, recarregar } = useBase();
  const [estado, setEstado] = useState<EstadoNoApp | null>(null);
  const [guardado, setGuardado] = useState(lerGuardado);
  // Quem já ficou do lado de fora não vê o app piscar enquanto a resposta não chega.
  const [conferindo, setConferindo] = useState(() => guardado !== null && !guardado.fim);
  const [espiando, setEspiando] = useState(false);
  const [Tranca, setTranca] = useState<typeof TipoTranca | null>(null);
  const [falhou, setFalhou] = useState(false);
  const app = useRef<HTMLDivElement>(null);
  const pedido = useRef(0);

  const receber = useCallback((e: EstadoNoApp) => {
    pedido.current++;
    setEstado((antes) => juntar(antes, e));
  }, []);
  const conferir = useCallback(async () => {
    const meu = ++pedido.current;
    const e = await estadoEnigma().catch(() => null); // sem resposta, tudo segue como está
    if (meu !== pedido.current) return;
    if (e) setEstado((antes) => juntar(antes, e));
    setConferindo(false);
  }, []);

  const olhando = espiando && estado !== null && (estado.ligado || estado.vencedor !== null);
  const mostra = olhando ? 'portas' : cena(estado, guardado);
  useEffect(() => {
    void conferir();
  }, [conferir, sessao?.user.id]);
  useAtualizacaoPeriodica(() => void conferir(), mostra === 'app' && !estado?.ligado ? 60_000 : 15_000);

  useEffect(() => {
    if (!conferindo) return;
    const t = window.setTimeout(() => setConferindo(false), ESPERA_ESTADO);
    return () => window.clearTimeout(t);
  }, [conferindo]);

  // Desligado sem ninguém abrir a última porta: não tem final pra ver, e este aparelho não precisa mais esperar.
  useEffect(() => {
    if (!estado || estado.ligado) return;
    setEspiando((v) => v && estado.vencedor !== null);
    if (!guardado || guardado.fim || cena(estado, guardado) === 'fim') return;
    const novo = { ...guardado, fim: true };
    guardar(novo);
    setGuardado(novo);
  }, [estado, guardado]);

  // O evento só é carregado quando precisa aparecer.
  const precisa = mostra !== 'app';
  useEffect(() => {
    if (!precisa || Tranca) return;
    let vivo = true;
    const desistir = () => vivo && setFalhou(true);
    const t = window.setTimeout(desistir, ESPERA_EVENTO);
    import('../enigma/Tranca')
      .then((m) => {
        if (!vivo) return;
        setTranca(() => m.Tranca);
        setFalhou(false);
      })
      .catch(desistir);
    return () => {
      vivo = false;
      window.clearTimeout(t);
    };
  }, [precisa, Tranca]);

  const pronta = precisa && !falhou && Tranca !== null && !carregandoBase;
  // O final pode faltar, as portas não.
  const simples = falhou && mostra === 'portas' && !olhando;
  useEffect(() => {
    if (simples) procurarVersao(); // o arquivo pode ter mudado de nome numa versão mais nova
  }, [simples]);

  const fechado = pronta || simples;
  useLayoutEffect(() => {
    if (!fechado) return;
    // Uma janela aberta do app ficaria por cima de tudo.
    for (const d of document.querySelectorAll<HTMLDialogElement>('dialog[open]')) d.close();
    const { style } = document.documentElement;
    const antes = style.overflow;
    style.overflow = 'hidden';
    return () => {
      style.overflow = antes;
    };
  }, [fechado]);

  const nomes = useMemo(() => membros.filter((m) => m.status === 'ativo' && m.nick).map((m) => m.nick as string), [membros]);
  const anotar = (g: Partial<Guardado>) => {
    if (olhando || !estado) return;
    const novo = { encarou: false, fim: false, ...(guardado?.rodada === estado.rodada ? guardado : null), ...g, rodada: estado.rodada };
    guardar(novo);
    setGuardado(novo);
  };
  /** Uma cópia do app na altura em que a pessoa estava. */
  const copiar = () => {
    const copia = app.current?.cloneNode(true) as HTMLElement | undefined;
    copia?.querySelector('.portao-faixa')?.remove();
    const conteudo = copia?.querySelector<HTMLElement>('.conteudo');
    if (conteudo) conteudo.style.marginTop = `${-window.scrollY}px`;
    return copia ?? null;
  };
  const sair = () => {
    anotar({ fim: true });
    setEspiando(false);
    // O PR e as conquistas mudaram enquanto o app estava fechado.
    void recarregar();
    void recarregarEu();
  };

  const contexto = useMemo<PortaoCtx>(() => ({ conferir, espiar: () => setEspiando(true) }), [conferir]);
  const conhecido = guardado?.rodada === estado?.rodada ? guardado : null;

  return (
    <Ctx.Provider value={contexto}>
      <div ref={app} className="portao-app" inert={fechado}>
        {estado?.ligado && estado.acesso === 'dono' && (
          <div className="portao-faixa" role="note">
            <span>O app está fechado pra todo mundo, menos pra você.</span>
            <button type="button" onClick={() => setEspiando(true)}>Ver a tela deles</button>
            <a href="#/staff?aba=cicada">Abrir o painel</a>
          </div>
        )}
        {children}
      </div>
      {(conferindo || (precisa && !falhou && !pronta && conhecido)) && <div className="portao-escuro" />}
      {simples && <TelaSimples />}
      {pronta && Tranca && estado && (
        <Cerca aoQuebrar={() => setFalhou(true)}>
          <Tranca
            key={`${estado.rodada}-${olhando}`}
            estado={estado}
            fonte={fonteEnigma}
            aoMudar={(e) => receber({ ...estado, ...e })}
            nomes={nomes}
            jaViu={!olhando && conhecido !== null}
            direto={!olhando && conhecido?.encarou === true}
            aoVer={() => anotar({})}
            aoEncarar={() => anotar({ encarou: true })}
            vitima={copiar}
            acesso={estado.acesso === 'visitante' ? 'entrar' : estado.acesso === 'pendente' ? 'sem-acesso' : 'responde'}
            entrar={() => void entrarComDiscord()}
            aoSair={sair}
          />
          {olhando && (
            <button type="button" className="portao-sair" onClick={() => setEspiando(false)}>Voltar pro app</button>
          )}
        </Cerca>
      )}
    </Ctx.Provider>
  );
}

/** O app fechado sem depender de nenhum arquivo a mais. */
function TelaSimples() {
  return (
    <div className="portao-simples">
      <p>HACKED BY CICADA 3301</p>
      <p>The doors did not load on this device.</p>
      <button type="button" onClick={() => window.location.reload()}>Try again</button>
    </div>
  );
}

/** Se a tela do evento quebrar, ela some e avisa o portão. */
class Cerca extends Component<{ children: ReactNode; aoQuebrar: () => void }, { quebrou: boolean }> {
  state = { quebrou: false };
  static getDerivedStateFromError() {
    return { quebrou: true };
  }
  componentDidCatch() {
    this.props.aoQuebrar();
  }
  render() {
    return this.state.quebrou ? null : this.props.children;
  }
}
