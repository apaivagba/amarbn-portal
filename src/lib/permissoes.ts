/** Níveis de acesso da diretoria (campo `nivel` de usuarios/administradores).
 * Regra de Alex (13/12/2026): o FINANCEIRO e os RELATÓRIOS só existem para
 * quem ele liberar expressamente, escolhendo um nível que os inclua
 * ('financeiro', 'relatorio_simples' ou 'relatorio_completo'). Para todos os
 * outros — inclusive 'admin' (Diretoria), 'leitura', nível nulo ou
 * desconhecido — as áreas financeiras e de relatórios simplesmente não
 * aparecem. Só o 'master' (Alex) tem acesso total. */

export const NIVEIS_ACESSO = [
  { valor: 'admin', rotulo: 'Diretoria — gestão geral, SEM financeiro e SEM relatórios' },
  { valor: 'financeiro', rotulo: 'Só financeiro — mensalidades, pagamentos e recibos, com edição' },
  { valor: 'cadastro', rotulo: 'Só cadastro — associados, com edição' },
  { valor: 'relatorio_simples', rotulo: 'Só relatório simples — associados, mensalidades e inadimplência' },
  { valor: 'relatorio_completo', rotulo: 'Relatório completo — todos os relatórios e declarações' },
  { valor: 'leitura', rotulo: 'Somente leitura — painel e associados, sem financeiro/relatórios' },
] as const;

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

/** Acesso aos relatórios e prestação de contas: só master ou quem Alex
 * liberou com nível de relatório. */
export function podeVerRelatorios(nivel: string | null | undefined): boolean {
  return nivel === 'master' || nivel === 'relatorio_simples' || nivel === 'relatorio_completo';
}

/** Quais abas da Diretoria o nível pode ver. */
export function podeVerAba(nivel: string | null | undefined, aba: string): boolean {
  switch (nivel) {
    case 'master':
      return true;
    case 'admin':
      // Diretoria: gestão geral, mas financeiro e relatórios não existem
      // para ela, salvo liberação expressa de Alex mudando o nível.
      return ['painel', 'associados', 'comunicados', 'noticias', 'documentos', 'configuracoes', 'logs', 'radio'].includes(aba);
    case 'financeiro':
      return ['painel', 'mensalidades', 'pagamentos', 'recibos', 'radio'].includes(aba);
    case 'cadastro':
      return ['painel', 'associados'].includes(aba);
    case 'relatorio_simples':
    case 'relatorio_completo':
      return ['painel', 'relatorios', 'radio'].includes(aba);
    case 'leitura':
      return ['painel', 'associados'].includes(aba);
    default:
      // Nível nulo/desconhecido: o mais restrito possível.
      return ['painel', 'associados'].includes(aba);
  }
}

/** Pode editar dados (cadastrar, alterar, excluir, registrar). Leitura,
 * relatórios e nível indefinido não editam. */
export function podeEditarDados(nivel: string | null | undefined): boolean {
  return nivel === 'master' || nivel === 'admin' || nivel === 'financeiro' || nivel === 'cadastro';
}

/** Vê todos os tipos de relatório e a declaração de adimplência. */
export function relatoriosCompletos(nivel: string | null | undefined): boolean {
  return nivel === 'master' || nivel === 'relatorio_completo';
}
