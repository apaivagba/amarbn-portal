# AMARBN — Portal do Associado

Portal do associado e gestão administrativa da **AMARBN — Associação dos
Moradores e Agricultores Rurais do Bairro do Nordeste I**, Guarabira/PB.

- CNPJ: 08.582.678/0001-31
- Endereço: Rua Celina Pinto, 637 — Bairro Nordeste I, Guarabira/PB — CEP 58203-490
- Fundação: 10/11/1987

Stack: **Vite + React + TypeScript** (PT-BR, R$) com **Supabase**
(PostgreSQL + Storage). PWA com manifest e service worker para instalação na
tela inicial do celular.

## O que o portal faz

- **Página inicial institucional** com a logomarca oficial, nome, CNPJ e
  fundação; botões Acesso do Administrador, Área do Associado, Primeiro
  Acesso e Esqueci Minha Senha.
- **Painel do administrador**: total de associados, ativos, inativos,
  suspensos, inadimplentes, em dia, arrecadado no mês e no ano, mensalidades
  pendentes e vencidas, novos associados; gráficos de arrecadação mensal e
  anual; atalhos para as rotinas.
- **Cadastro de associados**: matrícula automática, CPF, RG, nascimento,
  foto, contatos, endereço, filiação, categoria, valor da mensalidade, dia de
  vencimento e situação (ativo/inativo/suspenso). Inativar **não apaga** o
  histórico financeiro. Módulo de **agricultor rural** (produção, comunidade,
  área, programas).
- **Mensalidades**: padrão R$ 5,00, vencimento dia 10 (valores individuais
  permitidos), geração automática sem duplicar competência, controle de
  inadimplência e histórico individual.
- **Pagamento via Pix**: botão Pagar via Pix com **QR Code e código copia e
  cola (payload BR Code)** gerados da chave Pix configurada pelo
  administrador — o CNPJ **nunca** é presumido como chave. A baixa é
  confirmada pelo registro da administração (não há API bancária/webhook
  conectada a este ambiente).
- **Financeiro da AMARBN (igual ao da rádio)**: aba própria com entradas e
  saídas do mês, filtros por pessoa/categoria/tipo/período (relatório PDF
  assinado por José Maurício Evaristo da Silva, com QR Code, e CSV),
  lançamento manual de entrada/saída com Editar/Excluir, lista do mês e
  extrato detalhado/simplificado. As contribuições baixadas entram
  automaticamente como entrada. Lançamento manual ou comprovante em nome de
  associado com parcela pendente é **identificado antes de confirmar**: a
  diretoria baixa a parcela, o associado é notificado e o recibo é liberado,
  sem duplicar a contribuição no caixa. **Prestação de contas simples**
  (valores globais mês a mês) e **analítica** (lançamento por lançamento,
  saldo inicial/final), por mês, semestre ou ano, com lista de
  adimplentes/inadimplentes e a quantidade de parcelas abertas.
- **Pré-cadastro sem acesso ao app**: a diretoria pré-cadastra o associado,
  lança as parcelas mensais e dá baixa mês a mês; quando ele criar o acesso,
  o histórico (parcelas abertas, baixas e recibos) é vinculado ao mesmo
  cadastro, sem duplicar. **Contribuição avulsa individual**: parcela extra
  de um associado só, pendente para ele pagar/informar ou baixada na hora —
  o recibo só sai após a confirmação do recebimento.
- **Área do associado**: saudação, foto, matrícula, situações cadastral e
  financeira, valor da mensalidade, próximo vencimento e último pagamento;
  menu com cadastro, mensalidades, pagamento, histórico, recibos,
  carteirinha, documentos, comunicados, atualização de dados e troca de
  senha. O associado só vê os próprios dados.
- **Carteirinha digital** com logo, foto, matrícula, filiação, situação e QR
  Code de validação. A página pública de validação (`/?validar=CÓDIGO`)
  exibe **apenas** nome, matrícula e situações — sem CPF completo ou
  endereço. Baixar em PDF, compartilhar no WhatsApp e imprimir.
- **Recibos em PDF** automáticos: número, nome, matrícula, CPF mascarado,
  valor por extenso, referência, data, forma de pagamento, ID da transação
  Pix e responsável.
- **Relatórios** (associados, mensalidades, inadimplência, pagamentos,
  arrecadação, Pix, dinheiro) com filtros e exportação em CSV (abre no
  Excel).
- **Comunicados e avisos** com compartilhamento no WhatsApp; **documentos
  institucionais** publicáveis; **configurações** (dados da associação, chave
  Pix, banco, beneficiário, mensalidade, vencimento, responsável);
  **gestão de administradores** por nível; **auditoria** e **backup** por
  exportação de dados (JSON).

## Rodar localmente

```bash
npm install
cp .env.example .env   # e preencha com os dados do seu Supabase
npm run dev            # http://localhost:5173
npm run build          # gera a pasta dist/
```

## Passo a passo para hospedar (publicar na internet)

### 1. Criar o projeto no Supabase

