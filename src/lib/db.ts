import { requireSupabase } from './supabase';
import { brl, competenciaLabel, somenteDigitos, valorPorExtenso } from './format';

/* ------- Anti-duplicidade geral (Alex, 16/12/2026) -------
 * Nenhum cadastro nem lançamento financeiro duplicado, na AMARBN nem
 * na Rádio Nordeste FM. Comparações sempre normalizadas (sem acento,
 * caixa alta/baixa e espaços extras não criam registro novo). */
export function normalizarTexto(valor?: string | null): string {
  return String(valor ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

export function normalizarEmailDb(valor?: string | null): string {
  return String(valor ?? '').trim().toLowerCase();
}

/* ------------------------------- Tipos ------------------------------- */

export interface Associado {
  id: string;
  matricula: string;
  nome: string;
  cpf: string | null;
  rg?: string | null;
  nascimento: string | null;
  foto_url?: string | null;
  telefone?: string | null;
  whatsapp?: string | null;
  email?: string | null;
  endereco?: string | null;
  bairro?: string | null;
  cidade?: string | null;
  estado?: string | null;
  cep?: string | null;
  data_filiacao: string | null;
  categoria?: string | null;
  valor_mensalidade: number;
  dia_vencimento: number;
  situacao: 'ativo' | 'inativo' | 'suspenso';
  agricultor?: boolean | null;
  tipo_producao?: string | null;
  comunidade?: string | null;
  area_atuacao?: string | null;
  programas?: string | null;
  observacoes?: string | null;
  created_at?: string;
}

export interface Mensalidade {
  id: string;
  associado_id: string;
  competencia: string;
  vencimento: string;
  valor: number;
  situacao: 'pendente' | 'pago' | 'atrasado';
  created_at?: string;
  associado?: Associado;
}

export interface Pagamento {
  id: string;
  mensalidade_id: string;
  associado_id: string;
  valor: number;
  forma: 'dinheiro' | 'pix' | 'transferencia';
  data_pagamento: string;
  txid?: string | null;
  registrado_por?: string | null;
  mensalidade?: Mensalidade;
  associado?: Associado;
}

export interface Recibo {
  id: string;
  numero: number;
  pagamento_id?: string | null;
  associado_id: string;
  valor: number;
  valor_extenso: string;
  referencia: string;
  data_pagamento: string;
  forma: string;
  txid?: string | null;
  responsavel?: string | null;
  associado?: Associado;
}

export interface Comunicado {
  id: string;
  titulo: string;
  corpo: string;
  tipo: string;
  data_publicacao: string;
  autor?: string | null;
  ativo: boolean;
}

export interface Documento {
  id: string;
  titulo: string;
  tipo: string;
  url: string;
  descricao?: string | null;
  created_at?: string;
}

export interface Carteirinha {
  id: string;
  associado_id: string;
  codigo: string;
  data_emissao: string;
}

export interface LogAdmin {
  id: string;
  usuario_id?: string | null;
  acao: string;
  detalhes?: string | null;
  created_at: string;
}

export interface AdminRow {
  id: string;
  usuario_id?: string | null;
  nome: string;
  email: string;
  nivel: string;
  ativo: boolean;
}

/* ------------------------- Rádio Nordeste FM ------------------------- */

export interface RadioPrograma {
  id: string;
  nome: string;
  descricao?: string | null;
  ativo: boolean;
  created_at?: string;
}

export interface RadioColaborador {
  id: string;
  codigo: string;
  nome: string;
  cpf?: string | null;
  telefone?: string | null;
  whatsapp?: string | null;
  email?: string | null;
  programa_id?: string | null;
  valor_mensalidade: number;
  dia_vencimento: number;
  situacao: 'ativo' | 'inativo' | 'suspenso';
  cargo?: string | null;
  foto_url?: string | null;
  data_inicio?: string | null;
  observacoes?: string | null;
  created_at?: string;
  programa?: RadioPrograma | null;
  /** Papel financeiro no programa (Alex, 16/12/2026): só o responsável
   * tem valor/cobrança/notificação de pagamento; os demais do mesmo
   * programa são agregados, sem custo. Calculado na leitura. */
  papel_programa?: PapelProgramaColaborador;
  responsavel_programa_id?: string | null;
  responsavel_programa_nome?: string | null;
  /** Aviso transitório devolvido ao salvar (ex.: já havia responsável). */
  aviso_papel_programa?: string;
}

export type PapelProgramaColaborador = 'responsavel' | 'agregado' | 'sem_custo';

export interface RadioMensalidade {
  id: string;
  colaborador_id: string;
  competencia: string;
  vencimento: string;
  valor: number;
  situacao: 'pendente' | 'pago' | 'atrasado';
  created_at?: string;
  colaborador?: RadioColaborador | null;
}

export interface RadioPagamento {
  id: string;
  mensalidade_id?: string | null;
  colaborador_id: string;
  valor: number;
  forma: 'dinheiro' | 'pix' | 'transferencia';
  data_pagamento: string;
  registrado_por?: string | null;
  created_at?: string;
  mensalidade?: RadioMensalidade | null;
  colaborador?: RadioColaborador | null;
}

export interface RadioLancamento {
  id: string;
  tipo: 'entrada' | 'saida';
  descricao: string;
  categoria?: string | null;
  valor: number;
  data: string;
  referencia?: string | null;
  registrado_por?: string | null;
  created_at?: string;
}

/* --------------------------- Configurações --------------------------- */

export const CONFIG_PADRAO: Record<string, string> = {
  nome_associacao: 'AMARBN — Associação dos Moradores e Agricultores Rurais do Bairro do Nordeste I',
  cnpj: '08.582.678/0001-31',
  endereco: 'Rua Celina Pinto, 637 — Bairro Nordeste I, Guarabira/PB — CEP 58203-490',
  telefone: '',
  whatsapp_financeiro: '',
  whatsapp_grupo_associacao: 'https://chat.whatsapp.com/ERYwL6deRSNCp7Ncl3RUUb?s=cl&p=i&iam=2',
  email: '',
  fundacao: '10/11/1987',
  pix_chave: '',
  pix_banco: '',
  pix_beneficiario: 'AMARBN — Associação dos Moradores e Agricultores Rurais do Bairro do Nordeste I',
  pix_cidade: 'Guarabira',
  radio_pix_chave: '',
  radio_pix_banco: '',
  radio_pix_beneficiario: 'Rádio Nordeste FM 104,9',
  radio_pix_cidade: 'Guarabira',
  radio_razao_social: 'Rádio Nordeste FM 104,9',
  radio_cnpj: '',
  radio_endereco: 'Rua Severino de Paiva Resende, 234, 1º andar, Bairro Nordeste I, Guarabira/PB',
  radio_telefone: '(83) 93300-5455',
  radio_email: 'nordestefmgba1@gmail.com',
  valor_mensalidade: '5.00',
  dia_vencimento: '10',
  responsavel: '',
};

export async function getConfig(chave: string): Promise<string> {
  const sb = requireSupabase();
  const { data } = await sb
    .from('configuracoes')
    .select('valor')
    .eq('chave', chave)
    .maybeSingle();
  if (data) return (data as { valor: string }).valor;
  return CONFIG_PADRAO[chave] ?? '';
}

export async function getTodasConfigs(): Promise<Record<string, string>> {
  const sb = requireSupabase();
  const { data } = await sb.from('configuracoes').select('chave, valor');
  const mapa: Record<string, string> = { ...CONFIG_PADRAO };
  (data as { chave: string; valor: string }[] | null)?.forEach((row) => {
    mapa[row.chave] = row.valor;
  });
  return mapa;
}

/* Nome artístico do colaborador (Alex, 16/12/2026): é o nome que assina
 * as matérias no Portal de Notícias — nunca o nome civil. Guardado em
 * configuracoes (sem migração SQL), por código (R004) e id. */
export const CHAVE_NOMES_ARTISTICOS = 'nomes_artisticos_colaboradores';
export async function getNomesArtisticos(): Promise<Record<string, string>> {
  try {
    const mapa = JSON.parse((await getConfig(CHAVE_NOMES_ARTISTICOS)) || '{}') as Record<string, string>;
    return { R004: 'Claudiana Antunes', ...mapa };
  } catch { return { R004: 'Claudiana Antunes' }; }
}
export async function saveNomeArtistico(codigo: string, id: string, nomeArtistico: string): Promise<void> {
  const mapa = await getNomesArtisticos();
  const nome = nomeArtistico.trim();
  if (nome) { if (codigo) mapa[codigo] = nome; if (id) mapa[id] = nome; }
  else { delete mapa[codigo]; delete mapa[id]; }
  await saveConfig(CHAVE_NOMES_ARTISTICOS, JSON.stringify(mapa));
}

export async function saveConfig(chave: string, valor: string): Promise<void> {
  const sb = requireSupabase();
  const { error } = await sb
    .from('configuracoes')
    .upsert({ chave, valor }, { onConflict: 'chave' });
  if (error) throw error;
}



/* ------- Responsável x agregado do programa (Alex, 16/12/2026) -------
 * Um programa tem UM responsável pelo pagamento (valor mensal > 0).
 * Todos os outros colaboradores do mesmo programa são AGREGADOS:
 * sem custo, sem mensalidade/carnê e sem notificação de pagamento
 * (nem interna, nem fila WhatsApp). Se outro marcar "sou responsável"
 * num programa que já tem responsável, ele entra como agregado e é
 * avisado — só a diretoria pode transferir a responsabilidade.
 * O papel fica em JSON em configuracoes (sem migração SQL); o valor
 * > 0 continua sendo a fonte da verdade de quem é o responsável. */
export interface RegistroPapelPrograma {
  programa_id: string;
  papel: PapelProgramaColaborador;
  responsavel_id?: string | null;
  atualizado_em: string;
}
const CHAVE_PAPEIS_PROGRAMA = 'colaboradores_papel_programa_radio';

export async function listPapeisProgramaRadio(): Promise<Record<string, RegistroPapelPrograma>> {
  try {
    const mapa = JSON.parse((await getConfig(CHAVE_PAPEIS_PROGRAMA)) || '{}') as Record<string, RegistroPapelPrograma>;
    return mapa && typeof mapa === 'object' ? mapa : {};
  } catch { return {}; }
}

async function registrarPapelProgramaRadio(
  colaboradorId: string,
  programaId: string | null | undefined,
  papel: PapelProgramaColaborador,
  responsavelId?: string | null,
): Promise<void> {
  try {
    const mapa = await listPapeisProgramaRadio();
    if (!programaId) delete mapa[colaboradorId];
    else mapa[colaboradorId] = {
      programa_id: programaId, papel,
      responsavel_id: papel === 'responsavel' ? colaboradorId : (responsavelId ?? null),
      atualizado_em: new Date().toISOString(),
    };
    await saveConfig(CHAVE_PAPEIS_PROGRAMA, JSON.stringify(mapa));
  } catch { /* papel é reforço; valor/programa já gravados valem */ }
}

export function ehOperadorRadio(cargo?: string | null): boolean {
  return /operador/i.test(cargo ?? '');
}

/** Papel efetivo a partir do cadastro (e do responsável conhecido). */
export function papelEfetivoColaborador(
  c: Pick<RadioColaborador, 'id' | 'cargo' | 'programa_id' | 'valor_mensalidade'>,
  responsavel?: RadioColaborador | null,
): PapelProgramaColaborador {
  if (ehOperadorRadio(c.cargo)) return 'sem_custo';
  if ((c.valor_mensalidade ?? 0) > 0 && (!responsavel || responsavel.id === c.id)) return 'responsavel';
  if (c.programa_id) return 'agregado';
  return 'sem_custo';
}

export const ROTULOS_PAPEL_PROGRAMA: Record<PapelProgramaColaborador, string> = {
  responsavel: '⭐ Responsável pelo programa',
  agregado: '👥 Agregado (sem custo)',
  sem_custo: 'Sem custo',
};

/** Responsável financeiro do programa: entre quem tem valor > 0, vale
 * o papel gravado; sem papel gravado, o cadastro mais antigo. Assim,
 * duplicidade antiga de valor não gera duas cobranças. */
export async function responsavelDoPrograma(
  programaId: string,
  excetoId?: string,
): Promise<RadioColaborador | null> {
  if (!programaId) return null;
  const sb = requireSupabase();
  const { data } = await sb
    .from('radio_colaboradores')
    .select('*')
    .eq('programa_id', programaId)
    .gt('valor_mensalidade', 0)
    .order('created_at', { ascending: true })
    .order('codigo', { ascending: true });
  const lista = ((data ?? []) as RadioColaborador[])
    .filter((c) => !ehOperadorRadio(c.cargo));
  if (lista.length === 0) return null;
  const papeis = await listPapeisProgramaRadio();
  const marcado = lista.find((c) => papeis[c.id]?.papel === 'responsavel'
    && papeis[c.id]?.programa_id === programaId);
  const responsavel = marcado ?? lista[0];
  return responsavel.id === excetoId ? null : responsavel;
}

/** Este colaborador é quem paga pelo programa? Agregado/operador: não. */
export async function colaboradorEhResponsavelFinanceiro(
  c: Pick<RadioColaborador, 'id' | 'cargo' | 'programa_id' | 'valor_mensalidade'>,
): Promise<boolean> {
  if (ehOperadorRadio(c.cargo) || (c.valor_mensalidade ?? 0) <= 0) return false;
  if (!c.programa_id) return true;
  const responsavel = await responsavelDoPrograma(c.programa_id);
  return !responsavel || responsavel.id === c.id;
}

/** Completa papel_programa/responsável numa lista de colaboradores. */
export async function enriquecerPapelColaboradores(
  lista: RadioColaborador[],
): Promise<RadioColaborador[]> {
  if (lista.length === 0) return lista;
  const sb = requireSupabase();
  const { data } = await sb.from('radio_colaboradores').select('*');
  const todos = ((data ?? []) as RadioColaborador[]);
  const papeis = await listPapeisProgramaRadio();
  const responsavelPorPrograma = new Map<string, RadioColaborador>();
  for (const c of todos) {
    if (!c.programa_id || ehOperadorRadio(c.cargo) || (c.valor_mensalidade ?? 0) <= 0) continue;
    const atual = responsavelPorPrograma.get(c.programa_id);
    const marcado = papeis[c.id]?.papel === 'responsavel' && papeis[c.id]?.programa_id === c.programa_id;
    if (!atual || marcado) responsavelPorPrograma.set(c.programa_id, c);
  }
  return lista.map((c) => {
    const responsavel = c.programa_id ? responsavelPorPrograma.get(c.programa_id) ?? null : null;
    return {
      ...c,
      papel_programa: papelEfetivoColaborador(c, responsavel),
      responsavel_programa_id: responsavel?.id ?? null,
      responsavel_programa_nome: responsavel?.nome ?? null,
    };
  });
}

const TIPOS_FINANCEIROS_PESSOA: TipoNotificacaoPessoa[] = [
  'pagamento_comunicado', 'baixa_pagamento', 'pagamento_recusado',
  'vencimento', 'vencido', 'estorno', 'recibo',
];

/** Agregado não tem cobrança: apaga mensalidades em aberto dele,
 * confirmações aguardando e notificações/fila WhatsApp financeiras.
 * Histórico já pago/recibos antigos ficam guardados no banco. */
async function cancelarCobrancasAgregadoRadio(colaboradorId: string): Promise<void> {
  const sb = requireSupabase();
  await sb.from('radio_mensalidades')
    .delete().eq('colaborador_id', colaboradorId).neq('situacao', 'pago');
  try {
    const confs = await lerJsonLista<ConfirmacaoPagamento>(CHAVES_CONFIRMACOES.radio);
    const restantes = confs.filter((c) => !(c.pessoa_id === colaboradorId && c.status === 'aguardando'));
    if (restantes.length !== confs.length) {
      await saveConfig(CHAVES_CONFIRMACOES.radio, JSON.stringify(restantes));
    }
  } catch { /* confirmações são JSON; mensalidade já cancelada vale */ }
  try {
    const notifs = await lerJsonLista<NotificacaoPessoa>(CHAVES_NOTIF_PESSOA.radio);
    const restantes = notifs.filter((n) => !(n.pessoa_id === colaboradorId
      && TIPOS_FINANCEIROS_PESSOA.includes(n.tipo)));
    if (restantes.length !== notifs.length) {
      await saveConfig(CHAVES_NOTIF_PESSOA.radio, JSON.stringify(restantes));
    }
    const fila = await lerJsonLista<ItemFilaWhatsApp>(CHAVES_FILA_WHATS.radio);
    const filaRestante = fila.filter((i) => !(i.pessoa_id === colaboradorId && !i.enviado_em
      && TIPOS_FINANCEIROS_PESSOA.includes(i.tipo)));
    if (filaRestante.length !== fila.length) {
      await saveConfig(CHAVES_FILA_WHATS.radio, JSON.stringify(filaRestante));
    }
  } catch { /* limpeza de avisos nunca bloqueia o cadastro */ }
}

/* ------- Central de notificações da diretoria (Alex, 16/12/2026) -------
 * Tudo que ocorre num só lugar no painel: novo cadastro, pagamento
 * informado, baixa manual/confirmada, solicitação de documento,
 * alteração de cadastro, enquete, notícia enviada, comprovante etc.
 * JSON em configuracoes, chaves SEPARADAS AMARBN x Rádio (a diretoria
 * de um lado não vê os eventos do outro), sem migração SQL.
 * registrarNotificacao nunca quebra o fluxo principal: se falhar,
 * o cadastro/pagamento continua valendo. */
export type OrigemNotificacao = 'amarbn' | 'radio';
export type TipoNotificacao =
  | 'novo_cadastro' | 'alteracao_cadastro' | 'pagamento_informado'
  | 'baixa_pagamento' | 'pagamento_recusado' | 'solicitacao_documento'
  | 'documento_decidido' | 'enquete' | 'noticia' | 'comprovante'
  | 'lancamento_financeiro' | 'outro';

export const ROTULOS_NOTIFICACAO: Record<TipoNotificacao, string> = {
  novo_cadastro: '🆕 Novo cadastro',
  alteracao_cadastro: '✏️ Alteração de cadastro',
  pagamento_informado: '💬 Contribuição comunicada',
  baixa_pagamento: '✅ Baixa de contribuição',
  pagamento_recusado: '⚠️ Contribuição não confirmada',
  solicitacao_documento: '📄 Solicitação de documento',
  documento_decidido: '📄 Documento decidido',
  enquete: '🗳️ Enquete',
  noticia: '📰 Notícia',
  comprovante: '🧾 Comprovante',
  lancamento_financeiro: '💰 Lançamento financeiro',
  outro: '🔔 Aviso',
};

export interface NotificacaoDiretoria {
  id: string;
  origem: OrigemNotificacao;
  tipo: TipoNotificacao;
  titulo: string;
  detalhe: string;
  pessoa_id?: string;
  identificacao?: string;
  /** Aba do painel para onde o botão "Abrir" leva (ex.: pagamentos). */
  aba?: string;
  criado_em: string;
  lida_em?: string;
  lida_por?: string;
  chave_unica?: string;
}

const CHAVES_NOTIFICACOES: Record<OrigemNotificacao, string> = {
  amarbn: 'notificacoes_diretoria_amarbn',
  radio: 'notificacoes_diretoria_radio',
};

export async function listNotificacoes(origem: OrigemNotificacao): Promise<NotificacaoDiretoria[]> {
  const bruto = await getConfig(CHAVES_NOTIFICACOES[origem]);
  try {
    const lista = JSON.parse(bruto || '[]') as NotificacaoDiretoria[];
    return Array.isArray(lista) ? lista : [];
  } catch { return []; }
}

async function salvarNotificacoes(origem: OrigemNotificacao, lista: NotificacaoDiretoria[]): Promise<void> {
  await saveConfig(CHAVES_NOTIFICACOES[origem], JSON.stringify(lista.slice(0, 300)));
}

export async function registrarNotificacao(
  origem: OrigemNotificacao,
  dados: Omit<NotificacaoDiretoria, 'id' | 'origem' | 'criado_em' | 'lida_em' | 'lida_por'>,
): Promise<void> {
  try {
    const lista = await listNotificacoes(origem);
    if (dados.chave_unica && lista.some((n) => n.chave_unica === dados.chave_unica)) return;
    const nova: NotificacaoDiretoria = {
      ...dados,
      id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      origem,
      criado_em: new Date().toISOString(),
    };
    await salvarNotificacoes(origem, [nova, ...lista]);
  } catch { /* notificação nunca bloqueia o fluxo principal */ }
}

/** Lançamento feito pelo próprio Alex não precisa notificar a central
 * (Alex, 16/12/2026: notificar todo lançamento que NÃO seja dele). */
export function ehAlex(nome?: string | null): boolean {
  const n = (nome ?? '').trim().toLowerCase();
  return n === 'alex' || n.startsWith('alex paiva') || n.startsWith('alex da silva paiva');
}

export async function marcarNotificacaoLida(origem: OrigemNotificacao, id: string, lidaPor: string): Promise<void> {
  const lista = await listNotificacoes(origem);
  await salvarNotificacoes(origem, lista.map((n) => (n.id === id && !n.lida_em
    ? { ...n, lida_em: new Date().toISOString(), lida_por: lidaPor } : n)));
}

export async function marcarTodasNotificacoesLidas(origem: OrigemNotificacao, lidaPor: string): Promise<void> {
  const lista = await listNotificacoes(origem);
  const agora = new Date().toISOString();
  await salvarNotificacoes(origem, lista.map((n) => (n.lida_em ? n : { ...n, lida_em: agora, lida_por: lidaPor })));
}

export async function editarNotificacao(
  origem: OrigemNotificacao,
  id: string,
  dados: Partial<Pick<NotificacaoDiretoria, 'titulo' | 'detalhe'>>,
): Promise<void> {
  const lista = await listNotificacoes(origem);
  await salvarNotificacoes(origem, lista.map((n) => (n.id === id ? { ...n, ...dados } : n)));
}

export async function excluirNotificacao(origem: OrigemNotificacao, id: string): Promise<void> {
  const lista = await listNotificacoes(origem);
  await salvarNotificacoes(origem, lista.filter((n) => n.id !== id));
}

/* ------- Notificações da pessoa + fila WhatsApp (Alex, 16/12/2026) -------
 * Aba Notificações do associado/colaborador: toda movimentação
 * financeira dele (comunicou pagamento, pendente de baixa, baixa feita,
 * recibo liberado, recusado, vencimento/vencido, estorno) fica aqui.
 * Notícias da diretoria (comunicados) e pendências são derivadas na
 * tela a partir dos dados reais, sem duplicar no JSON.
 * WhatsApp: NÃO há API oficial conectada, então nada é enviado
 * automaticamente. Cada aviso vira item na FILA da diretoria com link
 * wa.me pronto (número cadastrado + mensagem), para enviar com 1 toque
 * e marcar como enviado. JSON em configuracoes, chaves separadas. */
export type TipoNotificacaoPessoa =
  | 'pagamento_comunicado' | 'baixa_pagamento' | 'pagamento_recusado'
  | 'vencimento' | 'vencido' | 'estorno' | 'recibo' | 'outro';

export const ROTULOS_NOTIFICACAO_PESSOA: Record<TipoNotificacaoPessoa, string> = {
  pagamento_comunicado: '💬 Contribuição comunicada',
  baixa_pagamento: '✅ Baixa realizada',
  pagamento_recusado: '⚠️ Contribuição não confirmada',
  vencimento: '📅 Vence hoje',
  vencido: '⚠️ Vencido',
  estorno: '↩️ Baixa desfeita',
  recibo: '🧾 Recibo',
  outro: '🔔 Aviso',
};

export interface NotificacaoPessoa {
  id: string;
  origem: OrigemNotificacao;
  pessoa_id: string;
  tipo: TipoNotificacaoPessoa;
  titulo: string;
  detalhe: string;
  criado_em: string;
  lida_em?: string;
  chave_unica?: string;
}

export interface ItemFilaWhatsApp {
  id: string;
  origem: OrigemNotificacao;
  pessoa_id: string;
  nome: string;
  telefone: string; // já normalizado p/ wa.me (55+DDD+número)
  tipo: TipoNotificacaoPessoa;
  mensagem: string;
  criado_em: string;
  enviado_em?: string;
  enviado_por?: string;
  chave_unica?: string;
}

const CHAVES_NOTIF_PESSOA: Record<OrigemNotificacao, string> = {
  amarbn: 'notificacoes_pessoas_amarbn',
  radio: 'notificacoes_pessoas_radio',
};
const CHAVES_FILA_WHATS: Record<OrigemNotificacao, string> = {
  amarbn: 'fila_whatsapp_amarbn',
  radio: 'fila_whatsapp_radio',
};

function numeroWhatsDb(valor?: string | null): string {
  const d = somenteDigitos(valor);
  if (!d) return '';
  if (d.startsWith('55') && d.length >= 12) return d;
  if (d.length === 10 || d.length === 11) return `55${d}`;
  return d.length >= 12 ? d : '';
}

async function lerJsonLista<T>(chave: string): Promise<T[]> {
  try {
    const lista = JSON.parse((await getConfig(chave)) || '[]') as T[];
    return Array.isArray(lista) ? lista : [];
  } catch { return []; }
}

export async function listNotificacoesPessoa(origem: OrigemNotificacao, pessoaId: string): Promise<NotificacaoPessoa[]> {
  const lista = await lerJsonLista<NotificacaoPessoa>(CHAVES_NOTIF_PESSOA[origem]);
  return lista.filter((n) => n.pessoa_id === pessoaId);
}

/** Nunca quebra o fluxo principal (pagamento/baixa valem mesmo se falhar). */
export async function registrarNotificacaoPessoa(
  origem: OrigemNotificacao,
  dados: Omit<NotificacaoPessoa, 'id' | 'origem' | 'criado_em' | 'lida_em'>,
): Promise<void> {
  try {
    const lista = await lerJsonLista<NotificacaoPessoa>(CHAVES_NOTIF_PESSOA[origem]);
    if (dados.chave_unica && lista.some((n) => n.chave_unica === dados.chave_unica)) return;
    const nova: NotificacaoPessoa = {
      ...dados, origem,
      id: `np-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      criado_em: new Date().toISOString(),
    };
    await saveConfig(CHAVES_NOTIF_PESSOA[origem], JSON.stringify([nova, ...lista].slice(0, 600)));
  } catch { /* notificação nunca bloqueia */ }
}

export async function marcarNotificacaoPessoaLida(origem: OrigemNotificacao, id: string): Promise<void> {
  const lista = await lerJsonLista<NotificacaoPessoa>(CHAVES_NOTIF_PESSOA[origem]);
  await saveConfig(CHAVES_NOTIF_PESSOA[origem], JSON.stringify(
    lista.map((n) => (n.id === id && !n.lida_em ? { ...n, lida_em: new Date().toISOString() } : n)),
  ));
}

export async function marcarTodasNotificacoesPessoaLidas(origem: OrigemNotificacao, pessoaId: string): Promise<void> {
  const lista = await lerJsonLista<NotificacaoPessoa>(CHAVES_NOTIF_PESSOA[origem]);
  const agora = new Date().toISOString();
  await saveConfig(CHAVES_NOTIF_PESSOA[origem], JSON.stringify(
    lista.map((n) => (n.pessoa_id === pessoaId && !n.lida_em ? { ...n, lida_em: agora } : n)),
  ));
}

export async function listFilaWhatsApp(origem: OrigemNotificacao): Promise<ItemFilaWhatsApp[]> {
  return lerJsonLista<ItemFilaWhatsApp>(CHAVES_FILA_WHATS[origem]);
}

/** Enfileira aviso p/ o WhatsApp cadastrado. Sem telefone válido ou já
 * enfileirado (chave_unica), não cria nada. NÃO envia sozinho: a
 * diretoria toca no link wa.me da fila e marca como enviado. */
export async function enfileirarWhatsApp(
  origem: OrigemNotificacao,
  dados: { pessoa_id: string; nome: string; telefone?: string | null; tipo: TipoNotificacaoPessoa; mensagem: string; chave_unica?: string },
): Promise<boolean> {
  try {
    const telefone = numeroWhatsDb(dados.telefone);
    if (!telefone) return false;
    const lista = await listFilaWhatsApp(origem);
    if (dados.chave_unica && lista.some((i) => i.chave_unica === dados.chave_unica)) return false;
    const novo: ItemFilaWhatsApp = {
      id: `wa-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      origem, pessoa_id: dados.pessoa_id, nome: dados.nome, telefone,
      tipo: dados.tipo, mensagem: dados.mensagem,
      criado_em: new Date().toISOString(), chave_unica: dados.chave_unica,
    };
    await saveConfig(CHAVES_FILA_WHATS[origem], JSON.stringify([novo, ...lista].slice(0, 400)));
    return true;
  } catch { return false; }
}

export function linkWhatsAppFila(item: ItemFilaWhatsApp): string {
  return `https://wa.me/${item.telefone}?text=${encodeURIComponent(item.mensagem)}`;
}

export async function marcarWhatsAppEnviado(origem: OrigemNotificacao, id: string, enviadoPor: string): Promise<void> {
  const lista = await listFilaWhatsApp(origem);
  await saveConfig(CHAVES_FILA_WHATS[origem], JSON.stringify(
    lista.map((i) => (i.id === id ? { ...i, enviado_em: new Date().toISOString(), enviado_por: enviadoPor } : i)),
  ));
}

export async function editarItemFilaWhatsApp(origem: OrigemNotificacao, id: string, mensagem: string): Promise<void> {
  const lista = await listFilaWhatsApp(origem);
  await saveConfig(CHAVES_FILA_WHATS[origem], JSON.stringify(
    lista.map((i) => (i.id === id ? { ...i, mensagem } : i)),
  ));
}

export async function excluirItemFilaWhatsApp(origem: OrigemNotificacao, id: string): Promise<void> {
  const lista = await listFilaWhatsApp(origem);
  await saveConfig(CHAVES_FILA_WHATS[origem], JSON.stringify(lista.filter((i) => i.id !== id)));
}

/** Avisa pessoa (aba Notificações) + fila WhatsApp num passo só. */
async function avisarPessoa(
  origem: OrigemNotificacao,
  dados: {
    pessoa_id: string; nome: string; telefone?: string | null;
    tipo: TipoNotificacaoPessoa; titulo: string; detalhe: string;
    mensagemWhats: string; chave_unica: string;
  },
): Promise<void> {
  await registrarNotificacaoPessoa(origem, {
    pessoa_id: dados.pessoa_id, tipo: dados.tipo,
    titulo: dados.titulo, detalhe: dados.detalhe, chave_unica: dados.chave_unica,
  });
  await enfileirarWhatsApp(origem, {
    pessoa_id: dados.pessoa_id, nome: dados.nome, telefone: dados.telefone,
    tipo: dados.tipo, mensagem: dados.mensagemWhats, chave_unica: dados.chave_unica,
  });
}

/** Gera avisos de vencimento (chegou o dia) e vencido das mensalidades
 * em aberto, p/ associado e colaborador, sem duplicar: 1 aviso no dia
 * do vencimento e 1 de vencido por mês. Roda ao abrir a área da pessoa
 * (só as dela) ou a central da diretoria (todos). Sem API WhatsApp,
 * o aviso entra na fila p/ envio manual pela diretoria. */
export async function gerarAvisosVencimento(origem: OrigemNotificacao, pessoaId?: string): Promise<number> {
  try {
    const sb = requireSupabase();
    const hoje = new Date().toISOString().slice(0, 10);
    const mesAtual = hoje.slice(0, 7);
    let gerados = 0;
    if (origem === 'amarbn') {
      let q = sb.from('mensalidades')
        .select('*, associado:associados(id, nome, matricula, telefone, whatsapp)')
        .neq('situacao', 'pago').lte('vencimento', hoje);
      if (pessoaId) q = q.eq('associado_id', pessoaId);
      const { data } = await q;
      for (const m of (data ?? []) as Mensalidade[]) {
        const vencido = m.vencimento < hoje;
        const chave = vencido ? `vencido-${m.id}-${mesAtual}` : `vencimento-${m.id}`;
        const antes = (await lerJsonLista<NotificacaoPessoa>(CHAVES_NOTIF_PESSOA.amarbn))
          .some((n) => n.chave_unica === chave);
        if (antes) continue;
        gerados += 1;
        await avisarPessoa('amarbn', {
          pessoa_id: m.associado_id, nome: m.associado?.nome ?? 'Associado',
          telefone: m.associado?.whatsapp || m.associado?.telefone,
          tipo: vencido ? 'vencido' : 'vencimento',
          titulo: vencido
            ? `⚠️ Contribuição vencida — ${competenciaLabel(m.competencia)}`
            : `📅 Contribuição vence hoje — ${competenciaLabel(m.competencia)}`,
          detalhe: `${brl(m.valor)} • vencimento ${m.vencimento.split('-').reverse().join('/')} • faça a contribuição no Pix e toque em "Notificar contribuição" nas suas contribuições.`,
          mensagemWhats: `Olá, ${(m.associado?.nome ?? '').split(' ')[0]}! ${vencido ? 'Sua contribuição da AMARBN está vencida' : 'Sua contribuição da AMARBN vence hoje'}: ${competenciaLabel(m.competencia)}, ${brl(m.valor)}, vencimento ${m.vencimento.split('-').reverse().join('/')}. Você pode fazer a contribuição pelo app e tocar em "Notificar contribuição". Obrigado! 💚`,
          chave_unica: chave,
        });
      }
    } else {
      let q = sb.from('radio_mensalidades')
        .select('*, colaborador:radio_colaboradores(id, nome, codigo, telefone, whatsapp, cargo, programa_id, valor_mensalidade)')
        .neq('situacao', 'pago').lte('vencimento', hoje).gt('valor', 0);
      if (pessoaId) q = q.eq('colaborador_id', pessoaId);
      const { data } = await q;
      for (const m of (data ?? []) as RadioMensalidade[]) {
        // Agregado/operador nunca recebe aviso de pagamento: só o
        // responsável pelo programa é cobrado/notificado.
        if (!m.colaborador || !(await colaboradorEhResponsavelFinanceiro(m.colaborador))) continue;
        const vencido = m.vencimento < hoje;
        const chave = vencido ? `vencido-radio-${m.id}-${mesAtual}` : `vencimento-radio-${m.id}`;
        const antes = (await lerJsonLista<NotificacaoPessoa>(CHAVES_NOTIF_PESSOA.radio))
          .some((n) => n.chave_unica === chave);
        if (antes) continue;
        gerados += 1;
        await avisarPessoa('radio', {
          pessoa_id: m.colaborador_id, nome: m.colaborador?.nome ?? 'Colaborador',
          telefone: m.colaborador?.whatsapp || m.colaborador?.telefone,
          tipo: vencido ? 'vencido' : 'vencimento',
          titulo: vencido
            ? `⚠️ Contribuição vencida — ${competenciaLabel(m.competencia)}`
            : `📅 Contribuição vence hoje — ${competenciaLabel(m.competencia)}`,
          detalhe: `${brl(m.valor)} • vencimento ${m.vencimento.split('-').reverse().join('/')} • faça a contribuição no Pix e toque em "Notificar contribuição" na sua área.`,
          mensagemWhats: `Olá, ${(m.colaborador?.nome ?? '').split(' ')[0]}! ${vencido ? 'Sua contribuição da Rádio Nordeste FM está vencida' : 'Sua contribuição da Rádio Nordeste FM vence hoje'}: ${competenciaLabel(m.competencia)}, ${brl(m.valor)}, vencimento ${m.vencimento.split('-').reverse().join('/')}. Você pode fazer a contribuição pelo app e tocar em "Notificar contribuição". Obrigado! 📻`,
          chave_unica: chave,
        });
      }
    }
    return gerados;
  } catch { return 0; }
}

/** Comprovante anexado pelo pagador ao comunicar o pagamento
 * (imagem ou PDF, bucket "fotos", pasta comprovantes-pagamento/). */
export async function uploadComprovantePagamento(origem: OrigemNotificacao, arquivo: File): Promise<string> {
  const sb = requireSupabase();
  if (arquivo.size > 15 * 1024 * 1024) throw new Error('Comprovante muito grande (máximo 15 MB).');
  const nome = arquivo.name.replace(/[^\w.\-]+/g, '_');
  const caminho = `comprovantes-pagamento/${origem}/${Date.now()}-${nome}`;
  const { error } = await sb.storage.from('fotos').upload(caminho, arquivo, { upsert: false });
  if (error) throw new Error('Não foi possível anexar o comprovante. Tente novamente.');
  const { data } = sb.storage.from('fotos').getPublicUrl(caminho);
  return data.publicUrl;
}

/* ------- Caixa da AMARBN (entradas e saídas da associação) ------- */
/* A AMARBN não tinha caixa de entradas/saídas (só os pagamentos dos
 * associados). Para a prestação de contas semestral global pedida por
 * Alex em 14/12/2026, os lançamentos do caixa da associação ficam em
 * JSON na tabela configuracoes (sem migração SQL), como os demais.
 * As contribuições dos associados NÃO são lançadas aqui: entram
 * automaticamente pelos pagamentos registrados, para não duplicar. */

export interface LancamentoAmarbn {
  id: string;
  tipo: 'entrada' | 'saida';
  descricao: string;
  categoria?: string;
  valor: number;
  data: string; // AAAA-MM-DD
  referencia?: string;
  registrado_por?: string;
  associado_id?: string;
  pessoa_nome?: string;
  criado_em: string;
}

const CHAVE_CAIXA_AMARBN = 'lancamentos_caixa_amarbn';

export async function listLancamentosAmarbn(): Promise<LancamentoAmarbn[]> {
  const bruto = await getConfig(CHAVE_CAIXA_AMARBN);
  try {
    const lista = JSON.parse(bruto || '[]') as LancamentoAmarbn[];
    return Array.isArray(lista) ? lista : [];
  } catch {
    return [];
  }
}

async function salvarLancamentosAmarbn(lista: LancamentoAmarbn[]): Promise<void> {
  await saveConfig(CHAVE_CAIXA_AMARBN, JSON.stringify(lista));
}

export async function saveLancamentoAmarbn(dados: {
  id?: string;
  tipo: 'entrada' | 'saida';
  descricao: string;
  categoria?: string;
  valor: number;
  data: string;
  referencia?: string;
  registrado_por?: string;
  associado_id?: string;
  pessoa_nome?: string;
}): Promise<LancamentoAmarbn> {
  const lista = await listLancamentosAmarbn();
  const descricaoNorm = normalizarTexto(dados.descricao);
  const categoriaNorm = normalizarTexto(dados.categoria);
  const duplicado = lista.some((l) => l.id !== dados.id
    && l.tipo === dados.tipo
    && normalizarTexto(l.descricao) === descricaoNorm
    && normalizarTexto(l.categoria) === categoriaNorm
    && Number(l.valor).toFixed(2) === Number(dados.valor).toFixed(2)
    && normalizarTexto(l.referencia) === normalizarTexto(dados.referencia)
    && l.data.slice(0, 10) === dados.data.slice(0, 10));
  if (duplicado) throw new Error('Já existe um lançamento igual a este no caixa da AMARBN.');
  if (dados.id) {
    const atualizado: LancamentoAmarbn = {
      ...(lista.find((l) => l.id === dados.id) as LancamentoAmarbn),
      ...dados, id: dados.id,
    };
    await salvarLancamentosAmarbn(lista.map((l) => (l.id === dados.id ? atualizado : l)));
    if (!ehAlex(dados.registrado_por)) await registrarNotificacao('amarbn', {
      tipo: 'lancamento_financeiro', aba: 'prestacao',
      titulo: `Lançamento financeiro alterado — ${dados.descricao}`,
      detalhe: `${dados.tipo === 'entrada' ? 'Receita' : 'Despesa'} • ${brl(dados.valor)} • ${dados.data.slice(0, 10).split('-').reverse().join('/')}${dados.registrado_por ? ` • por ${dados.registrado_por}` : ''}`,
    });
    return atualizado;
  }
  const novo: LancamentoAmarbn = {
    ...dados,
    id: `cx-${Date.now()}`,
    criado_em: new Date().toISOString(),
  };
  await salvarLancamentosAmarbn([novo, ...lista]);
  if (!ehAlex(dados.registrado_por)) await registrarNotificacao('amarbn', {
    tipo: 'lancamento_financeiro', aba: 'prestacao',
    titulo: `Novo lançamento financeiro — ${dados.descricao}`,
    detalhe: `${dados.tipo === 'entrada' ? 'Receita' : 'Despesa'} • ${brl(dados.valor)} • ${dados.data.slice(0, 10).split('-').reverse().join('/')}${dados.registrado_por ? ` • por ${dados.registrado_por}` : ''}`,
    chave_unica: `lanc-amarbn-${novo.id}`,
  });
  return novo;
}

export async function deleteLancamentoAmarbn(id: string): Promise<void> {
  const lista = await listLancamentosAmarbn();
  await salvarLancamentosAmarbn(lista.filter((l) => l.id !== id));
}

/* ------------- Declarações solicitadas pelo colaborador ------------- */

export interface SolicitacaoDeclaracao {
  id: string;
  colaborador_id: string;
  nome: string;
  codigo: string;
  programa: string;
  descricao: string;
  rg?: string;
  endereco?: string;
  telefone?: string;
  carga_horaria?: string;
  data_inicio?: string;
  status: 'aguardando' | 'aprovada' | 'recusada';
  solicitado_em: string;
  decidido_em?: string;
}

const CHAVE_DECLARACOES = 'declaracoes_radio_solicitadas';

export async function listSolicitacoesDeclaracao(): Promise<SolicitacaoDeclaracao[]> {
  const bruto = await getConfig(CHAVE_DECLARACOES);
  try {
    const lista = JSON.parse(bruto || '[]') as SolicitacaoDeclaracao[];
    return Array.isArray(lista) ? lista : [];
  } catch {
    return [];
  }
}

async function salvarSolicitacoes(lista: SolicitacaoDeclaracao[]): Promise<void> {
  await saveConfig(CHAVE_DECLARACOES, JSON.stringify(lista));
}

export async function solicitarDeclaracao(dados: {
  colaborador_id: string;
  nome: string;
  codigo: string;
  programa: string;
  descricao: string;
  rg?: string;
  endereco?: string;
  telefone?: string;
  carga_horaria?: string;
  data_inicio?: string;
}): Promise<SolicitacaoDeclaracao> {
  const lista = await listSolicitacoesDeclaracao();
  const nova: SolicitacaoDeclaracao = {
    ...dados,
    id: `dec-${Date.now()}`,
    status: 'aguardando',
    solicitado_em: new Date().toISOString(),
  };
  await salvarSolicitacoes([nova, ...lista]);
  await registrarNotificacao('radio', {
    tipo: 'solicitacao_documento', aba: 'declaracoes',
    titulo: `Declaração solicitada — ${dados.nome}`,
    detalhe: `${dados.codigo} • ${dados.programa}: ${dados.descricao}`,
    pessoa_id: dados.colaborador_id, identificacao: dados.codigo,
    chave_unica: `sol-declaracao-${nova.id}`,
  });
  return nova;
}

export async function decidirSolicitacaoDeclaracao(
  id: string,
  status: 'aprovada' | 'recusada',
): Promise<void> {
  const lista = await listSolicitacoesDeclaracao();
  const decidido_em = new Date().toISOString();
  await salvarSolicitacoes(
    lista.map((s) => (s.id === id ? { ...s, status, decidido_em } : s)),
  );
  // Aprovada entra no Arquivo de documentos da diretoria (Alex, 14/12/2026).
  const sol = lista.find((s) => s.id === id);
  if (sol) await registrarNotificacao('radio', {
    tipo: 'documento_decidido', aba: 'declaracoes',
    titulo: `Declaração ${status} — ${sol.nome}`,
    detalhe: `${sol.codigo} • ${sol.programa}`,
    pessoa_id: sol.colaborador_id, identificacao: sol.codigo,
  });
  if (status === 'aprovada' && sol) {
    await registrarDocumentoArquivado({
      chave_unica: `declaracao-colaborador-${sol.id}`,
      tipo: 'declaracao_colaborador', origem: 'radio',
      titulo: `Declaração — ${sol.nome}`,
      nome: sol.nome, identificacao: sol.codigo, pessoa_id: sol.colaborador_id,
      gerado_em: decidido_em, gerado_por: sol.nome, aprovado_por: 'Diretoria da Rádio',
      payload: {
        nome: sol.nome, codigo: sol.codigo, programa: sol.programa, descricao: sol.descricao,
        rg: sol.rg, endereco: sol.endereco, telefone: sol.telefone,
        dataInicio: sol.data_inicio ?? null, cargaHoraria: sol.carga_horaria,
        dataEmissao: decidido_em.slice(0, 10),
      },
    }).catch(() => undefined);
  }
}

/** Editar a declaração solicitada antes de aprovar (pedido de Alex). */
export async function editarSolicitacaoDeclaracao(
  id: string,
  dados: Partial<Pick<SolicitacaoDeclaracao, 'nome' | 'programa' | 'descricao' | 'rg' | 'endereco' | 'telefone' | 'carga_horaria' | 'data_inicio'>>,
): Promise<void> {
  const lista = await listSolicitacoesDeclaracao();
  await salvarSolicitacoes(lista.map((s) => (s.id === id ? { ...s, ...dados } : s)));
}

export async function excluirSolicitacaoDeclaracao(id: string): Promise<void> {
  const lista = await listSolicitacoesDeclaracao();
  await salvarSolicitacoes(lista.filter((s) => s.id !== id));
}

/* --------- Contratos de trabalho voluntário do colaborador --------- */

export interface SolicitacaoContrato {
  id: string;
  colaborador_id: string;
  nome: string;
  cpf?: string;
  codigo: string;
  cargo: string;
  programa: string;
  descricao: string;
  rg?: string;
  endereco?: string;
  telefone?: string;
  carga_horaria?: string;
  data_inicio?: string;
  /** Assinatura desenhada na tela (data URL PNG reduzida). */
  assinatura_url?: string;
  /** Selfie de identificação enviada pelo colaborador (data URL JPEG reduzida). */
  selfie_url?: string;
  status: 'aguardando' | 'validado' | 'recusado';
  solicitado_em: string;
  decidido_em?: string;
}

const CHAVE_CONTRATOS = 'contratos_radio_solicitados';

export async function listSolicitacoesContrato(): Promise<SolicitacaoContrato[]> {
  const bruto = await getConfig(CHAVE_CONTRATOS);
  try {
    const lista = JSON.parse(bruto || '[]') as SolicitacaoContrato[];
    return Array.isArray(lista) ? lista : [];
  } catch {
    return [];
  }
}

async function salvarContratos(lista: SolicitacaoContrato[]): Promise<void> {
  await saveConfig(CHAVE_CONTRATOS, JSON.stringify(lista));
}

export async function solicitarContrato(dados: Omit<SolicitacaoContrato, 'id' | 'status' | 'solicitado_em' | 'decidido_em'>): Promise<SolicitacaoContrato> {
  const lista = await listSolicitacoesContrato();
  const nova: SolicitacaoContrato = {
    ...dados,
    id: `con-${Date.now()}`,
    status: 'aguardando',
    solicitado_em: new Date().toISOString(),
  };
  await salvarContratos([nova, ...lista]);
  await registrarNotificacao('radio', {
    tipo: 'solicitacao_documento', aba: 'declaracoes',
    titulo: `Contrato voluntário solicitado — ${dados.nome}`,
    detalhe: `${dados.codigo} • ${dados.cargo} • ${dados.programa}`,
    pessoa_id: dados.colaborador_id, identificacao: dados.codigo,
    chave_unica: `sol-contrato-${nova.id}`,
  });
  return nova;
}

export async function decidirSolicitacaoContrato(
  id: string,
  status: 'validado' | 'recusado',
): Promise<void> {
  const lista = await listSolicitacoesContrato();
  const decidido_em = new Date().toISOString();
  await salvarContratos(
    lista.map((s) => (s.id === id ? { ...s, status, decidido_em } : s)),
  );
  // Validado entra no Arquivo de documentos da diretoria (Alex, 14/12/2026).
  const sol = lista.find((s) => s.id === id);
  if (sol) await registrarNotificacao('radio', {
    tipo: 'documento_decidido', aba: 'declaracoes',
    titulo: `Contrato voluntário ${status} — ${sol.nome}`,
    detalhe: `${sol.codigo} • ${sol.programa}`,
    pessoa_id: sol.colaborador_id, identificacao: sol.codigo,
  });
  if (status === 'validado' && sol) {
    await registrarDocumentoArquivado({
      chave_unica: `contrato-voluntario-${sol.id}`,
      tipo: 'contrato_voluntario', origem: 'radio',
      titulo: `Contrato de trabalho voluntário — ${sol.nome}`,
      nome: sol.nome, identificacao: sol.codigo, pessoa_id: sol.colaborador_id,
      gerado_em: decidido_em, gerado_por: sol.nome, aprovado_por: 'Diretoria da Rádio',
      payload: {
        nome: sol.nome, cpf: sol.cpf ?? null, codigo: sol.codigo, cargo: sol.cargo,
        programa: sol.programa, descricao: sol.descricao, rg: sol.rg, endereco: sol.endereco,
        telefone: sol.telefone, dataInicio: sol.data_inicio ?? null, cargaHoraria: sol.carga_horaria,
        dataEmissao: decidido_em.slice(0, 10),
        assinaturaDataUrl: sol.assinatura_url, selfieDataUrl: sol.selfie_url,
      },
    }).catch(() => undefined);
  }
}

/** Editar o contrato solicitado antes de validar (Alex verifica como ficou). */
export async function editarSolicitacaoContrato(
  id: string,
  dados: Partial<Pick<SolicitacaoContrato, 'nome' | 'cpf' | 'cargo' | 'programa' | 'descricao' | 'rg' | 'endereco' | 'telefone' | 'carga_horaria' | 'data_inicio'>>,
): Promise<void> {
  const lista = await listSolicitacoesContrato();
  await salvarContratos(lista.map((s) => (s.id === id ? { ...s, ...dados } : s)));
}

export async function excluirSolicitacaoContrato(id: string): Promise<void> {
  const lista = await listSolicitacoesContrato();
  await salvarContratos(lista.filter((s) => s.id !== id));
}


/* ------- Arquivo de documentos gerados (Alex, 14/12/2026) -------
 * Declarações e contratos (e recibos) gerados ficam arquivados para a
 * diretoria baixar/imprimir o documento físico quando precisar. Guarda
 * metadados + payload completo em JSON em configuracoes (chave
 * arquivo_documentos, sem migração SQL); o PDF é REGERADO na hora de
 * baixar, reaproveitando a mesma assinatura digital/QR já registrada
 * (assinatura_id), sem gerar assinatura nova. */
export type OrigemDocumentoArquivo = 'amarbn' | 'radio';
export type TipoDocumentoArquivo =
  | 'declaracao_colaborador' | 'declaracao_voluntario' | 'contrato_voluntario'
  | 'declaracao_adimplencia' | 'recibo_associado' | 'recibo_doacao' | 'recibo_remuneracao';

export const ROTULOS_TIPO_DOCUMENTO: Record<TipoDocumentoArquivo, string> = {
  declaracao_colaborador: 'Declaração do colaborador',
  declaracao_voluntario: 'Declaração de trabalho voluntário',
  contrato_voluntario: 'Contrato de trabalho voluntário',
  declaracao_adimplencia: 'Declaração de adimplência',
  recibo_associado: 'Recibo do associado',
  recibo_doacao: 'Recibo de doação voluntária',
  recibo_remuneracao: 'Recibo de remuneração (operador)',
};

export interface DocumentoArquivado {
  id: string;
  /** Dedupe: regerar/baixar o mesmo documento não duplica o registro. */
  chave_unica: string;
  tipo: TipoDocumentoArquivo;
  origem: OrigemDocumentoArquivo;
  titulo: string;
  nome: string;
  /** Matrícula do associado ou código do colaborador. */
  identificacao: string;
  pessoa_id?: string;
  gerado_em: string;
  gerado_por?: string;
  aprovado_por?: string;
  /** Assinatura digital já registrada (QR de verificação), se houver. */
  assinatura_id?: string;
  observacao?: string;
  /** Dados suficientes para regerar o PDF idêntico. */
  payload: Record<string, unknown>;
}

const CHAVE_ARQUIVO_DOCUMENTOS = 'arquivo_documentos';

export async function listDocumentosArquivados(origem?: OrigemDocumentoArquivo): Promise<DocumentoArquivado[]> {
  const bruto = await getConfig(CHAVE_ARQUIVO_DOCUMENTOS);
  try {
    const lista = JSON.parse(bruto || '[]') as DocumentoArquivado[];
    const arr = Array.isArray(lista) ? lista : [];
    return origem ? arr.filter((d) => d.origem === origem) : arr;
  } catch {
    return [];
  }
}

async function salvarDocumentosArquivados(lista: DocumentoArquivado[]): Promise<void> {
  await saveConfig(CHAVE_ARQUIVO_DOCUMENTOS, JSON.stringify(lista));
}

/** Registra no arquivo (sem duplicar pela chave_unica; se já existir,
 * completa assinatura_id/gerado_por que faltavam). Nunca lança para o
 * chamador do PDF decidir — quem gera documento trata o erro. */
export async function registrarDocumentoArquivado(
  dados: Omit<DocumentoArquivado, 'id' | 'gerado_em'> & { gerado_em?: string },
): Promise<DocumentoArquivado> {
  const lista = await listDocumentosArquivados();
  const existente = lista.find((d) => d.chave_unica === dados.chave_unica);
  if (existente) {
    const atualizado: DocumentoArquivado = {
      ...existente,
      assinatura_id: existente.assinatura_id || dados.assinatura_id,
      gerado_por: existente.gerado_por || dados.gerado_por,
      aprovado_por: existente.aprovado_por || dados.aprovado_por,
      pessoa_id: existente.pessoa_id || dados.pessoa_id,
    };
    if (JSON.stringify(atualizado) !== JSON.stringify(existente)) {
      await salvarDocumentosArquivados(lista.map((d) => (d.id === existente.id ? atualizado : d)));
    }
    return atualizado;
  }
  const novo: DocumentoArquivado = {
    ...dados,
    id: `doc-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    gerado_em: dados.gerado_em ?? new Date().toISOString(),
  };
  await salvarDocumentosArquivados([novo, ...lista]);
  return novo;
}

export async function editarDocumentoArquivado(
  id: string,
  dados: Partial<Pick<DocumentoArquivado, 'titulo' | 'nome' | 'gerado_por' | 'observacao'>>,
): Promise<void> {
  const lista = await listDocumentosArquivados();
  await salvarDocumentosArquivados(lista.map((d) => (d.id === id ? { ...d, ...dados } : d)));
}

export async function excluirDocumentoArquivado(id: string): Promise<void> {
  const lista = await listDocumentosArquivados();
  await salvarDocumentosArquivados(lista.filter((d) => d.id !== id));
}

/* ------- Confirmação de pagamento Pix dos dois lados (Alex, 14/12/2026) -------
 * Quem paga confirma no app ("Já fiz o Pix"); a confirmação fica AGUARDANDO
 * a diretoria verificar se o valor caiu. Só depois que a diretoria confirma
 * o recebimento é que a mensalidade/doação recebe baixa e o recibo é
 * liberado. JSON em configuracoes, chaves separadas AMARBN x Rádio. */

export type OrigemConfirmacao = 'amarbn' | 'radio';

export interface ConfirmacaoPagamento {
  id: string;
  origem: OrigemConfirmacao;
  mensalidade_id: string;
  /** associado_id (AMARBN) ou colaborador_id (rádio). */
  pessoa_id: string;
  nome: string;
  /** Matrícula do associado ou código do colaborador. */
  identificacao: string;
  competencia: string;
  valor: number;
  status: 'aguardando' | 'confirmado' | 'recusado';
  /** Quando o pagador confirmou que fez o Pix. */
  confirmado_pagador_em: string;
  /** Quando a diretoria confirmou o recebimento ou recusou. */
  decidido_em?: string;
  decidido_por?: string;
  observacao?: string;
  /** Nome do titular da conta de onde saiu o Pix, quando pago de conta de
   * terceiro — para a diretoria identificar o comprovante (Alex, 14/12/2026). */
  titular_conta?: string;
  /** Comprovante anexado ao comunicar o pagamento (Alex, 16/12/2026). */
  comprovante_url?: string;
  /** Telefone/WhatsApp cadastrado, p/ fila de aviso (sem API: envio manual). */
  telefone?: string;
}

const CHAVES_CONFIRMACOES: Record<OrigemConfirmacao, string> = {
  amarbn: 'confirmacoes_pagamento_amarbn',
  radio: 'confirmacoes_pagamento_radio',
};

export async function listConfirmacoesPagamento(origem: OrigemConfirmacao): Promise<ConfirmacaoPagamento[]> {
  const bruto = await getConfig(CHAVES_CONFIRMACOES[origem]);
  try {
    const lista = JSON.parse(bruto || '[]') as ConfirmacaoPagamento[];
    return Array.isArray(lista) ? lista : [];
  } catch {
    return [];
  }
}

async function salvarConfirmacoes(origem: OrigemConfirmacao, lista: ConfirmacaoPagamento[]): Promise<void> {
  await saveConfig(CHAVES_CONFIRMACOES[origem], JSON.stringify(lista));
}

/** O pagador confirma que fez o Pix. Não duplica confirmação pendente da
 * mesma mensalidade: se já houver uma aguardando, devolve a existente. */
export async function confirmarPagamentoPeloPagador(
  origem: OrigemConfirmacao,
  dados: Omit<ConfirmacaoPagamento, 'id' | 'origem' | 'status' | 'confirmado_pagador_em' | 'decidido_em' | 'decidido_por'>,
): Promise<{ confirmacao: ConfirmacaoPagamento; jaExistia: boolean }> {
  if (origem === 'radio') {
    const colab = await getRadioColaborador(dados.pessoa_id).catch(() => null);
    if (colab && !(await colaboradorEhResponsavelFinanceiro(colab))) {
      throw new Error(colab.responsavel_programa_nome
        ? `Seu cadastro consta como agregado do programa, sem contribuição: a responsabilidade é do responsável (${colab.responsavel_programa_nome}), na condição de doação voluntária à AMARBN. Não é necessário comunicar contribuição.`
        : 'Seu cadastro consta como agregado deste programa, sem contribuição, e não é necessário comunicar contribuição. Caso a informação esteja incorreta, entre em contato com a diretoria.');
    }
  }
  const lista = await listConfirmacoesPagamento(origem);
  const pendente = lista.find(
    (c) => c.mensalidade_id === dados.mensalidade_id && c.status === 'aguardando',
  );
  if (pendente) {
    // Já aguardando: se agora informou o titular da conta (Pix de terceiro),
    // atualiza a pendente em vez de duplicar.
    const titular = dados.titular_conta?.trim();
    if ((titular && titular !== pendente.titular_conta)
      || (dados.comprovante_url && dados.comprovante_url !== pendente.comprovante_url)
      || (dados.telefone && dados.telefone !== pendente.telefone)) {
      const atualizada = {
        ...pendente,
        titular_conta: titular || pendente.titular_conta,
        comprovante_url: dados.comprovante_url || pendente.comprovante_url,
        telefone: dados.telefone || pendente.telefone,
      };
      await salvarConfirmacoes(origem, lista.map((c) => (c.id === pendente.id ? atualizada : c)));
      return { confirmacao: atualizada, jaExistia: true };
    }
    return { confirmacao: pendente, jaExistia: true };
  }
  const nova: ConfirmacaoPagamento = {
    ...dados,
    id: `conf-${Date.now()}`,
    origem,
    status: 'aguardando',
    confirmado_pagador_em: new Date().toISOString(),
  };
  await salvarConfirmacoes(origem, [nova, ...lista]);
  await registrarNotificacao(origem, {
    tipo: 'pagamento_informado', aba: 'pagamentos',
    titulo: `Contribuição comunicada — ${dados.nome}`,
    detalhe: `${dados.identificacao} • ${competenciaLabel(dados.competencia)} • ${brl(dados.valor)}${dados.titular_conta ? ` • Pix de terceiro: ${dados.titular_conta}` : ''} — aguardando a diretoria confirmar o recebimento.`,
    pessoa_id: dados.pessoa_id, identificacao: dados.identificacao,
    chave_unica: `conf-pag-${nova.id}`,
  });
  await avisarPessoa(origem, {
    pessoa_id: dados.pessoa_id, nome: dados.nome, telefone: dados.telefone,
    tipo: 'pagamento_comunicado',
    titulo: `💬 Contribuição comunicada — ${competenciaLabel(dados.competencia)}`,
    detalhe: `${brl(dados.valor)} • pendente de baixa: a diretoria vai conferir o recebimento e liberar o recibo.`,
    mensagemWhats: `Olá, ${dados.nome.split(' ')[0]}! Recebemos a notificação da sua contribuição de ${brl(dados.valor)} (${competenciaLabel(dados.competencia)}). Está pendente de baixa: a diretoria vai conferir o recebimento e, assim que der baixa, o recibo fica disponível na sua área do app. Obrigado!`,
    chave_unica: `conf-pag-pessoa-${nova.id}`,
  });
  return { confirmacao: nova, jaExistia: false };
}

/** Diretoria confirma o recebimento (após a baixa) ou recusa ("não caiu"). */
export async function decidirConfirmacaoPagamento(
  origem: OrigemConfirmacao,
  id: string,
  status: 'confirmado' | 'recusado',
  decididoPor: string,
): Promise<void> {
  const lista = await listConfirmacoesPagamento(origem);
  await salvarConfirmacoes(
    origem,
    lista.map((c) =>
      c.id === id
        ? { ...c, status, decidido_em: new Date().toISOString(), decidido_por: decididoPor }
        : c,
    ),
  );
  const alvo = lista.find((c) => c.id === id);
  if (alvo) await registrarNotificacao(origem, {
    tipo: status === 'confirmado' ? 'baixa_pagamento' : 'pagamento_recusado', aba: 'pagamentos',
    titulo: status === 'confirmado'
      ? `Recebimento confirmado — ${alvo.nome}`
      : `Contribuição não confirmada — ${alvo.nome}`,
    detalhe: `${alvo.identificacao} • ${competenciaLabel(alvo.competencia)} • ${brl(alvo.valor)} • decidido por ${decididoPor}`,
    pessoa_id: alvo.pessoa_id, identificacao: alvo.identificacao,
  });
  if (alvo) await avisarPessoa(origem, {
    pessoa_id: alvo.pessoa_id, nome: alvo.nome, telefone: alvo.telefone,
    tipo: status === 'confirmado' ? 'baixa_pagamento' : 'pagamento_recusado',
    titulo: status === 'confirmado'
      ? `✅ Baixa realizada — ${competenciaLabel(alvo.competencia)}`
      : `⚠️ Contribuição não confirmada — ${competenciaLabel(alvo.competencia)}`,
    detalhe: status === 'confirmado'
      ? `${brl(alvo.valor)} • recebimento confirmado pela diretoria, você está em dia neste mês e o recibo está na sua área.`
      : `${brl(alvo.valor)} • a diretoria não identificou o valor. Verifique o Pix e comunique novamente com o comprovante.`,
    mensagemWhats: status === 'confirmado'
      ? `Olá, ${alvo.nome.split(' ')[0]}! Baixa realizada: ${brl(alvo.valor)} (${competenciaLabel(alvo.competencia)}). Você está em dia neste mês e o recibo está disponível na sua área do app: https://amarbn.radionordestefm.com.br Obrigado!`
      : `Olá, ${alvo.nome.split(' ')[0]}! Não conseguimos identificar o pagamento de ${brl(alvo.valor)} (${competenciaLabel(alvo.competencia)}). Confira o Pix e comunique novamente pelo app.`,
    chave_unica: `conf-decidida-${alvo.id}-${status}`,
  });
}

export async function editarConfirmacaoPagamento(
  origem: OrigemConfirmacao,
  id: string,
  dados: Partial<Pick<ConfirmacaoPagamento, 'nome' | 'identificacao' | 'competencia' | 'valor' | 'observacao' | 'titular_conta'>>,
): Promise<void> {
  const lista = await listConfirmacoesPagamento(origem);
  const alvo = lista.find((c) => c.id === id);
  if (alvo) {
    const editada = { ...alvo, ...dados };
    const duplicada = lista.some((c) => c.id !== id && c.status === 'aguardando'
      && editada.status === 'aguardando'
      && c.mensalidade_id === editada.mensalidade_id);
    if (duplicada) throw new Error('Já existe uma confirmação aguardando para esta contribuição.');
  }
  await salvarConfirmacoes(origem, lista.map((c) => (c.id === id ? { ...c, ...dados } : c)));
}

export async function excluirConfirmacaoPagamento(origem: OrigemConfirmacao, id: string): Promise<void> {
  const lista = await listConfirmacoesPagamento(origem);
  await salvarConfirmacoes(origem, lista.filter((c) => c.id !== id));
}

/* ------- Votações e resultados / enquetes (Alex, 14/12/2026) -------
 * Qualquer associado (AMARBN) ou colaborador (rádio) pode CRIAR uma
 * enquete, mas ela é SUBMETIDA À DIRETORIA: só entra em votação depois
 * de liberada. Encerrada a votação, o RESULTADO só é publicado depois
 * que a diretoria libera — antes disso nem o autor vê o resultado
 * (a diretoria vê). Quem cria escolhe: pergunta única, opções (2+),
 * resposta única ou múltiplas respostas, prazo de encerramento e se o
 * resultado parcial fica oculto durante a votação (padrão: oculto).
 * Um voto por pessoa; pode ALTERAR o voto até o encerramento.
 * JSON em configuracoes, chaves separadas AMARBN x Rádio, sem migração. */

export type OrigemEnquete = 'amarbn' | 'radio';

export type StatusEnquete =
  | 'aguardando_aprovacao'
  | 'em_votacao'
  | 'encerrada_aguardando_resultado'
  | 'resultado_publicado'
  | 'recusada';

export interface VotoEnquete {
  /** associado_id (AMARBN) ou colaborador_id (rádio). */
  votante_id: string;
  nome: string;
  /** Matrícula do associado ou código do colaborador. */
  identificacao: string;
  /** Índices das opções escolhidas (1 na resposta única; 1+ na múltipla). */
  opcoes: number[];
  em: string;
}

export interface Enquete {
  id: string;
  origem: OrigemEnquete;
  autor_id: string;
  autor_nome: string;
  /** Matrícula do associado ou código do colaborador. */
  autor_identificacao: string;
  pergunta: string;
  opcoes: string[];
  /** false = resposta única; true = pode escolher várias opções. */
  multipla: boolean;
  /** Resultado parcial oculto durante a votação (padrão true). Mesmo
   * visível no parcial, ao encerrar o resultado volta a ficar oculto até
   * a diretoria liberar a publicação. */
  resultado_parcial_oculto: boolean;
  criada_em: string;
  /** Data/hora limite da votação (ISO). */
  encerra_em: string;
  status: StatusEnquete;
  votos: VotoEnquete[];
  aprovado_por?: string;
  aprovado_em?: string;
  recusado_por?: string;
  recusado_em?: string;
  encerrada_por?: string;
  encerrada_em?: string;
  resultado_liberado_por?: string;
  resultado_liberado_em?: string;
}

const CHAVES_ENQUETES: Record<OrigemEnquete, string> = {
  amarbn: 'enquetes_amarbn',
  radio: 'enquetes_radio',
};

/** Status efetivo: votação cujo prazo já passou conta como encerrada
 * aguardando a diretoria liberar o resultado, mesmo sem a diretoria ter
 * clicado em encerrar. */
export function statusEfetivoEnquete(e: Enquete, agora = new Date()): StatusEnquete {
  if (e.status === 'em_votacao' && new Date(e.encerra_em).getTime() <= agora.getTime()) {
    return 'encerrada_aguardando_resultado';
  }
  return e.status;
}

/** O resultado pode ser mostrado a associados/colaboradores? Só depois de
 * publicado pela diretoria — ou, durante a votação, se quem criou deixou
 * o resultado parcial visível. */
export function resultadoVisivelEnquete(e: Enquete): boolean {
  const status = statusEfetivoEnquete(e);
  if (status === 'resultado_publicado') return true;
  return status === 'em_votacao' && !e.resultado_parcial_oculto;
}

/** Contagem por opção: votos e percentual sobre o total de votantes. */
export function apurarEnquete(e: Enquete): { votos: number; percentual: number }[] {
  const totalVotantes = e.votos.length;
  return e.opcoes.map((_, i) => {
    const votos = e.votos.filter((v) => v.opcoes.includes(i)).length;
    return { votos, percentual: totalVotantes > 0 ? (votos / totalVotantes) * 100 : 0 };
  });
}

export async function listEnquetes(origem: OrigemEnquete): Promise<Enquete[]> {
  const bruto = await getConfig(CHAVES_ENQUETES[origem]);
  try {
    const lista = JSON.parse(bruto || '[]') as Enquete[];
    return Array.isArray(lista) ? lista : [];
  } catch {
    return [];
  }
}

async function salvarEnquetes(origem: OrigemEnquete, lista: Enquete[]): Promise<void> {
  await saveConfig(CHAVES_ENQUETES[origem], JSON.stringify(lista));
}

function validarDadosEnquete(dados: { pergunta: string; opcoes: string[]; encerra_em: string }): string[] {
  if (!dados.pergunta.trim()) throw new Error('Escreva a pergunta da enquete.');
  const opcoes = dados.opcoes.map((o) => o.trim()).filter(Boolean);
  if (opcoes.length < 2) throw new Error('A enquete precisa de pelo menos 2 opções de resposta.');
  const repetida = opcoes.some((o, i) => opcoes.findIndex((x) => x.toLowerCase() === o.toLowerCase()) !== i);
  if (repetida) throw new Error('Há opções repetidas na enquete. Deixe cada opção diferente.');
  if (!dados.encerra_em || Number.isNaN(new Date(dados.encerra_em).getTime())) {
    throw new Error('Informe a data e a hora de encerramento da votação.');
  }
  return opcoes;
}

/** Cria a enquete AGUARDANDO aprovação da diretoria (não entra em votação
 * até a diretoria liberar). */
export async function criarEnquete(
  origem: OrigemEnquete,
  dados: {
    autor_id: string;
    autor_nome: string;
    autor_identificacao: string;
    pergunta: string;
    opcoes: string[];
    multipla: boolean;
    resultado_parcial_oculto: boolean;
    encerra_em: string;
  },
): Promise<Enquete> {
  const opcoes = validarDadosEnquete(dados);
  if (new Date(dados.encerra_em).getTime() <= Date.now()) {
    throw new Error('O encerramento precisa ser uma data/hora futura.');
  }
  const nova: Enquete = {
    id: `enq-${Date.now()}`,
    origem,
    autor_id: dados.autor_id,
    autor_nome: dados.autor_nome,
    autor_identificacao: dados.autor_identificacao,
    pergunta: dados.pergunta.trim(),
    opcoes,
    multipla: dados.multipla,
    resultado_parcial_oculto: dados.resultado_parcial_oculto,
    criada_em: new Date().toISOString(),
    encerra_em: new Date(dados.encerra_em).toISOString(),
    status: 'aguardando_aprovacao',
    votos: [],
  };
  const lista = await listEnquetes(origem);
  await salvarEnquetes(origem, [nova, ...lista]);
  await registrarNotificacao(origem, {
    tipo: 'enquete', aba: 'enquetes',
    titulo: `Nova enquete aguardando liberação — ${dados.autor_nome}`,
    detalhe: dados.pergunta.trim(),
    pessoa_id: dados.autor_id, identificacao: dados.autor_identificacao,
    chave_unica: `enquete-${nova.id}`,
  });
  return nova;
}

/** Edita pergunta/opções/tipo/prazo. Se já houver votos e as opções
 * mudarem, os votos são descartados (índices deixariam de valer). */
export async function editarEnquete(
  origem: OrigemEnquete,
  id: string,
  dados: {
    pergunta: string;
    opcoes: string[];
    multipla: boolean;
    resultado_parcial_oculto: boolean;
    encerra_em: string;
  },
): Promise<void> {
  const opcoes = validarDadosEnquete(dados);
  const lista = await listEnquetes(origem);
  const atual = lista.find((e) => e.id === id);
  if (!atual) throw new Error('Enquete não encontrada.');
  const opcoesMudaram = JSON.stringify(atual.opcoes) !== JSON.stringify(opcoes)
    || atual.multipla !== dados.multipla;
  await salvarEnquetes(origem, lista.map((e) => (e.id === id ? {
    ...e,
    pergunta: dados.pergunta.trim(),
    opcoes,
    multipla: dados.multipla,
    resultado_parcial_oculto: dados.resultado_parcial_oculto,
    encerra_em: new Date(dados.encerra_em).toISOString(),
    votos: opcoesMudaram ? [] : e.votos,
  } : e)));
}

export async function excluirEnquete(origem: OrigemEnquete, id: string): Promise<void> {
  const lista = await listEnquetes(origem);
  await salvarEnquetes(origem, lista.filter((e) => e.id !== id));
}

/** Diretoria libera a enquete para votação ou recusa. */
export async function decidirEnquete(
  origem: OrigemEnquete,
  id: string,
  aprovar: boolean,
  decididoPor: string,
): Promise<void> {
  const lista = await listEnquetes(origem);
  const atual = lista.find((e) => e.id === id);
  if (!atual) throw new Error('Enquete não encontrada.');
  if (aprovar && new Date(atual.encerra_em).getTime() <= Date.now()) {
    throw new Error('O prazo desta enquete já passou. Edite o encerramento para uma data futura antes de liberar.');
  }
  const agora = new Date().toISOString();
  await salvarEnquetes(origem, lista.map((e) => (e.id === id ? {
    ...e,
    status: aprovar ? 'em_votacao' as StatusEnquete : 'recusada' as StatusEnquete,
    ...(aprovar
      ? { aprovado_por: decididoPor, aprovado_em: agora }
      : { recusado_por: decididoPor, recusado_em: agora }),
  } : e)));
}

/** Vota (ou altera o voto, até o encerramento). Um voto por pessoa. */
export async function votarEnquete(
  origem: OrigemEnquete,
  id: string,
  voto: { votante_id: string; nome: string; identificacao: string; opcoes: number[] },
): Promise<void> {
  const lista = await listEnquetes(origem);
  const atual = lista.find((e) => e.id === id);
  if (!atual) throw new Error('Enquete não encontrada.');
  if (statusEfetivoEnquete(atual) !== 'em_votacao') {
    throw new Error('Esta enquete não está em votação (aguardando liberação da diretoria ou já encerrada).');
  }
  const opcoes = [...new Set(voto.opcoes)].filter((i) => i >= 0 && i < atual.opcoes.length);
  if (opcoes.length === 0) throw new Error('Escolha pelo menos uma opção para votar.');
  if (!atual.multipla && opcoes.length > 1) {
    throw new Error('Esta enquete é de resposta única: escolha só uma opção.');
  }
  const novoVoto: VotoEnquete = { ...voto, opcoes, em: new Date().toISOString() };
  const votos = [...atual.votos.filter((v) => v.votante_id !== voto.votante_id), novoVoto];
  await salvarEnquetes(origem, lista.map((e) => (e.id === id ? { ...e, votos } : e)));
}

/** Diretoria encerra a votação antes do prazo. O resultado continua
 * oculto até a liberação. */
export async function encerrarEnquete(origem: OrigemEnquete, id: string, encerradaPor: string): Promise<void> {
  const lista = await listEnquetes(origem);
  const atual = lista.find((e) => e.id === id);
  if (!atual) throw new Error('Enquete não encontrada.');
  if (statusEfetivoEnquete(atual) !== 'em_votacao') {
    throw new Error('Esta enquete não está em votação.');
  }
  await salvarEnquetes(origem, lista.map((e) => (e.id === id ? {
    ...e,
    status: 'encerrada_aguardando_resultado' as StatusEnquete,
    encerrada_por: encerradaPor,
    encerrada_em: new Date().toISOString(),
  } : e)));
}

/** Diretoria libera a publicação do resultado (só com a votação encerrada,
 * pelo prazo ou pela diretoria). */
export async function liberarResultadoEnquete(origem: OrigemEnquete, id: string, liberadoPor: string): Promise<void> {
  const lista = await listEnquetes(origem);
  const atual = lista.find((e) => e.id === id);
  if (!atual) throw new Error('Enquete não encontrada.');
  if (statusEfetivoEnquete(atual) !== 'encerrada_aguardando_resultado') {
    throw new Error('O resultado só pode ser liberado depois que a votação encerrar.');
  }
  await salvarEnquetes(origem, lista.map((e) => (e.id === id ? {
    ...e,
    status: 'resultado_publicado' as StatusEnquete,
    resultado_liberado_por: liberadoPor,
    resultado_liberado_em: new Date().toISOString(),
  } : e)));
}

/* ----- Remuneração dos operadores de áudio (Alex, 14/12/2026) -----
 * Fluxo inverso: a diretoria define o valor mensal de cada operador e
 * lança as remunerações; quando o valor cai, o operador confirma o
 * recebimento e a diretoria faz a confirmação do outro lado. Recibo só
 * após as duas confirmações. JSON em configuracoes, sem migração. */

export interface RemuneracaoOperador {
  id: string;
  colaborador_id: string;
  nome: string;
  codigo: string;
  competencia: string;
  valor: number;
  status: 'pendente' | 'aguardando_diretoria' | 'confirmada';
  lancado_em: string;
  /** "Ok" de pagamento da diretoria: o prazo de 5 dias para o operador
   * confirmar o recebimento conta daqui (Alex, 14/12/2026). */
  pago_em?: string;
  pago_por?: string;
  confirmado_operador_em?: string;
  confirmado_diretoria_em?: string;
  confirmado_por?: string;
  observacao?: string;
}

const CHAVE_REMUNERACOES = 'remuneracoes_operadores_radio';
const CHAVE_VALORES_REMUNERACAO = 'valores_remuneracao_operadores_radio';

export async function listRemuneracoesOperadores(): Promise<RemuneracaoOperador[]> {
  const bruto = await getConfig(CHAVE_REMUNERACOES);
  try {
    const lista = JSON.parse(bruto || '[]') as RemuneracaoOperador[];
    return Array.isArray(lista) ? lista : [];
  } catch {
    return [];
  }
}

async function salvarRemuneracoes(lista: RemuneracaoOperador[]): Promise<void> {
  await saveConfig(CHAVE_REMUNERACOES, JSON.stringify(lista));
}

/** Valor mensal de remuneração definido pela diretoria para cada operador. */
export async function listValoresRemuneracaoOperadores(): Promise<Record<string, number>> {
  const bruto = await getConfig(CHAVE_VALORES_REMUNERACAO);
  try {
    const mapa = JSON.parse(bruto || '{}') as Record<string, number>;
    return mapa && typeof mapa === 'object' ? mapa : {};
  } catch {
    return {};
  }
}

export async function definirValorRemuneracaoOperador(colaboradorId: string, valor: number): Promise<void> {
  const mapa = await listValoresRemuneracaoOperadores();
  mapa[colaboradorId] = valor;
  await saveConfig(CHAVE_VALORES_REMUNERACAO, JSON.stringify(mapa));
}

/** Lança a remuneração do mês. Não duplica competência do mesmo operador. */
export async function lancarRemuneracaoOperador(dados: {
  colaborador_id: string;
  nome: string;
  codigo: string;
  competencia: string;
  valor: number;
  observacao?: string;
}): Promise<{ remuneracao: RemuneracaoOperador; jaExistia: boolean }> {
  const lista = await listRemuneracoesOperadores();
  const existente = lista.find(
    (r) => r.colaborador_id === dados.colaborador_id && r.competencia === dados.competencia,
  );
  if (existente) return { remuneracao: existente, jaExistia: true };
  const nova: RemuneracaoOperador = {
    ...dados,
    id: `rem-${Date.now()}`,
    status: 'pendente',
    lancado_em: new Date().toISOString(),
  };
  await salvarRemuneracoes([nova, ...lista]);
  return { remuneracao: nova, jaExistia: false };
}

/** Operador confirma que o valor caiu: fica aguardando a diretoria. */
export async function confirmarRecebimentoRemuneracao(id: string): Promise<void> {
  const lista = await listRemuneracoesOperadores();
  const alvo = lista.find((r) => r.id === id && r.status === 'pendente');
  await salvarRemuneracoes(
    lista.map((r) =>
      r.id === id && r.status === 'pendente'
        ? { ...r, status: 'aguardando_diretoria' as const, confirmado_operador_em: new Date().toISOString() }
        : r,
    ),
  );
  if (alvo) await registrarNotificacao('radio', {
    tipo: 'pagamento_informado', aba: 'remuneracoes',
    titulo: `Operador confirmou recebimento — ${alvo.nome}`,
    detalhe: `${alvo.codigo} • ${competenciaLabel(alvo.competencia)} • ${brl(alvo.valor)} — aguardando confirmação da diretoria.`,
    pessoa_id: alvo.colaborador_id, identificacao: alvo.codigo,
  });
}

/** Diretoria confirma (encerra como confirmada) ou recusa/estorna para
 * pendente, limpando a confirmação do operador para ele confirmar de novo. */
export async function decidirRemuneracaoOperador(
  id: string,
  confirmar: boolean,
  decididoPor: string,
): Promise<void> {
  const lista = await listRemuneracoesOperadores();
  await salvarRemuneracoes(
    lista.map((r) => {
      if (r.id !== id) return r;
      return confirmar
        ? {
            ...r,
            status: 'confirmada' as const,
            confirmado_diretoria_em: new Date().toISOString(),
            confirmado_por: decididoPor,
          }
        : {
            ...r,
            status: 'pendente' as const,
            pago_em: new Date().toISOString(),
            pago_por: decididoPor,
            confirmado_operador_em: undefined,
            confirmado_diretoria_em: undefined,
            confirmado_por: undefined,
            observacao: `Estornada pela diretoria (${decididoPor}) em ${new Date().toLocaleDateString('pt-BR')}: verificar o valor e confirmar novamente.`,
          };
    }),
  );
}

/** Prazo (dias corridos) para o operador confirmar o recebimento após o
 * "ok" de pagamento da diretoria; vencido sem confirmar, bloqueia a
 * carteira digital/crachá, o contrato e os requerimentos (Alex, 14/12/2026). */
export const PRAZO_CONFIRMACAO_REMUNERACAO_DIAS = 5;

export function prazoConfirmacaoRemuneracao(
  r: RemuneracaoOperador,
  agora = new Date(),
): { limite: Date; diasRestantes: number; vencida: boolean } | null {
  if (r.status !== 'pendente' || !r.pago_em) return null;
  const limite = new Date(new Date(r.pago_em).getTime() + PRAZO_CONFIRMACAO_REMUNERACAO_DIAS * 86400000);
  const diasRestantes = Math.ceil((limite.getTime() - agora.getTime()) / 86400000);
  return { limite, diasRestantes, vencida: agora.getTime() > limite.getTime() };
}

/** Remuneração paga e não confirmada há mais de 5 dias: bloqueia o operador. */
export function remuneracaoBloqueandoOperador(r: RemuneracaoOperador, agora = new Date()): boolean {
  return prazoConfirmacaoRemuneracao(r, agora)?.vencida ?? false;
}

/** Diretoria dá o "ok" de que pagou: registra pago_em e inicia o prazo
 * de 5 dias para o operador confirmar o recebimento. */
export async function marcarRemuneracaoComoPaga(id: string, pagoPor: string): Promise<void> {
  const lista = await listRemuneracoesOperadores();
  const alvo = lista.find((r) => r.id === id && r.status === 'pendente' && !r.pago_em);
  await salvarRemuneracoes(
    lista.map((r) =>
      r.id === id && r.status === 'pendente' && !r.pago_em
        ? { ...r, pago_em: new Date().toISOString(), pago_por: pagoPor }
        : r,
    ),
  );
  if (alvo && !ehAlex(pagoPor)) await registrarNotificacao('radio', {
    tipo: 'lancamento_financeiro', aba: 'remuneracoes',
    titulo: `Remuneração marcada como paga — ${alvo.nome}`,
    detalhe: `${alvo.codigo} • ${competenciaLabel(alvo.competencia)} • ${brl(alvo.valor)} • por ${pagoPor}`,
    pessoa_id: alvo.colaborador_id, identificacao: alvo.codigo,
  });
}

export async function editarRemuneracaoOperador(
  id: string,
  dados: Partial<Pick<RemuneracaoOperador, 'nome' | 'codigo' | 'competencia' | 'valor' | 'observacao'>>,
): Promise<void> {
  const lista = await listRemuneracoesOperadores();
  const alvo = lista.find((r) => r.id === id);
  if (alvo) {
    const editada = { ...alvo, ...dados };
    const duplicada = lista.some((r) => r.id !== id
      && r.colaborador_id === editada.colaborador_id
      && r.competencia === editada.competencia);
    if (duplicada) throw new Error('Já existe remuneração deste operador nesta competência.');
  }
  await salvarRemuneracoes(lista.map((r) => (r.id === id ? { ...r, ...dados } : r)));
}

export async function excluirRemuneracaoOperador(id: string): Promise<void> {
  const lista = await listRemuneracoesOperadores();
  await salvarRemuneracoes(lista.filter((r) => r.id !== id));
}

/* ------------------------------ Auditoria ---------------------------- */

export async function registrarLog(usuarioId: string | null, acao: string, detalhes?: string): Promise<void> {
  try {
    const sb = requireSupabase();
    await sb.from('logs_administrativos').insert({ usuario_id: usuarioId, acao, detalhes });
  } catch {
    /* Auditoria nunca deve quebrar a operação principal. */
  }
}

export async function listLogs(limite = 100): Promise<LogAdmin[]> {
  const sb = requireSupabase();
  const { data, error } = await sb
    .from('logs_administrativos')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(limite);
  if (error) throw error;
  return (data ?? []) as LogAdmin[];
}

/* -------------------- Registro de acessos (login) --------------------
 * Cada login — senha ou digital/Face ID (Alex, 18/12/2026) — grava
 * data/hora, usuário, sistema "AMARBN/Rádio", método e aparelho/
 * navegador resumido. NUNCA senha nem dado biométrico. Mesmo padrão
 * do sistema: JSON em configuracoes (sem migração SQL), lista
 * limitada aos últimos 500 acessos, do mais recente para o mais
 * antigo. A direção baixa o backup em CSV (Configurações). SQL
 * opcional de uma tabela própria, se um dia quiserem sair do JSON:
 * supabase/registro_acessos.sql (não é necessário para funcionar). */
export interface RegistroAcesso {
  id: string;
  data_hora: string;
  usuario_id: string;
  usuario_nome: string;
  usuario_login: string;
  papel: string;
  sistema: 'AMARBN/Rádio';
  metodo: 'senha' | 'biometria';
  aparelho: string;
}

const CHAVE_REGISTRO_ACESSOS = 'registro_acessos_amarbn_radio';
const LIMITE_REGISTRO_ACESSOS = 500;

/** Aparelho/navegador resumido (ex.: "Android · Chrome", "iPhone ·
 * Safari", "Windows · Edge"), sem guardar o user agent inteiro. */
export function resumoAparelho(): string {
  try {
    const ua = navigator.userAgent ?? '';
    const aparelho = /iPhone/i.test(ua) ? 'iPhone'
      : /iPad/i.test(ua) ? 'iPad'
      : /Android/i.test(ua) ? 'Android'
      : /Windows/i.test(ua) ? 'Windows'
      : /Macintosh|Mac OS/i.test(ua) ? 'Mac'
      : /Linux/i.test(ua) ? 'Linux'
      : 'Aparelho não identificado';
    const navegador = /Edg\//i.test(ua) ? 'Edge'
      : /OPR\/|Opera/i.test(ua) ? 'Opera'
      : /SamsungBrowser/i.test(ua) ? 'Samsung Internet'
      : /Firefox\//i.test(ua) ? 'Firefox'
      : /CriOS|Chrome\//i.test(ua) ? 'Chrome'
      : /Safari\//i.test(ua) ? 'Safari'
      : 'Navegador não identificado';
    return `${aparelho} · ${navegador}`;
  } catch {
    return 'Aparelho não identificado';
  }
}

export async function listRegistroAcessos(): Promise<RegistroAcesso[]> {
  try {
    const lista = JSON.parse((await getConfig(CHAVE_REGISTRO_ACESSOS)) || '[]') as RegistroAcesso[];
    return Array.isArray(lista) ? lista : [];
  } catch { return []; }
}

/** Grava um acesso no topo da lista (máx. 500). Nunca deve quebrar o
 * login: quem chama usa fire-and-forget com catch. */
export async function registrarAcesso(dados: {
  usuarioId: string;
  nome: string;
  login: string;
  papel: string;
  metodo: 'senha' | 'biometria';
}): Promise<void> {
  const novo: RegistroAcesso = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`,
    data_hora: new Date().toISOString(),
    usuario_id: dados.usuarioId,
    usuario_nome: dados.nome,
    usuario_login: dados.login,
    papel: dados.papel,
    sistema: 'AMARBN/Rádio',
    metodo: dados.metodo,
    aparelho: resumoAparelho(),
  };
  const lista = await listRegistroAcessos();
  await saveConfig(
    CHAVE_REGISTRO_ACESSOS,
    JSON.stringify([novo, ...lista].slice(0, LIMITE_REGISTRO_ACESSOS)),
  );
}

const ROTULOS_PAPEL_ACESSO: Record<string, string> = {
  admin: 'Diretoria',
  associado: 'Associado AMARBN',
  colaborador_radio: 'Colaborador Rádio Nordeste',
};

/** CSV do backup de acessos (Excel, separador ";"), mais recente primeiro. */
export function gerarCsvRegistroAcessos(lista: RegistroAcesso[]): string {
  const linhas: string[][] = [
    ['Data/hora', 'Usuário', 'Login', 'Papel', 'Sistema', 'Método', 'Aparelho/Navegador'],
    ...lista.map((r) => [
      new Date(r.data_hora).toLocaleString('pt-BR'),
      r.usuario_nome ?? '',
      r.usuario_login ?? '',
      ROTULOS_PAPEL_ACESSO[r.papel] ?? r.papel ?? '',
      r.sistema ?? 'AMARBN/Rádio',
      r.metodo === 'biometria' ? 'Digital/Face ID' : 'Senha',
      r.aparelho ?? '',
    ]),
  ];
  return '\uFEFF' + linhas
    .map((l) => l.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(';'))
    .join('\n');
}

/* ----------------------------- Associados ---------------------------- */

export async function listAssociados(busca = ''): Promise<Associado[]> {
  const sb = requireSupabase();
  let q = sb.from('associados').select('*').order('nome');
  if (busca.trim()) q = q.or(`nome.ilike.%${busca}%,matricula.ilike.%${busca}%,cpf.ilike.%${busca}%`);
  const { data, error } = await q;
  if (error) throw error;
  return (data ?? []) as Associado[];
}

export async function getAssociado(id: string): Promise<Associado | null> {
  const sb = requireSupabase();
  const { data, error } = await sb.from('associados').select('*').eq('id', id).maybeSingle();
  if (error) throw error;
  return data as Associado | null;
}

export async function proximaMatricula(): Promise<string> {
  const sb = requireSupabase();
  const { data } = await sb.from('associados').select('matricula').order('matricula', { ascending: false }).limit(1);
  const ultima = (data as { matricula: string }[] | null)?.[0]?.matricula;
  const numero = ultima ? parseInt(ultima.replace(/\D/g, ''), 10) || 0 : 0;
  return String(numero + 1).padStart(4, '0');
}

export async function saveAssociado(
  dados: Partial<Associado> & { id?: string },
  opcoes?: { gerarParcelasDoCadastro?: boolean },
): Promise<Associado> {
  const sb = requireSupabase();
  const payload = { ...dados };
  delete (payload as Record<string, unknown>).created_at;
  {
    // Anti-duplicidade: CPF, e-mail, matrícula, nome+nascimento e
    // nome+telefone. Edição parcial é conferida com o cadastro atual.
    const { data: todos } = await sb
      .from('associados')
      .select('id, nome, cpf, email, matricula, nascimento, telefone, whatsapp');
    const lista = ((todos as Partial<Associado>[] | null) ?? []);
    const atual = payload.id ? lista.find((a) => a.id === payload.id) : undefined;
    const efetivo = { ...atual, ...payload };
    const outros = lista.filter((a) => a.id !== payload.id);
    const cpf = somenteDigitos(efetivo.cpf ?? '');
    if (cpf && outros.some((a) => somenteDigitos(a.cpf ?? '') === cpf)) {
      throw new Error('Já existe um associado com este CPF.');
    }
    const email = normalizarEmailDb(efetivo.email);
    if (email && outros.some((a) => normalizarEmailDb(a.email) === email)) {
      throw new Error('Já existe um associado com este e-mail.');
    }
    if (efetivo.matricula && outros.some((a) => a.matricula === efetivo.matricula)) {
      throw new Error('Já existe um associado com esta matrícula.');
    }
    const nome = normalizarTexto(efetivo.nome);
    const nascimento = String(efetivo.nascimento ?? '').slice(0, 10);
    if (nome && nascimento && outros.some(
      (a) => normalizarTexto(a.nome) === nome && String(a.nascimento ?? '').slice(0, 10) === nascimento,
    )) {
      throw new Error('Já existe um associado com este nome e data de nascimento.');
    }
    const fone = somenteDigitos(efetivo.whatsapp || efetivo.telefone || '');
    if (nome && fone && outros.some(
      (a) => normalizarTexto(a.nome) === nome
        && somenteDigitos(a.whatsapp || a.telefone || '') === fone,
    )) {
      throw new Error('Já existe um associado com este nome e telefone.');
    }
  }
  if (!payload.id) {
    payload.matricula = payload.matricula || (await proximaMatricula());
    const { data, error } = await sb.from('associados').insert(payload).select().single();
    if (error) throw error;
    const novo = data as Associado;
    try {
      // Pré-cadastro da diretoria lança as parcelas do período escolhido
      // (gerarParcelasAssociadoIndividual), sem as automáticas daqui.
      if (opcoes?.gerarParcelasDoCadastro !== false) {
        await gerarMensalidadesDoCadastro(novo.id, novo.valor_mensalidade, novo.dia_vencimento);
      }
    } catch {
      // cadastro não falha por causa das parcelas; a diretoria pode gerar depois
    }
    await registrarNotificacao('amarbn', {
      tipo: 'novo_cadastro', aba: 'associados',
      titulo: `Novo associado — ${novo.nome}`,
      detalhe: `Matrícula ${novo.matricula}${novo.telefone || novo.whatsapp ? ` • ${novo.whatsapp || novo.telefone}` : ''}`,
      pessoa_id: novo.id, identificacao: novo.matricula,
      chave_unica: `novo-associado-${novo.id}`,
    });
    return novo;
  }
  const id = payload.id;
  delete payload.id;
  const { data, error } = await sb.from('associados').update(payload).eq('id', id).select().single();
  if (error) throw error;
  const atualizado = data as Associado;
  await registrarNotificacao('amarbn', {
    tipo: 'alteracao_cadastro', aba: 'associados',
    titulo: `Cadastro alterado — ${atualizado.nome}`,
    detalhe: `Matrícula ${atualizado.matricula} • campos: ${Object.keys(payload).join(', ')}`,
    pessoa_id: atualizado.id, identificacao: atualizado.matricula,
  });
  return atualizado;
}

/** Exclui o associado e todo o seu histórico. O login do associado é removido
 * antes (o vínculo é SET NULL); mensalidades, pagamentos, recibos,
 * carteirinhas e notificações são removidos em cascata pelo banco. */
export async function deleteAssociado(id: string): Promise<void> {
  const sb = requireSupabase();
  const { error: erroUsuarios } = await sb.from('usuarios').delete().eq('associado_id', id);
  if (erroUsuarios) throw erroUsuarios;
  const { error } = await sb.from('associados').delete().eq('id', id);
  if (error) throw error;
}

/** Upload da foto: tenta o Storage (bucket "fotos"); cai para data URL se indisponível. */
export async function uploadFoto(associadoId: string, arquivo: File): Promise<string> {
  const sb = requireSupabase();
  const caminho = `${associadoId}/${Date.now()}-${arquivo.name.replace(/\s+/g, '_')}`;
  const { error } = await sb.storage.from('fotos').upload(caminho, arquivo, { upsert: true });
  if (!error) {
    const { data } = sb.storage.from('fotos').getPublicUrl(caminho);
    return data.publicUrl;
  }
  return await new Promise<string>((resolve, reject) => {
    const leitor = new FileReader();
    leitor.onload = () => resolve(String(leitor.result));
    leitor.onerror = () => reject(new Error('Não foi possível ler a foto.'));
    leitor.readAsDataURL(arquivo);
  });
}

/** Upload da foto do colaborador: tenta o Storage (bucket "fotos"); cai para
 * data URL se indisponível. Espelha uploadFoto, com pasta própria. */
export async function uploadFotoColaborador(colaboradorId: string, arquivo: File): Promise<string> {
  const sb = requireSupabase();
  const caminho = `colaboradores/${colaboradorId}/${Date.now()}-${arquivo.name.replace(/\s+/g, '_')}`;
  const { error } = await sb.storage.from('fotos').upload(caminho, arquivo, { upsert: true });
  if (!error) {
    const { data } = sb.storage.from('fotos').getPublicUrl(caminho);
    return data.publicUrl;
  }
  return await new Promise<string>((resolve, reject) => {
    const leitor = new FileReader();
    leitor.onload = () => resolve(String(leitor.result));
    leitor.onerror = () => reject(new Error('Não foi possível ler a foto.'));
    leitor.readAsDataURL(arquivo);
  });
}

/* ---------------------------- Mensalidades --------------------------- */

export function competenciaAtual(): string {
  const agora = new Date();
  return `${agora.getFullYear()}-${String(agora.getMonth() + 1).padStart(2, '0')}`;
}

/** Parcelas do associado recém-cadastrado (regra de Alex, 13/12/2026):
 * lança do mês do cadastro até dezembro do ano corrente, contando o mês
 * do cadastro. A PRIMEIRA parcela vence no fim do mês do cadastro; as
 * demais vencem dia 10. Sem duplicar competências já lançadas. */
export async function gerarMensalidadesDoCadastro(associadoId: string, valorMensalidade?: number | null, diaVencimento?: number | null): Promise<number> {
  const sb = requireSupabase();
  const config = await getTodasConfigs();
  const valor = valorMensalidade || Number(config.valor_mensalidade || 5);
  const hoje = new Date();
  const ano = hoje.getFullYear();
  const mesCadastro = hoje.getMonth() + 1;
  const linhas = [];
  // Alex (17/12/2026): quem se cadastra antes de 2027 já recebe também
  // as 12 parcelas de 2027 (ano inteiro), sem duplicar as existentes.
  const meses: { ano: number; mes: number }[] = [];
  for (let mes = mesCadastro; mes <= 12; mes++) meses.push({ ano, mes });
  if (ano < 2027) for (let mes = 1; mes <= 12; mes++) meses.push({ ano: 2027, mes });
  for (const { ano: anoParcela, mes } of meses) {
    const competencia = `${anoParcela}-${String(mes).padStart(2, '0')}`;
    const ultimoDia = new Date(anoParcela, mes, 0).getDate();
    const dia = anoParcela === ano && mes === mesCadastro ? ultimoDia : Math.min(Math.max(diaVencimento || 10, 1), 28);
    linhas.push({
      associado_id: associadoId,
      competencia,
      vencimento: `${competencia}-${String(dia).padStart(2, '0')}`,
      valor,
      situacao: 'pendente',
    });
  }
  const { error } = await sb
    .from('mensalidades')
    .upsert(linhas, { onConflict: 'associado_id,competencia', ignoreDuplicates: true });
  if (error) throw error;
  return linhas.length;
}

export async function gerarMensalidades(ano: number, mes: number): Promise<number> {
  const sb = requireSupabase();
  const config = await getTodasConfigs();
  const dia = Number(config.dia_vencimento || 10);
  const competencia = `${ano}-${String(mes).padStart(2, '0')}`;
  const vencimento = `${competencia}-${String(Math.min(dia, 28)).padStart(2, '0')}`;
  const { data: ativos, error } = await sb
    .from('associados')
    .select('id, valor_mensalidade')
    .eq('situacao', 'ativo');
  if (error) throw error;
  const linhas = ((ativos ?? []) as { id: string; valor_mensalidade: number }[]).map((a) => ({
    associado_id: a.id,
    competencia,
    vencimento,
    valor: a.valor_mensalidade || Number(config.valor_mensalidade || 5),
    situacao: 'pendente',
  }));
  if (linhas.length === 0) return 0;
  // Sem duplicar competência: insere ignorando conflitos de (associado_id, competencia).
  const { error: erroInsert } = await sb
    .from('mensalidades')
    .upsert(linhas, { onConflict: 'associado_id,competencia', ignoreDuplicates: true });
  if (erroInsert) throw erroInsert;
  const { count } = await sb
    .from('mensalidades')
    .select('id', { count: 'exact', head: true })
    .eq('competencia', competencia);
  return count ?? linhas.length;
}

/** Gera as mensalidades de `quantidade` meses consecutivos a partir de
 * (anoInicial, mesInicial), para todos os associados ativos, sem duplicar
 * competências já geradas (pagas ou pendentes). Devolve o total de
 * mensalidades confirmadas no período. */
export async function gerarMensalidadesPeriodo(
  anoInicial: number,
  mesInicial: number,
  quantidade: number,
): Promise<number> {
  const qtd = Math.max(1, Math.min(24, Math.floor(quantidade) || 1));
  let total = 0;
  for (let i = 0; i < qtd; i++) {
    const mesAbsoluto = (anoInicial * 12 + (mesInicial - 1)) + i;
    const ano = Math.floor(mesAbsoluto / 12);
    const mes = (mesAbsoluto % 12) + 1;
    total += await gerarMensalidades(ano, mes);
  }
  return total;
}

/** Altera valor e/ou vencimento de uma mensalidade. Só é possível editar
 * mensalidades pendentes ou atrasadas; as pagas ficam travadas (para corrigir
 * uma paga, exclua o pagamento primeiro). */
/** Ano inteiro para TODOS os cadastrados (Alex, 17/12/2026): gera as
 * 12 parcelas (jan–dez) do ano informado para cada associado cadastrado,
 * com o valor predefinido (padrão R$ 5,00) e vencimento no dia do
 * cadastro (padrão dia 10). Sem duplicar: competência já existente —
 * paga, pendente ou com valor de doação alterado — é mantida como está. */
export async function gerarParcelasAnoInteiro(
  ano: number,
  valorPredefinido?: number,
): Promise<{ associados: number; esperadas: number; criadas: number; jaExistiam: number; total: number }> {
  const sb = requireSupabase();
  const config = await getTodasConfigs();
  const valor = valorPredefinido && valorPredefinido > 0
    ? valorPredefinido
    : Number(config.valor_mensalidade || 5);
  const competencias = Array.from({ length: 12 }, (_, i) => `${ano}-${String(i + 1).padStart(2, '0')}`);
  const { data: cadastrados, error } = await sb
    .from('associados')
    .select('id, dia_vencimento');
  if (error) throw error;
  const lista = (cadastrados ?? []) as { id: string; dia_vencimento: number }[];
  const contar = async (): Promise<number> => {
    const { count } = await sb
      .from('mensalidades')
      .select('id', { count: 'exact', head: true })
      .in('competencia', competencias);
    return count ?? 0;
  };
  const antes = await contar();
  const linhas = lista.flatMap((a) => competencias.map((competencia) => ({
    associado_id: a.id,
    competencia,
    vencimento: `${competencia}-${String(Math.min(Math.max(a.dia_vencimento || Number(config.dia_vencimento || 10), 1), 28)).padStart(2, '0')}`,
    valor,
    situacao: 'pendente',
  })));
  if (linhas.length > 0) {
    const { error: erroInsert } = await sb
      .from('mensalidades')
      .upsert(linhas, { onConflict: 'associado_id,competencia', ignoreDuplicates: true });
    if (erroInsert) throw erroInsert;
  }
  const total = await contar();
  return {
    associados: lista.length,
    esperadas: linhas.length,
    criadas: Math.max(0, total - antes),
    jaExistiam: antes,
    total,
  };
}

/** Valor de doação diferente da mensalidade (Alex, 17/12/2026): o
 * associado (ou a diretoria) coloca outro valor ao lado da contribuição
 * do mês; vale para aquela parcela pendente — Pix, carnê, histórico e
 * meta passam a usar o novo valor. Parcela paga fica travada. */
export async function atualizarValorDoacaoMensal(mensalidadeId: string, valor: number): Promise<void> {
  if (!Number.isFinite(valor) || valor <= 0) {
    throw new Error('Informe um valor de doação maior que zero.');
  }
  await updateMensalidade(mensalidadeId, { valor: Math.round(valor * 100) / 100 });
}

export async function updateMensalidade(
  id: string,
  dados: { valor?: number; vencimento?: string },
): Promise<void> {
  const sb = requireSupabase();
  const { data: atual } = await sb.from('mensalidades').select('situacao').eq('id', id).single();
  if ((atual as { situacao?: string } | null)?.situacao === 'pago') {
    throw new Error('Não é possível editar uma contribuição já baixada. Exclua a baixa primeiro.');
  }
  const { error } = await sb.from('mensalidades').update(dados).eq('id', id);
  if (error) throw error;
}

export async function listMensalidades(filtros: {
  associadoId?: string;
  competencia?: string;
  situacao?: string;
}): Promise<Mensalidade[]> {
  const sb = requireSupabase();
  let q = sb
    .from('mensalidades')
    .select('*, associado:associados(*)')
    .order('vencimento', { ascending: true });
  if (filtros.associadoId) q = q.eq('associado_id', filtros.associadoId);
  // Prefixo: o mês escolhido traz também as contribuições avulsas dele.
  if (filtros.competencia) q = q.like('competencia', `${filtros.competencia}%`);
  if (filtros.situacao) q = q.eq('situacao', filtros.situacao);
  const { data, error } = await q;
  if (error) throw error;
  return (data ?? []) as Mensalidade[];
}

/** Exclui a mensalidade. Pagamentos e recibos vinculados são apagados junto. */
export async function deleteMensalidade(id: string): Promise<void> {
  const sb = requireSupabase();
  const { data: pagamentos } = await sb.from('pagamentos').select('id').eq('mensalidade_id', id);
  const ids = (((pagamentos as { id: string }[] | null) ?? []).map((p) => p.id));
  if (ids.length > 0) {
    await sb.from('recibos').delete().in('pagamento_id', ids);
    await sb.from('pagamentos').delete().in('id', ids);
  }
  const { error } = await sb.from('mensalidades').delete().eq('id', id);
  if (error) throw error;
}

/* ----------------------------- Pagamentos ---------------------------- */

export async function registrarPagamento(
  mensalidade: Mensalidade,
  forma: 'dinheiro' | 'pix' | 'transferencia',
  txid: string | null,
  registradoPor: string,
  responsavel: string,
  opcoes?: { valor?: number; dataPagamento?: string; manual?: boolean; observacao?: string },
): Promise<{ pagamento: Pagamento; recibo: Recibo }> {
  const sb = requireSupabase();
  // Não permite baixar duas vezes a mesma contribuição.
  const { data: mensalidadeAtual } = await sb
    .from('mensalidades')
    .select('situacao')
    .eq('id', mensalidade.id)
    .maybeSingle();
  if ((mensalidadeAtual as { situacao?: string } | null)?.situacao === 'pago') {
    throw new Error('Esta contribuição já está baixada.');
  }
  const { data: pagamentoExistente } = await sb
    .from('pagamentos').select('id, valor, forma, data_pagamento').eq('mensalidade_id', mensalidade.id).maybeSingle();
  if (pagamentoExistente) {
    const pe = pagamentoExistente as { valor: number; forma: string; data_pagamento: string };
    throw new Error(`⚠️ ${competenciaLabel(mensalidade.competencia)} já está PAGO${mensalidade.associado?.nome ? ` para ${mensalidade.associado.nome}` : ''} (${brl(pe.valor)} via ${pe.forma} em ${pe.data_pagamento.slice(0, 10).split('-').reverse().join('/')}). Baixa NÃO duplicada — para corrigir, exclua/edite o pagamento anterior.`);
  }
  if (txid && txid.trim()) {
    const { data: txidExistente } = await sb
      .from('pagamentos').select('id').eq('txid', txid.trim()).maybeSingle();
    if (txidExistente) throw new Error('Já existe uma contribuição com este txid/comprovante.');
  }
  const valorPago = opcoes?.valor && opcoes.valor > 0 ? opcoes.valor : mensalidade.valor;
  const agora = opcoes?.dataPagamento
    ? new Date(`${opcoes.dataPagamento.slice(0, 10)}T12:00:00`).toISOString()
    : new Date().toISOString();
  const { data: pagamento, error: erroPag } = await sb
    .from('pagamentos')
    .insert({
      mensalidade_id: mensalidade.id,
      associado_id: mensalidade.associado_id,
      valor: valorPago,
      forma,
      data_pagamento: agora,
      txid,
      registrado_por: registradoPor,
    })
    .select()
    .single();
  if (erroPag) throw erroPag;
  await sb.from('mensalidades').update({ situacao: 'pago' }).eq('id', mensalidade.id);
  const { data: ultimo } = await sb
    .from('recibos')
    .select('numero')
    .order('numero', { ascending: false })
    .limit(1);
  const numero = (((ultimo as { numero: number }[] | null)?.[0]?.numero) ?? 0) + 1;
  const { data: recibo, error: erroRec } = await sb
    .from('recibos')
    .insert({
      numero,
      pagamento_id: (pagamento as Pagamento).id,
      associado_id: mensalidade.associado_id,
      valor: valorPago,
      valor_extenso: valorPorExtenso(valorPago),
      referencia: competenciaLabel(mensalidade.competencia),
      data_pagamento: agora,
      forma,
      txid,
      responsavel,
    })
    .select()
    .single();
  if (erroRec) throw erroRec;
  const associadoNome = mensalidade.associado?.nome;
  await registrarNotificacao('amarbn', {
    tipo: 'baixa_pagamento', aba: 'pagamentos',
    titulo: opcoes?.manual
      ? `Baixa manual de contribuição${associadoNome ? ` — ${associadoNome}` : ''}`
      : `Baixa de contribuição${associadoNome ? ` — ${associadoNome}` : ''}`,
    detalhe: `${competenciaLabel(mensalidade.competencia)} • ${brl(valorPago)} • ${forma} • recibo nº ${String((recibo as Recibo).numero).padStart(4, '0')} liberado para o associado${opcoes?.observacao ? ` • ${opcoes.observacao}` : ''}`,
    pessoa_id: mensalidade.associado_id,
    identificacao: mensalidade.associado?.matricula,
    chave_unica: `baixa-${(pagamento as Pagamento).id}`,
  });
  {
    let pessoa = mensalidade.associado;
    if (!pessoa?.telefone && !pessoa?.whatsapp) {
      const { data } = await sb.from('associados')
        .select('id, nome, matricula, telefone, whatsapp').eq('id', mensalidade.associado_id).maybeSingle();
      if (data) pessoa = data as Associado;
    }
    const numRecibo = String((recibo as Recibo).numero).padStart(4, '0');
    await avisarPessoa('amarbn', {
      pessoa_id: mensalidade.associado_id, nome: pessoa?.nome ?? 'Associado',
      telefone: pessoa?.whatsapp || pessoa?.telefone,
      tipo: 'baixa_pagamento',
      titulo: `✅ Baixa realizada — ${competenciaLabel(mensalidade.competencia)}`,
      detalhe: `${brl(valorPago)} via ${forma} • recibo nº ${numRecibo} liberado em "Meus recibos". Você está em dia neste mês.`,
      mensagemWhats: `Olá, ${(pessoa?.nome ?? '').split(' ')[0]}! Baixa realizada na sua contribuição ${competenciaLabel(mensalidade.competencia)}: ${brl(valorPago)}. Recibo nº ${numRecibo} disponível na sua área do app (Meus recibos): https://amarbn.radionordestefm.com.br Obrigado! 💚`,
      chave_unica: `baixa-pessoa-${(pagamento as Pagamento).id}`,
    });
  }
  return { pagamento: pagamento as Pagamento, recibo: recibo as Recibo };
}

