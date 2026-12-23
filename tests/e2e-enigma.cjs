// Teste de ponta a ponta do enigma: o dono liga, o app fecha pra todo mundo, ele também, o pessoal abre porta por porta
// e o app volta. Também confere que o app abre normal sem resposta do banco, e que ninguém passa se a tela do evento falhar.
// As portas daqui são de mentira, com respostas bobas: o conteúdo de verdade não fica no repositório.
const { Client } = require('pg');
const { BASE, CELULAR, PC, conta, novaPagina, abrir, foto, ausente, entrar, igual, passo, rodar } = require('./local/apoio.cjs');

const P = {};
const RUNAS = 'ᚠᚢᚦᚩᚱᚳ';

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

/** Todo mundo já dentro, com nick e cargo, sem passar pelas telas (isso o e2e.cjs testa). */
async function semear() {
  const gente = [['dono', 'Lumen', 'dono', 'ativo'], ['staff', 'Trovo', 'staff', 'ativo'], ['ana', 'Ana', 'jogador', 'ativo'], ['bia', 'Bia', 'jogador', 'ativo'], ['caio', 'Caio', 'jogador', 'ativo'], ['novo', 'Novato', 'jogador', 'pendente']];
  for (const [nome, nick, cargo, status] of gente) {
    await sql('update public.membros set nick = $2, cargo = $3, status = $4 where id = $1', [conta(nome).id, nick, cargo, status]);
  }
}

async function carregarPortas() {
  const casas = Array.from({ length: 25 }, (_, i) => (i % 4 === 1 ? null : 100 + i));
  const portas = [
    ['sinal', 'First', { pulsos: [1, 3, 1, 3, 3, 1], notas: [0, 2, 4, 6, 3, 1], unidade: 0.12 }, ['um'], [['quase', 'Almost.']], []],
    ['chapa', 'Second', { linhas: [{ letras: 'DOIS PEIXES', virada: '01001000100' }, { letras: 'NO MAR', virada: '000100' }], pares: [[1, 1], [1, 2]] }, ['dois'], [], []],
    ['quadrado', 'Third', { casas: casas.map((c, i) => (c === null ? RUNAS[(i >> 2) % 6] : null)), runas: RUNAS }, ['tres'], [], casas],
    ['gente', 'Fourth', { alfabeto: 'CEHJKLPTUXYZ', passam: 9, valem: 5, segundos: 75 }, [], [], []],
    ['numero', 'Fifth', { n: '3233', e: 17, c: '2790' }, ['cinco'], [], []],
  ];
  for (const [i, [tipo, titulo, dados, certas, quase, numeros]] of portas.entries()) {
    await sql(
      `insert into privado.enigma_portas (n, tipo, titulo, texto, dados, certas, quase, casas)
       select $1, $2, $3, 'A door for the tests.', $4,
              array(select extensions.crypt(privado._enigma_normal(x), extensions.gen_salt('bf', 4)) from unnest($5::text[]) x),
              coalesce((select jsonb_agg(jsonb_build_object('resumo', extensions.crypt(privado._enigma_normal(q->>0), extensions.gen_salt('bf', 4)), 'fala', q->>1)) from jsonb_array_elements($6::jsonb) q), '[]'),
              $7::integer[]`,
      [i + 1, tipo, titulo, JSON.stringify(dados), certas, JSON.stringify(quase), numeros],
    );
  }
  await sql('update privado.enigma set espera = 2 where id');
}

// ------------------------------------------------------------ apoio

/** A aba confere de novo quando a pessoa volta pra ela. */
const voltarPraAba = (page) => page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
/** Com o app fechado pro dono também, só o banco desliga antes da hora. */
const desligar = () => sql('update privado.enigma set ligado = false, desligado_em = now() where id');
const semAnimacao = (page) => page.emulateMedia({ reducedMotion: 'reduce' });
const porta = (page, n) => page.getByText(`Door ${n} of 5`, { exact: true }).waitFor();
/** O app está de verdade fora do alcance, e não só coberto? */
const preso = (page) => page.evaluate(() => document.querySelector('.portao-app').inert && !!document.querySelector('.enigma'));

