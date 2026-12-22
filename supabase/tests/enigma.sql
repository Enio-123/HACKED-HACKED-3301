-- Testes do enigma. Rodar depois de rayo.sql e x1.sql, no mesmo banco (usa os membros de lá):
--   psql -v ON_ERROR_STOP=1 -q -o /dev/null -f supabase/tests/enigma.sql
-- As portas daqui são de mentira: o conteúdo de verdade não fica no repositório.
\set ON_ERROR_STOP 1

\set u1 '00000000-0000-0000-0000-000000000001'
\set u3 '00000000-0000-0000-0000-000000000003'
\set u4 '00000000-0000-0000-0000-000000000004'
\set u5 '00000000-0000-0000-0000-000000000005'
\set super 'reset role;'
\set anon 'reset role; select set_config(''request.jwt.claim.sub'', '''', false); set role anon;'
\set como1 'reset role; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-000000000001'', false); set role authenticated;'
\set como2 'reset role; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-000000000002'', false); set role authenticated;'
\set como3 'reset role; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-000000000003'', false); set role authenticated;'
\set como4 'reset role; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-000000000004'', false); set role authenticated;'
\set como5 'reset role; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-000000000005'', false); set role authenticated;'
\set como6 'reset role; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-000000000006'', false); set role authenticated;'

:super
-- Atalhos: responder e olhar só um pedaço da resposta; adiantar o relógio de quem errou ou chamou o sinal.
create function teste.disse(p_porta integer, p_texto text, p_campo text) returns text language sql volatile as $$
  select public.enigma_responder(p_porta, p_texto)->>p_campo $$;
create function teste.passou(p_segundos integer) returns void language sql volatile security definer set search_path = '' as $$
  update privado.enigma_erros set em = em - make_interval(secs => p_segundos) where true;
  update privado.enigma_sinais set desde = desde - make_interval(secs => p_segundos), ate = ate - make_interval(secs => p_segundos) where true;
$$;
create function teste.codigo(p uuid) returns text language sql stable security definer set search_path = '' as $$
  select codigo from privado.enigma_sinais where membro_id = p $$;
create function teste.erros() returns integer language sql stable security definer set search_path = '' as $$
  select count(*)::integer from privado.enigma_erros $$;
create function teste.resumo(p text) returns text language sql volatile security definer set search_path = '' as $$
  select extensions.crypt(privado._enigma_normal(p), extensions.gen_salt('bf', 4)) $$;
grant execute on function teste.disse(integer, text, text), teste.passou(integer), teste.codigo(uuid), teste.erros() to anon, authenticated;

-- ------------------------------------------------------------ nasce desligado e fechado
:anon
select teste.confere(public.enigma_estado() = '{"ligado":false,"rodada":0,"vencedor":null,"pede_nome":false}', 'nasce desligado');
select teste.falha($$select * from privado.enigma$$, 'permission denied');
select teste.falha($$select public.enigma_responder(1, 'x')$$, 'permission denied');
select teste.falha($$select public.enigma_ver(1, 0)$$, 'permission denied');
select teste.falha($$select public.enigma_ligar(true)$$, 'permission denied');
:como3
select teste.falha($$select * from privado.enigma_portas$$, 'permission denied');
select teste.falha($$select * from privado.enigma_sinais$$, 'permission denied');
select teste.falha($$select privado._enigma_vulto(array['1'], 48, 48, 0)$$, 'permission denied');
select teste.falha($$select public.enigma_ligar(true)$$, 'Só o dono');
select teste.falha($$select public.enigma_painel()$$, 'Só o dono');
:como2
select teste.falha($$select public.enigma_ligar(true)$$, 'Só o dono');
:como1
select teste.falha($$select public.enigma_ligar(true)$$, 'ainda não foram carregadas');
:super
select teste.confere((select count(*) = 1 and bool_and(proname = 'enigma_estado') from pg_proc
                       where pronamespace = 'public'::regnamespace and proname like 'enigma%' and has_function_privilege('anon', oid, 'execute')),
                     'visitante só pergunta o estado');
-- ------------------------------------------------------------ portas de mentira
insert into privado.enigma_portas (n, tipo, titulo, texto, dados, certas, quase, casas) values
  (1, 'sinal', 'Primeira', 'Texto da primeira', '{"pulsos":[1]}', array[teste.resumo('Porta Um')],
   jsonb_build_array(jsonb_build_object('resumo', teste.resumo('porta'), 'fala', 'Almost.')), '{}'),
  (3, 'gente', 'Terceira', 'Texto da terceira', '{"alfabeto":"CEHJKLPTUXYZ","passam":9,"valem":5,"segundos":75}', '{}', '[]', '{}');
:como1
select teste.falha($$select public.enigma_ligar(true)$$, 'ainda não foram carregadas');
:super
insert into privado.enigma_portas (n, tipo, titulo, texto, dados, certas, casas) values
  (2, 'quadrado', 'Segunda', 'Texto da segunda', '{"casas":[null,"x"]}', array[teste.resumo('dois'), teste.resumo('2')], array[1069, null]),
  (4, 'numero', 'Quarta', 'Texto da quarta', '{"n":"15"}', array[teste.resumo('quatro')], '{}');

-- ------------------------------------------------------------ o dono liga
:como1
select public.enigma_ligar(true);
select public.enigma_ligar(true);
select teste.confere(public.enigma_responder(1, '')->>'espera' = '0', 'o dono pode responder como qualquer membro');
:anon
select teste.confere((public.enigma_estado()->>'ligado')::boolean and public.enigma_estado()->>'rodada' = '1', 'ligar duas vezes conta uma rodada só');
select teste.confere(jsonb_array_length(public.enigma_estado()->'etapas') = 4 and public.enigma_estado()#>>'{atual,n}' = '1', 'visitante vê quantas portas são e a da vez');
select teste.confere(public.enigma_estado()::text !~ 'certas|quase|resumo|\$2|Segunda|Terceira|Quarta', 'nada das respostas nem das próximas portas sai daqui');
select teste.confere(public.enigma_estado()->>'acesso' = 'visitante', 'sem login é visitante');
:como1
select teste.confere(public.enigma_estado()->>'acesso' = 'membro', 'o dono fica do lado de fora com os outros');
:como2
select teste.confere(public.enigma_estado()->>'acesso' = 'membro', 'a staff fica do lado de fora com os outros');
:como6
select teste.confere(public.enigma_estado()->>'acesso' = 'pendente', 'sem liberação só olha');
select teste.falha($$select public.enigma_responder(1, 'Porta Um')$$, 'Only Rayo members');
select teste.falha($$select public.enigma_ver(1, 0)$$, 'Only Rayo members');

-- ------------------------------------------------------------ ninguém pula, errar custa tempo
:como3
select teste.confere(teste.disse(2, 'dois', 'fala') = 'None can be skipped.' and teste.disse(2, 'dois', 'certo') = 'false', 'porta de frente não abre');
select teste.confere(teste.disse(null, 'dois', 'certo') = 'false', 'porta nenhuma também não');
select teste.confere(teste.disse(1, '  ...  ', 'espera') = '0', 'resposta vazia não conta');
select teste.confere(teste.disse(1, 'nada a ver', 'espera') = '15', 'errou, espera');
select teste.confere(teste.disse(1, 'Porta Um', 'fala') = 'Too soon.', 'nem a certa passa antes da hora');
select teste.confere(teste.erros() = 1, 'só o erro de verdade conta');
:como4
select teste.confere(teste.disse(1, 'PORTA', 'fala') = 'Almost.', 'recado de quem chegou perto');
select teste.confere(public.enigma_estado()->'eliminados' = '[{"nick":"Beto","vezes":1},{"nick":"Lemzin","vezes":1}]', 'lista de quem errou nesta porta');
select teste.passou(16);
select teste.confere(teste.disse(1, repeat('porta um', 5000), 'certo') = 'false', 'texto enorme não derruba nada');
:como3
select teste.confere(teste.disse(1, ' Pórta-um! ', 'certo') = 'true', 'acento, espaço e pontuação não importam');
select teste.confere(public.enigma_estado()#>>'{etapas,0,por}' = 'Lemzin' and public.enigma_estado()#>>'{atual,n}' = '2', 'a porta abre pra todo mundo');
select teste.confere(public.enigma_estado()->'eliminados' = '[]', 'a lista é de cada porta');
:como4
select teste.confere(teste.disse(1, 'Porta Um', 'fala') = 'Too soon.' or teste.disse(1, 'Porta Um', 'fala') like 'Somebody%', 'porta aberta não abre de novo');

-- ------------------------------------------------------------ o que só aparece em movimento
:como3
select set_config('teste.vulto', public.enigma_ver(2, 0)::text, false);
select teste.confere((select array_agg(k order by k) from jsonb_object_keys(current_setting('teste.vulto')::jsonb) k) = array['a','dados','fps','l'],
                     'só os quadros, sem o número');
select teste.confere(octet_length(decode(current_setting('teste.vulto')::jsonb->>'dados', 'base64')) = 40 * 40 * 96 / 8, 'uma volta inteira de quadros');
select teste.confere((select min(c) = 20 and max(c) = 20 from (
  select sum(get_bit(q.b, i)) as c from (select decode(current_setting('teste.vulto')::jsonb->>'dados', 'base64') as b) q, generate_series(0, 40 * 40 * 96 - 1) i
   group by i % (40 * 96)) x), 'a média dos quadros é lisa');
select teste.confere(public.enigma_ver(2, 0)->>'dados' <> current_setting('teste.vulto')::jsonb->>'dados', 'cada pedido sai diferente');
select teste.falha($$select public.enigma_ver(2, 1)$$, 'nothing to see');
select teste.falha($$select public.enigma_ver(2, 99)$$, 'nothing to see');
select teste.falha($$select public.enigma_ver(2, null)$$, 'nothing to see');
select teste.falha($$select public.enigma_ver(3, 0)$$, 'nothing to see');
:super
insert into privado.enigma_olhadas (membro_id, em) select :'u3', clock_timestamp() from generate_series(1, 45);
:como3
select teste.falha($$select public.enigma_ver(2, 0)$$, 'Too fast');
:como4
select teste.passou(16);
select teste.confere(teste.disse(2, '2', 'certo') = 'true', 'mais de uma resposta aceita');

-- ------------------------------------------------------------ prova ao vivo: o código é de cada um, tem prazo e morre na primeira resposta
:super
delete from privado.enigma_olhadas where true;
:como3
select set_config('teste.sinal', public.enigma_ver(3, 0)::text, false);
select teste.confere(length(teste.codigo(:'u3')) = 5 and teste.codigo(:'u3') ~ '^[CEHJKLPTUXYZ]+$', 'cinco letras valem');
select teste.confere((select count(*) filter (where v = 'true') = 5 and count(*) = 9 from jsonb_array_elements_text(current_setting('teste.sinal')::jsonb#>'{sinal,canta}') v), 'cinco das nove cantam');
select teste.confere(octet_length(decode(current_setting('teste.sinal')::jsonb->>'dados', 'base64')) = 9 * 56 * 48 * 48 / 8
                     and not current_setting('teste.sinal')::jsonb ? 'codigo', 'o código não vai junto');
select teste.falha($$select public.enigma_ver(3, 0)$$, 'warming up');
:como4
select public.enigma_ver(3, 0);
select teste.confere(teste.codigo(:'u4') <> teste.codigo(:'u3'), 'cada pessoa tem o seu código');
select teste.confere(teste.disse(3, teste.codigo(:'u3'), 'certo') = 'false', 'o código do outro não serve');
select teste.confere(teste.codigo(:'u4') is null, 'errou, o sinal morreu');
:como3
select set_config('teste.codigo3', teste.codigo(:'u3'), false);
select teste.confere(teste.disse(3, 'CCCCC', 'certo') = 'false', 'chute não passa');
select teste.passou(16);
select teste.confere(teste.disse(3, current_setting('teste.codigo3'), 'certo') = 'false', 'código de sinal morto não serve');
select teste.passou(16);
select public.enigma_ver(3, 0);
select teste.passou(80);
select teste.confere(teste.disse(3, teste.codigo(:'u3'), 'certo') = 'false', 'passou do prazo, não vale');
select teste.passou(16);
select public.enigma_ver(3, 0);
select teste.confere(teste.disse(3, lower(teste.codigo(:'u3')), 'certo') = 'true', 'código certo dentro do prazo abre');

-- ------------------------------------------------------------ a última porta devolve o app
:super
select set_config('teste.pr5', teste.pr(:'u5')::text, false);
:como5
select teste.confere(public.enigma_responder(4, 'Quatro') = '{"certo":true,"espera":0,"acabou":true,"fala":null}', 'a última porta acaba com tudo');
select teste.confere(public.enigma_estado() = '{"ligado":false,"rodada":1,"vencedor":"Caio","pede_nome":true}', 'desligou sozinho e pergunta o nome');
select teste.confere(teste.disse(4, 'quatro', 'acabou') = 'true', 'depois do fim não tem o que responder');
select teste.falha($$select public.enigma_ver(4, 0)$$, 'nothing to see');
:super
select teste.confere(teste.pr(:'u5') = current_setting('teste.pr5')::integer + 331, 'prêmio de PR');
select teste.confere(teste.div(:'u5') = (select public.pr_divisao(m.pr, m.divisao, c.divisoes, c.margem_queda) from public.membros m, public.pr_config c where m.id = :'u5' and c.id), 'divisão acompanha o prêmio');
select teste.confere((select tipo = 'ajuste' and delta = 331 and detalhe->>'motivo' = 'Cicada 3301' and temporada_id is not null
                        from public.pr_movimentos where membro_id = :'u5' order by id desc limit 1), 'prêmio no histórico');
select teste.confere((select count(*) = 1 and bool_and(resultado = 'Resolvido por Caio' and premiacao = '331 PR Rayo' and criado_por = :'u5')
                        from public.conquistas where titulo = 'Cicada 3301'), 'conquista registrada');

-- ------------------------------------------------------------ o nome de quem abriu
:como3
select teste.confere(public.enigma_estado()->>'pede_nome' = 'false', 'só pergunta o nome pra quem abriu');
select teste.falha($$select public.enigma_assinar('Lemzin')$$, 'Only whoever opened');
:como5
select teste.falha($$select public.enigma_assinar(E' \n ')$$, 'up to 24');
select teste.falha($$select public.enigma_assinar(null)$$, 'up to 24');
select teste.falha($$select public.enigma_assinar(repeat('a', 25))$$, 'up to 24');
select public.enigma_assinar(E'  Caio \n da​  Silva ');
select teste.falha($$select public.enigma_assinar('Outro nome')$$, 'only once');
select teste.confere(public.enigma_estado()->>'pede_nome' = 'false', 'assinou, não pergunta mais');
:anon
select teste.confere(public.enigma_estado()->>'vencedor' = 'Caio da Silva', 'o nome aparece pra todo mundo, limpo');
select teste.confere((select resultado from public.conquistas where titulo = 'Cicada 3301') = 'Resolvido por Caio da Silva (Caio)', 'a conquista guarda o nome e o nick');

-- ------------------------------------------------------------ painel, rodada nova e desligar na mão
:como1
select teste.confere(public.enigma_painel()->>'nome' = 'Caio da Silva' and public.enigma_painel()#>>'{portas,2,por}' = 'Lemzin'
                     and public.enigma_painel()#>>'{portas,2,erros}' = '4' and public.enigma_painel()#>>'{portas,2,pessoas}' = '2', 'painel do dono');
select public.enigma_ligar(true);
select teste.confere(public.enigma_estado()->>'rodada' = '2' and public.enigma_estado()#>>'{atual,n}' = '1' and public.enigma_estado()->'eliminados' = '[]',
                     'rodada nova começa da primeira porta');
select public.enigma_ligar(false);
:como5
select teste.confere(public.enigma_estado() = '{"ligado":false,"rodada":2,"vencedor":null,"pede_nome":false}', 'desligado na mão não tem vencedor');
select teste.falha($$select public.enigma_assinar('Caio')$$, 'Only whoever opened');
select teste.confere(teste.disse(1, 'porta um', 'certo') = 'false', 'desligado não responde');
:super
select teste.confere((select count(*) from public.conquistas where titulo = 'Cicada 3301') = 1, 'sem vencedor, sem prêmio');

-- ------------------------------------------------------------ o dono também abre porta
:como1
select public.enigma_ligar(true);
select teste.confere(teste.disse(1, 'Porta Um', 'certo') = 'true', 'o dono abre porta como qualquer membro');
select teste.confere(public.enigma_estado()#>>'{atual,n}' = '2', 'e a porta seguinte aparece');
select public.enigma_ligar(false);

\echo 'Rayo enigma: todos os testes do banco passaram.'