/** Baixa MANUAL de contribuição pela diretoria (Alex, 16/12/2026):
 * associado pagou fora do app (ex.: Adriana Maria) e não informou.
 * Qualquer associado, mês/competência, valor, data e forma. Se a
 * mensalidade do mês ainda não existir, ela é criada já com o valor
 * informado; se existir pendente/atrasada, recebe a baixa; se já
 * estiver paga, recusa para não duplicar. Gera pagamento + recibo,
 * que aparece na área do associado ("Meus recibos"). */
export async function baixarContribuicaoManual(dados: {
  associado: Associado;
  competencia: string; // AAAA-MM
  valor: number;
  dataPagamento: string; // AAAA-MM-DD
  forma: 'dinheiro' | 'pix' | 'transferencia';
  txid?: string | null;
  observacao?: string;
  registradoPor: string;
  responsavel: string;
}): Promise<{ pagamento: Pagamento; recibo: Recibo; mensalidade: Mensalidade }> {
  const sb = requireSupabase();
  const avulsa = /^\d{4}-\d{2}-avulsa-/.test(dados.competencia);
  if (!/^\d{4}-\d{2}$/.test(dados.competencia) && !avulsa) throw new Error('Informe o mês da contribuição.');
  if (!(dados.valor > 0)) throw new Error('Informe um valor maior que zero.');
  if (!dados.dataPagamento) throw new Error('Informe a data da contribuição.');
  const { data: existentes, error: erroExistentes } = await sb
    .from('mensalidades')
    .select('*')
    .eq('associado_id', dados.associado.id)
    .eq('competencia', dados.competencia);
  if (erroExistentes) throw erroExistentes;
  const linhas = (existentes as Mensalidade[] | null) ?? [];
  if (avulsa && linhas.length === 0) throw new Error('Contribuição avulsa não encontrada para este associado.');
  if (linhas.length > 1) {
    throw new Error(`⚠️ Há ${linhas.length} parcelas de ${competenciaLabel(dados.competencia)} para ${dados.associado.nome} (cadastro duplicado). Baixa bloqueada para não duplicar pagamento — a diretoria precisa excluir a parcela repetida antes.`);
  }
  let mensalidade = linhas[0] ?? null;
  if (mensalidade?.situacao === 'pago') {
    throw new Error(`⚠️ ${competenciaLabel(dados.competencia)} já está PAGO para ${dados.associado.nome} (${brl(mensalidade.valor)}). Baixa NÃO duplicada — para corrigir, exclua/edite o pagamento anterior.`);
  }
  if (mensalidade) {
    const { data: pagExistente } = await sb
      .from('pagamentos').select('id, valor, forma, data_pagamento')
      .eq('mensalidade_id', mensalidade.id).maybeSingle();
    if (pagExistente) {
      const pe = pagExistente as { valor: number; forma: string; data_pagamento: string };
      throw new Error(`⚠️ ${competenciaLabel(dados.competencia)} já tem pagamento registrado para ${dados.associado.nome} (${brl(pe.valor)} via ${pe.forma} em ${pe.data_pagamento.slice(0, 10).split('-').reverse().join('/')}), mesmo com a parcela não marcada como paga. Baixa NÃO duplicada.`);
    }
  }
  if (!mensalidade) {
    const dia = Math.min(Math.max(dados.associado.dia_vencimento || 10, 1), 28);
    const { data: criada, error } = await sb
      .from('mensalidades')
      .insert({
        associado_id: dados.associado.id,
        competencia: dados.competencia,
        vencimento: `${dados.competencia}-${String(dia).padStart(2, '0')}`,
        valor: dados.valor,
        situacao: 'pendente',
      })
      .select()
      .single();
    if (error) throw error;
    mensalidade = criada as Mensalidade;
  }
  mensalidade = { ...mensalidade, associado: dados.associado };
  const { pagamento, recibo } = await registrarPagamento(
    mensalidade, dados.forma, dados.txid || null, dados.registradoPor, dados.responsavel,
    { valor: dados.valor, dataPagamento: dados.dataPagamento, manual: true, observacao: dados.observacao },
  );
  return { pagamento, recibo, mensalidade };
}

