// Teste de ponta a ponta da troca de versão, com o service worker ligado: um aparelho com a versão anterior guardada passa
// sozinho pra nova, e nesse meio tempo não escapa do evento, mesmo com o arquivo antigo dele fora do ar.
const fs = require('node:fs');
const path = require('node:path');
const { Client } = require('pg');
const { PC, conta, novaPagina, entrar, igual, passo, rodar } = require('./local/apoio.cjs');

const RAIZ = path.resolve(__dirname, '..');
const NOVA = path.join(RAIZ, 'dist-teste');
const ANTIGA = path.join(RAIZ, 'tests/saida/versao-antiga');
const NO_AR = path.join(RAIZ, 'tests/saida/no-ar');
process.env.DIST = NO_AR;

function publicar(pasta) {
  fs.rmSync(NO_AR, { force: true });
  fs.symlinkSync(pasta, NO_AR);
}

/** O mesmo app com outros nomes de arquivo e sem o evento guardado no aparelho. */
function montarAntiga() {
  fs.rmSync(ANTIGA, { recursive: true, force: true });
  fs.cpSync(NOVA, ANTIGA, { recursive: true });
  const js = (f) => /^assets\/[\w-]+\.js$/.test(f);
  const [principal, evento] = ['index', 'Tranca'].map((nome) => fs.readFileSync(path.join(NOVA, 'sw.js'), 'utf8').match(new RegExp(`${nome}-[\\w-]+\\.js`))[0]);
  for (const f of fs.readdirSync(ANTIGA, { recursive: true }).filter((x) => js(x) || x === 'index.html' || x === 'sw.js')) {
    const antes = fs.readFileSync(path.join(ANTIGA, f), 'utf8');
    const depois = antes.replaceAll(principal, 'index-antigo.js').replaceAll(evento, 'Tranca-antigo.js').replace('{url:"assets/Tranca-antigo.js",revision:null},', '')
      .replace(/(url:"index\.html",revision:")\w+/, '$1antigo');
    fs.rmSync(path.join(ANTIGA, f));
    fs.writeFileSync(path.join(ANTIGA, f.replace(principal, 'index-antigo.js').replace(evento, 'Tranca-antigo.js')), depois);
  }
  igual(fs.readFileSync(path.join(ANTIGA, 'sw.js'), 'utf8').includes('Tranca-antigo.js'), false, 'evento guardado na versão antiga');
  return principal;
}

async function sql(texto, valores) {
  const c = new Client({
    host: process.env.PGHOST ?? '/tmp/pgrayo', port: Number(process.env.PGPORT ?? 5433),
    user: process.env.PGUSER ?? 'postgres', database: process.env.PGDATABASE ?? 'rayo_local',
  });
  await c.connect();
  try {
    return (await c.query(texto, valores)).rows;
  } finally {
    await c.end();
  }
}

const versao = (page) => page.evaluate(() => document.querySelector('script[type=module][src]').src.split('/').pop());
let page;
let nova;

passo('um aparelho fica com a versão antiga guardada', async () => {
  page = await novaPagina({ ...PC, serviceWorkers: 'allow' }, 'aparelho');
  await entrar(page, 'staff');
  await page.evaluate(async () => void (await navigator.serviceWorker.ready));
  await page.reload();
  igual(await versao(page), 'index-antigo.js', 'versão no aparelho');
  igual(await page.evaluate(() => navigator.serviceWorker.controller !== null), true, 'service worker no comando');
});

passo('sai versão nova com o evento ligado: ele abre o app, não passa, e troca sozinho', async () => {
  await sql(`insert into privado.enigma_portas (n, tipo, titulo, texto, dados, certas)
             values (1, 'numero', 'Only', 'A door for the tests.', '{"n":"3233","e":17,"c":"2790"}', array[extensions.crypt('x', extensions.gen_salt('bf', 4))])`);
  await sql('update privado.enigma set ligado = true, ligado_em = now(), rodada = rodada + 1 where id');
  publicar(NOVA);
  await page.reload();
  igual(await versao(page), 'index-antigo.js', 'versão que abre primeiro');
  await page.locator('.portao-simples').waitFor();
  await page.waitForFunction((nome) => document.querySelector(`script[src$="${nome}"]`), nova);
  await page.locator('.enigma').waitFor();
  igual(await page.evaluate(() => document.querySelector('.portao-app').inert), true, 'app fechado');
});

passo('com o app aberto, voltar pra ele já procura versão nova', async () => {
  publicar(ANTIGA);
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await page.waitForFunction(() => document.querySelector('script[src$="index-antigo.js"]'));
  await page.locator('.enigma').waitFor();
});

void rodar({
  depoisDoBanco: async () => {
    nova = montarAntiga();
    publicar(ANTIGA);
    await sql("update public.membros set nick = 'Trovo', cargo = 'staff', status = 'ativo' where id = $1", [conta('staff').id]);
  },
});
