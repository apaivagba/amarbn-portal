-- Anti-duplicidade geral AMARBN + Rádio Nordeste FM (Alex, 16/12/2026)
-- NÃO APLICAR sem conferir duplicados atuais: cada índice único falha
-- se já houver duplicado na tabela. As travas no app (src/lib/db.ts)
-- já bloqueiam; isto é a trava final no banco.
-- Conferir antes, ex.: select lower(trim(nome)), count(*) from
-- public.radio_colaboradores group by 1 having count(*) > 1;

create unique index if not exists uq_associados_cpf_digitos
  on public.associados (regexp_replace(cpf, '\D', '', 'g'))
  where cpf is not null and regexp_replace(cpf, '\D', '', 'g') <> '';
create unique index if not exists uq_associados_email
  on public.associados (lower(trim(email)))
  where email is not null and trim(email) <> '';
create unique index if not exists uq_colaboradores_cpf_digitos
  on public.radio_colaboradores (regexp_replace(cpf, '\D', '', 'g'))
  where cpf is not null and regexp_replace(cpf, '\D', '', 'g') <> '';
create unique index if not exists uq_colaboradores_email
  on public.radio_colaboradores (lower(trim(email)))
  where email is not null and trim(email) <> '';
create unique index if not exists uq_programas_nome
  on public.radio_programas (lower(trim(nome)));
create unique index if not exists uq_pagamentos_mensalidade
  on public.pagamentos (mensalidade_id) where mensalidade_id is not null;
create unique index if not exists uq_pagamentos_txid
  on public.pagamentos (trim(txid)) where txid is not null and trim(txid) <> '';
create unique index if not exists uq_radio_pagamentos_mensalidade
  on public.radio_pagamentos (mensalidade_id) where mensalidade_id is not null;
create unique index if not exists uq_recibos_pagamento
  on public.recibos (pagamento_id) where pagamento_id is not null;
create unique index if not exists uq_radio_financeiro_lancamento
  on public.radio_financeiro (tipo, lower(trim(descricao)), lower(trim(coalesce(categoria,''))), lower(trim(coalesce(referencia,''))), valor, data);
create unique index if not exists uq_administradores_email
  on public.administradores (lower(trim(email)));
-- mensalidades/radio_mensalidades já têm unique (pessoa, competencia);
-- associados.matricula, radio_colaboradores.codigo e usuarios.login
-- já são unique no schema.