/* ---- Pré-cadastro, parcelas individuais e avulsa (Alex, 17/12/2026) ----
 * Associado ainda SEM cadastro/acesso no aplicativo: a diretoria faz o
 * pré-cadastro (mesmo padrão do colaborador pendente da grade), lança as
 * parcelas mensais e dá baixa mês a mês. Quando a pessoa criar o acesso
 * (Criar cadastro), o login é vinculado a ESTE cadastro — parcelas
 * abertas, baixas e recibos já estão aqui, sem duplicar pessoa nem
 * parcela (auth.tsx reivindica por CPF, nome+nascimento, nome+telefone
 * ou nome+e-mail). O recibo de cada baixa só existe após a confirmação
 * do recebimento pela diretoria (baixa manual ou confirmação do Pix) e
 * aparece para a pessoa em "Meus recibos" assim que ela ativar. */

/** Ids dos associados que já têm login no aplicativo. Quem não está
 * nesta lista é pré-cadastro da diretoria, aguardando ativação. */
export async function listIdsAssociadosComAcesso(): Promise<Set<string>> {
  const sb = requireSupabase();
  const { data, error } = await sb
    .from('usuarios')
    .select('associado_id')
    .eq('papel', 'associado')
    .not('associado_id', 'is', null);
  if (error) throw error;
  return new Set(
    ((data as { associado_id: string | null }[] | null) ?? [])
      .map((u) => u.associado_id)
      .filter((id): id is string => Boolean(id)),
  );
}

