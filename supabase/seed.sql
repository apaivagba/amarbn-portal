-- ============================================================================
-- Portal do Associado AMARBN — DADOS FICTÍCIOS DE DEMONSTRAÇÃO (OPCIONAL)
-- ATENÇÃO: todos os nomes, CPFs e valores abaixo são INVENTADOS para teste.
-- Não representam associados reais. Rode este arquivo somente em ambiente de
-- testes, depois de aplicar supabase/schema.sql. Nunca carregado por padrão.
-- ============================================================================

do $$
declare
  a1 uuid; a2 uuid; a3 uuid; a4 uuid; a5 uuid;
  m1 uuid; m2 uuid; m3 uuid;
begin
  insert into public.associados
    (matricula, nome, cpf, rg, nascimento, telefone, whatsapp, email, endereco, bairro, cidade, estado, cep, data_filiacao, categoria, valor_mensalidade, dia_vencimento, situacao, agricultor, tipo_producao, comunidade)
  values
    ('0001', 'Maria da Silva Teste', '11122233344', '1234567', '1985-03-12', '83999990001', '83999990001', 'maria.teste@exemplo.com', 'Rua das Flores, 10', 'Nordeste I', 'Guarabira', 'PB', '58203-490', '2024-01-15', 'associado', 5.00, 10, 'ativo', true, 'hortaliças', 'Sítio Teste'),
    ('0002', 'João Pereira Teste', '22233344455', '2345678', '1990-07-25', '83999990002', '83999990002', 'joao.teste@exemplo.com', 'Rua Celina Pinto, 100', 'Nordeste I', 'Guarabira', 'PB', '58203-490', '2024-02-10', 'associado', 5.00, 10, 'ativo', false, null, null),
    ('0003', 'Ana Souza Teste', '33344455566', '3456789', '1978-11-02', '83999990003', '83999990003', null, 'Rua do Comércio, 50', 'Nordeste I', 'Guarabira', 'PB', '58203-490', '2023-05-20', 'associado', 5.00, 10, 'ativo', true, 'frutas', 'Sítio Teste'),
    ('0004', 'Carlos Lima Teste', '44455566677', '4567890', '1982-01-30', '83999990004', '83999990004', null, 'Rua Nova, 200', 'Nordeste I', 'Guarabira', 'PB', '58203-490', '2024-06-05', 'associado', 5.00, 10, 'inativo', false, null, null),
    ('0005', 'Rita Almeida Teste', '55566677788', '5678901', '1995-09-14', '83999990005', '83999990005', 'rita.teste@exemplo.com', 'Rua Celina Pinto, 637', 'Nordeste I', 'Guarabira', 'PB', '58203-490', '2025-01-12', 'associado', 5.00, 10, 'ativo', true, 'mandioca', 'Sítio Teste');

  -- Captura os ids pela matrícula
  select id into a1 from public.associados where matricula = '0001';
  select id into a2 from public.associados where matricula = '0002';
  select id into a3 from public.associados where matricula = '0003';
  select id into a4 from public.associados where matricula = '0004';
  select id into a5 from public.associados where matricula = '0005';

  insert into public.mensalidades (associado_id, competencia, vencimento, valor, situacao)
  values
    (a1, '2026-12', '2026-12-10', 5.00, 'pago'),
    (a2, '2026-12', '2026-12-10', 5.00, 'pendente'),
    (a3, '2026-12', '2026-12-10', 5.00, 'pendente'),
    (a5, '2026-12', '2026-12-10', 5.00, 'pago');

  select id into m1 from public.mensalidades where associado_id = a1 and competencia = '2026-12';
  select id into m2 from public.mensalidades where associado_id = a5 and competencia = '2026-12';

  insert into public.pagamentos (mensalidade_id, associado_id, valor, forma, data_pagamento, txid, registrado_por)
  values
    (m1, a1, 5.00, 'pix', '2026-12-05 10:00:00+00', 'AMARBN0001122026', 'admin'),
    (m2, a5, 5.00, 'dinheiro', '2026-12-06 15:30:00+00', null, 'admin');

  insert into public.recibos (numero, associado_id, valor, valor_extenso, referencia, data_pagamento, forma, txid, responsavel)
  values
    (1, a1, 5.00, 'cinco reais', '2026-12', '2026-12-05 10:00:00+00', 'pix', 'AMARBN0001122026', 'Administração AMARBN'),
    (2, a5, 5.00, 'cinco reais', '2026-12', '2026-12-06 15:30:00+00', 'dinheiro', null, 'Administração AMARBN');

  insert into public.comunicados (titulo, corpo, tipo, autor)
  values
    ('Reunião de dezembro (TESTE)', 'Reunião fictícia de demonstração na sede da associação.', 'Convocação para reunião', 'Administração'),
    ('Campanha de filiação (TESTE)', 'Comunicado fictício de demonstração.', 'Campanha social', 'Administração');

  insert into public.documentos (titulo, tipo, url, descricao)
  values
    ('Estatuto Social (TESTE)', 'Estatuto social', 'https://exemplo.com/estatuto.pdf', 'Documento fictício de demonstração.');
end $$;
