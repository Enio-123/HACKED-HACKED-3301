// Apoio dos testes de ponta a ponta: servidor e banco locais, páginas de cada pessoa e os passos em ordem.
const { chromium } = require('playwright');
const { spawn, execSync } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');

const RAIZ = path.resolve(__dirname, '../..');
const PORTA = 54321;
const BASE = `http://127.0.0.1:${PORTA}/Rayo/`;
const SAIDA = path.join(RAIZ, 'tests/saida');
const CONTAS = require('./contas.json');

// ENTREGA=1 tira também fotos da tela do celular em alta (2x) pra mostrar o app.
const ENTREGA = process.env.ENTREGA === '1';
const CELULAR = { viewport: { width: 390, height: 844 }, deviceScaleFactor: ENTREGA ? 2 : 1, isMobile: true, hasTouch: true };
const PC = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 };

const erros = [];
const recursosComFalha = [];
const paginas = [];
const passos = [];
let navegador;
let servidor;
let n = 0;

function conta(nome) {
  const c = CONTAS.find((x) => x.email.startsWith(`${nome}@`));
  if (!c) throw new Error(`conta de teste ${nome} não existe`);
  return c;
}

function partesSP(d) {
  const f = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  });
  const p = Object.fromEntries(f.formatToParts(d).map((x) => [x.type, x.value]));
  return { dia: `${p.year}-${p.month}-${p.day}`, hora: `${p.hour}:${p.minute}` };
}

const novoContexto = (opcoes) => navegador.newContext(opcoes);

async function novaPagina(perfil, rotulo) {
  const ctx = await novoContexto({ serviceWorkers: 'block', ...perfil, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo' });
  const page = await ctx.newPage();
  page.rotulo = rotulo;
  page.setDefaultTimeout(10000);
  page.on('pageerror', (e) => erros.push(`[${rotulo}] erro na página: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() !== 'error') return;
    if (/Failed to load resource/.test(m.text())) recursosComFalha.push(`[${rotulo}] ${m.text()} ${m.location()?.url ?? ''}`);
    else if (!m.text().includes('quebrou de propósito')) erros.push(`[${rotulo}] console: ${m.text()}`);
  });
  page.on('dialog', (d) => void d.accept());
  paginas.push(page);
  return page;
}

/** Abre uma rota carregando o app do zero (estado novo, sessão guardada). */
async function abrir(page, rota) {
  await page.goto(`${BASE}?t=${++n}#${rota}`);
  await page.locator('#raiz main').waitFor();
}

async function foto(page, nome, inteira = true) {
  await page.waitForTimeout(250);
  await page.screenshot({ path: path.join(SAIDA, `${nome}.png`), fullPage: inteira });
}

async function toast(page, texto) {
  await page.getByRole('status').getByText(texto, { exact: false }).waitFor();
}

async function ausente(loc, msg) {
  if ((await loc.count()) > 0 && (await loc.first().isVisible())) throw new Error(msg);
}

async function entrar(page, nome) {
  const c = conta(nome);
  await abrir(page, '/entrar');
  const form = page.getByRole('form', { name: 'Entrada de teste' });
  await form.locator('input[name=email]').fill(c.email);
  await form.locator('input[name=senha]').fill(c.senha);
  await form.getByRole('button', { name: 'Entrar (teste)' }).click();
  await page.waitForURL((u) => !u.hash.includes('/entrar'));
}

function igual(atual, esperado, oque) {
  // Compara pelo JSON pra servir também pra listas.
  if (JSON.stringify(atual) !== JSON.stringify(esperado)) throw new Error(`${oque}: esperado ${JSON.stringify(esperado)}, veio ${JSON.stringify(atual)}`);
}

/** As listas recarregam depois do aviso na tela: espera até 5 segundos pelo valor. */
async function ateIgual(ler, esperado, oque) {
  const limite = Date.now() + 5000;
  let atual = await ler();
  while (JSON.stringify(atual) !== JSON.stringify(esperado) && Date.now() < limite) {
    await new Promise((ok) => setTimeout(ok, 100));
    atual = await ler();
  }
  igual(atual, esperado, oque);
}

const passo = (nome, fn) => passos.push({ nome, fn });

async function subirServidor() {
  servidor = spawn(process.execPath, [path.join(__dirname, 'servidor.mjs')], { cwd: RAIZ, env: { ...process.env, PORTA: String(PORTA) }, stdio: ['ignore', 'pipe', 'pipe'] });
  servidor.stderr.on('data', (d) => process.stderr.write(`[servidor] ${d}`));
  await new Promise((ok, falha) => {
    const t = setTimeout(() => falha(new Error('servidor local não subiu')), 15000);
    servidor.stdout.on('data', (d) => {
      if (String(d).includes('Rayo local em')) {
        clearTimeout(t);
        ok();
      }
    });
    servidor.on('exit', (c) => falha(new Error(`servidor saiu com código ${c}`)));
  });
}

/** Recria o banco local, sobe o servidor e roda os passos em ordem. Sai com código 1 se algum falhar. */
async function rodar({ depoisDoBanco } = {}) {
  fs.mkdirSync(SAIDA, { recursive: true });
  for (const f of fs.readdirSync(SAIDA)) if (f.startsWith('FALHA-')) fs.rmSync(path.join(SAIDA, f));
  if (!process.env.SEM_BUILD) execSync('npx vite build --mode teste --outDir dist-teste', { cwd: RAIZ, stdio: 'ignore' });
  const { preparar } = await import('./preparar.mjs');
  await preparar();
  await depoisDoBanco?.();
  await subirServidor();
  navegador = await chromium.launch();
  let ok = true;
  try {
    for (const p of passos) {
      const t0 = Date.now();
      try {
        await p.fn();
        console.log(`ok     ${p.nome} (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
      } catch (e) {
        ok = false;
        console.log(`FALHA  ${p.nome}\n       ${String(e.message).split('\n').slice(0, 4).join('\n       ')}`);
        for (const pg of paginas) await pg.screenshot({ path: path.join(SAIDA, `FALHA-${pg.rotulo}.png`), fullPage: true }).catch(() => {});
        break;
      }
    }
  } finally {
    await navegador.close();
    servidor.kill();
  }
  if (recursosComFalha.length) console.log(`\nRequisições com erro (${recursosComFalha.length}):\n  ${recursosComFalha.join('\n  ')}`);
  if (erros.length) {
    ok = false;
    console.log(`\nErros no navegador (${erros.length}):\n  ${erros.join('\n  ')}`);
  }
  console.log(ok ? '\nTUDO CERTO' : '\nFALHOU');
  process.exit(ok ? 0 : 1);
}

module.exports = { BASE, CELULAR, PC, ENTREGA, SAIDA, conta, partesSP, novoContexto, novaPagina, abrir, foto, toast, ausente, entrar, igual, ateIgual, passo, rodar };
