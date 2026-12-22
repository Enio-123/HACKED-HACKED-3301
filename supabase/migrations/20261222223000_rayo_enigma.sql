-- Rayo: enigma. Um evento que só o dono liga e desliga. Ligado, o app mostra uma sequência de portas no lugar das
-- telas; quando alguém abre a última, ele se desliga sozinho e o app volta pra todo mundo.
-- Regras escolhidas pelo dono:
--   * as portas são da org inteira: uma pessoa abre, todo mundo segue pra próxima, e nenhuma se pula;
--   * o dono continua entrando no app normalmente e não responde;
--   * não existe prazo: só acaba quando alguém abre a última ou quando o dono desliga;
--   * quem abre a última ganha uma conquista e PR, e diz o nome que aparece no final.
-- Tudo aqui é aditivo e nasce desligado. O conteúdo das portas não fica neste arquivo: é carregado direto no banco,
-- e as respostas entram só como resumo (bcrypt).
-- As tabelas moram no schema privado, que a API não enxerga. As mensagens que o evento mostra são em inglês.

-- ============================================================ tabelas

create table privado.enigma (
  id boolean primary key default true check (id),
  ligado boolean not null default false,
  rodada integer not null default 0 check (rodada >= 0),
  ligado_em timestamptz,
  desligado_em timestamptz,
  aberto_em timestamptz,
  aberto_por uuid references public.membros(id) on delete set null,
  aberto_nick text,
  nome text check (char_length(nome) between 1 and 24),
  conquista_id uuid references public.conquistas(id) on delete set null,
  premio_pr integer not null default 331 check (premio_pr between 0 and 5000),
  espera smallint not null default 15 check (espera between 0 and 600)
);
insert into privado.enigma default values;

create table privado.enigma_portas (
  n smallint primary key check (n between 1 and 20),
  tipo text not null check (tipo in ('sinal','chapa','quadrado','gente','numero')),
  titulo text not null,
  texto text not null,
  -- o que o app recebe quando a porta é a da vez
  dados jsonb not null default '{}'::jsonb,
  -- resumos das respostas aceitas, já sem acento, espaço e pontuação
  certas text[] not null default '{}',
  -- respostas que chegam perto: [{"resumo": "...", "fala": "..."}]
  quase jsonb not null default '[]'::jsonb,
  -- números que o app nunca recebe escritos, só em movimento
  casas integer[] not null default '{}'
);

create table privado.enigma_abertas (
  rodada integer not null,
  n smallint not null,
  membro_id uuid references public.membros(id) on delete set null,
  nick text not null,
  em timestamptz not null default now(),
  primary key (rodada, n)
);

-- Só quem errou e quando. O texto digitado não é guardado.
create table privado.enigma_erros (
  id bigint generated always as identity primary key,
  rodada integer not null,
  n smallint not null,
  membro_id uuid not null references public.membros(id) on delete cascade,
  em timestamptz not null default clock_timestamp()
);
create index enigma_erros_membro on privado.enigma_erros (membro_id, em desc);
create index enigma_erros_porta on privado.enigma_erros (rodada, n, membro_id);

-- O código da prova ao vivo: um por pessoa, com prazo, e some na primeira resposta.
create table privado.enigma_sinais (
  membro_id uuid primary key references public.membros(id) on delete cascade,
  rodada integer not null,
  codigo text not null,
  desde timestamptz not null,
  ate timestamptz not null
);

create table privado.enigma_olhadas (
  membro_id uuid not null references public.membros(id) on delete cascade,
  em timestamptz not null
);
create index enigma_olhadas_membro on privado.enigma_olhadas (membro_id, em);

