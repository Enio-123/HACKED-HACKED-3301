import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { EtapaAtual } from '../../src/enigma/tipos';
import { cena, doBanco, erroEnigma, guardar, juntar, lerGuardado, type EstadoNoApp, type Guardado } from '../../src/lib/enigma';

const porta = (n: number): EtapaAtual => ({ n, titulo: `Porta ${n}`, texto: '', tipo: 'numero', dados: { n: '15', e: 3, c: '8' } });
const ligado = (m: Partial<EstadoNoApp> = {}): EstadoNoApp => ({
  ligado: true, rodada: 2, etapas: [], atual: porta(1), eliminados: [], vencedor: null, pedeNome: false, acesso: 'membro', ...m,
});
const desligado = (m: Partial<EstadoNoApp> = {}) => ligado({ ligado: false, atual: null, acesso: 'visitante', ...m });
const viu = (m: Partial<Guardado> = {}): Guardado => ({ rodada: 2, encarou: true, fim: false, ...m });

describe('o que aparece no lugar do app', () => {
  it('sem resposta do banco, o app', () => {
    expect(cena(null, null)).toBe('app');
    expect(cena(null, viu())).toBe('app');
  });
  it('ligado fecha pra todo mundo, menos pro dono', () => {
    for (const acesso of ['visitante', 'pendente', 'membro'] as const) expect(cena(ligado({ acesso }), null)).toBe('portas');
    expect(cena(ligado({ acesso: 'dono' }), viu())).toBe('app');
  });
  it('o final é só de quem ficou de fora naquela rodada, e uma vez', () => {
    const fim = desligado({ vencedor: 'Caio' });
    expect(cena(fim, viu())).toBe('fim');
    expect(cena(fim, viu({ fim: true }))).toBe('app');
    expect(cena(fim, viu({ rodada: 1 }))).toBe('app');
    expect(cena(fim, null)).toBe('app');
  });
  it('desligado na mão não tem final', () => {
    expect(cena(desligado(), viu())).toBe('app');
  });
});

describe('conferidas seguidas', () => {
  it('a mesma porta continua sendo o mesmo objeto', () => {
    const antes = ligado();
    const depois = juntar(antes, ligado({ eliminados: [{ nick: 'Ana', vezes: 1 }] }));
    expect(depois.atual).toBe(antes.atual);
    expect(depois.eliminados).toHaveLength(1);
  });
  it('porta nova ou rodada nova troca', () => {
    expect(juntar(ligado(), ligado({ atual: porta(2) })).atual?.n).toBe(2);
    const nova = ligado({ rodada: 3 });
    expect(juntar(ligado(), nova)).toBe(nova);
    expect(juntar(null, nova)).toBe(nova);
    expect(juntar(ligado(), desligado()).atual).toBeNull();
  });
});

describe('o que vem do banco', () => {
  it('desligado vem curto, e o resto fica vazio', () => {
    expect(doBanco({ ligado: false, rodada: 0, vencedor: null, pede_nome: false })).toEqual({
      ligado: false, rodada: 0, vencedor: null, pedeNome: false, acesso: 'visitante', etapas: [], atual: null, eliminados: [],
    });
  });
  it('os recados do banco passam, os erros técnicos viram uma frase curta em inglês', () => {
    expect(erroEnigma({ code: 'P0001', message: 'Too fast. Wait a minute.' }).message).toBe('Too fast. Wait a minute.');
    expect(erroEnigma({ code: '42501', message: 'You already hold the key.' }).message).toBe('You already hold the key.');
    expect(erroEnigma({ code: '42501', message: 'permission denied for function enigma_ver' }).message).toBe('Could not send it. Try again.');
    expect(erroEnigma({ message: 'TypeError: Failed to fetch' }).message).toBe('No connection. Try again.');
    expect(erroEnigma(null).message).toBe('Could not send it. Try again.');
  });
});

describe('o que o aparelho lembra', () => {
  const caixa = new Map<string, string>();
  beforeEach(() => {
    caixa.clear();
    vi.stubGlobal('localStorage', { getItem: (k: string) => caixa.get(k) ?? null, setItem: (k: string, v: string) => void caixa.set(k, v) });
  });
  it('guarda e lê', () => {
    expect(lerGuardado()).toBeNull();
    guardar(viu());
    expect(lerGuardado()).toEqual(viu());
  });
  it('lixo guardado ou armazenamento bloqueado não quebram nada', () => {
    for (const lixo of ['', '{', '7', '{"rodada":"2"}', 'null']) {
      caixa.set('rayo.enigma', lixo);
      expect(lerGuardado()).toBeNull();
    }
    const bloqueado = () => {
      throw new Error('bloqueado');
    };
    vi.stubGlobal('localStorage', { getItem: bloqueado, setItem: bloqueado });
    expect(lerGuardado()).toBeNull();
    expect(() => guardar(viu())).not.toThrow();
  });
});