async function encarar(page) {
  await page.getByRole('button', { name: 'Take the challenge' }).click();
  await page.locator('.fase-cigarra').waitFor();
}
async function responder(page, texto) {
  const caixa = page.locator('.cg-resposta');
  await caixa.locator('button:not(:disabled), input').first().waitFor();
  await page.getByLabel('What does the cicada want to hear?').fill(texto);
  await caixa.getByRole('button', { name: 'Answer' }).click();
}
async function appNormal(page, rota = '/ranking') {
  await abrir(page, rota);
  await page.getByRole('heading', { level: 1 }).first().waitFor();
  await page.locator('.portao-escuro').waitFor({ state: 'detached' });
  igual(await page.evaluate(() => [document.querySelector('.portao-app').inert, document.querySelectorAll('.enigma').length]), [false, 0], 'app aberto');
  igual(await page.evaluate(() => getComputedStyle(document.documentElement).overflow), 'visible', 'rolagem da página');
}

// ------------------------------------------------------------ ligar

passo('só o dono tem a aba, e sem as portas não liga', async () => {
  P.dono = await novaPagina(CELULAR, 'dono');
  P.staff = await novaPagina(PC, 'staff');
  await Promise.all([entrar(P.dono, 'dono'), entrar(P.staff, 'staff')]);
  await abrir(P.staff, '/staff?aba=cicada');
  await P.staff.getByRole('group', { name: 'Seção do painel' }).waitFor();
  await ausente(P.staff.getByRole('button', { name: 'Cicada 3301' }), 'a staff vê a aba do dono');
  await abrir(P.dono, '/staff');
  await P.dono.getByRole('group', { name: 'Seção do painel' }).getByRole('button', { name: 'Cicada 3301' }).click();
  await P.dono.getByText('As portas ainda não foram carregadas').waitFor();
  if (!(await P.dono.getByRole('button', { name: 'Ligar', exact: true }).isDisabled())) throw new Error('dá pra ligar sem as portas');
});

passo('desligado, ninguém percebe nada', async () => {
  await carregarPortas();
  P.ana = await novaPagina(CELULAR, 'ana');
  P.bia = await novaPagina(CELULAR, 'bia');
  P.caio = await novaPagina(PC, 'caio');
  P.novo = await novaPagina(CELULAR, 'novo');
  P.vis = await novaPagina(CELULAR, 'visitante');
  await Promise.all([entrar(P.ana, 'ana'), entrar(P.bia, 'bia'), entrar(P.caio, 'caio'), entrar(P.novo, 'novo')]);
  const pedidos = [];
  P.vis.on('request', (r) => pedidos.push(r.url()));
  await Promise.all([P.ana, P.bia, P.caio, P.novo, P.vis].map((p) => appNormal(p)));
  igual(pedidos.filter((u) => /Tranca|mascara-luz|courier|vt323|fell|runic/.test(u)), [], 'arquivos do evento baixados com ele desligado');
  // A Ana fica com uma janela do app aberta: ela não pode tampar o evento.
  await abrir(P.ana, '/x1');
  await P.ana.getByRole('button', { name: 'Desafiar alguém' }).click();
  await P.ana.getByRole('dialog', { name: 'Desafiar pro x1' }).waitFor();
});

passo('o dono liga, e o app dele fecha junto', async () => {
  await semAnimacao(P.dono);
  await abrir(P.dono, '/staff?aba=cicada');
  await P.dono.getByText('O app está normal pra todo mundo.', { exact: false }).waitFor();
  await foto(P.dono, '30-cicada-painel-desligado');
  await P.dono.getByRole('button', { name: 'Ligar', exact: true }).click();
  await P.dono.getByRole('heading', { name: 'THIS APP GOT HACKED' }).waitFor();
  igual(await preso(P.dono), true, 'app do dono fora do alcance');
  igual(await P.dono.locator('.portao-faixa, .portao-sair').count(), 0, 'atalhos do dono pra voltar pro app');
  await foto(P.dono, '31-cicada-dono', false);
  await encarar(P.dono);
  await porta(P.dono, 1);
});

passo('quem está com o app aberto vê ele cair, com a animação inteira', async () => {
  await voltarPraAba(P.ana);
  await P.ana.locator('.enigma.fase-falha').waitFor();
  igual(await P.ana.evaluate(() => document.querySelectorAll('dialog[open]').length), 0, 'janela do app aberta');
  await P.ana.locator('.eg-janela').first().waitFor();
  await foto(P.ana, '32-cicada-caindo', false);
  await P.ana.getByRole('heading', { name: 'THIS APP GOT HACKED' }).waitFor({ timeout: 20000 });
  igual(await preso(P.ana), true, 'app fora do alcance');
  igual(await P.ana.locator('.enigma-pagina :is(a, input, form)').count(), 0, 'links e campos na página da invasão');
  await foto(P.ana, '33-cicada-invasao', false);
  await encarar(P.ana);
  await porta(P.ana, 1);
  await P.ana.keyboard.press('Tab');
  igual(await P.ana.evaluate(() => !!document.activeElement.closest('.enigma')), true, 'o teclado alcança o app por baixo');
});