/** Lança as parcelas mensais de UM associado (pré-cadastro ou não), da
 * competência inicial pela quantidade de meses, sem duplicar competência
 * já lançada (paga ou pendente). Devolve quantas competências ficaram
 * confirmadas no período. */
export async function gerarParcelasAssociadoIndividual(dados: {
  associadoId: string;
  competenciaInicial: string; // AAAA-MM
  quantidade: number;
  valor: number;
  diaVencimento?: number;
}): Promise<number> {
  const sb = requireSupabase();
  if (!/^\d{4}-\d{2}$/.test(dados.competenciaInicial)) throw new Error('Informe o mês inicial das parcelas.');
  if (!(dados.valor > 0)) throw new Error('Informe um valor de parcela maior que zero.');
  const qtd = Math.max(1, Math.min(24, Math.floor(dados.quantidade) || 1));
  const [ano, mes] = dados.competenciaInicial.split('-').map(Number);
  const dia = Math.min(Math.max(dados.diaVencimento || 10, 1), 28);
  const linhas = Array.from({ length: qtd }, (_, i) => {
    const absoluto = ano * 12 + (mes - 1) + i;
    const competencia = `${Math.floor(absoluto / 12)}-${String((absoluto % 12) + 1).padStart(2, '0')}`;
    return {
      associado_id: dados.associadoId,
      competencia,
      vencimento: `${competencia}-${String(dia).padStart(2, '0')}`,
      valor: dados.valor,
      situacao: 'pendente',
    };
  });
  const { error } = await sb
    .from('mensalidades')
    .upsert(linhas, { onConflict: 'associado_id,competencia', ignoreDuplicates: true });
  if (error) throw error;
  return linhas.length;
}

