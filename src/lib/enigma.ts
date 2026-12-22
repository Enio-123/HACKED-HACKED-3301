import type { Eliminado, EstadoEnigma, EtapaAtual, EtapaResumo, FonteEnigma, Resultado, Vulto } from '../enigma/tipos';
import { ok } from './api';
import { supabase } from './supabase';

/** Quem está perguntando, segundo o banco. */
export type AcessoEnigma = 'visitante' | 'pendente' | 'membro' | 'dono';

export interface EstadoNoApp extends EstadoEnigma {
  acesso: AcessoEnigma;
}

/** O que o banco devolve. Desligado, vêm só os quatro primeiros. */
export interface EstadoNoBanco {
  ligado: boolean;
  rodada: number;
  vencedor: string | null;
  pede_nome: boolean;
  acesso?: AcessoEnigma;
  etapas?: EtapaResumo[];
  atual?: EtapaAtual | null;
  eliminados?: Eliminado[];
}

export function doBanco(e: EstadoNoBanco): EstadoNoApp {
  return {
    ligado: e.ligado,
    rodada: e.rodada,
    vencedor: e.vencedor,
    pedeNome: e.pede_nome,
    acesso: e.acesso ?? 'visitante',
    etapas: e.etapas ?? [],
    atual: e.atual ?? null,
    eliminados: e.eliminados ?? [],
  };
}

/** A mesma porta continua sendo o mesmo objeto: sem isso, cada conferida redesenharia a tela no meio da prova. */
export function juntar(antes: EstadoNoApp | null, novo: EstadoNoApp): EstadoNoApp {
  const mesma = antes?.rodada === novo.rodada && antes.atual?.n === novo.atual?.n;
  return mesma ? { ...novo, atual: antes.atual } : novo;
}

/** O evento fala inglês: o recado do banco passa inteiro, e o resto vira uma frase curta também em inglês. */
export function erroEnigma(e: unknown): Error {
  const { message = '', code = '' } = (e ?? {}) as { message?: string; code?: string };
  if ((code === 'P0001' || code === '42501') && !/permission denied/i.test(message)) return new Error(message);
  if (/fetch|network|load failed/i.test(message)) return new Error('No connection. Try again.');
  return new Error('Could not send it. Try again.');
}

async function chamar<T>(funcao: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(funcao, args);
  if (error) throw erroEnigma(error);
  return data as T;
}

export const estadoEnigma = async () => doBanco(await chamar<EstadoNoBanco>('enigma_estado'));

export const fonteEnigma: FonteEnigma = {
  estado: estadoEnigma,
  ver: (etapa, item) => chamar<Vulto>('enigma_ver', { p_etapa: etapa, p_item: item }),
  responder: (etapa, resposta) => chamar<Resultado>('enigma_responder', { p_etapa: etapa, p_resposta: resposta }),
  assinar: (nome) => chamar<void>('enigma_assinar', { p_nome: nome }),
};

// ------------------------------------------------------------ o que este aparelho já viu

export interface Guardado {
  rodada: number;
  /** já aceitou o desafio: volta direto pras portas */
  encarou: boolean;
  /** já viu o app voltar */
  fim: boolean;
}

const CHAVE = 'rayo.enigma';

export function lerGuardado(): Guardado | null {
  try {
    const g = JSON.parse(localStorage.getItem(CHAVE) ?? 'null') as Partial<Guardado> | null;
    return g && Number.isInteger(g.rodada) ? { rodada: g.rodada as number, encarou: g.encarou === true, fim: g.fim === true } : null;
  } catch {
    return null;
  }
}

export function guardar(g: Guardado) {
  try {
    localStorage.setItem(CHAVE, JSON.stringify(g));
  } catch {
    // sem armazenamento, o aparelho só não lembra
  }
}

/** O que aparece: o app, as portas ou o final, que é só de quem ficou do lado de fora naquela rodada. */
export function cena(e: EstadoNoApp | null, g: Guardado | null): 'app' | 'portas' | 'fim' {
  if (!e) return 'app';
  if (e.ligado) return e.acesso === 'dono' ? 'app' : 'portas';
  return e.vencedor && g?.rodada === e.rodada && !g.fim ? 'fim' : 'app';
}

// ------------------------------------------------------------ painel do dono

export interface PortaNoPainel {
  n: number;
  titulo: string;
  por: string | null;
  em: string | null;
  erros: number;
  pessoas: number;
}

export interface PainelEnigma {
  ligado: boolean;
  rodada: number;
  ligado_em: string | null;
  desligado_em: string | null;
  aberto_em: string | null;
  aberto_nick: string | null;
  nome: string | null;
  premio_pr: number;
  portas: PortaNoPainel[];
}

export async function painelEnigma(): Promise<PainelEnigma> {
  return ok(await supabase.rpc('enigma_painel')) as PainelEnigma;
}

export async function ligarEnigma(ligar: boolean) {
  ok(await supabase.rpc('enigma_ligar', { p_ligar: ligar }));
}
