/** Níveis de acesso da diretoria (campo `nivel` de usuarios/administradores).
 * Regra de Alex (13/12/2026): o FINANCEIRO e os RELATÓRIOS só existem para
 * quem ele liberar expressamente, escolhendo um nível que os inclua
 * ('financeiro', 'relatorio_simples' ou 'relatorio_completo'). Para todos os
 * outros — inclusive 'admin' (Diretoria), 'leitura', nível nulo ou
 * desconhecido — as áreas financeiras e de relatórios simplesmente não
 * aparecem. Só o 'master' (Alex) tem acesso total. */

export const NIVEIS_ACESSO = [
  { valor: 'admin', rotulo: 'Diretoria — associados, comunicados e notícias (SEM financeiro e SEM relatórios)' },
  { valor: 'financeiro', rotulo: 'Financeiro da AMARBN — mensalidades, pagamentos e recibos (sem acesso ao financeiro da rádio)' },
  { valor: 'diretoria_radio', rotulo: 'Diretoria da Rádio — programas e colaboradores da rádio, SEM financeiro e SEM acesso à AMARBN' },
  { valor: 'financeiro_radio', rotulo: 'Financeiro da Rádio — financeiro, pagamentos e prestação de contas da rádio (sem acesso à AMARBN)' },
  { valor: 'apoiadores_radio', rotulo: 'Apoiadores culturais da Rádio — só a aba de apoiadores (liberado por Alex)' },
  { valor: 'cadastro', rotulo: 'Só cadastro — associados, com edição' },
  { valor: 'relatorio_simples', rotulo: 'Só relatório simples — associados, mensalidades e inadimplência' },
  { valor: 'relatorio_completo', rotulo: 'Relatório completo — todos os relatórios e declarações' },
  { valor: 'leitura', rotulo: 'Somente leitura — painel e associados, sem financeiro/relatórios' },
] as const;

/** Acessos totalmente separados (regra de Alex, 13/12/2026): diretoria da
 * rádio só entra pela rádio; diretoria da AMARBN só entra pela AMARBN.
 * Só o master (Alex) entra nos dois. */
export const NIVEIS_RADIO = ['diretoria_radio', 'financeiro_radio', 'apoiadores_radio'];
export function podeEntrarPor(nivel: string | null | undefined, origem: 'amarbn' | 'radio'): boolean {
  if (nivel === 'master') return true;
  const ehRadio = NIVEIS_RADIO.includes(nivel ?? '');
  return origem === 'radio' ? ehRadio : !ehRadio;
}

export function rotuloNivel(nivel: string | null | undefined): string {
  if (!nivel) return 'Sem nível definido — acesso restrito';
  if (nivel === 'master') return 'Master — acesso total';
  return NIVEIS_ACESSO.find((n) => n.valor === nivel)?.rotulo ?? nivel;
}

/** Acesso ao financeiro (mensalidades, pagamentos, recibos e financeiro da
 * rádio): só master ou quem Alex liberou com o nível 'financeiro'. */
export function podeVerFinanceiro(nivel: string | null | undefined): boolean {
  return nivel === 'master' || nivel === 'financeiro';
}

/** Acesso ao financeiro da RÁDIO (separado do da AMARBN, regra de Alex em
 * 13/12/2026): só master ou quem ele liberou com 'financeiro_radio'. Quem
 * entra pela diretoria da AMARBN não vê o financeiro da rádio, e vice-versa. */
export function podeVerFinanceiroRadio(nivel: string | null | undefined): boolean {
  return nivel === 'master' || nivel === 'financeiro_radio';
}

/** Acesso aos relatórios e prestação de contas: só master ou quem Alex
 * liberou com nível de relatório. */
/** Apoiadores culturais: só Alex (master) ou quem ele liberar. */
export function podeVerApoiadores(nivel: string | null | undefined): boolean {
  return nivel === 'master' || nivel === 'apoiadores_radio';
}

export function podeVerRelatorios(nivel: string | null | undefined): boolean {
  return nivel === 'master' || nivel === 'relatorio_simples' || nivel === 'relatorio_completo';
}