/** Contribuição AVULSA individual (Alex, 17/12/2026): parcela extra de um
 * associado só, fora da mensalidade do mês (ex.: cesta, campanha, taxa).
 * Entra como parcela pendente na área dele — ele paga via Pix e informa,
 * ou a diretoria dá baixa — e o recibo só sai após a confirmação.
 * Anti-duplicidade: mesma descrição+valor+vencimento em aberto recusa. */
export async function adicionarContribuicaoAvulsa(dados: {
  associado: Associado;
  descricao: string;
  valor: number;
  vencimento: string; // AAAA-MM-DD
}): Promise<Mensalidade> {
  const sb = requireSupabase();
  const descricao = dados.descricao.trim();
  if (descricao.length < 3) throw new Error('Descreva a contribuição avulsa (ex.: cesta de Natal).');
  if (!(dados.valor > 0)) throw new Error('Informe um valor maior que zero.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dados.vencimento)) throw new Error('Informe o vencimento da contribuição avulsa.');
  const slug = normalizarTexto(descricao)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40) || 'extra';
  const competencia = `${dados.vencimento.slice(0, 7)}-avulsa-${slug}`;
  const { data: existentes } = await sb
    .from('mensalidades')
    .select('*')
    .eq('associado_id', dados.associado.id)
    .like('competencia', `${competencia}%`);
  const daMesmaAvulsa = ((existentes as Mensalidade[] | null) ?? []).filter(
    (m) => m.competencia === competencia
      || new RegExp(`^${competencia.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}-[a-z0-9]{6,}$`).test(m.competencia),
  );
  const iguais = daMesmaAvulsa.filter(
    (m) => Number(m.valor).toFixed(2) === Number(dados.valor).toFixed(2)
      && String(m.vencimento).slice(0, 10) === dados.vencimento,
  );
  if (iguais.some((m) => m.situacao === 'pago')) {
    throw new Error(`⚠️ Esta contribuição avulsa ("${descricao}", ${brl(dados.valor)}, vencimento ${dados.vencimento.split('-').reverse().join('/')}) já está PAGA para ${dados.associado.nome}. Lançamento NÃO duplicado — se for uma nova contribuição de verdade, use uma descrição diferente.`);
  }
  if (iguais.some((m) => m.situacao !== 'pago')) {
    throw new Error('Já existe esta contribuição avulsa em aberto para o associado. Não duplique — dê baixa na parcela existente.');
  }
  // Mesma descrição em outro valor/vencimento, ou já baixada: sufixo novo.
  const competenciaFinal = daMesmaAvulsa.length > 0
    ? `${competencia}-${Date.now().toString(36)}`
    : competencia;
  const { data, error } = await sb
    .from('mensalidades')
    .insert({
      associado_id: dados.associado.id,
      competencia: competenciaFinal,
      vencimento: dados.vencimento,
      valor: dados.valor,
      situacao: 'pendente',
    })
    .select()
    .single();
  if (error) throw error;
  const criada = { ...(data as Mensalidade), associado: dados.associado };
  await registrarNotificacao('amarbn', {
    tipo: 'lancamento_financeiro', aba: 'pagamentos',
    titulo: `Contribuição avulsa lançada — ${dados.associado.nome}`,
    detalhe: `${competenciaLabel(competenciaFinal)} • ${brl(dados.valor)} • vence ${dados.vencimento.split('-').reverse().join('/')} — parcela pendente na área do associado.`,
    pessoa_id: dados.associado.id, identificacao: dados.associado.matricula,
    chave_unica: `avulsa-${criada.id}`,
  });
  await avisarPessoa('amarbn', {
    pessoa_id: dados.associado.id, nome: dados.associado.nome,
    telefone: dados.associado.whatsapp || dados.associado.telefone,
    tipo: 'outro',
    titulo: `💚 ${competenciaLabel(competenciaFinal)}`,
    detalhe: `${brl(dados.valor)} • vencimento ${dados.vencimento.split('-').reverse().join('/')} • pague via Pix na sua área do app e toque em "Notificar contribuição"; o recibo sai após a diretoria confirmar.`,
    mensagemWhats: `Olá, ${dados.associado.nome.split(' ')[0]}! Foi lançada para você na AMARBN: ${competenciaLabel(competenciaFinal)}, ${brl(dados.valor)}, vencimento ${dados.vencimento.split('-').reverse().join('/')}. Você pode pagar pelo app (Contribuição via Pix) e notificar a contribuição. Obrigado! 💚`,
    chave_unica: `avulsa-pessoa-${criada.id}`,
  });
  return criada;
}

/** O nome da pessoa aparece no texto do lançamento/comprovante?
 * Nome completo normalizado contido no texto, ou todas as palavras
 * significativas do nome presentes (ordem trocada/abreviada). */
export function nomeCasaComTexto(nome: string, texto: string): boolean {
  const alvo = normalizarTexto(texto);
  const nomeNorm = normalizarTexto(nome);
  if (!alvo || !nomeNorm) return false;
  const palavras = nomeNorm.split(' ').filter((p) => p.length > 2);
  return alvo.includes(nomeNorm)
    || (palavras.length >= 2 && palavras.every((p) => alvo.includes(p)));
}

export interface AssociadoPendenteIdentificado {
  associado: Associado;
  /** Parcelas em aberto, da mais antiga para a mais nova. */
  pendentes: Mensalidade[];
  /** Parcela sugerida para a baixa (valor igual ao lançamento, ou a mais antiga vencida/aberta). */
  parcelaSugerida: Mensalidade;
}

/** Antes de confirmar um lançamento manual/comprovante de ENTRADA (Alex,
 * 17/12/2026): o texto (descrição/destinatário/pagador) é de um associado
 * com parcela pendente? Identifica para a diretoria baixar a parcela e
 * notificar o associado, em vez de lançar uma entrada genérica no caixa
 * e duplicar a contribuição na prestação. Casa pelo nome completo
 * normalizado contido no texto (ou texto contido no nome, com 2+ palavras). */
export async function identificarAssociadosPendentes(
  texto: string,
  valor?: number,
): Promise<AssociadoPendenteIdentificado[]> {
  const alvo = normalizarTexto(texto);
  if (alvo.length < 5) return [];
  const [associados, mensalidades] = await Promise.all([
    listAssociados(),
    listMensalidades({}),
  ]);
  const pendentesPorAssociado = new Map<string, Mensalidade[]>();
  mensalidades
    .filter((m) => m.situacao !== 'pago')
    .sort((a, b) => a.vencimento.localeCompare(b.vencimento))
    .forEach((m) => {
      const lista = pendentesPorAssociado.get(m.associado_id) ?? [];
      lista.push(m);
      pendentesPorAssociado.set(m.associado_id, lista);
    });
  const identificados: AssociadoPendenteIdentificado[] = [];
  associados.forEach((a) => {
    const pendentes = pendentesPorAssociado.get(a.id) ?? [];
    if (pendentes.length === 0) return;
    const casa = nomeCasaComTexto(a.nome, alvo);
    if (!casa) return;
    const parcelaSugerida = (valor && valor > 0
      ? pendentes.find((m) => Number(m.valor).toFixed(2) === Number(valor).toFixed(2))
      : undefined) ?? pendentes[0];
    identificados.push({ associado: a, pendentes, parcelaSugerida });
  });
  return identificados;
}

/** Edita uma baixa já registrada (valor, data, forma, txid) mantendo o
 * vínculo: pagamento e recibo são atualizados juntos e o associado é
 * notificado. Para trocar a parcela/mês, exclua e refaça a baixa. */
export async function updatePagamento(id: string, dados: {
  valor: number;
  dataPagamento: string; // AAAA-MM-DD
  forma: 'dinheiro' | 'pix' | 'transferencia';
  txid?: string | null;
}): Promise<void> {
  const sb = requireSupabase();
  if (!(dados.valor > 0)) throw new Error('Informe um valor maior que zero.');
  if (!dados.dataPagamento) throw new Error('Informe a data do pagamento.');
  if (dados.txid?.trim()) {
    const { data: outro } = await sb
      .from('pagamentos').select('id').eq('txid', dados.txid.trim()).neq('id', id).maybeSingle();
    if (outro) throw new Error('Já existe outra contribuição com este txid/comprovante.');
  }
  const agora = new Date(`${dados.dataPagamento.slice(0, 10)}T12:00:00`).toISOString();
  const { data: atual } = await sb.from('pagamentos')
    .select('*, mensalidade:mensalidades(competencia), associado:associados(nome, telefone, whatsapp)')
    .eq('id', id).maybeSingle();
  const { error } = await sb.from('pagamentos').update({
    valor: dados.valor,
    data_pagamento: agora,
    forma: dados.forma,
    txid: dados.txid?.trim() || null,
  }).eq('id', id);
  if (error) throw error;
  await sb.from('recibos').update({
    valor: dados.valor,
    valor_extenso: valorPorExtenso(dados.valor),
    data_pagamento: agora,
    forma: dados.forma,
    txid: dados.txid?.trim() || null,
  }).eq('pagamento_id', id);
  const alvo = atual as unknown as {
    associado_id: string;
    mensalidade?: { competencia: string } | null;
    associado?: { nome: string; telefone?: string | null; whatsapp?: string | null } | null;
  } | null;
  if (alvo?.associado_id) {
    const comp = alvo.mensalidade?.competencia ?? '';
    await avisarPessoa('amarbn', {
      pessoa_id: alvo.associado_id, nome: alvo.associado?.nome ?? 'Associado',
      telefone: alvo.associado?.whatsapp || alvo.associado?.telefone,
      tipo: 'outro',
      titulo: `✏️ Baixa corrigida${comp ? ` — ${competenciaLabel(comp)}` : ''}`,
      detalhe: `${brl(dados.valor)} via ${dados.forma} em ${dados.dataPagamento.split('-').reverse().join('/')} • recibo atualizado em "Meus recibos".`,
      mensagemWhats: `Olá, ${(alvo.associado?.nome ?? '').split(' ')[0]}! A baixa da sua contribuição${comp ? ` ${competenciaLabel(comp)}` : ''} foi corrigida pela diretoria: ${brl(dados.valor)} via ${dados.forma}. O recibo atualizado está na sua área do app.`,
      chave_unica: `baixa-editada-${id}-${Date.now()}`,
    });
  }
}

export async function listPagamentos(filtros: {
  associadoId?: string;
  forma?: string;
  competencia?: string;
}): Promise<Pagamento[]> {
  const sb = requireSupabase();
  let q = sb
    .from('pagamentos')
    .select('*, mensalidade:mensalidades(*), associado:associados(*)')
    .order('data_pagamento', { ascending: false });
  if (filtros.associadoId) q = q.eq('associado_id', filtros.associadoId);
  if (filtros.forma) q = q.eq('forma', filtros.forma);
  const { data, error } = await q;
  if (error) throw error;
  let lista = (data ?? []) as Pagamento[];
  if (filtros.competencia) {
    lista = lista.filter((p) => p.mensalidade?.competencia === filtros.competencia);
  }
  return lista;
}

export async function listRecibos(associadoId?: string): Promise<Recibo[]> {
  const sb = requireSupabase();
  let q = sb
    .from('recibos')
    .select('*, associado:associados(*)')
    .order('numero', { ascending: false });
  if (associadoId) q = q.eq('associado_id', associadoId);
  const { data, error } = await q;
  if (error) throw error;
  return (data ?? []) as Recibo[];
}