-- Letras e números de 5 por 7: cada número é uma linha, da de cima pra de baixo.
create table privado.enigma_letras (
  c text primary key check (char_length(c) = 1),
  linhas smallint[] not null check (cardinality(linhas) = 7)
);
insert into privado.enigma_letras (c, linhas) values
  ('0', '{14,17,17,17,17,17,14}'), ('1', '{4,12,4,4,4,4,14}'), ('2', '{14,17,1,6,8,16,31}'), ('3', '{30,1,1,14,1,1,30}'),
  ('4', '{2,6,10,18,31,2,2}'), ('5', '{31,16,30,1,1,17,14}'), ('6', '{14,16,16,30,17,17,14}'), ('7', '{31,1,2,4,4,4,4}'),
  ('8', '{14,17,17,14,17,17,14}'), ('9', '{14,17,17,15,1,1,14}'), ('C', '{14,17,16,16,16,17,14}'), ('E', '{31,16,16,30,16,16,31}'),
  ('H', '{17,17,17,31,17,17,17}'), ('J', '{7,2,2,2,2,18,12}'), ('K', '{17,18,20,24,20,18,17}'), ('L', '{16,16,16,16,16,16,31}'),
  ('P', '{30,17,17,30,16,16,16}'), ('T', '{31,4,4,4,4,4,4}'), ('U', '{17,17,17,17,17,17,14}'), ('X', '{17,17,10,4,10,17,17}'),
  ('Y', '{17,17,10,4,4,4,4}'), ('Z', '{31,1,2,4,8,16,31}');

-- ============================================================ apoio

-- A porta da vez: a primeira que ninguém abriu nesta rodada.
create function privado._enigma_da_vez(p_rodada integer) returns integer
language sql stable set search_path = '' as $$
  select min(p.n)::integer from privado.enigma_portas p
   where not exists (select 1 from privado.enigma_abertas a where a.rodada = p_rodada and a.n = p.n)
$$;

create function privado._enigma_normal(p text) returns text
language sql immutable set search_path = '' as $$
  select regexp_replace(upper(normalize(left(coalesce(p, ''), 200), NFD)), '[^A-Z0-9]', '', 'g')
$$;

-- Os desenhos em movimento. Cada linha de pontos vira blocos de 48, guardados num bigint, por isso a largura precisa
-- ser múltipla de 48.

-- Areia: em cada coluna, metade dos pontos está acesa, em lugares sorteados.
create function privado._enigma_areia(p_l integer, p_a integer) returns bigint[]
language sql volatile set search_path = '' as $$
  select array_agg(v order by y, b)
    from (select y, x / 48 as b, coalesce(bit_or(1::bigint << (47 - x % 48)) filter (where aceso), 0) as v
            from (select x, y, row_number() over (partition by x order by random()) <= p_a / 2 as aceso
                    from generate_series(0, p_l - 1) x cross join generate_series(0, p_a - 1) y) pontos
           group by y, x / 48) linhas
$$;

-- Molde: onde ficam as letras do texto, no maior tamanho que couber, centralizadas.
create function privado._enigma_molde(p_texto text, p_l integer, p_a integer) returns bigint[]
language sql stable set search_path = '' as $$
  with letras as (
    select i, char_length(p_texto) as n, f.linhas, least((p_l - 2) / (char_length(p_texto) * 6 - 1), (p_a - 4) / 7) as z
      from generate_series(1, char_length(p_texto)) i
      join privado.enigma_letras f on f.c = substr(p_texto, i, 1)
  ), tinta as (
    select (p_a - 7 * l.z) / 2 + r * l.z + dy as y, (p_l - (l.n * 6 - 1) * l.z) / 2 + ((l.i - 1) * 6 + q) * l.z + dx as x
      from letras l
     cross join generate_series(0, 6) r
     cross join generate_series(0, 4) q
     cross join lateral generate_series(0, l.z - 1) dy
     cross join lateral generate_series(0, l.z - 1) dx
     where (l.linhas[r + 1] >> (4 - q)) & 1 = 1
  ), blocos as (
    select y, x / 48 as b, bit_or(1::bigint << (47 - x % 48)) as v from tinta group by y, x / 48
  )
  select array_agg(coalesce(m.v, 0) order by h.y, c.b)
    from generate_series(0, p_a - 1) h(y)
   cross join generate_series(0, p_l / 48 - 1) c(b)
    left join blocos m on m.y = h.y and m.b = c.b
$$;

-- A areia do fundo sobe e a do desenho desce, uma linha por quadro. Cada desenho dura uma volta inteira e usa areia
-- nova, então nenhum quadro sozinho e nenhuma média mostra a forma: ela só existe em movimento.
-- Devolve os quadros em base64, um bit por ponto, linha por linha. Sem JIT: compilar cada consulta demora mais que rodar.
create function privado._enigma_vulto(p_textos text[], p_l integer, p_a integer, p_vazio integer) returns text
language plpgsql volatile set search_path = '' set jit = off as $$
declare
  v_blocos constant integer := p_l / 48;
  v_partes bytea[] := '{}';
  v_fundo bigint[];
  v_frente bigint[];
  v_molde bigint[];
  v_texto text;
