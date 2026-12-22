/** As falas ficam todas aqui, pra trocar sem mexer no resto. O evento inteiro fala inglês. */
export const ERROU = [
  'Wrong. Even the bots in your first lobby do better.',
  'No. And do not blame the ping.',
  'Wrong. The cicada did not even move.',
  'Wrong. You edited the wrong wall and still fell.',
  'The cicada read your answer and went back underground.',
  'No. It waited seventeen years. It can wait a little longer.',
];

/** O que aparece por cima dos textos do app enquanto ele cai. */
export const PICHACAO = ['HACKED', 'CICADA 3301', 'h4ck3d', '3301', 'null', 'undefined', 'removed', 'ERROR 3301', 'RANKING GONE'];

export interface Aviso {
  titulo: string;
  texto: string;
  botoes: string[];
}

/** As janelas que pulam enquanto o app cai. */
export const AVISOS: Aviso[] = [
  { titulo: 'rayo.exe', texto: 'rayo.exe has stopped working.', botoes: ['OK'] },
  { titulo: 'Error', texto: 'File not found: ranking.db', botoes: ['Retry', 'Cancel'] },
  { titulo: 'Title here', texto: 'Access denied.', botoes: ['OK'] },
  { titulo: 'Security', texto: 'Weak password detected: rayo123. Seriously?', botoes: ['Seriously'] },
  { titulo: 'Error', texto: 'Error while showing the error.', botoes: ['OK'] },
];

export const LETREIRO = 'HACKED BY CICADA 3301 +++ THE RAYO APP IS DOWN +++ F5 WILL NOT HELP YOU +++ ';

export const SAUDACAO = [
  'Hello.',
  'We are looking for highly intelligent individuals.',
  'To find them, we have locked the Rayo app behind {portas}.',
  'None can be skipped. Whoever opens the last one gives the app back to everyone.',
  'No machine gets through.',
  'Good luck.',
];

/** O que ela diz pra quem abriu a última porta, antes de perguntar o nome. */
export const FIM = ['So it was you.', 'Nobody else got this far.'];

/** A linha miúda no pé de cada porta. */
export const PES = [
  'best viewed in 800x600',
  'Apache/1.3.3301 Server at rayo Port 80',
  'root@3301:~#',
  'rayo.exe (not responding)',
  '*** STOP: 0x00000CE5',
];

export const TEXTOS = {
  nome: 'Cicada 3301',
  assina: '3301',
  preco: '5,000 Rayo PR',
};
