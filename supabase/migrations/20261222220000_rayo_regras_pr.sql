-- Rayo: salvar as regras do PR.
-- A API do Supabase recusa update sem where (extensão safeupdate, ligada pra toda chamada que vem do app), e
-- salvar_pr_config terminava recalculando a divisão de todo mundo desse jeito: a gravação inteira era desfeita.
-- É a mesma função de antes; só a última linha mudou, com "where true".

create or replace function public.salvar_pr_config(p_config jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  c jsonb := p_config->'colocacao';
  d jsonb := p_config->'divisoes';
  i integer;
  ant integer := 0;
begin
  if not public.sou_staff() then raise exception 'Só a staff muda as regras do PR.' using errcode = '42501'; end if;
  if jsonb_typeof(c) <> 'array' or jsonb_array_length(c) not between 1 and 20 then raise exception 'Tabela de colocação inválida.'; end if;
  for i in 0 .. jsonb_array_length(c) - 1 loop
    if (c->i->>'ate')::integer is null or (c->i->>'ate')::integer <= ant or (c->i->>'ate')::integer > 100
       or (c->i->>'pontos')::numeric is null or (c->i->>'pontos')::numeric not between 0 and 500 then
      raise exception 'Colocação na linha %: posições em ordem crescente até 100 e pontos de 0 a 500.', i + 1;
    end if;
    ant := (c->i->>'ate')::integer;
  end loop;
  if jsonb_typeof(d) <> 'array' or jsonb_array_length(d) not between 2 and 10 then raise exception 'Use de 2 a 10 divisões.'; end if;
  ant := -1;
  for i in 0 .. jsonb_array_length(d) - 1 loop
    if char_length(btrim(coalesce(d->i->>'nome', ''))) not between 2 and 20
       or (d->i->>'min')::integer is null or (d->i->>'min')::integer <= ant
       or (d->i->>'taxa')::integer is null or (d->i->>'taxa')::integer not between 0 and 100 then
      raise exception 'Divisão na linha %: nome de 2 a 20 letras, pontos mínimos crescentes e taxa de 0 a 100.', i + 1;
    end if;
    if i = 0 and (d->i->>'min')::integer <> 0 then raise exception 'A primeira divisão começa em 0.'; end if;
    ant := (d->i->>'min')::integer;
  end loop;

  if coalesce((p_config->>'pontos_elim')::numeric, 0) not between 0 and 100 then raise exception 'Pontos por eliminação: de 0 a 100.'; end if;
  if coalesce((p_config->>'peso_oficial')::numeric, 1) not between 0 and 10
     or coalesce((p_config->>'peso_comunidade')::numeric, 1) not between 0 and 10 then
    raise exception 'Peso da cup: de 0 a 10.';
  end if;
  if coalesce((p_config->>'margem_queda')::integer, 0) not between 0 and 1000 then raise exception 'Margem pra cair: de 0 a 1000.'; end if;

  update public.pr_config set
    colocacao = c,
    divisoes = d,
    pontos_elim = coalesce((p_config->>'pontos_elim')::numeric, pontos_elim),
    peso_oficial = coalesce((p_config->>'peso_oficial')::numeric, peso_oficial),
    peso_comunidade = coalesce((p_config->>'peso_comunidade')::numeric, peso_comunidade),
    margem_queda = coalesce((p_config->>'margem_queda')::integer, margem_queda),
    atualizado_em = now()
  where id;
  -- Limites novos: cada um vai pra divisão que o PR dele alcança.
  update public.membros set divisao = public.pr_divisao(pr, 0, d, 0) where true;
end $$;
