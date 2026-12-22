/** Conteúdo de uma porta. Vem do banco só quando a porta anterior foi aberta. */
export type DadosEtapa =
  | { tipo: 'sinal'; dados: { pulsos: number[]; notas: number[]; unidade: number } }
  | { tipo: 'chapa'; dados: { linhas: { letras: string; virada: string }[]; pares: [number, number][] } }
  | { tipo: 'quadrado'; dados: { casas: (string | null)[]; runas: string } }
  | { tipo: 'gente'; dados: { alfabeto: string; passam: number; valem: number; segundos: number } }
  | { tipo: 'numero'; dados: { n: string; e: number; c: string } };

export type EtapaAtual = DadosEtapa & {
  n: number;
  titulo: string;
  texto: string;
};

export interface EtapaResumo {
  n: number;
  resolvida: boolean;
  por: string | null;
}

export interface Eliminado {
  nick: string;
  vezes: number;
}

export interface EstadoEnigma {
  ligado: boolean;
  /** muda a cada vez que o evento é ligado: serve pra saber quem já viu a abertura */
  rodada: number;
  etapas: EtapaResumo[];
  atual: EtapaAtual | null;
  eliminados: Eliminado[];
  /** preenchido quando alguém abriu a última porta desta rodada */
  vencedor: string | null;
  /** só pra quem abriu a última porta, enquanto não disser o nome */
  pedeNome: boolean;
}

export interface Resultado {
  certo: boolean;
  /** segundos até poder tentar de novo */
  espera: number;
  acabou: boolean;
  /** recado próprio daquela resposta, no lugar da piada */
  fala?: string | null;
}

/** Quadros prontos: um bit por ponto, linha por linha, em base64. */
export interface Vulto {
  l: number;
  a: number;
  fps: number;
  dados: string;
  /** só na prova ao vivo: quantos quadros cada sinal dura, quantos ficam vazios antes dele e quais são cantados */
  sinal?: { dura: number; vazio: number; canta: boolean[]; segundos: number };
}

/** De onde vêm o estado e as respostas: do banco no app, de um simulador no teste. */
export interface FonteEnigma {
  estado(): Promise<EstadoEnigma>;
  ver(etapa: number, item: number): Promise<Vulto>;
  responder(etapa: number, resposta: string): Promise<Resultado>;
  /** o nome de quem abriu a última porta, que aparece no fim pra todo mundo */
  assinar(nome: string): Promise<void>;
}