begin
  foreach v_texto in array p_textos loop
    if p_vazio > 0 then
      v_fundo := privado._enigma_areia(p_l, p_a);
      v_partes := array_append(v_partes, (
        select string_agg(substring(int8send(v_fundo[((y + t) % p_a) * v_blocos + b + 1]) from 3 for 6), ''::bytea order by t, y, b)
          from generate_series(0, p_vazio - 1) t cross join generate_series(0, p_a - 1) y cross join generate_series(0, v_blocos - 1) b));
    end if;
    v_fundo := privado._enigma_areia(p_l, p_a);
    v_frente := privado._enigma_areia(p_l, p_a);
    v_molde := privado._enigma_molde(v_texto, p_l, p_a);
    v_partes := array_append(v_partes, (
      select string_agg(substring(int8send(
               (v_fundo[((y + t) % p_a) * v_blocos + b + 1] & ~v_molde[y * v_blocos + b + 1])
               | (v_frente[((y + p_a - t) % p_a) * v_blocos + b + 1] & v_molde[y * v_blocos + b + 1])) from 3 for 6), ''::bytea order by t, y, b)
        from generate_series(0, p_a - 1) t cross join generate_series(0, p_a - 1) y cross join generate_series(0, v_blocos - 1) b));
  end loop;
  return translate(encode((select string_agg(x, ''::bytea order by i) from unnest(v_partes) with ordinality u(x, i)), 'base64'), E'\n', '');
end $$;

-- Quem abriu a última porta: conquista na página e PR no ranking.
create function privado._enigma_premiar(p_membro uuid, p_nick text) returns uuid
language plpgsql set search_path = '' as $$
declare
  prc public.pr_config;
  mb public.membros;
  v_premio integer;
  v_novo integer;
  v_div integer;
  v_id uuid;
begin
  select premio_pr into v_premio from privado.enigma where id;
  insert into public.conquistas (titulo, data, resultado, premiacao, criado_por)
  values ('Cicada 3301', (now() at time zone 'America/Sao_Paulo')::date, left('Resolvido por ' || p_nick, 60),
          case when v_premio > 0 then v_premio || ' PR Rayo' end, p_membro)
  returning id into v_id;
  if v_premio > 0 then
    select * into prc from public.pr_config where id;
    select * into mb from public.membros where id = p_membro for update;
    v_novo := mb.pr + v_premio;
    v_div := public.pr_divisao(v_novo, mb.divisao, prc.divisoes, prc.margem_queda);
    insert into public.pr_movimentos (membro_id, temporada_id, tipo, delta, pr_depois, divisao_depois, detalhe)
    values (mb.id, (select id from public.temporadas where fim is null order by inicio desc limit 1), 'ajuste', v_premio, v_novo, v_div,
            jsonb_build_object('motivo', 'Cicada 3301'));
    update public.membros set pr = v_novo, divisao = v_div where id = mb.id;
  end if;
  return v_id;
end $$;

-- ============================================================ o que o app chama

-- Todo mundo pergunta isto ao abrir o app. Desligado, a resposta é curta. Ligado, só vai o conteúdo da porta da vez.
create function public.enigma_estado() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  e privado.enigma;
  v_vez integer;