/** Exclui o pagamento. O recibo vinculado é apagado junto e a mensalidade
 * correspondente volta para 'pendente'. */
export async function deletePagamento(id: string): Promise<void> {
  const sb = requireSupabase();
  const { data } = await sb.from('pagamentos')
    .select('mensalidade_id, associado_id, valor, mensalidade:mensalidades(competencia), associado:associados(nome, telefone, whatsapp)')
    .eq('id', id).maybeSingle();
  const mensalidadeId = (data as { mensalidade_id: string | null } | null)?.mensalidade_id;
  const alvoEstorno = data as unknown as {
    associado_id: string; valor: number;
    mensalidade?: { competencia: string } | null;
    associado?: { nome: string; telefone?: string | null; whatsapp?: string | null } | null;
  } | null;
  await sb.from('recibos').delete().eq('pagamento_id', id);
  const { error } = await sb.from('pagamentos').delete().eq('id', id);
  if (error) throw error;
  if (mensalidadeId) {
    await sb.from('mensalidades').update({ situacao: 'pendente' }).eq('id', mensalidadeId);
  }
  if (alvoEstorno?.associado_id) {
    const comp = alvoEstorno.mensalidade?.competencia ?? '';
    await avisarPessoa('amarbn', {
      pessoa_id: alvoEstorno.associado_id, nome: alvoEstorno.associado?.nome ?? 'Associado',
      telefone: alvoEstorno.associado?.whatsapp || alvoEstorno.associado?.telefone,
      tipo: 'estorno',
      titulo: `↩️ Baixa desfeita${comp ? ` — ${competenciaLabel(comp)}` : ''}`,
      detalhe: `${brl(alvoEstorno.valor)} • a baixa foi desfeita pela diretoria e o mês voltou a ficar pendente.`,
      mensagemWhats: `Olá, ${(alvoEstorno.associado?.nome ?? '').split(' ')[0]}! A baixa da sua contribuição${comp ? ` ${competenciaLabel(comp)}` : ''} (${brl(alvoEstorno.valor)}) foi desfeita e o mês voltou a ficar pendente. Qualquer dúvida, fale com a diretoria.`,
      chave_unica: `estorno-${id}-${Date.now()}`,
    });
  }
}

/** Exclui apenas o recibo. O pagamento continua registrado. */
export async function deleteRecibo(id: string): Promise<void> {
  const sb = requireSupabase();
  const { error } = await sb.from('recibos').delete().eq('id', id);
  if (error) throw error;
}

/* ----------------------------- Carteirinha --------------------------- */

export async function getOuCriarCarteirinha(associadoId: string): Promise<Carteirinha> {
  const sb = requireSupabase();
  const { data } = await sb
    .from('carteirinhas')
    .select('*')
    .eq('associado_id', associadoId)
    .maybeSingle();
  if (data) return data as Carteirinha;
  const codigo = `AMARBN-${associadoId.slice(0, 8).toUpperCase()}-${Date.now().toString(36).toUpperCase()}`;
  const { data: criado, error } = await sb
    .from('carteirinhas')
    .insert({ associado_id: associadoId, codigo, data_emissao: new Date().toISOString().slice(0, 10) })
    .select()
    .single();
  if (error) throw error;
  return criado as Carteirinha;
}

/** Regra de Alex (13/12/2026): associado com 2 ou mais contribuições
 * vencidas em aberto fica INATIVO (e a carteirinha também), até regularizar. */
export function contribuicoesVencidasEmAberto(
  mensalidades: { situacao: string; vencimento: string }[],
): number {
  const hoje = new Date().toISOString().slice(0, 10);
  return mensalidades.filter((m) => m.situacao !== 'pago' && m.vencimento < hoje).length;
}

export function situacaoEfetivaAssociado(
  situacao: string,
  mensalidades: { situacao: string; vencimento: string }[],
): string {
  if (contribuicoesVencidasEmAberto(mensalidades) >= 2) return 'inativo';
  return situacao;
}

export async function validarCarteirinha(
  codigo: string,
): Promise<{ nome: string; matricula: string; situacao: string; situacaoFinanceira: string } | null> {
  const sb = requireSupabase();
  const { data } = await sb
    .from('carteirinhas')
    .select('*, associado:associados(matricula, nome, situacao)')
    .eq('codigo', codigo.trim())
    .maybeSingle();
  if (!data) return null;
  const a = (data as { associado: { matricula: string; nome: string; situacao: string } }).associado;
  const { data: mensalidades } = await sb
    .from('mensalidades')
    .select('situacao, vencimento')
    .eq('associado_id', (data as Carteirinha).associado_id)
    .neq('situacao', 'pago');
  const lista = (mensalidades ?? []) as { situacao: string; vencimento: string }[];
  const inativo = contribuicoesVencidasEmAberto(lista) >= 2;
  return {
    nome: a.nome,
    matricula: a.matricula,
    situacao: inativo ? 'inativo' : a.situacao,
    situacaoFinanceira: inativo
      ? 'inativo — regularizar contribuições em aberto'
      : lista.length > 0 ? 'com pendências' : 'em dia',
  };
}

/** Validação pública do crachá digital do colaborador da rádio: só nome,
 * código, cargo, programa e situação. O código é o do colaborador (ex.: R001). */
export async function validarCrachaColaborador(
  codigo: string,
): Promise<{ nome: string; codigo: string; cargo: string; programa: string; situacao: string } | null> {
  const sb = requireSupabase();
  const { data } = await sb
    .from('radio_colaboradores')
    .select('*, programa:radio_programas(nome)')
    .eq('codigo', codigo.trim().toUpperCase())
    .maybeSingle();
  if (!data) return null;
  const c = data as RadioColaborador;
  return {
    nome: c.nome,
    codigo: c.codigo,
    cargo: c.cargo ?? 'Apresentador / Repórter / Comentarista',
    programa: c.programa?.nome ?? '—',
    situacao: c.situacao,
  };
}

/* ----------------------------- Comunicados --------------------------- */

export async function listComunicados(soAtivos = false): Promise<Comunicado[]> {
  const sb = requireSupabase();
  let q = sb.from('comunicados').select('*').order('data_publicacao', { ascending: false });
  if (soAtivos) q = q.eq('ativo', true);
  const { data, error } = await q;
  if (error) throw error;
  return (data ?? []) as Comunicado[];
}

export async function saveComunicado(
  dados: Partial<Comunicado> & { id?: string },
): Promise<void> {
  const sb = requireSupabase();
  const tituloNorm = String(dados.titulo ?? '').trim().toLowerCase();
  if (tituloNorm) {
    const hoje = new Date().toISOString().slice(0, 10);
    const { data } = await sb.from('comunicados').select('id, titulo, data_publicacao');
    const duplicado = (((data as { id: string; titulo: string; data_publicacao: string }[] | null) ?? []).some(
      (c) => c.id !== dados.id
        && String(c.titulo).trim().toLowerCase() === tituloNorm
        && String(c.data_publicacao).slice(0, 10) === hoje,
    ));
    if (duplicado) throw new Error('Já existe um comunicado com este título publicado hoje.');
  }
  if (dados.id) {
    const { id, ...resto } = dados;
    const { error } = await sb.from('comunicados').update(resto).eq('id', id);
    if (error) throw error;
  } else {
    const { error } = await sb.from('comunicados').insert({
      ...dados,
      data_publicacao: new Date().toISOString(),
      ativo: true,
    });
    if (error) throw error;
  }
}

export async function deleteComunicado(id: string): Promise<void> {
  const sb = requireSupabase();
  const { error } = await sb.from('comunicados').delete().eq('id', id);
  if (error) throw error;
}

/* ------------------------------ Notícias ------------------------------ */

export interface Noticia {
  id: string;
  titulo: string;
  texto: string;
  link?: string | null;
  data_publicacao: string;
  ativo: boolean;
  /** Primeiro nome de quem publicou (exibido no carrossel). */
  autor?: string | null;
  /** Matrícula do associado ou código do colaborador que publicou. */
  autor_ref?: string | null;
  /** Categoria no Portal de Notícias da rádio (opcional; sem ela, o
   * portal deduz a categoria do título e do texto). */
  categoria?: string | null;
  created_at?: string;
}

/** As 10 últimas notícias, mais recentes primeiro. Com `soAtivas`, só as
 * publicadas (ativo) — é o que o carrossel da página inicial exibe. */
