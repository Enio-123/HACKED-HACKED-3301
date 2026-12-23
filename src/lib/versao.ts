import { registerSW } from 'virtual:pwa-register';

let registro: ServiceWorkerRegistration | undefined;

/** Pergunta se saiu versão nova. Se saiu, ela se instala e a página recarrega sozinha. */
export function procurarVersao() {
  registro?.update().catch(() => {}); // sem internet, fica pra próxima
}

export function iniciarVersao() {
  registerSW({
    immediate: true,
    onRegisteredSW: (_endereco, r) => {
      registro = r;
    },
  });
  // O navegador só procura versão nova quando a página abre, e um app instalado passa dias aberto.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') procurarVersao();
  });
}
