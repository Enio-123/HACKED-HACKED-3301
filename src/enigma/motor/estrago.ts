import { dormir } from './base';
import { PICHACAO } from '../falas';

/** Texto salvo num formato e lido em outro: "segurança" vira "seguranÃ§a", e um apóstrofo vira "â€™". */
export const quebrarAcento = (s: string) => new TextDecoder('windows-1252').decode(new TextEncoder().encode(s));

const SEM_IMAGEM = 'data:image/png;base64,AAAA';

function textos(raiz: HTMLElement): Text[] {
  const lista: Text[] = [];
  const it = document.createTreeWalker(raiz, NodeFilter.SHOW_TEXT);
  for (let n = it.nextNode(); n; n = it.nextNode()) if (n.nodeValue && n.nodeValue.trim().length > 1) lista.push(n as Text);
  return lista;
}

function pichar(n: Text) {
  const s = n.nodeValue ?? '';
  const q = Math.random();
  if (q < 0.5) n.nodeValue = PICHACAO[Math.floor(Math.random() * PICHACAO.length)];
  else if (q < 0.8) n.nodeValue = quebrarAcento(s);
  else n.nodeValue = [...s].reverse().join('');
}

function quebrarImagens(raiz: HTMLElement) {
  for (const im of raiz.querySelectorAll('img')) {
    im.alt ||= 'logo';
    im.src = SEM_IMAGEM;
  }
}

/** Estraga uma cópia do app de uma vez, pra quem já viu isso acontecer. */
export function estragarJa(raiz: HTMLElement) {
  for (const t of textos(raiz)) if (Math.random() < 0.55) pichar(t);
  quebrarImagens(raiz);
  raiz.classList.add('cru');
}

/** Estraga a cópia aos poucos: texto trocado, acento quebrado, imagem sumida e, no fim, a página sem estilo nenhum. */
export async function estragar(raiz: HTMLElement, vivo: () => boolean, aoPasso: (i: number) => void) {
  const lista = textos(raiz).filter((t) => {
    const r = t.parentElement?.getBoundingClientRect();
    return r && r.width > 0 && r.bottom > 0 && r.top < window.innerHeight;
  });
  const titulo = lista.findIndex((t) => t.parentElement?.tagName === 'H1');
  if (titulo > 0) lista.unshift(...lista.splice(titulo, 1));
  const [primeiro, ...resto] = lista;
  if (primeiro) primeiro.nodeValue = 'HACKED';
  await dormir(620);
  for (let i = 0; i < 26 && vivo(); i++) {
    const t = resto[Math.floor(Math.random() * resto.length)];
    if (t) pichar(t);
    if (i === 7) quebrarImagens(raiz);
    if (i === 13 || i === 15) raiz.classList.add('cru');
    if (i === 14) raiz.classList.remove('cru');
    aoPasso(i);
    await dormir(i < 6 ? 190 : 95);
  }
}