// ------------------------------------------------------------ do lado de fora

passo('a staff, o visitante e quem não foi liberado também ficam de fora', async () => {
  await Promise.all([P.staff, P.vis, P.novo, P.bia, P.caio].map(semAnimacao));
  await Promise.all([P.staff, P.vis, P.novo].map(async (p) => {
    await abrir(p, '/');
    await encarar(p);
    await porta(p, 1);
  }));
  await P.staff.getByLabel('What does the cicada want to hear?').waitFor();
  await P.novo.getByText('The staff has not opened your access.', { exact: false }).waitFor();
  igual(await P.novo.locator('.cg-resposta input').count(), 0, 'pendente tem campo de resposta');
  const login = P.vis.waitForRequest((r) => r.url().includes('/auth/v1/authorize'));
  await P.vis.route('**/auth/v1/authorize**', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: 'discord' }));
  await P.vis.getByRole('button', { name: 'Sign in with Discord to answer' }).click();
  const url = new URL((await login).url());
  igual([url.searchParams.get('provider'), url.searchParams.get('redirect_to')], ['discord', BASE], 'login pelo evento');
});

passo('recarregar não mostra o app nem por um instante, e volta pra mesma porta', async () => {
  await P.ana.route('**/rpc/enigma_estado', async (r) => {
    await new Promise((ok) => setTimeout(ok, 1200));
    await r.continue();
  });
  // Olha quadro por quadro se o app ficou à mostra em algum momento.
  await P.ana.addInitScript(() => {
    window.cobertos = window.expostos = 0;
    const olhar = () => {
      const e = document.elementFromPoint(innerWidth / 2, 30);
      if (e?.closest('.portao-app')) window.expostos++;
      if (e?.matches('.portao-escuro')) window.cobertos++;
      requestAnimationFrame(olhar);
    };
    requestAnimationFrame(olhar);
  });
  await P.ana.reload();
  await porta(P.ana, 1);
  const [cobertos, expostos] = await P.ana.evaluate(() => [window.cobertos, window.expostos]);
  igual([cobertos > 10, expostos], [true, 0], 'quadros com a capa preta e com o app à mostra');
  igual(await P.ana.locator('.ep-texto').count(), 0, 'página da invasão de novo');
  await P.ana.unroute('**/rpc/enigma_estado');
});

passo('o dono responde e erra como qualquer membro', async () => {
  await responder(P.dono, 'quase');
  await P.dono.getByText('Almost.').waitFor();
  await P.dono.getByRole('button', { name: /^Wait \d s$/ }).waitFor();
  await P.dono.locator('.cg-eliminados').getByText('Lumen').waitFor();
  await foto(P.dono, '34-cicada-dono-porta', false);
});

// ------------------------------------------------------------ as portas

passo('porta por porta, cada um abre uma e todo mundo anda junto', async () => {
  await responder(P.ana, 'quase');
  await P.ana.getByText('Almost.').waitFor();
  await P.ana.getByRole('button', { name: /^Wait \d s$/ }).waitFor();
  await P.ana.locator('.cg-eliminados').getByText('Ana').waitFor();
  await P.ana.getByRole('button', { name: 'Answer' }).waitFor();
  await responder(P.ana, ' Um! ');
  await porta(P.ana, 2);

  // A Bia chega agora: a porta 1 já está aberta pra ela também.
  await abrir(P.bia, '/');
  await encarar(P.bia);
  await porta(P.bia, 2);
  await P.bia.locator('.cg-portas').getByText('Ana').waitFor();
  await responder(P.bia, 'dois');
  await porta(P.bia, 3);

  // Quem está digitando não perde nada na conferida; a tela só muda quando a porta muda.
  await P.ana.getByLabel('What does the cicada want to hear?').fill('meio caminho');
  await sql('delete from privado.enigma_abertas where n = 2');
  await voltarPraAba(P.ana);
  await P.ana.waitForTimeout(500);
  igual(await P.ana.getByLabel('What does the cicada want to hear?').inputValue(), 'meio caminho', 'resposta pela metade');
  await sql("insert into privado.enigma_abertas (rodada, n, nick) values (1, 2, 'Bia')");
  await voltarPraAba(P.ana);
  await porta(P.ana, 3);
});

