-- Rayo: com o enigma ligado, a tela é de todo mundo, o dono também. Ele vê as portas e responde como qualquer membro.
-- As duas funções são as mesmas de antes, sem a passagem do dono.

create or replace function public.enigma_estado() returns jsonb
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
    'acesso', case when auth.uid() is null then 'visitante' when public.sou_ativo() then 'membro' else 'pendente' end,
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

create or replace function public.enigma_responder(p_etapa integer, p_resposta text) returns jsonb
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