begin
  select * into e from privado.enigma where id;
  if not coalesce(e.ligado, false) then
    return jsonb_build_object(
      'ligado', false, 'rodada', coalesce(e.rodada, 0),
      'vencedor', case when e.aberto_em is not null then coalesce(e.nome, e.aberto_nick) end,
      'pede_nome', coalesce(e.aberto_em is not null and e.nome is null and e.aberto_por = auth.uid(), false));
  end if;
  v_vez := privado._enigma_da_vez(e.rodada);
  return jsonb_build_object(
    'ligado', true, 'rodada', e.rodada, 'vencedor', null, 'pede_nome', false,
    -- quem está perguntando: na mesma resposta que tranca o app, o dono já sabe que passa
    'acesso', case when auth.uid() is null then 'visitante' when public.sou_dono() then 'dono'
                   when public.sou_ativo() then 'membro' else 'pendente' end,
    'etapas', (select jsonb_agg(jsonb_build_object('n', p.n, 'resolvida', a.n is not null, 'por', a.nick) order by p.n)
                 from privado.enigma_portas p left join privado.enigma_abertas a on a.rodada = e.rodada and a.n = p.n),
    'atual', (select jsonb_build_object('n', p.n, 'titulo', p.titulo, 'texto', p.texto, 'tipo', p.tipo, 'dados', p.dados)
                from privado.enigma_portas p where p.n = v_vez),
    'eliminados', coalesce((
      select jsonb_agg(jsonb_build_object('nick', x.nick, 'vezes', x.vezes) order by x.vezes desc, x.nick)
        from (select coalesce(m.nick, left(m.discord_nome, 24), 'No name') as nick, count(*)::integer as vezes
                from privado.enigma_erros r join public.membros m on m.id = r.membro_id
               where r.rodada = e.rodada and r.n = v_vez
               group by m.id order by count(*) desc limit 8) x), '[]'::jsonb));
end $$;

-- O que só existe em movimento: um número do quadrado, ou a prova ao vivo com código novo.
create function public.enigma_ver(p_etapa integer, p_item integer default 0) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  c_l constant integer := 48;
  c_a constant integer := 48;
  c_vazio constant integer := 8;
  c_fps constant integer := 18;
  e privado.enigma;
  p privado.enigma_portas;
  v_agora timestamptz := clock_timestamp();
  v_letras text[];
  v_canta boolean[];
  v_falta integer;
begin
  if not public.sou_ativo() then
    raise exception 'Only Rayo members can see this.' using errcode = '42501';
  end if;
  -- um pedido por vez de cada pessoa
  perform pg_advisory_xact_lock(3301, hashtext(auth.uid()::text));
  select * into e from privado.enigma where id;
  if not e.ligado or p_etapa is distinct from privado._enigma_da_vez(e.rodada) then
    raise exception 'There is nothing to see here.';
  end if;
  select * into p from privado.enigma_portas where n = p_etapa;

  delete from privado.enigma_olhadas where membro_id = auth.uid() and em < v_agora - interval '1 minute';
  if (select count(*) from privado.enigma_olhadas where membro_id = auth.uid()) >= 45 then
    raise exception 'Too fast. Wait a minute.';
  end if;
  insert into privado.enigma_olhadas (membro_id, em) values (auth.uid(), v_agora);

  if p.tipo = 'quadrado' and p.casas[p_item + 1] is not null then
    return jsonb_build_object('l', 96, 'a', 40, 'fps', c_fps, 'dados', privado._enigma_vulto(array[p.casas[p_item + 1]::text], 96, 40, 0));
  elsif p.tipo = 'gente' then
    select ceil(extract(epoch from desde + interval '10 seconds' - v_agora))::integer into v_falta
      from privado.enigma_sinais where membro_id = auth.uid() and rodada = e.rodada;
    if v_falta > 0 then raise exception 'The signal is still warming up. Wait % s.', v_falta; end if;
    -- letras diferentes, em ordem sorteada, e quais delas valem
    select array_agg(x.c order by x.r) into v_letras
      from (select c, gen_random_uuid() as r from regexp_split_to_table(p.dados->>'alfabeto', '') c order by r limit (p.dados->>'passam')::integer) x;
    select array_agg(x.sorte <= (p.dados->>'valem')::integer order by x.i) into v_canta
      from (select i, row_number() over (order by gen_random_uuid()) as sorte from generate_series(1, cardinality(v_letras)) i) x;
    insert into privado.enigma_sinais (membro_id, rodada, codigo, desde, ate)
    values (auth.uid(), e.rodada,
            (select string_agg(l.c, '' order by l.i) from unnest(v_letras) with ordinality l(c, i) where v_canta[l.i]),
            v_agora, v_agora + make_interval(secs => (p.dados->>'segundos')::integer + 4))
    on conflict (membro_id) do update set rodada = excluded.rodada, codigo = excluded.codigo, desde = excluded.desde, ate = excluded.ate;
    return jsonb_build_object('l', c_l, 'a', c_a, 'fps', c_fps, 'dados', privado._enigma_vulto(v_letras, c_l, c_a, c_vazio),
      'sinal', jsonb_build_object('dura', c_a, 'vazio', c_vazio, 'canta', to_jsonb(v_canta), 'segundos', (p.dados->>'segundos')::integer));
  end if;
  raise exception 'There is nothing to see here.';
