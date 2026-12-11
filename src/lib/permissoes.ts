/** Níveis de acesso da diretoria (campo `nivel` de usuarios/administradores).
 * O `master` é o acesso total criado no primeiro uso; os demais níveis são
 * escolhidos ao cadastrar um diretor. Um nível nulo (registros antigos) é
 * tratado como acesso total, para não travar ninguém. */

export const NIVEIS_ACESSO = [
  { valor: 'admin', rotulo: 'Diretoria — acesso total, com edição' },
  { valor: 'financeiro', rotulo: 'Só financeiro — mensalidades, pagamentos e recibos, com edição' },
  { valor: 'cadastro', rotulo: 'Só cadastro — associados, com edição' },
  { valor: 'relatorio_simples', rotulo: 'Só relatório simples — associados, mensalidades e inadimplência' },
  { valor: 'relatorio_completo', rotulo: 'Relatório completo — todos os relatórios e declarações' },
  { valor: 'leitura', rotulo: 'Somente leitura — vê os dados, sem edição' },
] as const;

export function rotuloNivel(nivel: string | null | undefined): string {
  if (!nivel) return 'Diretoria';
  if (nivel === 'master') return 'Master — acesso total';
  return NIVEIS_ACESSO.find((n) => n.valor === nivel)?.rotulo ?? nivel;
}

/** Quais abas da Diretoria o nível pode ver. */
export function podeVerAba(nivel: string | null | undefined, aba: string): boolean {
  const n = nivel ?? 'admin';
  switch (n) {
    case 'master':
    case 'admin':
      return true;
    case 'financeiro':
      return ['painel', 'mensalidades', 'pagamentos', 'recibos'].includes(aba);
    case 'cadastro':
      return ['painel', 'associados'].includes(aba);
    case 'relatorio_simples':
    case 'relatorio_completo':
      return ['painel', 'relatorios'].includes(aba);
    case 'leitura':
      return ['painel', 'associados', 'mensalidades', 'pagamentos', 'recibos', 'relatorios'].includes(aba);
    default:
      return true;
  }
}

/** Pode editar dados (cadastrar, alterar, excluir, registrar). Leitura e
 * relatórios não editam. */
export function podeEditarDados(nivel: string | null | undefined): boolean {
  const n = nivel ?? 'admin';
  return n === 'master' || n === 'admin' || n === 'financeiro' || n === 'cadastro';
}

/** Vê todos os tipos de relatório e a declaração de adimplência. */
export function relatoriosCompletos(nivel: string | null | undefined): boolean {
  const n = nivel ?? 'admin';
  return n === 'master' || n === 'admin' || n === 'relatorio_completo' || n === 'leitura';
}