passo('porta 3: o número só existe em movimento, e só pra quem é membro', async () => {
  const quadro = () => P.ana.evaluate(() => {
    const c = document.querySelector('.cg-tela canvas');
    return [...c.getContext('2d').getImageData(0, 0, c.width, c.height).data].filter((_, i) => i % 4 === 1).join('');
  });
  await P.ana.waitForFunction(() => document.querySelector('.cg-tela canvas')?.width === 96);
  const a = await quadro();
  await P.ana.waitForTimeout(300);
  if (a === (await quadro())) throw new Error('o chuvisco está parado');
  await foto(P.ana, '36-cicada-quadrado', false);

  const pedidos = [];
  P.novo.on('request', (r) => r.url().includes('enigma_ver') && pedidos.push(r.url()));
  await voltarPraAba(P.novo);
  await porta(P.novo, 3);
  await P.novo.waitForTimeout(400);
  igual(pedidos, [], 'pendente pediu os números');
  await responder(P.ana, 'três');
  await porta(P.ana, 4);
});

passo('porta 4: o código é de cada pessoa e morre no primeiro erro', async () => {
  const codigo = async (nome) => (await sql('select codigo from privado.enigma_sinais where membro_id = $1', [conta(nome).id]))[0]?.codigo;
  const mandar = async (page, letras) => {
    for (const l of letras) await page.locator('.cg-teclas').getByRole('button', { name: l, exact: true }).click();
    await page.locator('.cg-teclas').getByRole('button', { name: 'Answer' }).click();
  };
  await abrir(P.caio, '/');
  await encarar(P.caio);
  await Promise.all([P.ana, P.caio].map(async (p) => {
    await p.getByRole('button', { name: 'Call the signal' }).click();
    await p.getByText('Signal 1 of 9').waitFor();
  }));
  await foto(P.caio, '37-cicada-sinal', false);
  const [daAna, doCaio] = [await codigo('ana'), await codigo('caio')];
  await mandar(P.caio, daAna === doCaio ? 'CCCCC' : daAna);
  await P.caio.getByText('That signal died.').waitFor();
  await mandar(P.ana, daAna);
  await porta(P.ana, 5);
});

passo('a última porta: o Caio abre, diz o nome, e o app volta', async () => {
  await P.bia.close();
  await voltarPraAba(P.caio);
  await porta(P.caio, 5);
  // O erro na porta 4 ainda está custando tempo.
  await responder(P.caio, 'cinco');
  await P.caio.getByText('Too soon.').waitFor();
  await P.caio.getByRole('button', { name: 'Answer' }).waitFor();
  await responder(P.caio, 'cinco');
  await P.caio.getByLabel('What is your name?').fill('Caio da Silva');
  await foto(P.caio, '38-cicada-nome', false);
  await P.caio.getByRole('button', { name: 'Sign' }).click();
  await P.caio.getByText('Caio da Silva opened the last door.', { exact: false }).waitFor();
  await foto(P.caio, '39-cicada-fim', false);
  await P.caio.getByRole('button', { name: 'Enter the app' }).click();
  await P.caio.locator('.enigma').waitFor({ state: 'detached' });
  igual(await P.caio.title(), 'Rayo', 'nome da aba');
  await appNormal(P.caio, '/perfil');
  await P.caio.getByText('Cicada 3301').waitFor();
  await P.caio.locator('.linha .numero', { hasText: '+331' }).waitFor();
});

// ------------------------------------------------------------ o app de volta