export async function listNoticias(soAtivas = false): Promise<Noticia[]> {
  const sb = requireSupabase();
  let q = sb
    .from('noticias')
    .select('*')
    .order('data_publicacao', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(50);
  if (soAtivas) q = q.eq('ativo', true);
  const { data, error } = await q;
  if (error) throw error;
  return (data ?? []) as Noticia[];
}

/** Todas as notícias publicadas (até 200), para o Portal de Notícias
 * da Rádio Nordeste FM, mais recentes primeiro. */
export async function listTodasNoticias(): Promise<Noticia[]> {
  const sb = requireSupabase();
  const { data, error } = await sb
    .from('noticias')
    .select('*')
    .eq('ativo', true)
    .order('data_publicacao', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(200);
  if (error) throw error;
  return (data ?? []) as Noticia[];
}

export async function saveNoticia(dados: Partial<Noticia> & { id?: string }): Promise<void> {
  const sb = requireSupabase();
  if (dados.id) {
    const { id, ...resto } = dados;
    const { error } = await sb.from('noticias').update(resto).eq('id', id);
    if (error) throw error;
  } else {
    const { error } = await sb.from('noticias').insert({
      ...dados,
      ativo: dados.ativo ?? true,
    });
    if (error) throw error;
    if (dados.ativo === false) {
      const ehRadio = /^R\d/i.test(dados.autor_ref ?? '');
      await registrarNotificacao(ehRadio ? 'radio' : 'amarbn', {
        tipo: 'noticia', aba: 'noticias',
        titulo: `Notícia enviada aguardando aprovação${dados.autor ? ` — ${dados.autor}` : ''}`,
        detalhe: dados.titulo ?? '',
        identificacao: dados.autor_ref ?? undefined,
      });
    }
  }
}

export async function deleteNoticia(id: string): Promise<void> {
  const sb = requireSupabase();
  const { error } = await sb.from('noticias').delete().eq('id', id);
  if (error) throw error;
}

/** Notícias enviadas por uma pessoa (associado ou colaborador), para ela
 * ver, editar e excluir as próprias publicações. */
export async function listNoticiasDoAutor(autorRef: string): Promise<Noticia[]> {
  const sb = requireSupabase();
  const { data, error } = await sb
    .from('noticias')
    .select('*')
    .eq('autor_ref', autorRef)
    .order('data_publicacao', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(20);
  if (error) throw error;
  return (data ?? []) as Noticia[];
}

/* ----------------------------- Documentos ---------------------------- */

export async function listDocumentos(): Promise<Documento[]> {
  const sb = requireSupabase();
  const { data, error } = await sb.from('documentos').select('*').order('created_at', { ascending: false });
  if (error) throw error;
  return (data ?? []) as Documento[];
}

export async function saveDocumento(dados: Partial<Documento> & { id?: string }): Promise<void> {
  const sb = requireSupabase();
  const urlNorm = String(dados.url ?? '').trim().toLowerCase();
  if (urlNorm) {
    const { data } = await sb.from('documentos').select('id, url');
    const duplicado = (((data as { id: string; url: string }[] | null) ?? []).some(
      (d) => d.id !== dados.id && String(d.url).trim().toLowerCase() === urlNorm,
    ));
    if (duplicado) throw new Error('Já existe um documento com este link.');
  }
  if (dados.id) {
    const { id, ...resto } = dados;
    const { error } = await sb.from('documentos').update(resto).eq('id', id);
    if (error) throw error;
  } else {
    const { error } = await sb.from('documentos').insert(dados);
    if (error) throw error;
  }
}

export async function deleteDocumento(id: string): Promise<void> {
  const sb = requireSupabase();
  const { error } = await sb.from('documentos').delete().eq('id', id);
  if (error) throw error;
}

/* --------------------------- Administradores ------------------------- */

export async function listAdmins(): Promise<AdminRow[]> {
  const sb = requireSupabase();
  const { data, error } = await sb.from('administradores').select('*').order('nome');
  if (error) throw error;
  return (data ?? []) as AdminRow[];
}

export async function criarAdmin(
  nome: string,
  email: string,
  senhaHash: string,
  nivel: string,
): Promise<void> {
  const sb = requireSupabase();
  const login = email.trim().toLowerCase();
  const { data: existente } = await sb.from('usuarios').select('id').eq('login', login).maybeSingle();
  if (existente) throw new Error('Já existe um acesso da diretoria com este e-mail.');
  const { data: admins } = await sb.from('administradores').select('email');
  if (((admins as { email: string }[] | null) ?? []).some((a) => normalizarEmailDb(a.email) === login)) {
    throw new Error('Já existe um acesso da diretoria com este e-mail.');
  }
  const { data, error } = await sb
    .from('usuarios')
    .insert({ nome, login, senha_hash: senhaHash, papel: 'admin', nivel, ativo: true })
    .select()
    .single();
  if (error) throw error;
  await sb.from('administradores').insert({
    usuario_id: (data as { id: string }).id,
    nome,
    email: login,
    nivel,
    ativo: true,
  });
}

/** Altera o nível de acesso de um diretor (login + registro). Não permite
 * rebaixar o último master ativo. A mudança vale no próximo login dele. */
export async function updateAdminNivel(adminId: string, nivel: string): Promise<void> {
  const sb = requireSupabase();
  const { data: alvo, error: erroBusca } = await sb
    .from('administradores')
    .select('*')
    .eq('id', adminId)
    .maybeSingle();
  if (erroBusca) throw erroBusca;
  if (!alvo) throw new Error('Acesso da diretoria não encontrado.');
  const a = alvo as { usuario_id: string | null; nivel: string };
  if (a.nivel === 'master' && nivel !== 'master') {
    const { data: masters } = await sb
      .from('administradores')
      .select('id')
      .eq('nivel', 'master')
      .eq('ativo', true);
    if ((((masters as { id: string }[] | null) ?? []).length) <= 1) {
      throw new Error('Não é possível rebaixar o último diretor master.');
    }
  }
  if (a.usuario_id) {
    const { error } = await sb.from('usuarios').update({ nivel }).eq('id', a.usuario_id);
    if (error) throw error;
  }
  const { error } = await sb.from('administradores').update({ nivel }).eq('id', adminId);
  if (error) throw error;
}

/** Exclui um administrador (linha em administradores + usuário de login).
 * Nunca permite excluir o próprio usuário logado nem o último master ativo. */
export async function deleteAdmin(adminId: string, usuarioLogadoId: string | null): Promise<void> {
  const sb = requireSupabase();
  const { data: alvo, error: erroBusca } = await sb
    .from('administradores')
    .select('*')
    .eq('id', adminId)
    .maybeSingle();
  if (erroBusca) throw erroBusca;
  if (!alvo) throw new Error('Acesso da diretoria não encontrado.');
  const a = alvo as { usuario_id: string | null; nivel: string };
  if (usuarioLogadoId && a.usuario_id === usuarioLogadoId) {
    throw new Error('Você não pode excluir o seu próprio acesso.');
  }
  if (a.nivel === 'master') {
    const { data: masters } = await sb
      .from('administradores')
      .select('id')
      .eq('nivel', 'master')
      .eq('ativo', true);
    if ((((masters as { id: string }[] | null) ?? []).length) <= 1) {
      throw new Error('Não é possível excluir o último diretor master.');
    }
  }
  if (a.usuario_id) {
    await sb.from('usuarios').delete().eq('id', a.usuario_id);
  }
  const { error } = await sb.from('administradores').delete().eq('id', adminId);
  if (error) throw error;
}


/** Alvo do botão "Alterar senha" do master (Alex, 16/12/2026). */
export interface AlvoRedefinirSenha {
  nome: string;
  /** Login de acesso: matrícula (associado), código R000 (colaborador) ou e-mail (diretoria). */
  login: string;
  papel: 'admin' | 'associado' | 'colaborador_radio';
  usuarioId?: string | null;
  associadoId?: string | null;
  colaboradorId?: string | null;
  nivel?: string | null;
}

/**
 * Redefine a senha de acesso de qualquer pessoa (associado, colaborador
 * da rádio ou diretoria). Se a pessoa ainda não tiver acesso criado,
 * cria o acesso com essa senha. Retorna true se criou, false se só alterou.
 * Só deve ser chamado pela interface do master.
 */
export async function redefinirSenhaAcesso(
  alvo: AlvoRedefinirSenha,
  senhaHash: string,
): Promise<boolean> {
  const sb = requireSupabase();
  const login = alvo.papel === 'admin' ? alvo.login.trim().toLowerCase() : alvo.login.trim();
  let existente: { id: string } | null = null;
  const buscar = async (coluna: string, valor: string) => {
    const { data } = await sb.from('usuarios').select('id').eq(coluna, valor).limit(1);
    return ((data as { id: string }[] | null) ?? [])[0] ?? null;
  };
  if (alvo.usuarioId) existente = await buscar('id', alvo.usuarioId);
  if (!existente && alvo.associadoId) existente = await buscar('associado_id', alvo.associadoId);
  if (!existente && alvo.colaboradorId) existente = await buscar('colaborador_id', alvo.colaboradorId);
  if (!existente) {
    const { data } = await sb
      .from('usuarios')
      .select('id')
      .eq('login', login)
      .eq('papel', alvo.papel)
      .limit(1);
    existente = ((data as { id: string }[] | null) ?? [])[0] ?? null;
  }
  if (existente) {
    const { error } = await sb
      .from('usuarios')
      .update({ senha_hash: senhaHash, ativo: true })
      .eq('id', existente.id);
    if (error) throw error;
    return false;
  }
  const { error } = await sb.from('usuarios').insert({
    nome: alvo.nome,
    login,
    senha_hash: senhaHash,
    papel: alvo.papel,
    nivel: alvo.papel === 'admin' ? (alvo.nivel ?? 'leitura') : null,
    associado_id: alvo.associadoId ?? null,
    colaborador_id: alvo.colaboradorId ?? null,
    ativo: true,
  });
  if (error) throw error;
  return true;
}

/* ------------------------------ Backup ------------------------------- */

export async function exportarBackup(): Promise<Record<string, unknown>> {
  const sb = requireSupabase();
  const tabelas = [
    'associados', 'mensalidades', 'pagamentos', 'recibos', 'carteirinhas',
    'comunicados', 'documentos', 'configuracoes', 'logs_administrativos',
    'radio_programas', 'radio_colaboradores', 'radio_mensalidades',
    'radio_pagamentos', 'radio_financeiro',
  ];
  const resultado: Record<string, unknown> = {
    exportado_em: new Date().toISOString(),
    origem: 'Portal do Associado AMARBN',
  };
  for (const tabela of tabelas) {
    const { data } = await sb.from(tabela).select('*');
    resultado[tabela] = data ?? [];
  }
  return resultado;
}

/* --------------------- Rádio Nordeste FM — Programas ------------------ */

export async function listRadioProgramas(soAtivos = false): Promise<RadioPrograma[]> {
  const sb = requireSupabase();
  let q = sb.from('radio_programas').select('*').order('nome');
  if (soAtivos) q = q.eq('ativo', true);
  const { data, error } = await q;
  if (error) throw error;
  return (data ?? []) as RadioPrograma[];
}

export async function saveRadioPrograma(
  dados: Partial<RadioPrograma> & { id?: string },
): Promise<RadioPrograma> {
  const sb = requireSupabase();
  const payload = { ...dados };
  delete (payload as Record<string, unknown>).created_at;
  const nomeNorm = normalizarTexto(payload.nome);
  if (nomeNorm) {
    const { data } = await sb.from('radio_programas').select('id, nome');
    const duplicado = (((data as { id: string; nome: string }[] | null) ?? []).some(
      (p) => p.id !== payload.id && normalizarTexto(p.nome) === nomeNorm,
    ));
    if (duplicado) throw new Error('Já existe um programa com este nome.');
  }
  if (!payload.id) {
    const { data, error } = await sb.from('radio_programas').insert(payload).select().single();
    if (error) throw error;
    return data as RadioPrograma;
  }
  const id = payload.id;
  delete payload.id;
  const { data, error } = await sb.from('radio_programas').update(payload).eq('id', id).select().single();
  if (error) throw error;
  return data as RadioPrograma;
}

export async function deleteRadioPrograma(id: string): Promise<void> {
  const sb = requireSupabase();
  const { error } = await sb.from('radio_programas').delete().eq('id', id);
  if (error) throw error;
}

/* ------------------- Rádio Nordeste FM — Colaboradores --------------- */

export async function listRadioColaboradores(busca = ''): Promise<RadioColaborador[]> {
  const sb = requireSupabase();
  let q = sb.from('radio_colaboradores').select('*, programa:radio_programas(*)').order('nome');
  if (busca.trim()) q = q.or(`nome.ilike.%${busca}%,codigo.ilike.%${busca}%,cpf.ilike.%${busca}%`);
  const { data, error } = await q;
  if (error) throw error;
  return enriquecerPapelColaboradores((data ?? []) as RadioColaborador[]);
}

export async function getRadioColaborador(id: string): Promise<RadioColaborador | null> {
  const sb = requireSupabase();
  const { data, error } = await sb
    .from('radio_colaboradores')
    .select('*, programa:radio_programas(*)')
    .eq('id', id)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const [enriquecido] = await enriquecerPapelColaboradores([data as RadioColaborador]);
  return enriquecido;
}

export async function proximaCodigoColaborador(): Promise<string> {
  const sb = requireSupabase();
  const { data } = await sb.from('radio_colaboradores').select('codigo').order('codigo', { ascending: false }).limit(1);
  const ultimo = (data as { codigo: string }[] | null)?.[0]?.codigo;
  const numero = ultimo ? parseInt(ultimo.replace(/\D/g, ''), 10) || 0 : 0;
  return `R${String(numero + 1).padStart(3, '0')}`;
}

/** Gera as mensalidades do responsável do mês atual até dezembro do ano
 * corrente: a primeira vence no fim do mês atual e as demais no dia de
 * vencimento. Sem duplicar competência. */
export async function gerarMensalidadesProgramaRadio(colaborador: RadioColaborador): Promise<void> {
  if (!colaborador.valor_mensalidade || colaborador.valor_mensalidade <= 0) return;
  if (!(await colaboradorEhResponsavelFinanceiro(colaborador))) return;
  const sb = requireSupabase();
  const hoje = new Date();
  const ano = hoje.getFullYear();
  const dia = Math.min(colaborador.dia_vencimento || 10, 28);
  const linhas = [];
  for (let mes = hoje.getMonth() + 1; mes <= 12; mes++) {
    const competencia = `${ano}-${String(mes).padStart(2, '0')}`;
    const ultimoDia = new Date(ano, mes, 0).getDate();
    const vencimento = mes === hoje.getMonth() + 1
      ? `${competencia}-${String(ultimoDia).padStart(2, '0')}`
      : `${competencia}-${String(dia).padStart(2, '0')}`;
    linhas.push({
      colaborador_id: colaborador.id,
      competencia,
      vencimento,
      valor: colaborador.valor_mensalidade,
      situacao: 'pendente',
    });
  }
  await sb.from('radio_mensalidades').upsert(linhas, {
    onConflict: 'colaborador_id,competencia',
    ignoreDuplicates: true,
  });
}

/** Virou o ano: gera o ano inteiro (janeiro a dezembro) para cada
 * responsável de programa que já vinha do ano anterior. Chamado ao abrir
 * a área da rádio/diretoria; sem duplicar competência. */
export async function garantirMensalidadesAnoRadio(): Promise<void> {
  const sb = requireSupabase();
  const ano = new Date().getFullYear();
  const { data } = await sb
    .from('radio_colaboradores')
    .select('*')
    .gt('valor_mensalidade', 0)
    .eq('situacao', 'ativo');
  for (const c of ((data ?? []) as RadioColaborador[])) {
    if (!(await colaboradorEhResponsavelFinanceiro(c))) continue;
    const { data: anteriores } = await sb
      .from('radio_mensalidades')
      .select('id')
      .eq('colaborador_id', c.id)
      .like('competencia', `${ano - 1}-%`)
      .limit(1);
    const veioDoAnoAnterior =
      (anteriores?.length ?? 0) > 0 ||
      (c.data_inicio ? Number(c.data_inicio.slice(0, 4)) < ano : false);
    if (!veioDoAnoAnterior) continue;
    const dia = Math.min(c.dia_vencimento || 10, 28);
    const linhas = Array.from({ length: 12 }, (_, i) => {
      const competencia = `${ano}-${String(i + 1).padStart(2, '0')}`;
      return {
        colaborador_id: c.id,
        competencia,
        vencimento: `${competencia}-${String(dia).padStart(2, '0')}`,
        valor: c.valor_mensalidade,
        situacao: 'pendente',
      };
    });
    await sb.from('radio_mensalidades').upsert(linhas, {
      onConflict: 'colaborador_id,competencia',
      ignoreDuplicates: true,
    });
  }
}

export async function saveRadioColaborador(
  dados: Partial<RadioColaborador> & { id?: string },
  opcoes?: {
    /** Papel explícito no programa. Sem informar, deduz do valor:
     * valor > 0 = responsável; valor 0 com programa = agregado. */
    papelPrograma?: 'responsavel' | 'agregado';
    /** Só a diretoria: transfere a responsabilidade de quem já é o
     * responsável para este colaborador (o anterior vira agregado). */
    transferirResponsabilidade?: boolean;
  },
): Promise<RadioColaborador> {
  const sb = requireSupabase();
  const payload = { ...dados };
  delete (payload as Record<string, unknown>).created_at;
  delete (payload as Record<string, unknown>).programa;
  {
    // Anti-duplicidade: CPF, e-mail, código e nome (nome+programa é o
    // caso típico da grade; nome igual em outro programa também é a
    // mesma pessoa e não vira cadastro novo). Edição parcial é
    // conferida com o cadastro atual.
    const { data: todos } = await sb
      .from('radio_colaboradores')
      .select('id, nome, cpf, email, codigo, programa_id, cargo, valor_mensalidade');
    const lista = ((todos as Partial<RadioColaborador>[] | null) ?? []);
    const atual = payload.id ? lista.find((c) => c.id === payload.id) : undefined;
    const efetivo = { ...atual, ...payload };
    const outros = lista.filter((c) => c.id !== payload.id);
    const cpf = somenteDigitos(efetivo.cpf ?? '');
    if (cpf && outros.some((c) => somenteDigitos(c.cpf ?? '') === cpf)) {
      throw new Error('Já existe um colaborador com este CPF.');
    }
    const email = normalizarEmailDb(efetivo.email);
    if (email && outros.some((c) => normalizarEmailDb(c.email) === email)) {
      throw new Error('Já existe um colaborador com este e-mail.');
    }
    if (efetivo.codigo && outros.some((c) => c.codigo === efetivo.codigo)) {
      throw new Error('Já existe um colaborador com este código.');
    }
    const nome = normalizarTexto(efetivo.nome);
    const mesmoNome = nome ? outros.find((c) => normalizarTexto(c.nome) === nome) : undefined;
    if (mesmoNome) {
      throw new Error(
        mesmoNome.programa_id && efetivo.programa_id && mesmoNome.programa_id === efetivo.programa_id
          ? `Já existe um colaborador com este nome neste programa (${mesmoNome.codigo}).`
          : `Já existe um colaborador com este nome (${mesmoNome.codigo}). Edite o cadastro existente em vez de criar outro.`,
      );
    }
  }
  // Responsável x agregado (Alex, 16/12/2026): um programa tem UM
  // responsável pela contribuição. Quem entra no mesmo programa é
  // agregado: sem custo, sem cobrança e sem notificação de
  // contribuição. Se marcar responsável onde já existe um, entra
  // como agregado com aviso — só a diretoria transfere o papel.
  delete (payload as Record<string, unknown>).papel_programa;
  delete (payload as Record<string, unknown>).responsavel_programa_id;
  delete (payload as Record<string, unknown>).responsavel_programa_nome;
  delete (payload as Record<string, unknown>).aviso_papel_programa;
  const { data: atualCompleto } = payload.id
    ? await sb.from('radio_colaboradores').select('*').eq('id', payload.id).maybeSingle()
    : { data: null };
  const atualColab = atualCompleto as RadioColaborador | null;
  const cargoEfetivo = payload.cargo ?? atualColab?.cargo;
  const programaEfetivo = payload.programa_id !== undefined ? payload.programa_id : atualColab?.programa_id;
  const mexeuNoPapel = Boolean(opcoes?.papelPrograma)
    || payload.programa_id !== undefined || payload.valor_mensalidade !== undefined
    || (payload.cargo !== undefined && ehOperadorRadio(payload.cargo));
  let papelDesejado: PapelProgramaColaborador | null = null;
  let responsavelExistente: RadioColaborador | null = null;
  let avisoPapel = '';
  let transferirDe: RadioColaborador | null = null;
  if (ehOperadorRadio(cargoEfetivo)) {
    payload.valor_mensalidade = 0;
    papelDesejado = programaEfetivo ? 'sem_custo' : null;
  } else if (mexeuNoPapel) {
    const valorEfetivo = payload.valor_mensalidade !== undefined
      ? Number(payload.valor_mensalidade || 0) : Number(atualColab?.valor_mensalidade || 0);
    papelDesejado = opcoes?.papelPrograma
      ?? (valorEfetivo > 0 ? 'responsavel' : programaEfetivo ? 'agregado' : 'sem_custo');
    if (papelDesejado === 'responsavel') {
      if (!programaEfetivo) throw new Error('Escolha o programa do qual você é o responsável.');
      if (!(valorEfetivo > 0)) throw new Error('Informe o valor da contribuição mensal do responsável pelo programa.');
      payload.programa_id = programaEfetivo;
      payload.valor_mensalidade = valorEfetivo;
      responsavelExistente = await responsavelDoPrograma(programaEfetivo, payload.id);
      if (responsavelExistente) {
        if (opcoes?.transferirResponsabilidade) {
          transferirDe = responsavelExistente;
        } else {
          papelDesejado = 'agregado';
          payload.valor_mensalidade = 0;
          avisoPapel = `Este programa já tem um responsável pela contribuição (${responsavelExistente.nome}). Você entrou como agregado, sem custo: a responsabilidade é só dele e você não recebe cobrança nem notificação de contribuição.`;
        }
      }
    } else if (papelDesejado === 'agregado') {
      payload.valor_mensalidade = 0;
      if (programaEfetivo) {
        responsavelExistente = await responsavelDoPrograma(programaEfetivo, payload.id);
      }
    } else {
      payload.valor_mensalidade = 0;
    }
  }
  let salvo: RadioColaborador;
  const ehNovo = !payload.id;
  if (!payload.id) {
    payload.codigo = payload.codigo || (await proximaCodigoColaborador());
    const { data, error } = await sb.from('radio_colaboradores').insert(payload).select().single();
    if (error) throw error;
    salvo = data as RadioColaborador;
  } else {
    const id = payload.id;
    delete payload.id;
    const { data, error } = await sb.from('radio_colaboradores').update(payload).eq('id', id).select().single();
    if (error) throw error;
    salvo = data as RadioColaborador;
  }
  // Aplica o papel: registra, cancela cobrança do agregado e, na
  // transferência feita pela diretoria, o anterior vira agregado.
  if (papelDesejado && salvo.programa_id) {
    if (transferirDe) {
      await sb.from('radio_colaboradores')
        .update({ valor_mensalidade: 0 }).eq('id', transferirDe.id);
      await registrarPapelProgramaRadio(transferirDe.id, salvo.programa_id, 'agregado', salvo.id);
      await cancelarCobrancasAgregadoRadio(transferirDe.id).catch(() => undefined);
      await registrarNotificacao('radio', {
        tipo: 'alteracao_cadastro', aba: 'colaboradores',
        titulo: `Responsabilidade do programa transferida — ${salvo.nome}`,
        detalhe: `${transferirDe.nome} virou agregado (sem custo) e ${salvo.nome} passou a ser o responsável pela contribuição do programa.`,
        pessoa_id: salvo.id, identificacao: salvo.codigo,
      });
    }
    await registrarPapelProgramaRadio(
      salvo.id, salvo.programa_id, papelDesejado,
      papelDesejado === 'responsavel' ? salvo.id : responsavelExistente?.id ?? null,
    );
    if (papelDesejado === 'agregado') {
      await cancelarCobrancasAgregadoRadio(salvo.id).catch(() => undefined);
    }
    if (papelDesejado === 'responsavel') {
      // Demais do programa viram agregados apontando p/ o responsável.
      const { data: doPrograma } = await sb.from('radio_colaboradores')
        .select('*').eq('programa_id', salvo.programa_id);
      for (const outro of ((doPrograma ?? []) as RadioColaborador[])) {
        if (outro.id === salvo.id || ehOperadorRadio(outro.cargo)) continue;
        if ((outro.valor_mensalidade ?? 0) > 0) {
          await sb.from('radio_colaboradores').update({ valor_mensalidade: 0 }).eq('id', outro.id);
          await cancelarCobrancasAgregadoRadio(outro.id).catch(() => undefined);
        }
        await registrarPapelProgramaRadio(outro.id, salvo.programa_id, 'agregado', salvo.id);
      }
    }
  } else if (mexeuNoPapel && !salvo.programa_id) {
    await registrarPapelProgramaRadio(salvo.id, null, 'sem_custo', null);
    await cancelarCobrancasAgregadoRadio(salvo.id).catch(() => undefined);
  }
  await registrarNotificacao('radio', {
    tipo: ehNovo ? 'novo_cadastro' : 'alteracao_cadastro', aba: 'colaboradores',
    titulo: ehNovo ? `Novo colaborador — ${salvo.nome}` : `Cadastro alterado — ${salvo.nome}`,
    detalhe: `${salvo.codigo}${salvo.cargo ? ` • ${salvo.cargo}` : ''}${papelDesejado ? ` • ${ROTULOS_PAPEL_PROGRAMA[papelDesejado]}` : ''}${avisoPapel ? ` • ${avisoPapel}` : ''}`,
    pessoa_id: salvo.id, identificacao: salvo.codigo,
    chave_unica: ehNovo ? `novo-colaborador-${salvo.id}` : undefined,
  });
  // Só o responsável gera contribuições (mês atual até dezembro).
  try { await gerarMensalidadesProgramaRadio(salvo); } catch { /* cadastro não falha por isso */ }
  const [enriquecido] = await enriquecerPapelColaboradores([salvo]);
  return avisoPapel ? { ...enriquecido, aviso_papel_programa: avisoPapel } : enriquecido;
}

/** Exclui o colaborador da rádio e todo o seu histórico. O usuário de login
 * é removido antes (o vínculo é SET NULL); mensalidades e pagamentos caem
 * em cascata pelo banco. */
export async function deleteRadioColaborador(id: string): Promise<void> {
  const sb = requireSupabase();
  const { error: erroUsuarios } = await sb.from('usuarios').delete().eq('colaborador_id', id);
  if (erroUsuarios) throw erroUsuarios;
  const { error } = await sb.from('radio_colaboradores').delete().eq('id', id);
  if (error) throw error;
}

/* ------------------- Rádio Nordeste FM — Mensalidades ---------------- */

/** Gera as 12 mensalidades do ano para o colaborador. Na rádio não há valor
 * fixo: quando `valorMensal` é informado ele vale para as 12 mensalidades;
 * sem ele, usa o valor guardado no cadastro do colaborador. */
export async function gerarCarneRadio(colaboradorId: string, ano: number, valorMensal?: number, quantidade = 12): Promise<number> {
  const sb = requireSupabase();
  const colaborador = await getRadioColaborador(colaboradorId);
  if (!colaborador) throw new Error('Colaborador não encontrado.');
  if (!(await colaboradorEhResponsavelFinanceiro(colaborador))) {
    throw new Error(colaborador.responsavel_programa_nome
      ? `${colaborador.nome} é agregado do programa, sem custo. A contribuição é só do responsável (${colaborador.responsavel_programa_nome}); carnê só para ele.`
      : `${colaborador.nome} está sem custo/agregado e não tem contribuição para gerar carnê. Defina o responsável pelo programa primeiro.`);
  }
  const dia = Math.min(colaborador.dia_vencimento || 10, 28);
  const valor = valorMensal !== undefined && valorMensal > 0 ? valorMensal : (colaborador.valor_mensalidade || 0);
  const qtd = Math.max(1, Math.min(12, Math.floor(quantidade) || 12));
  const competencias = Array.from({ length: qtd }, (_, i) => `${ano}-${String(i + 1).padStart(2, '0')}`);
  const linhas = competencias.map((competencia) => ({
    colaborador_id: colaboradorId,
    competencia,
    vencimento: `${competencia}-${String(dia).padStart(2, '0')}`,
    valor,
    situacao: 'pendente',
  }));
  // Sem duplicar competência: insere ignorando conflitos de (colaborador_id, competencia).
  const { error } = await sb
    .from('radio_mensalidades')
    .upsert(linhas, { onConflict: 'colaborador_id,competencia', ignoreDuplicates: true });
  if (error) throw error;
  const { count } = await sb
    .from('radio_mensalidades')
    .select('id', { count: 'exact', head: true })
    .eq('colaborador_id', colaboradorId)
    .in('competencia', competencias);
  return count ?? linhas.length;
}

/** Altera valor e/ou vencimento de uma mensalidade da rádio. Só é possível
 * editar mensalidades pendentes; as pagas ficam travadas (para corrigir uma
 * paga, exclua o pagamento primeiro, o que a volta para pendente). */
export async function updateRadioMensalidade(
  id: string,
  dados: { valor?: number; vencimento?: string },
): Promise<void> {
  const sb = requireSupabase();
  const { data: atual } = await sb.from('radio_mensalidades').select('situacao').eq('id', id).single();
  if ((atual as { situacao?: string } | null)?.situacao === 'pago') {
    throw new Error('Não é possível editar uma contribuição já baixada. Exclua a baixa primeiro.');
  }
  const { error } = await sb.from('radio_mensalidades').update(dados).eq('id', id);
  if (error) throw error;
}

/** Exclui uma mensalidade da rádio. Mensalidades pagas não podem ser
 * excluídas diretamente: exclua o pagamento primeiro (a mensalidade volta
 * para pendente). */
export async function deleteRadioMensalidade(id: string): Promise<void> {
  const sb = requireSupabase();
  const { data: atual } = await sb.from('radio_mensalidades').select('situacao').eq('id', id).single();
  if ((atual as { situacao?: string } | null)?.situacao === 'pago') {
    throw new Error('Não é possível excluir uma contribuição já baixada. Exclua a baixa primeiro.');
  }
  const { error } = await sb.from('radio_mensalidades').delete().eq('id', id);
  if (error) throw error;
}

export async function listRadioMensalidades(filtros: {
  colaboradorId?: string;
  competencia?: string;
  ano?: number;
  situacao?: string;
}): Promise<RadioMensalidade[]> {
  const sb = requireSupabase();
  let q = sb
    .from('radio_mensalidades')
    .select('*, colaborador:radio_colaboradores(*)')
    .order('vencimento', { ascending: true });
  if (filtros.colaboradorId) q = q.eq('colaborador_id', filtros.colaboradorId);
  if (filtros.competencia) q = q.eq('competencia', filtros.competencia);
  if (filtros.ano) q = q.like('competencia', `${filtros.ano}-%`);
  if (filtros.situacao) q = q.eq('situacao', filtros.situacao);
  const { data, error } = await q;
  if (error) throw error;
  return (data ?? []) as RadioMensalidade[];
}

/* ------------------- Rádio Nordeste FM — Pagamentos ------------------ */

export async function registrarPagamentoRadio(
  mensalidade: RadioMensalidade,
  forma: 'dinheiro' | 'pix' | 'transferencia',
  registradoPor: string,
  dataPagamento?: string,
  opcoes?: { valor?: number; manual?: boolean; observacao?: string },
): Promise<RadioPagamento> {
  const sb = requireSupabase();
  {
    const colab = await getRadioColaborador(mensalidade.colaborador_id).catch(() => null);
    if (colab && !(await colaboradorEhResponsavelFinanceiro(colab))) {
      throw new Error(colab.responsavel_programa_nome
        ? `${colab.nome} é agregado, sem custo: a contribuição do programa é só do responsável (${colab.responsavel_programa_nome}).`
        : `${colab.nome} está agregado/sem custo e não tem contribuição para baixar.`);
    }
  }
  // Não permite baixar duas vezes a mesma contribuição.
  const { data: mensalidadeAtual } = await sb
    .from('radio_mensalidades')
    .select('situacao')
    .eq('id', mensalidade.id)
    .maybeSingle();
  if ((mensalidadeAtual as { situacao?: string } | null)?.situacao === 'pago') {
    throw new Error('Esta contribuição já está baixada.');
  }
  const { data: pagamentoExistente } = await sb
    .from('radio_pagamentos').select('id, valor, forma, data_pagamento').eq('mensalidade_id', mensalidade.id).maybeSingle();
  if (pagamentoExistente) {
    const pe = pagamentoExistente as { valor: number; forma: string; data_pagamento: string };
    throw new Error(`⚠️ ${competenciaLabel(mensalidade.competencia)} já está PAGO${mensalidade.colaborador?.nome ? ` para ${mensalidade.colaborador.nome}` : ''} (${brl(pe.valor)} via ${pe.forma} em ${pe.data_pagamento.slice(0, 10).split('-').reverse().join('/')}). Baixa NÃO duplicada.`);
  }
  const agora = dataPagamento ? new Date(`${dataPagamento}T12:00:00`).toISOString() : new Date().toISOString();
  const { data: pagamento, error } = await sb
    .from('radio_pagamentos')
    .insert({
      mensalidade_id: mensalidade.id,
      colaborador_id: mensalidade.colaborador_id,
      valor: opcoes?.valor && opcoes.valor > 0 ? opcoes.valor : mensalidade.valor,
      forma,
      data_pagamento: agora,
      registrado_por: registradoPor,
    })
    .select()
    .single();
  if (error) throw error;
  await sb.from('radio_mensalidades').update({ situacao: 'pago' }).eq('id', mensalidade.id);
  await registrarNotificacao('radio', {
    tipo: 'baixa_pagamento', aba: 'pagamentos',
    titulo: `${opcoes?.manual ? 'Baixa manual de contribuição' : 'Baixa de contribuição'}${mensalidade.colaborador?.nome ? ` — ${mensalidade.colaborador.nome}` : ''}`,
    detalhe: `${competenciaLabel(mensalidade.competencia)} • ${brl(opcoes?.valor && opcoes.valor > 0 ? opcoes.valor : mensalidade.valor)} • ${forma} • recibo liberado para o colaborador${opcoes?.observacao ? ` • ${opcoes.observacao}` : ''}`,
    pessoa_id: mensalidade.colaborador_id,
    identificacao: mensalidade.colaborador?.codigo,
    chave_unica: `baixa-radio-${(pagamento as RadioPagamento).id}`,
  });
  {
    let pessoa = mensalidade.colaborador;
    if (!pessoa?.telefone && !pessoa?.whatsapp) {
      const { data } = await sb.from('radio_colaboradores')
        .select('id, nome, codigo, telefone, whatsapp').eq('id', mensalidade.colaborador_id).maybeSingle();
      if (data) pessoa = data as RadioColaborador;
    }
    const valorBaixa = opcoes?.valor && opcoes.valor > 0 ? opcoes.valor : mensalidade.valor;
    await avisarPessoa('radio', {
      pessoa_id: mensalidade.colaborador_id, nome: pessoa?.nome ?? 'Colaborador',
      telefone: pessoa?.whatsapp || pessoa?.telefone,
      tipo: 'baixa_pagamento',
      titulo: `✅ Baixa realizada — ${competenciaLabel(mensalidade.competencia)}`,
      detalhe: `${brl(valorBaixa)} via ${forma} • recibo da contribuição liberado na sua área. Você está em dia neste mês.`,
      mensagemWhats: `Olá, ${(pessoa?.nome ?? '').split(' ')[0]}! Baixa realizada na sua contribuição ${competenciaLabel(mensalidade.competencia)}: ${brl(valorBaixa)}. O recibo está disponível na sua área do app: https://amarbn.radionordestefm.com.br Obrigado! 📻`,
      chave_unica: `baixa-radio-pessoa-${(pagamento as RadioPagamento).id}`,
    });
  }
  return pagamento as RadioPagamento;
}

/** Baixa MANUAL da doação voluntária do colaborador pela diretoria
 * (Alex, 16/12/2026), mesmo padrão do associado: colaborador pagou
 * fora do app e não informou. Qualquer colaborador/mês/valor/data/
 * forma; cria a competência se não existir, recusa se já paga e o
 * recibo aparece na área do colaborador ("Minhas doações
 * voluntárias — recibos"). Operador de áudio não faz doação. */
export async function baixarDoacaoManualRadio(dados: {
  colaborador: RadioColaborador;
  competencia: string; // AAAA-MM
  valor: number;
  dataPagamento: string; // AAAA-MM-DD
  forma: 'dinheiro' | 'pix' | 'transferencia';
  observacao?: string;
  registradoPor: string;
}): Promise<{ pagamento: RadioPagamento; mensalidade: RadioMensalidade }> {
  const sb = requireSupabase();
  if (dados.colaborador.cargo && /operador/i.test(dados.colaborador.cargo)) {
    throw new Error('Operador de áudio não tem contribuição; a remuneração dele é lançada na aba Remunerações.');
  }
  if (!(await colaboradorEhResponsavelFinanceiro(dados.colaborador))) {
    const atual = await getRadioColaborador(dados.colaborador.id).catch(() => null);
    throw new Error(atual?.responsavel_programa_nome
      ? `${dados.colaborador.nome} é agregado do programa, sem custo. A contribuição é só do responsável (${atual.responsavel_programa_nome}); dê a baixa nele.`
      : `${dados.colaborador.nome} está agregado/sem custo. Para cobrar, a diretoria precisa defini-lo como responsável pelo programa com valor.`);
  }
  if (!/^\d{4}-\d{2}$/.test(dados.competencia)) throw new Error('Informe o mês da contribuição.');
  if (!(dados.valor > 0)) throw new Error('Informe um valor maior que zero.');
  if (!dados.dataPagamento) throw new Error('Informe a data da contribuição.');
  const { data: existentes, error: erroExistentes } = await sb
    .from('radio_mensalidades')
    .select('*')
    .eq('colaborador_id', dados.colaborador.id)
    .eq('competencia', dados.competencia);
  if (erroExistentes) throw erroExistentes;
  const linhas = (existentes as RadioMensalidade[] | null) ?? [];
  if (linhas.length > 1) {
    throw new Error(`⚠️ Há ${linhas.length} parcelas de ${competenciaLabel(dados.competencia)} para ${dados.colaborador.nome} (cadastro duplicado). Baixa bloqueada para não duplicar pagamento.`);
  }
  let mensalidade = linhas[0] ?? null;
  if (mensalidade?.situacao === 'pago') {
    throw new Error(`⚠️ ${competenciaLabel(dados.competencia)} já está PAGO para ${dados.colaborador.nome} (${brl(mensalidade.valor)}). Baixa NÃO duplicada — para corrigir, exclua/edite o pagamento anterior.`);
  }
  if (!mensalidade) {
    const dia = Math.min(Math.max(dados.colaborador.dia_vencimento || 10, 1), 28);
    const { data: criada, error } = await sb
      .from('radio_mensalidades')
      .insert({
        colaborador_id: dados.colaborador.id,
        competencia: dados.competencia,
        vencimento: `${dados.competencia}-${String(dia).padStart(2, '0')}`,
        valor: dados.valor,
        situacao: 'pendente',
      })
      .select()
      .single();
    if (error) throw error;
    mensalidade = criada as RadioMensalidade;
  }
  mensalidade = { ...mensalidade, colaborador: dados.colaborador };
  const pagamento = await registrarPagamentoRadio(
    mensalidade, dados.forma, dados.registradoPor, dados.dataPagamento,
    { valor: dados.valor, manual: true, observacao: dados.observacao },
  );
  return { pagamento, mensalidade };
}

export async function listRadioPagamentos(filtros: {
  colaboradorId?: string;
  forma?: string;
}): Promise<RadioPagamento[]> {
  const sb = requireSupabase();
  let q = sb
    .from('radio_pagamentos')
    .select('*, mensalidade:radio_mensalidades(*), colaborador:radio_colaboradores(*)')
    .order('data_pagamento', { ascending: false });
  if (filtros.colaboradorId) q = q.eq('colaborador_id', filtros.colaboradorId);
  if (filtros.forma) q = q.eq('forma', filtros.forma);
  const { data, error } = await q;
  if (error) throw error;
  return (data ?? []) as RadioPagamento[];
}

/** Exclui o pagamento do colaborador e a mensalidade volta para 'pendente'. */
export async function deleteRadioPagamento(id: string): Promise<void> {
  const sb = requireSupabase();
  const { data } = await sb.from('radio_pagamentos')
    .select('mensalidade_id, colaborador_id, valor, mensalidade:radio_mensalidades(competencia), colaborador:radio_colaboradores(nome, telefone, whatsapp)')
    .eq('id', id).maybeSingle();
  const mensalidadeId = (data as { mensalidade_id: string | null } | null)?.mensalidade_id;
  const alvoEstorno = data as unknown as {
    colaborador_id: string; valor: number;
    mensalidade?: { competencia: string } | null;
    colaborador?: { nome: string; telefone?: string | null; whatsapp?: string | null } | null;
  } | null;
  const { error } = await sb.from('radio_pagamentos').delete().eq('id', id);
  if (error) throw error;
  if (mensalidadeId) {
    await sb.from('radio_mensalidades').update({ situacao: 'pendente' }).eq('id', mensalidadeId);
  }
  if (alvoEstorno?.colaborador_id) {
    const comp = alvoEstorno.mensalidade?.competencia ?? '';
    await avisarPessoa('radio', {
      pessoa_id: alvoEstorno.colaborador_id, nome: alvoEstorno.colaborador?.nome ?? 'Colaborador',
      telefone: alvoEstorno.colaborador?.whatsapp || alvoEstorno.colaborador?.telefone,
      tipo: 'estorno',
      titulo: `↩️ Baixa desfeita${comp ? ` — ${competenciaLabel(comp)}` : ''}`,
      detalhe: `${brl(alvoEstorno.valor)} • a baixa foi desfeita pela diretoria e o mês voltou a ficar pendente.`,
      mensagemWhats: `Olá, ${(alvoEstorno.colaborador?.nome ?? '').split(' ')[0]}! A baixa da sua contribuição${comp ? ` ${competenciaLabel(comp)}` : ''} (${brl(alvoEstorno.valor)}) foi desfeita e o mês voltou a ficar pendente. Qualquer dúvida, fale com a diretoria.`,
      chave_unica: `estorno-radio-${id}-${Date.now()}`,
    });
  }
}

/* ------------------- Rádio Nordeste FM — Financeiro ------------------ */

export async function listRadioFinanceiro(filtros: {
  tipo?: string;
  mes?: string;
}): Promise<RadioLancamento[]> {
  const sb = requireSupabase();
  let q = sb.from('radio_financeiro').select('*').order('data', { ascending: false });
  if (filtros.tipo) q = q.eq('tipo', filtros.tipo);
  if (filtros.mes) {
    // Filtro por mês com intervalo de datas: LIKE não funciona sobre coluna
    // do tipo date no Postgres (operador ~~ não existe para date) e fazia a
    // consulta falhar, deixando a lista vazia.
    const [ano, mesNum] = filtros.mes.split('-').map(Number);
    const inicio = `${filtros.mes}-01`;
    const proximoMes =
      mesNum === 12 ? `${ano + 1}-01-01` : `${ano}-${String(mesNum + 1).padStart(2, '0')}-01`;
    q = q.gte('data', inicio).lt('data', proximoMes);
  }
  const { data, error } = await q;
  if (error) throw error;
  return (data ?? []) as RadioLancamento[];
}

/** Saldo (entradas menos saídas) de todos os lançamentos anteriores a uma
 * data. Usado como saldo inicial do extrato do mês. */
export async function saldoInicialRadio(inicio: string): Promise<number> {
  const sb = requireSupabase();
  const { data, error } = await sb.from('radio_financeiro').select('tipo, valor').lt('data', inicio);
  if (error) throw error;
  return ((data ?? []) as { tipo: string; valor: number }[]).reduce(
    (s, l) => s + (l.tipo === 'entrada' ? Number(l.valor) : -Number(l.valor)),
    0,
  );
}

export async function saveRadioLancamento(
  dados: Partial<RadioLancamento> & { id?: string },
): Promise<RadioLancamento> {
  const sb = requireSupabase();
  const payload = { ...dados };
  delete (payload as Record<string, unknown>).created_at;
  const descricaoNorm = normalizarTexto(payload.descricao);
  const categoriaNorm = normalizarTexto(payload.categoria);
  const referenciaNorm = normalizarTexto(payload.referencia);
  const valorNorm = Number(payload.valor || 0).toFixed(2);
  const dataNorm = String(payload.data ?? '').slice(0, 10);
  if (descricaoNorm && dataNorm) {
    const { data } = await sb.from('radio_financeiro').select('id, tipo, descricao, categoria, valor, data, referencia');
    const duplicado = (((data as { id: string; tipo: string; descricao: string; categoria: string | null; valor: number; data: string; referencia: string | null }[] | null) ?? []).some(
      (l) => l.id !== payload.id
        && l.tipo === payload.tipo
        && normalizarTexto(l.descricao) === descricaoNorm
        && normalizarTexto(l.categoria) === categoriaNorm
        && normalizarTexto(l.referencia) === referenciaNorm
        && Number(l.valor).toFixed(2) === valorNorm
        && String(l.data).slice(0, 10) === dataNorm,
    ));
    if (duplicado) throw new Error('Já existe um lançamento igual a este.');
  }
  const ehNovo = !payload.id;
  let salvo: RadioLancamento;
  if (!payload.id) {
    const { data, error } = await sb.from('radio_financeiro').insert(payload).select().single();
    if (error) throw error;
    salvo = data as RadioLancamento;
  } else {
    const id = payload.id;
    delete payload.id;
    const { data, error } = await sb.from('radio_financeiro').update(payload).eq('id', id).select().single();
    if (error) throw error;
    salvo = data as RadioLancamento;
  }
  // Todo lançamento financeiro da rádio que não seja do Alex notifica
  // a central da diretoria da rádio (manual ou via comprovante).
  if (!ehAlex(salvo.registrado_por)) await registrarNotificacao('radio', {
    tipo: 'lancamento_financeiro', aba: 'financeiro',
    titulo: `${ehNovo ? 'Novo lançamento financeiro' : 'Lançamento financeiro alterado'} — ${salvo.descricao}`,
    detalhe: `${salvo.tipo === 'entrada' ? 'Receita' : 'Despesa'} • ${brl(Number(salvo.valor))} • ${String(salvo.data).slice(0, 10).split('-').reverse().join('/')}${salvo.categoria ? ` • ${salvo.categoria}` : ''} • por ${salvo.registrado_por || 'diretoria'}`,
    chave_unica: ehNovo ? `lanc-radio-${salvo.id}` : undefined,
  });
  return salvo;
}

export async function deleteRadioLancamento(id: string): Promise<void> {
  const sb = requireSupabase();
  const { error } = await sb.from('radio_financeiro').delete().eq('id', id);
  if (error) throw error;
}

export interface ResumoRadioFinanceiro {
  entradas: number;
  saidas: number;
  saldo: number;
  porCategoria: { categoria: string; entradas: number; saidas: number }[];
  porMes: { mes: string; entradas: number; saidas: number }[];
}

/** Resumo da prestação de contas da rádio: totais, por categoria e por mês. */
export async function resumoRadioFinanceiro(ano?: number): Promise<ResumoRadioFinanceiro> {
  const lancamentos = await listRadioFinanceiro({});
  const filtrados = ano
    ? lancamentos.filter((l) => Number(l.data.slice(0, 4)) === ano)
    : lancamentos;
  const entradas = filtrados.filter((l) => l.tipo === 'entrada').reduce((s, l) => s + l.valor, 0);
  const saidas = filtrados.filter((l) => l.tipo === 'saida').reduce((s, l) => s + l.valor, 0);
  const porCategoriaMap = new Map<string, { entradas: number; saidas: number }>();
  const porMesMap = new Map<string, { entradas: number; saidas: number }>();
  filtrados.forEach((l) => {
    const cat = l.categoria?.trim() || 'Sem categoria';
    const atualCat = porCategoriaMap.get(cat) ?? { entradas: 0, saidas: 0 };
    if (l.tipo === 'entrada') atualCat.entradas += l.valor;
    else atualCat.saidas += l.valor;
    porCategoriaMap.set(cat, atualCat);
    const mes = l.data.slice(0, 7);
    const atualMes = porMesMap.get(mes) ?? { entradas: 0, saidas: 0 };
    if (l.tipo === 'entrada') atualMes.entradas += l.valor;
    else atualMes.saidas += l.valor;
    porMesMap.set(mes, atualMes);
  });
  return {
    entradas,
    saidas,
    saldo: entradas - saidas,
    porCategoria: [...porCategoriaMap.entries()]
      .map(([categoria, v]) => ({ categoria, ...v }))
      .sort((a, b) => b.entradas + b.saidas - (a.entradas + a.saidas)),
    porMes: [...porMesMap.entries()]
      .map(([mes, v]) => ({ mes, ...v }))
      .sort((a, b) => a.mes.localeCompare(b.mes)),
  };
}


/* ---------- Apoiadores culturais da Rádio Nordeste FM ---------- */
export interface ApoiadorCultural {
  id: string;
  nome: string;
  valorMensal: number;
  vinculo: 'programa' | 'radio';
  programaId?: string;
  programaNome?: string;
  contato?: string;
  situacao: 'ativo' | 'inativo';
  observacoes?: string;
}
const CHAVE_APOIADORES = 'apoiadores_culturais_radio';
export async function listApoiadores(): Promise<ApoiadorCultural[]> {
  const cfg = await getTodasConfigs();
  try { return JSON.parse(cfg[CHAVE_APOIADORES] || '[]'); } catch { return []; }
}
export async function saveApoiador(dados: Omit<ApoiadorCultural, 'id'> & { id?: string }): Promise<void> {
  const lista = await listApoiadores();
  if (dados.id) {
    const i = lista.findIndex((a) => a.id === dados.id);
    if (i >= 0) lista[i] = { ...dados, id: dados.id };
  } else {
    lista.unshift({ ...dados, id: `ap-${Date.now()}` });
  }
  await saveConfig(CHAVE_APOIADORES, JSON.stringify(lista));
}
export async function deleteApoiador(id: string): Promise<void> {
  const lista = (await listApoiadores()).filter((a) => a.id !== id);
  await saveConfig(CHAVE_APOIADORES, JSON.stringify(lista));
}


/** Assinaturas digitais oficiais com verificação por QR Code:
 * AMARBN = José Maurício Evaristo da Silva, presidente;
 * Rádio Nordeste FM = Alex da Silva Paiva, diretor geral.
 * Regra (Alex, 19/12/2026): declaração e contrato do Diretor Geral
 * Alex Paiva são assinados pela diretoria da AMARBN (José Maurício);
 * documentos dos demais colaboradores, subordinados ao Diretor Geral,
 * mantêm a assinatura de Alex Paiva.
 * Cada documento é registrado uma única vez e o QR leva à página
 * pública de autenticação/veracidade do portal. */
export const ASSINANTE_AMARBN = {
  nome: 'José Maurício Evaristo da Silva',
  cargo: 'Presidente da AMARBN',
} as const;
export const ASSINANTE_RADIO = {
  nome: 'Alex da Silva Paiva',
  cargo: 'Diretor Geral da Rádio Nordeste FM 104,9',
} as const;

export interface AssinaturaDigital {
  id: string;
  documento: string;
  resumo: string;
  assinante: string;
  cargo: string;
  hash: string;
  assinado_em: string;
}

const CHAVE_ASSINATURAS = 'assinaturas_digitais';

export async function registrarAssinaturaDigital(
  documento: string,
  resumo: string,
  assinante: string = ASSINANTE_RADIO.nome,
  cargo: string = ASSINANTE_RADIO.cargo,
): Promise<AssinaturaDigital> {
  const assinado_em = new Date().toISOString();
  // Sem o instante no hash: regerar o mesmo documento reaproveita a
  // mesma assinatura/QR, sem duplicar o registro de autenticação.
  const base = `${documento}|${resumo}|${assinante}|${cargo}`;
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(base));
  const hash = Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
  const assinatura: AssinaturaDigital = {
    id: hash.slice(0, 16).toUpperCase(),
    documento, resumo,
    assinante,
    cargo,
    hash, assinado_em,
  };
  try {
    const bruto = await getConfig(CHAVE_ASSINATURAS);
    const lista = JSON.parse(bruto || '[]') as AssinaturaDigital[];
    const existente = lista.find((a) => a.id === assinatura.id);
    if (existente) return existente;
    lista.unshift(assinatura);
    await saveConfig(CHAVE_ASSINATURAS, JSON.stringify(lista.slice(0, 500)));
  } catch { /* PDF sai mesmo se o registro falhar; QR mostra o código */ }
  return assinatura;
}

export async function validarAssinaturaDigital(id: string): Promise<AssinaturaDigital | null> {
  const bruto = await getConfig(CHAVE_ASSINATURAS);
  try {
    const lista = JSON.parse(bruto || '[]') as AssinaturaDigital[];
    return lista.find((a) => a.id.toUpperCase() === id.trim().toUpperCase()) ?? null;
  } catch { return null; }
}

/* ------- Comprovantes de receita/despesa (Alex, 15/12/2026) ------- */
/* O comprovante enviado na diretoria fica no bucket "fotos", pasta
 * comprovantes/<origem>/, e o vínculo com o lançamento fica em JSON na
 * tabela configuracoes (sem migração SQL), separado por origem para
 * manter AMARBN e Rádio totalmente separados. */

export interface ComprovanteFinanceiro {
  id: string;
  origem: 'amarbn' | 'radio';
  lancamento_id: string;
  url: string;
  nome_arquivo: string;
  tipo: 'entrada' | 'saida';
  valor: number;
  data: string;
  descricao?: string;
  /** Informação principal (Alex, 15/12/2026): destinatário do valor. */
  destinatario?: string;
  /** Informação principal: o que foi comprado/pago ou creditado. */
  item?: string;
  registrado_por?: string;
  registrado_por_id?: string;
  /** Tamanho do arquivo arquivado (imagem comprimida em baixa qualidade). */
  tamanho_kb?: number;
  comprimido?: boolean;
  criado_em: string;
}

const CHAVE_COMPROVANTES = 'comprovantes_financeiro';

export async function listComprovantes(origem: 'amarbn' | 'radio'): Promise<ComprovanteFinanceiro[]> {
  const bruto = await getConfig(CHAVE_COMPROVANTES);
  try {
    const lista = JSON.parse(bruto || '[]') as ComprovanteFinanceiro[];
    return Array.isArray(lista) ? lista.filter((c) => c.origem === origem) : [];
  } catch { return []; }
}

export async function uploadComprovante(origem: 'amarbn' | 'radio', arquivo: File): Promise<string> {
  const sb = requireSupabase();
  const nome = arquivo.name.replace(/[^\w.\-]+/g, '_');
  const caminho = `comprovantes/${origem}/${Date.now()}-${nome}`;
  const { error } = await sb.storage.from('fotos').upload(caminho, arquivo, { upsert: true, contentType: arquivo.type || undefined });
  if (error) throw new Error('Não foi possível armazenar o comprovante. Tente novamente.');
  const { data } = sb.storage.from('fotos').getPublicUrl(caminho);
  return data.publicUrl;
}

export async function vincularComprovante(dados: Omit<ComprovanteFinanceiro, 'id' | 'criado_em'>): Promise<ComprovanteFinanceiro> {
  const bruto = await getConfig(CHAVE_COMPROVANTES);
  let lista: ComprovanteFinanceiro[] = [];
  try { lista = JSON.parse(bruto || '[]') as ComprovanteFinanceiro[]; } catch { lista = []; }
  const duplicado = lista.some((c) => c.origem === dados.origem && (
    (dados.lancamento_id && c.lancamento_id === dados.lancamento_id && c.url === dados.url)
    || (c.tipo === dados.tipo
      && Number(c.valor).toFixed(2) === Number(dados.valor).toFixed(2)
      && String(c.data).slice(0, 10) === String(dados.data).slice(0, 10)
      && normalizarTexto(c.destinatario) === normalizarTexto(dados.destinatario)
      && normalizarTexto(c.item || c.descricao) === normalizarTexto(dados.item || dados.descricao)
      && normalizarTexto(c.nome_arquivo) === normalizarTexto(dados.nome_arquivo))
  ));
  if (duplicado) throw new Error('Este comprovante já foi lançado neste caixa. Não foi duplicado.');
  const novo: ComprovanteFinanceiro = { ...dados, id: `comp-${Date.now()}`, criado_em: new Date().toISOString() };
  await saveConfig(CHAVE_COMPROVANTES, JSON.stringify([novo, ...lista]));
  if (!ehAlex(dados.registrado_por)) await registrarNotificacao(dados.origem, {
    tipo: 'comprovante', aba: dados.origem === 'amarbn' ? 'prestacao' : 'financeiro',
    titulo: `Comprovante lançado — ${dados.destinatario || dados.descricao || 'financeiro'}`,
    detalhe: `${dados.tipo === 'entrada' ? 'Receita' : 'Despesa'} • ${brl(dados.valor)}${dados.item ? ` • ${dados.item}` : ''}${dados.registrado_por ? ` • por ${dados.registrado_por}` : ''}`,
    chave_unica: `comprovante-${novo.id}`,
  });
  return novo;
}


/** Edita destinatário/item/descrição de um comprovante arquivado. */
export async function updateComprovante(
  id: string,
  dados: string | { descricao: string; destinatario?: string; item?: string },
): Promise<void> {
  const bruto = await getConfig(CHAVE_COMPROVANTES);
  let lista: ComprovanteFinanceiro[] = [];
  try { lista = JSON.parse(bruto || '[]') as ComprovanteFinanceiro[]; } catch { lista = []; }
  const patch = typeof dados === 'string'
    ? { descricao: dados.trim() }
    : {
        descricao: dados.descricao.trim(),
        destinatario: dados.destinatario?.trim() || undefined,
        item: dados.item?.trim() || undefined,
      };
  await saveConfig(CHAVE_COMPROVANTES, JSON.stringify(
    lista.map((c) => (c.id === id ? { ...c, ...patch } : c)),
  ));
}

/** Exclui um comprovante do arquivo (registro + arquivo no bucket).
 * O lançamento no caixa NÃO é apagado — só o anexo. */
export async function deleteComprovante(id: string): Promise<void> {
  const bruto = await getConfig(CHAVE_COMPROVANTES);
  let lista: ComprovanteFinanceiro[] = [];
  try { lista = JSON.parse(bruto || '[]') as ComprovanteFinanceiro[]; } catch { lista = []; }
  const alvo = lista.find((c) => c.id === id);
  await saveConfig(CHAVE_COMPROVANTES, JSON.stringify(lista.filter((c) => c.id !== id)));
  if (alvo) {
    const marca = '/storage/v1/object/public/fotos/';
    const i = alvo.url.indexOf(marca);
    if (i >= 0) {
      const caminho = decodeURIComponent(alvo.url.slice(i + marca.length));
      await requireSupabase().storage.from('fotos').remove([caminho]).catch(() => undefined);
    }
  }
}

/* ------- Quem pode enviar comprovantes (Alex, 15/12/2026) ------- */
/* Alex (master) escolhe quais diretores podem enviar comprovantes para
 * o caixa do financeiro, por lado (AMARBN/Rádio separados). Master e
 * financeiro do lado já têm acesso automático; a lista guarda os
 * diretores liberados além deles (ids de usuarios). JSON em
 * configuracoes, sem migração SQL. */

const CHAVE_ACESSO_COMPROVANTES = 'comprovantes_acesso';

export type AcessoComprovantes = { amarbn: string[]; radio: string[] };

export async function getAcessoComprovantes(): Promise<AcessoComprovantes> {
  const bruto = await getConfig(CHAVE_ACESSO_COMPROVANTES);
  try {
    const v = JSON.parse(bruto || '{}') as Partial<AcessoComprovantes>;
    return {
      amarbn: Array.isArray(v.amarbn) ? v.amarbn : [],
      radio: Array.isArray(v.radio) ? v.radio : [],
    };
  } catch { return { amarbn: [], radio: [] }; }
}

export async function saveAcessoComprovantes(origem: 'amarbn' | 'radio', usuarioIds: string[]): Promise<void> {
  const atual = await getAcessoComprovantes();
  await saveConfig(CHAVE_ACESSO_COMPROVANTES, JSON.stringify({ ...atual, [origem]: usuarioIds }));
}

/* ------- Importação da grade oficial (Alex, 16/12/2026) -------
 * Programas e apresentadores de radionordestefm.com/programacao
 * (conferido em 16/12/2026). Idempotente: rodar de novo não duplica
 * programa nem colaborador. Quem já existe não é alterado. Novo entra
 * PENDENTE (situacao 'inativo', valor 0, sem CPF/e-mail/telefone/senha
 * inventados) até completar o cadastro — ao criar o acesso com CPF, o
 * cadastro pendente é completado em vez de criar outro (auth.tsx).
 * Programas sem apresentador nomeado (Programação Livre, A Voz do
 * Brasil, Câmara, missas, AA etc.) não viram colaborador. */
export const GRADE_RADIO_NORDESTE: {
  programa: string;
  apresentadores: string[];
  grade: string;
}[] = [
  { programa: 'Forró da Nossa Gente', apresentadores: ['Isac Melo'], grade: 'seg–sex 05:00' },
  { programa: 'Jornal da Comunidade', apresentadores: ['Albert Minuto', 'Paula Duarte', 'Germano Ferreira'], grade: 'seg–sex 07:00' },
  { programa: 'Manhã da Gente', apresentadores: ['Germano Ferreira'], grade: 'seg–sex 08:30' },
  { programa: 'Resenha Esportiva', apresentadores: ['Hilton Santos', 'Alberto Nascimento'], grade: 'seg/qua/qui/sex 11:00 Hilton Santos; ter 11:00 Alberto Nascimento' },
  { programa: 'Na Fonte do Improviso', apresentadores: ['Cícero Felipe'], grade: 'seg/qua/sex 16:00' },
  { programa: 'Caminhando com Maria', apresentadores: ['Ivanildo Clementino'], grade: 'seg 17:00' },
  { programa: 'Raio de Luz', apresentadores: ['Cosme da Silva'], grade: 'ter/qua/qui 15:00' },
  { programa: 'Terço das Santas Chagas', apresentadores: ['Luciano Junior'], grade: 'ter 18:00' },
  { programa: 'Terço dos Homens', apresentadores: ['Josafá'], grade: 'qua 18:00, com Josafá e Luciano (site só traz o primeiro nome; confirmar se Luciano é Luciano Junior)' },
  { programa: 'Programa Itinerante na Comunidade', apresentadores: ['Márcio Cuiabá'], grade: 'sex 12:00' },
  { programa: 'Testemunhando a Fé', apresentadores: ['Adão Benício'], grade: 'sex 17:00' },
  { programa: 'Na Construção da Cidadania', apresentadores: ['Sebastião Santos'], grade: 'sáb 07:00' },
  { programa: 'Bregaiada do Boydhega', apresentadores: ['Mauricio Evaristo'], grade: 'sáb 11:00' },
  { programa: 'Tapete Rosa', apresentadores: ['Claudiana Antunes'], grade: 'sáb e dom 14:00' },
  { programa: 'Expressão Cultural', apresentadores: ['Camaleoa'], grade: 'dom 12:00 (nome artístico no site; confirmar nome completo)' },
];

/** Nome da grade -> nome já cadastrado da mesma pessoa (não duplicar). */
const ALIASES_GRADE: Record<string, string> = {
  'germano ferreira': 'jose germano ferreira bernardino',
  'claudiana antunes': 'claudiana raimunda de souza',
  // Paula já é associada (matrícula 0004): nunca criar outra pessoa.
  'paula duarte': 'paula cristina duarte dias',
};

/** Nome comparável da grade: resolve apelido/nome curto para o nome já
 * cadastrado (Paula Duarte = Paula Cristina Duarte Dias etc.). */
export function nomeCanonicoGrade(nome?: string | null): string {
  const n = normalizarTexto(nome);
  return ALIASES_GRADE[n] ?? n;
}

export interface CadastroDirecaoColaborador {
  origem: 'colaborador' | 'associado';
  nome: string;
  identificacao: string;
  programaNome: string | null;
  jaTemAcesso: boolean;
}

/** Ao tentar criar cadastro de colaborador, reconhece quem a direção já
 * cadastrou (pendente da grade, colaborador sem senha ou associada como
 * a Paula) para a tela pedir só a senha, sem duplicar a pessoa. Não
 * devolve CPF/e-mail/telefone. */
export async function verificarCadastroDirecaoColaborador(
  nome: string,
  programaId?: string,
): Promise<CadastroDirecaoColaborador | null> {
  const sb = requireSupabase();
  const canonico = nomeCanonicoGrade(nome);
  if (!canonico) return null;
  const [colaboradores, associados, programas, usuarios] = await Promise.all([
    listRadioColaboradores(),
    listAssociados(),
    listRadioProgramas(),
    sb.from('usuarios').select('colaborador_id, associado_id, papel'),
  ]);
  const programaSel = programas.find((p) => p.id === programaId) ?? null;
  const programasDaGrade = GRADE_RADIO_NORDESTE
    .filter((g) => g.apresentadores.some((a) => nomeCanonicoGrade(a) === canonico))
    .map((g) => normalizarTexto(g.programa));
  const programaConfere = (programaIdCadastro?: string | null) => {
    if (!programaSel) return true;
    if (programaIdCadastro === programaSel.id) return true;
    return programasDaGrade.includes(normalizarTexto(programaSel.nome));
  };
  const listaUsuarios = ((usuarios.data as { colaborador_id: string | null; associado_id: string | null; papel: string }[] | null) ?? []);
  const colaborador = colaboradores.find(
    (c) => nomeCanonicoGrade(c.nome) === canonico && programaConfere(c.programa_id),
  );
  if (colaborador) {
    return {
      origem: 'colaborador',
      nome: colaborador.nome,
      identificacao: colaborador.codigo,
      programaNome: colaborador.programa?.nome ?? programaSel?.nome ?? null,
      jaTemAcesso: listaUsuarios.some(
        (u) => u.papel === 'colaborador_radio' && u.colaborador_id === colaborador.id,
      ),
    };
  }
  const associado = associados.find((a) => nomeCanonicoGrade(a.nome) === canonico);
  if (associado && programaConfere(null)) {
    return {
      origem: 'associado',
      nome: associado.nome,
      identificacao: associado.matricula,
      programaNome: programaSel?.nome ?? null,
      jaTemAcesso: false,
    };
  }
  return null;
}

export interface RelatorioImportacaoGrade {
  programasCriados: string[];
  programasExistentes: string[];
  colaboradoresCriados: string[];
  colaboradoresExistentes: string[];
}

export async function importarGradeRadioNordeste(): Promise<RelatorioImportacaoGrade> {
  const relatorio: RelatorioImportacaoGrade = {
    programasCriados: [], programasExistentes: [],
    colaboradoresCriados: [], colaboradoresExistentes: [],
  };
  const programasPorNome = new Map<string, RadioPrograma>();
  for (const p of await listRadioProgramas()) {
    programasPorNome.set(normalizarTexto(p.nome), p);
  }
  for (const item of GRADE_RADIO_NORDESTE) {
    const chave = normalizarTexto(item.programa);
    if (programasPorNome.has(chave)) {
      relatorio.programasExistentes.push(item.programa);
    } else {
      const criado = await saveRadioPrograma({
        nome: item.programa,
        descricao: `Grade oficial radionordestefm.com — ${item.grade}`,
        ativo: true,
      });
      programasPorNome.set(chave, criado);
      relatorio.programasCriados.push(item.programa);
    }
  }
  const existentes = await listRadioColaboradores();
  const porNome = new Map(existentes.map((c) => [nomeCanonicoGrade(c.nome), c]));
  const associados = await listAssociados();
  const associadoPorNome = new Map(associados.map((a) => [nomeCanonicoGrade(a.nome), a]));
  const vistos = new Set<string>();
  for (const item of GRADE_RADIO_NORDESTE) {
    for (const nome of item.apresentadores) {
      const chave = normalizarTexto(nome);
      if (vistos.has(chave)) continue;
      vistos.add(chave);
      const jaExiste = porNome.get(nomeCanonicoGrade(nome));
      if (jaExiste) {
        relatorio.colaboradoresExistentes.push(`${nome} (${jaExiste.codigo})`);
        continue;
      }
      // Já cadastrada como associada (Paula Duarte, matrícula 0004):
      // não duplicar a pessoa; o vínculo de colaboradora nasce quando
      // ela ativar o acesso, reaproveitando os dados já cadastrados.
      const jaAssociado = associadoPorNome.get(nomeCanonicoGrade(nome));
      if (jaAssociado) {
        relatorio.colaboradoresExistentes.push(
          `${nome} (já associada, matrícula ${jaAssociado.matricula}; não duplicar)`,
        );
        continue;
      }
      const programasDaPessoa = GRADE_RADIO_NORDESTE
        .filter((g) => g.apresentadores.some((a) => normalizarTexto(a) === chave))
        .map((g) => `${g.programa} (${g.grade})`)
        .join('; ');
      const criado = await saveRadioColaborador({
        nome,
        cargo: 'Apresentador / Repórter / Comentarista',
        programa_id: programasPorNome.get(normalizarTexto(item.programa))?.id ?? null,
        valor_mensalidade: 0,
        dia_vencimento: 10,
        situacao: 'inativo',
        observacoes: `Cadastro pendente criado da grade oficial radionordestefm.com em 16/12/2026. `
          + `Programas: ${programasDaPessoa}. Restante em branco para a pessoa preencher após criar a senha; `
          + 'sem senha criada.',
      });
      porNome.set(nomeCanonicoGrade(nome), criado);
      relatorio.colaboradoresCriados.push(`${nome} (${criado.codigo})`);
    }
  }
  return relatorio;
}