1. Acesse [supabase.com](https://supabase.com) e crie uma conta gratuita.
2. Crie um novo projeto (escolha a região mais próxima, ex.: São Paulo).
3. Anote a **URL do projeto** e a **chave anônima (anon key)** em
   *Settings → API*.

### 2. Criar as tabelas (rodar o schema)

1. No painel do Supabase, abra o **SQL Editor**.
2. Abra o arquivo `supabase/schema.sql` deste projeto, copie todo o conteúdo
   e execute. Ele cria as 12 tabelas, os índices, as configurações padrão da
   AMARBN e as políticas de segurança (RLS).
3. Em **Storage**, crie o bucket público **`fotos`** (se a instrução do
   schema não tiver criado automaticamente) — é onde ficam as fotografias
   dos associados.

### 3. Criar o projeto na Vercel

1. Suba este código para um repositório no GitHub (ou GitLab/Bitbucket).
2. Acesse [vercel.com](https://vercel.com), crie uma conta gratuita e clique
   em **Add New → Project**.
3. Importe o repositório. A Vercel detecta o Vite sozinha; o arquivo
   `vercel.json` já define o build (`npm run build`) e a saída (`dist`).

### 4. Configurar as variáveis de ambiente

Na Vercel, em *Settings → Environment Variables*, adicione:

| Variável | Valor |
| --- | --- |
| `VITE_SUPABASE_URL` | URL do projeto Supabase (passo 1) |
| `VITE_SUPABASE_ANON_KEY` | Chave anônima do Supabase (passo 1) |

### 5. Publicar

Clique em **Deploy**. Ao final, a Vercel entrega um endereço como
`https://amarbn.radionordestefm.com.br`. Esse é o link que os associados usam
para acessar o portal pela internet. Para um domínio próprio (ex.:
`portal.amarbn.org.br`), configure-o em *Settings → Domains* na Vercel.

### 6. Primeiro uso

1. Abra o link publicado e clique em **Acesso do Administrador**.
2. Como ainda não há administrador, o portal oferece **criar o primeiro
   administrador** (nome, e-mail e senha).
3. Em **Configurações**, cadastre a **chave Pix** da associação, o banco, o
   beneficiário e o responsável — sem a chave, o pagamento via Pix não
   aparece para os associados.
4. Cadastre os associados (a matrícula é automática). Cada associado faz o
   **Primeiro Acesso** com matrícula + CPF + data de nascimento para criar a
   própria senha.
5. Em **Mensalidades**, gere as mensalidades do mês.

### 7. (Opcional) Dados de demonstração

O arquivo `supabase/seed.sql` cria 5 associados **fictícios** (nomes e CPFs
inventados), mensalidades, pagamentos, comunicados e um documento de teste.
Rode-o no SQL Editor **somente em ambiente de testes** — ele nunca é
carregado sozinho. Para limpar, apague os registros pelas telas do portal ou
rode `delete from associados;` (apaga em cascata os dados ligados).

## Observações importantes

- **Pix**: o portal gera o QR Code/copia e cola e registra a baixa feita
  pela administração. A confirmação automática por API bancária/webhook
  depende de contrato da associação com a instituição financeira e não está
  conectada aqui.
- **Senha**: o primeiro acesso e a recuperação de senha validam matrícula +
  CPF + data de nascimento. Não há envio de e-mail neste ambiente.
- **Segurança**: as senhas são guardadas com hash (SHA-256) na tabela
  `usuarios` e o app filtra os dados por usuário logado. As políticas RLS do
  schema liberam o papel `anon` no modo inicial; para endurecer, migre o
  login para o Supabase Auth (ver o comentário no início da seção RLS do
  `schema.sql`).
- **PWA**: com o site no ar em HTTPS, o navegador oferece “Instalar app” /
  “Adicionar à tela inicial”, com manifest e service worker já incluídos.
- **Backup**: faça exportações periódicas em *Configurações → Backup*.

## Estrutura

```
amarbn-portal/
├── public/
│   ├── logo-amarbn.jpg        # logomarca oficial
│   ├── icons/                 # ícones PWA (192 e 512)
│   ├── manifest.webmanifest   # PWA
│   └── sw.js                  # service worker
├── src/
│   ├── lib/                   # supabase, auth, db, pix, format, pdf
│   ├── components/ui.tsx      # botões, campos, cartões, modal
│   ├── pages/                 # Home, Auth, Admin, Member, Validate
│   ├── App.tsx                # roteador por estado
│   ├── main.tsx
│   └── index.css              # tema azul/verde/laranja/branco
├── supabase/
│   ├── schema.sql             # tabelas + RLS + configurações padrão
│   └── seed.sql               # dados fictícios de teste (opcional)
├── vercel.json
├── .env.example
└── README.md
```

## Linguagem formal nas descrições (17/12/2026)

- Descrições públicas e internas revisadas em linguagem institucional:
  sem expressões de bastidores, sem referências técnicas de implantação
  nas telas e sem coloquialismos como “todo mundo”, “lá dentro”,
  “deslogar”, “valor caiu” ou “no app”.
- Página inicial, acesso único, diretoria, associado, colaborador,
  notificações, financeiro, baixas manuais e instalação do aplicativo
  passam a usar formulações formais e objetivas.