passo('quem estava preso vê o final uma vez, com o ranking já novo', async () => {
  await voltarPraAba(P.ana);
  await P.ana.getByText('Caio da Silva opened the last door.', { exact: false }).waitFor();
  await P.ana.getByRole('button', { name: 'Enter the app' }).click();
  await P.ana.locator('.enigma').waitFor({ state: 'detached' });
  igual(await P.ana.evaluate(() => document.querySelector('.portao-app').inert), false, 'app preso depois do final');
  await P.ana.locator('.nav-inferior').getByRole('link', { name: 'Ranking' }).click();
  await P.ana.locator('.linha', { hasText: 'Caio' }).getByText('331').waitFor();
  await appNormal(P.ana);

  // Quem estava com o app fechado na hora vê quando abrir.
  await Promise.all([P.staff, P.vis, P.dono].map(async (p) => {
    await p.unroute('**/auth/v1/authorize**').catch(() => {});
    await abrir(p, '/');
    await p.getByText('Caio da Silva opened the last door.', { exact: false }).waitFor();
    await p.getByRole('button', { name: 'Enter the app' }).click();
    await appNormal(p);
  }));
  // E quem nunca ficou de fora não vê nada.
  const nova = await novaPagina(CELULAR, 'nova');
  await appNormal(nova);
  await abrir(nova, '/conquistas');
  await nova.getByText('Resolvido por Caio da Silva (Caio)').waitFor();
  await foto(nova, '40-cicada-conquista');
  await abrir(P.dono, '/staff?aba=cicada');
  await P.dono.getByText('Resolvido por Caio da Silva (Caio)', { exact: false }).waitFor();
  await foto(P.dono, '41-cicada-painel-resolvido');
});

passo('desligar no banco devolve o app sem final nenhum', async () => {
  await P.dono.getByRole('button', { name: 'Ligar', exact: true }).click();
  await P.dono.getByRole('heading', { name: 'THIS APP GOT HACKED' }).waitFor();
  await semAnimacao(P.ana);
  await abrir(P.ana, '/agenda');
  await P.ana.getByRole('heading', { name: 'THIS APP GOT HACKED' }).waitFor();
  await encarar(P.ana);
  await desligar();
  await Promise.all([P.ana, P.dono].map(async (p) => {
    await voltarPraAba(p);
    await p.locator('.enigma').waitFor({ state: 'detached' });
  }));
  await P.ana.getByRole('heading', { level: 1, name: 'Agenda' }).waitFor();
  await P.dono.getByText('O app está normal pra todo mundo.', { exact: false }).waitFor();
  await appNormal(P.ana);
});

passo('sem resposta do banco o app abre, e sem a tela do evento ele continua fechado', async () => {
  await P.dono.getByRole('button', { name: 'Ligar', exact: true }).click();
  await P.dono.getByRole('heading', { name: 'THIS APP GOT HACKED' }).waitFor();
  await abrir(P.ana, '/ranking');
  await encarar(P.ana);

  // O banco nunca responde: quem já estava preso espera 3 segundos e entra.
  await P.ana.route('**/rpc/enigma_estado', () => {});
  await P.ana.reload();
  await P.ana.locator('.portao-escuro').waitFor();
  await P.ana.locator('.portao-escuro').waitFor({ state: 'detached', timeout: 5000 });
  await P.ana.getByRole('heading', { level: 1, name: 'Ranking PR Rayo' }).waitFor();
  igual(await P.ana.evaluate(() => document.querySelector('.portao-app').inert), false, 'preso sem resposta do banco');
  await P.ana.unroute('**/rpc/enigma_estado');

  // O banco responde com erro.
  await P.ana.route('**/rpc/enigma_estado', (r) => r.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"erro"}' }));
  await appNormal(P.ana);
  await P.ana.unroute('**/rpc/enigma_estado');

  // O arquivo do evento não existe mais, ou veio quebrado: entra a tela simples, e o app volta quando o evento acaba.
  const simples = P.ana.locator('.portao-simples');
  for (const resposta of [{ status: 404, body: '404' }, { contentType: 'text/javascript', body: 'export function Tranca() { throw new Error("quebrou de propósito"); }' }]) {
    await P.ana.route('**/Tranca-*.js', (r) => r.fulfill(resposta));
    await abrir(P.ana, '/ranking');
    await simples.waitFor();
    igual(await P.ana.evaluate(() => [document.querySelector('.portao-app').inert, document.querySelectorAll('.enigma, .portao-escuro').length]), [true, 0], 'app fechado com a tela simples');
    await P.ana.unroute('**/Tranca-*.js');
  }
  await foto(P.ana, 'tela-simples', false);
  await simples.getByRole('button', { name: 'Try again' }).click();
  await P.ana.locator('.enigma').waitFor();
  await P.ana.route('**/Tranca-*.js', (r) => r.abort());
  await abrir(P.ana, '/ranking');
  await simples.waitFor();
  await desligar();
  await voltarPraAba(P.ana);
  await simples.waitFor({ state: 'detached' });
  await P.ana.unroute('**/Tranca-*.js');
  await appNormal(P.ana);
});

void rodar({ depoisDoBanco: semear });