/** Quais abas da Diretoria o nível pode ver. */
export function podeVerAba(nivel: string | null | undefined, aba: string): boolean {
  // A área/financeiro da Rádio Nordeste não aparece no login da AMARBN:
  // só entrando pela Rádio Nordeste (regra de Alex, 13/12/2026).
  if (aba === 'radio') return false;
  // Minha área (Alex, 16/12/2026): diretor da associação acessa a
  // própria área de associado sem novo login, em qualquer nível.
  if (aba === 'minha-area') return nivel !== 'financeiro_radio' && nivel !== 'diretoria_radio' && nivel !== 'apoiadores_radio';
  switch (nivel) {
    case 'master':
      return true;
    case 'admin':
      // Diretoria: gestão geral, mas financeiro e relatórios não existem
      // para ela, salvo liberação expressa de Alex mudando o nível.
      // Enquetes: a diretoria avalia, libera a votação e publica o resultado.
      return ['notificacoes', 'associados', 'comunicados', 'noticias', 'enquetes', 'arquivo'].includes(aba);
    case 'financeiro':
      // Financeiro da AMARBN apenas: sem aba da rádio.
      return ['painel', 'dashboard', 'historico', 'notificacoes', 'mensalidades', 'pagamentos', 'financeiro', 'recibos', 'prestacao', 'arquivo'].includes(aba);
    case 'financeiro_radio':
      // Financeiro da rádio apenas, e só pelo login da Rádio Nordeste.
      return false;
    case 'cadastro':
      // Regra de Alex (13/12/2026): os outros cadastros ficam só com
      // acesso aos associados até ele alterar o nível.
      return ['associados'].includes(aba);
    case 'relatorio_simples':
      return ['painel', 'relatorios'].includes(aba);
    case 'relatorio_completo':
      return ['painel', 'relatorios', 'declaracao', 'prestacao', 'arquivo'].includes(aba);
    case 'leitura':
      return ['associados'].includes(aba);
    default:
      // Nível nulo/desconhecido: o mais restrito possível.
      return ['associados'].includes(aba);
  }
}

/** Pode editar dados (cadastrar, alterar, excluir, registrar). Leitura,
 * relatórios e nível indefinido não editam. */
export function podeEditarDados(nivel: string | null | undefined): boolean {
  return nivel === 'master' || nivel === 'admin' || nivel === 'financeiro' || nivel === 'financeiro_radio' || nivel === 'diretoria_radio' || nivel === 'cadastro';
}

/** Gerencia as enquetes (votações e resultados): avaliar/liberar a
 * votação e publicar o resultado é papel da diretoria. AMARBN: master ou
 * nível 'admin' (Diretoria). Rádio: master ou 'diretoria_radio'. */
export function podeGerenciarEnquetes(nivel: string | null | undefined, origem: 'amarbn' | 'radio'): boolean {
  if (nivel === 'master') return true;
  return origem === 'amarbn' ? nivel === 'admin' : nivel === 'diretoria_radio';
}

/** Vê todos os tipos de relatório e a declaração de adimplência. */
export function relatoriosCompletos(nivel: string | null | undefined): boolean {
  return nivel === 'master' || nivel === 'relatorio_completo';
}

/** Arquivo de documentos gerados (declarações, contratos e recibos):
 * AMARBN = master, Diretoria ('admin'), financeiro ou relatório completo;
 * Rádio = master, diretoria da rádio ou financeiro da rádio. */
export function podeVerArquivoDocumentos(nivel: string | null | undefined, origem: 'amarbn' | 'radio'): boolean {
  if (nivel === 'master') return true;
  return origem === 'amarbn'
    ? ['admin', 'financeiro', 'relatorio_completo'].includes(nivel ?? '')
    : ['diretoria_radio', 'financeiro_radio'].includes(nivel ?? '');
}


/** Pode enviar comprovante para o caixa do financeiro do lado (Alex,
 * 15/12/2026): master e financeiro do lado sempre; os demais diretores
 * só se Alex liberar o usuário na lista de acesso aos comprovantes.
 * Liberar o envio NÃO libera ver o financeiro inteiro. */
export function podeEnviarComprovante(
  nivel: string | null | undefined,
  usuarioId: string | null | undefined,
  origem: 'amarbn' | 'radio',
  liberados: string[],
): boolean {
  if (nivel === 'master') return true;
  if (origem === 'amarbn' ? nivel === 'financeiro' : nivel === 'financeiro_radio') return true;
  return !!usuarioId && liberados.includes(usuarioId);
}