end $$;

create function public.enigma_responder(p_etapa integer, p_resposta text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  e privado.enigma;
  p privado.enigma_portas;
  mb public.membros;
  v_agora timestamptz;
  v_vez integer;
  v_falta integer;
  v_dita text := privado._enigma_normal(p_resposta);
  v_codigo text;
  v_certo boolean := false;
  v_fala text;
  v_nick text;
  v_conquista uuid;
begin
  select * into mb from public.membros where id = auth.uid();
  if mb.id is null or mb.status <> 'ativo' then
    raise exception 'Only Rayo members can answer.' using errcode = '42501';
  end if;
  if mb.cargo = 'dono' then
    raise exception 'You already hold the key.' using errcode = '42501';
  end if;
  -- Uma resposta por vez: duas pessoas nunca abrem a mesma porta.
  select * into e from privado.enigma where id for update;
  v_agora := clock_timestamp();
  if not e.ligado then
    return jsonb_build_object('certo', false, 'espera', 0, 'acabou', true, 'fala', null);
  end if;
  v_vez := privado._enigma_da_vez(e.rodada);
  if p_etapa is distinct from v_vez then
    return jsonb_build_object('certo', false, 'espera', 0, 'acabou', false,
      'fala', case when p_etapa < v_vez then 'Somebody already opened this door.' else 'None can be skipped.' end);
  end if;
  select ceil(extract(epoch from max(em) + make_interval(secs => e.espera) - v_agora))::integer into v_falta
    from privado.enigma_erros where membro_id = mb.id and rodada = e.rodada;
  if v_falta > 0 then
    return jsonb_build_object('certo', false, 'espera', v_falta, 'acabou', false, 'fala', 'Too soon.');
  end if;
  if v_dita = '' then
    return jsonb_build_object('certo', false, 'espera', 0, 'acabou', false, 'fala', null);
  end if;

  select * into p from privado.enigma_portas where n = v_vez;
  if p.tipo = 'gente' then
    delete from privado.enigma_sinais where membro_id = mb.id and rodada = e.rodada
      returning case when ate >= v_agora then codigo end into v_codigo;
    v_certo := coalesce(v_codigo = v_dita, false);
  else
    v_certo := exists (select 1 from unnest(p.certas) r where extensions.crypt(v_dita, r) = r);
    if not v_certo then
      select q->>'fala' into v_fala from jsonb_array_elements(p.quase) q
       where extensions.crypt(v_dita, q->>'resumo') = q->>'resumo' limit 1;
    end if;
  end if;

  if not v_certo then
    insert into privado.enigma_erros (rodada, n, membro_id, em) values (e.rodada, v_vez, mb.id, v_agora);
    return jsonb_build_object('certo', false, 'espera', e.espera, 'acabou', false, 'fala', v_fala);
  end if;

  v_nick := coalesce(mb.nick, left(mb.discord_nome, 24), 'No name');
  insert into privado.enigma_abertas (rodada, n, membro_id, nick) values (e.rodada, v_vez, mb.id, v_nick);
  if privado._enigma_da_vez(e.rodada) is not null then
    return jsonb_build_object('certo', true, 'espera', 0, 'acabou', false, 'fala', null);
  end if;
  -- Era a última: o app volta pra todo mundo.
  v_conquista := privado._enigma_premiar(mb.id, v_nick);
  update privado.enigma
     set ligado = false, desligado_em = v_agora, aberto_em = v_agora, aberto_por = mb.id, aberto_nick = v_nick, conquista_id = v_conquista
   where id;
  return jsonb_build_object('certo', true, 'espera', 0, 'acabou', true, 'fala', null);
end $$;

-- O nome de quem abriu a última porta, uma vez só. Aparece no final pra todo mundo.
create function public.enigma_assinar(p_nome text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  e privado.enigma;
  -- sem quebra de linha, espaço sobrando nem letra invisível
  v_nome text := btrim(regexp_replace(
    regexp_replace(coalesce(p_nome, ''), U&'[\200B-\200F\202A-\202E\2060-\2069\FEFF]', '', 'g'), '[[:cntrl:][:space:]]+', ' ', 'g'));
begin
  if char_length(v_nome) not between 1 and 24 then
    raise exception 'Say a name with up to 24 letters.';
  end if;
  update privado.enigma set nome = v_nome
   where id and not ligado and aberto_em is not null and nome is null and aberto_por = auth.uid()
  returning * into e;
  if not found then
    raise exception 'Only whoever opened the last door can sign, and only once.' using errcode = '42501';
  end if;
  update public.conquistas
     set resultado = left('Resolvido por ' || v_nome || case when lower(v_nome) <> lower(e.aberto_nick) and char_length(v_nome) + char_length(e.aberto_nick) <= 43
                                                             then ' (' || e.aberto_nick || ')' else '' end, 60)
   where id = e.conquista_id;
end $$;

create function public.enigma_ligar(p_ligar boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  e privado.enigma;
begin
  if not public.sou_dono() then
    raise exception 'Só o dono liga ou desliga o enigma.' using errcode = '42501';
  end if;
  select * into e from privado.enigma where id for update;
  if p_ligar is not distinct from e.ligado then return; end if;
  if coalesce(p_ligar, false) then
    -- todas as portas, em ordem e sem buraco
    if (select count(*) = 0 or count(*) <> max(n) from privado.enigma_portas) then
      raise exception 'As portas ainda não foram carregadas.';
    end if;
    delete from privado.enigma_sinais where true;
    delete from privado.enigma_olhadas where true;
    update privado.enigma
       set ligado = true, rodada = rodada + 1, ligado_em = now(), desligado_em = null, aberto_em = null, aberto_por = null,
           aberto_nick = null, nome = null, conquista_id = null
     where id;
  else
    update privado.enigma set ligado = false, desligado_em = now() where id;
  end if;
end $$;

create function public.enigma_painel() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  e privado.enigma;
begin
  if not public.sou_dono() then
    raise exception 'Só o dono vê o painel do enigma.' using errcode = '42501';
  end if;
  select * into e from privado.enigma where id;
  return jsonb_build_object(
    'ligado', e.ligado, 'rodada', e.rodada, 'ligado_em', e.ligado_em, 'desligado_em', e.desligado_em,
    'aberto_em', e.aberto_em, 'aberto_nick', e.aberto_nick, 'nome', e.nome, 'premio_pr', e.premio_pr,
    'portas', coalesce((
      select jsonb_agg(jsonb_build_object(
               'n', p.n, 'titulo', p.titulo, 'por', a.nick, 'em', a.em,
               'erros', (select count(*) from privado.enigma_erros r where r.rodada = e.rodada and r.n = p.n),
               'pessoas', (select count(distinct r.membro_id) from privado.enigma_erros r where r.rodada = e.rodada and r.n = p.n)) order by p.n)
        from privado.enigma_portas p left join privado.enigma_abertas a on a.rodada = e.rodada and a.n = p.n), '[]'::jsonb));
end $$;

-- ============================================================ permissões

revoke all on all tables in schema privado from public, anon, authenticated;
revoke all on all sequences in schema privado from public, anon, authenticated;
revoke execute on function
  privado._enigma_da_vez(integer), privado._enigma_normal(text), privado._enigma_areia(integer, integer),
  privado._enigma_molde(text, integer, integer), privado._enigma_vulto(text[], integer, integer, integer),
  privado._enigma_premiar(uuid, text),
  public.enigma_estado(), public.enigma_ver(integer, integer), public.enigma_responder(integer, text),
  public.enigma_assinar(text), public.enigma_ligar(boolean), public.enigma_painel()
  from public, anon, authenticated;
grant execute on function public.enigma_estado() to anon, authenticated;
grant execute on function
  public.enigma_ver(integer, integer), public.enigma_responder(integer, text), public.enigma_assinar(text),
  public.enigma_ligar(boolean), public.enigma_painel()
  to authenticated;
