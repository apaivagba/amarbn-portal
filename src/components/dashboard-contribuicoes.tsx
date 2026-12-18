import { useEffect, useMemo, useState } from 'react';
import {
  getTodasConfigs, listAssociados, listMensalidades, listPagamentos, registrarLog, saveConfig,
  type Associado, type Mensalidade, type Pagamento,
} from '../lib/db';
import { brl, competenciaLabel, formatarData } from '../lib/format';
import { gerarRelatorioPdf } from '../lib/pdf';
import { Aviso, Botao, Campo, Cartao, SelectCampo } from './ui';

/* Dashboard de contribuições da diretoria AMARBN (Alex, 17/12/2026):
 * meta por associado = valor mensal × meses (atual: R$ 5 × 12 = R$ 60),
 * editável pela diretoria e salva em configuracoes (sem migração SQL).
 * Lista quem já bateu a meta e quem ainda não bateu, com progresso de
 * cada um (valor contribuído no ano, meses pagos, falta e %), filtros
 * de ano/busca/situação/status/ordenação e exportação CSV. */

const CHAVE_META = 'meta_contribuicoes_dashboard';

interface MetaContribuicao { valorMensal: number; meses: number }

interface LinhaDashboard {
  associado: Associado;
  totalAno: number;
  mesesPagos: number;
  mesesDoAno: string[];
  abertasAno: number;
  ultimaData: string | null;
  percentual: number;
  falta: number;
  bateu: boolean;
}

function BarraProgresso({ percentual, bateu }: { percentual: number; bateu: boolean }) {
  const largura = Math.min(100, Math.max(0, percentual));
  return (
    <div
      role="progressbar"
      aria-valuenow={Math.round(percentual)}
      aria-valuemin={0}
      aria-valuemax={100}
      style={{
        height: 10, borderRadius: 999, background: '#e5e7eb', overflow: 'hidden',
        minWidth: 110, flex: '1 1 140px',
      }}
    >
      <div
        style={{
          width: `${largura}%`, height: '100%', borderRadius: 999,
          background: bateu ? '#16a34a' : percentual >= 75 ? '#f59e0b' : '#2563eb',
          transition: 'width .3s ease',
        }}
      />
    </div>
  );
}

function LinhaAssociado({ linha, meta }: { linha: LinhaDashboard; meta: number }) {
  const a = linha.associado;
  return (
    <div
      style={{
        border: '1px solid var(--borda, #e5e7eb)', borderRadius: 12,
        padding: '10px 12px', marginBottom: 8, background: '#fff',
      }}
    >
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'baseline', justifyContent: 'space-between' }}>
        <strong style={{ fontSize: '0.98rem' }}>
          {linha.bateu ? '✅ ' : '⏳ '}{a.matricula} — {a.nome}
          {a.situacao !== 'ativo' && (
            <span style={{ color: 'var(--muted)', fontWeight: 400, fontSize: '0.82rem' }}> ({a.situacao})</span>
          )}
        </strong>
        <span style={{ fontWeight: 700, color: linha.bateu ? '#16a34a' : 'inherit' }}>
          {brl(linha.totalAno)} <span style={{ color: 'var(--muted)', fontWeight: 400 }}>de {brl(meta)}</span>
        </span>
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center', marginTop: 8 }}>
        <BarraProgresso percentual={linha.percentual} bateu={linha.bateu} />
        <span style={{ fontWeight: 700, minWidth: 52, textAlign: 'right' }}>
          {linha.percentual.toFixed(0)}%
        </span>
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 16px', marginTop: 6, fontSize: '0.87rem', color: 'var(--muted)' }}>
        <span>🗓️ {linha.mesesPagos} mês(es) pago(s) no ano</span>
        {linha.bateu
          ? <span style={{ color: '#16a34a', fontWeight: 600 }}>Meta batida 🎉</span>
          : <span>Faltam <b>{brl(linha.falta)}</b> para a meta</span>}
        {linha.abertasAno > 0 && <span>{linha.abertasAno} parcela(s) em aberto no ano</span>}
        {linha.ultimaData && <span>Última contribuição: {formatarData(linha.ultimaData)}</span>}
      </div>
      {linha.mesesDoAno.length > 0 && (
        <div style={{ marginTop: 4, fontSize: '0.82rem', color: 'var(--muted)' }}>
          Meses pagos: {linha.mesesDoAno.map(competenciaLabel).join(' • ')}
        </div>
      )}
    </div>
  );
}

export function DashboardContribuicoesAdmin({ somenteLeitura, usuarioId, aoAvisar, aoErro, compacto, aoAbrirCompleto }: {
  somenteLeitura: boolean;
  usuarioId: string | null;
  aoAvisar: (t: string) => void;
  aoErro: (t: string) => void;
  /* compacto = versão resumida na tela inicial (Painel) da diretoria,
   * bem visível no topo (Alex, 17/12/2026: "cadê o Dashboard na tela
   * inicial?"). A aba própria continua com filtros e relatórios. */
  compacto?: boolean;
  aoAbrirCompleto?: () => void;
}) {
  const anoAtual = new Date().getFullYear();
  const [associados, setAssociados] = useState<Associado[]>([]);
  const [mensalidades, setMensalidades] = useState<Mensalidade[]>([]);
  const [pagamentos, setPagamentos] = useState<Pagamento[]>([]);
  const [meta, setMeta] = useState<MetaContribuicao>({ valorMensal: 5, meses: 12 });
  const [editValor, setEditValor] = useState('5.00');
  const [editMeses, setEditMeses] = useState('12');
  const [salvandoMeta, setSalvandoMeta] = useState(false);
  const [carregando, setCarregando] = useState(true);

  const [ano, setAno] = useState(String(anoAtual));
  const [busca, setBusca] = useState('');
  const [situacao, setSituacao] = useState<'ativos' | 'todos' | 'ativo' | 'inativo' | 'suspenso'>('ativos');
  const [statusMeta, setStatusMeta] = useState<'todos' | 'bateram' | 'nao-bateram' | 'perto' | 'zero'>('todos');
  const [ordenacao, setOrdenacao] = useState<'progresso-desc' | 'progresso-asc' | 'falta-desc' | 'nome'>('progresso-desc');
  // Relatórios de contribuições (Alex, 17/12/2026): detalhado (com nome
  // dos sócios) ou simples (só valores das entradas), mensal ou anual,
  // em PDF assinado por José Maurício com QR e em CSV/Excel.
  const [tipoRelatorio, setTipoRelatorio] = useState<'detalhado' | 'simples'>('detalhado');
  const [periodoRelatorio, setPeriodoRelatorio] = useState<'anual' | 'mensal'>('anual');
  const [mesRelatorio, setMesRelatorio] = useState(String(new Date().getMonth() + 1).padStart(2, '0'));
  const [gerandoPdf, setGerandoPdf] = useState(false);

  useEffect(() => {
    Promise.all([
      listAssociados(),
      listMensalidades({}),
      listPagamentos({}),
      getTodasConfigs().catch(() => ({} as Record<string, string>)),
    ])
      .then(([a, m, p, config]) => {
        setAssociados(a);
        setMensalidades(m);
        setPagamentos(p);
        try {
          const salva = JSON.parse(config[CHAVE_META] || 'null') as Partial<MetaContribuicao> | null;
          const valorMensal = Number(salva?.valorMensal) > 0 ? Number(salva?.valorMensal) : 5;
          const meses = Number(salva?.meses) > 0 ? Math.round(Number(salva?.meses)) : 12;
          setMeta({ valorMensal, meses });
          setEditValor(valorMensal.toFixed(2));
          setEditMeses(String(meses));
        } catch { /* mantém o padrão R$ 5 × 12 */ }
      })
      .catch((e) => aoErro(e instanceof Error ? e.message : 'Erro ao carregar o dashboard de contribuições.'))
      .finally(() => setCarregando(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const metaValor = meta.valorMensal * meta.meses;
  const metaEditadaValor = (Number(editValor) || 0) * (Number(editMeses) || 0);
  const metaMudou = Number(editValor) !== meta.valorMensal || Number(editMeses) !== meta.meses;

  async function salvarMeta() {
    const valorMensal = Number(editValor);
    const meses = Math.round(Number(editMeses));
    if (!(valorMensal > 0) || !(meses >= 1 && meses <= 60)) {
      aoErro('Meta inválida: informe um valor mensal maior que zero e de 1 a 60 meses.');
      return;
    }
    setSalvandoMeta(true);
    try {
      await saveConfig(CHAVE_META, JSON.stringify({ valorMensal, meses }));
      setMeta({ valorMensal, meses });
      await registrarLog(usuarioId, 'meta_contribuicoes',
        `Meta de contribuição do dashboard alterada para ${brl(valorMensal)} × ${meses} meses = ${brl(valorMensal * meses)} por associado`);
      aoAvisar(`Meta atualizada: ${brl(valorMensal)} × ${meses} meses = ${brl(valorMensal * meses)} por associado. As listas já foram recalculadas.`);
    } catch (e) {
      aoErro(e instanceof Error ? e.message : 'Não foi possível salvar a meta.');
    } finally { setSalvandoMeta(false); }
  }

  const anos = useMemo(() => {
    const s = new Set<string>([String(anoAtual)]);
    mensalidades.forEach((m) => s.add(m.competencia.slice(0, 4)));
    pagamentos.forEach((p) => s.add((p.mensalidade?.competencia ?? p.data_pagamento).slice(0, 4)));
    return [...s].filter((a) => /^\d{4}$/.test(a)).sort().reverse();
  }, [mensalidades, pagamentos, anoAtual]);

  const linhas = useMemo<LinhaDashboard[]>(() => {
    const porAssociado = new Map<string, Pagamento[]>();
    pagamentos.forEach((p) => {
      const comp = p.mensalidade?.competencia ?? p.data_pagamento.slice(0, 7);
      if (!comp.startsWith(ano)) return;
      const lista = porAssociado.get(p.associado_id) ?? [];
      lista.push(p);
      porAssociado.set(p.associado_id, lista);
    });
    const abertasPorAssociado = new Map<string, number>();
    mensalidades.forEach((m) => {
      if (m.situacao !== 'pago' && m.competencia.startsWith(ano)) {
        abertasPorAssociado.set(m.associado_id, (abertasPorAssociado.get(m.associado_id) ?? 0) + 1);
      }
    });
    return associados.map((associado) => {
      const pags = porAssociado.get(associado.id) ?? [];
      const totalAno = pags.reduce((s, p) => s + Number(p.valor), 0);
      const mesesDoAno = [...new Set(
        pags.map((p) => p.mensalidade?.competencia ?? p.data_pagamento.slice(0, 7)),
      )].sort();
      const ultimaData = pags.length
        ? [...pags].sort((a, b) => b.data_pagamento.localeCompare(a.data_pagamento))[0].data_pagamento
        : null;
      return {
        associado,
        totalAno,
        mesesPagos: mesesDoAno.length,
        mesesDoAno,
        abertasAno: abertasPorAssociado.get(associado.id) ?? 0,
        ultimaData,
        percentual: metaValor > 0 ? (totalAno / metaValor) * 100 : 0,
        falta: Math.max(0, metaValor - totalAno),
        bateu: metaValor > 0 && totalAno >= metaValor,
      };
    });
  }, [associados, mensalidades, pagamentos, ano, metaValor]);

  const filtradas = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    const lista = linhas.filter((l) => {
      if (situacao === 'ativos' && l.associado.situacao !== 'ativo') return false;
      if (['ativo', 'inativo', 'suspenso'].includes(situacao) && l.associado.situacao !== situacao) return false;
      if (termo && !`${l.associado.nome} ${l.associado.matricula}`.toLowerCase().includes(termo)) return false;
      if (statusMeta === 'bateram' && !l.bateu) return false;
      if (statusMeta === 'nao-bateram' && l.bateu) return false;
      if (statusMeta === 'perto' && (l.bateu || l.percentual < 75)) return false;
      if (statusMeta === 'zero' && l.totalAno > 0) return false;
      return true;
    });
    switch (ordenacao) {
      case 'progresso-asc': lista.sort((a, b) => a.percentual - b.percentual); break;
      case 'falta-desc': lista.sort((a, b) => b.falta - a.falta); break;
      case 'nome': lista.sort((a, b) => a.associado.nome.localeCompare(b.associado.nome)); break;
      default: lista.sort((a, b) => b.percentual - a.percentual);
    }
    return lista;
  }, [linhas, busca, situacao, statusMeta, ordenacao]);

  // Resumo coletivo sobre a base do filtro de situação/ano (sem busca/status),
  // para o número não mudar só porque a diretoria pesquisou um nome.
  const baseResumo = useMemo(
    () => linhas.filter((l) => situacao === 'todos'
      || (situacao === 'ativos' ? l.associado.situacao === 'ativo' : l.associado.situacao === situacao)),
    [linhas, situacao],
  );
  const bateram = baseResumo.filter((l) => l.bateu);
  const naoBateram = baseResumo.filter((l) => !l.bateu);
  const totalArrecadado = baseResumo.reduce((s, l) => s + l.totalAno, 0);
  const metaColetiva = metaValor * baseResumo.length;
  const percentualColetivo = metaColetiva > 0 ? (totalArrecadado / metaColetiva) * 100 : 0;

  const listaBateram = filtradas.filter((l) => l.bateu);
  const listaNaoBateram = filtradas.filter((l) => !l.bateu);


  /* ---------------- Relatórios mensal/anual de contribuições ----------------
   * Base: contribuições baixadas pela COMPETÊNCIA (app, baixa manual e
   * retroativo), mesma base do dashboard/meta. Detalhado respeita os
   * filtros da tela (ano, situação, busca e meta); simples soma as
   * entradas da base do filtro de situação/ano, sem nomes. */
  const MESES_NOMES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
    'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
  const competenciaRelatorio = `${ano}-${mesRelatorio}`;
  const rotuloPeriodoRelatorio = periodoRelatorio === 'anual'
    ? `Ano de ${ano}` : competenciaLabel(competenciaRelatorio);

  const relatorio = useMemo(() => {
    const idsBase = new Set(baseResumo.map((l) => l.associado.id));
    const pagsDoAno = pagamentos.filter((pg) => {
      const comp = pg.mensalidade?.competencia ?? pg.data_pagamento.slice(0, 7);
      return comp.startsWith(ano) && idsBase.has(pg.associado_id);
    });
    const entradasPorMes = MESES_NOMES.map((nome, i) => {
      const comp = `${ano}-${String(i + 1).padStart(2, '0')}`;
      const doMes = pagsDoAno.filter((pg) =>
        (pg.mensalidade?.competencia ?? pg.data_pagamento.slice(0, 7)).startsWith(comp));
      return {
        mes: nome, competencia: comp,
        quantidade: doMes.length,
        socios: new Set(doMes.map((pg) => pg.associado_id)).size,
        total: doMes.reduce((soma, pg) => soma + Number(pg.valor), 0),
      };
    });
    const totalAno = entradasPorMes.reduce((soma, m) => soma + m.total, 0);
    const mesSel = entradasPorMes[Number(mesRelatorio) - 1];

    let colunas: { rotulo: string; peso: number }[] = [];
    let linhasRel: string[][] = [];
    let rodape: string[] = [];

    if (tipoRelatorio === 'simples' && periodoRelatorio === 'anual') {
      colunas = [
        { rotulo: 'Mês', peso: 3 }, { rotulo: 'Contribuições', peso: 2 },
        { rotulo: 'Sócios', peso: 2 }, { rotulo: 'Entradas', peso: 3 },
      ];
      linhasRel = entradasPorMes.map((m) => [
        `${m.mes}/${ano}`, String(m.quantidade), String(m.socios), brl(m.total),
      ]);
      rodape = [
        `TOTAL DE ENTRADAS EM ${ano}: ${brl(totalAno)}`,
        `${pagsDoAno.length} contribuição(ões) baixada(s) no ano • Média mensal: ${brl(totalAno / 12)}`,
      ];
    } else if (tipoRelatorio === 'simples') {
      colunas = [
        { rotulo: 'Mês', peso: 3 }, { rotulo: 'Contribuições', peso: 2 },
        { rotulo: 'Sócios', peso: 2 }, { rotulo: 'Entradas', peso: 3 },
      ];
      linhasRel = [[
        competenciaLabel(competenciaRelatorio), String(mesSel.quantidade),
        String(mesSel.socios), brl(mesSel.total),
      ]];
      rodape = [
        `TOTAL DE ENTRADAS EM ${competenciaLabel(competenciaRelatorio).toUpperCase()}: ${brl(mesSel.total)}`,
        `Total acumulado em ${ano}: ${brl(totalAno)}`,
      ];
    } else if (periodoRelatorio === 'anual') {
      colunas = [
        { rotulo: 'Matr.', peso: 1.1 }, { rotulo: 'Sócio(a)', peso: 3.4 },
        { rotulo: 'Meses pagos', peso: 1.4 }, { rotulo: 'Contribuído', peso: 1.8 },
        { rotulo: `Meta ${brl(metaValor)}`, peso: 1.6 }, { rotulo: 'Falta', peso: 1.4 },
        { rotulo: 'Abertas', peso: 1.1 },
      ];
      linhasRel = filtradas.map((l) => [
        l.associado.matricula,
        `${l.associado.nome}${l.associado.situacao !== 'ativo' ? ` (${l.associado.situacao})` : ''}`,
        `${l.mesesPagos} (${l.mesesDoAno.map((c) => competenciaLabel(c).split('/')[0].slice(0, 3)).join(', ') || '—'})`,
        brl(l.totalAno),
        l.bateu ? '✅ Bateu' : `${l.percentual.toFixed(0)}%`,
        l.bateu ? '—' : brl(l.falta),
        String(l.abertasAno),
      ]);
      const totalFiltrado = filtradas.reduce((soma, l) => soma + l.totalAno, 0);
      rodape = [
        `TOTAL CONTRIBUÍDO EM ${ano} (lista acima): ${brl(totalFiltrado)}`,
        `${filtradas.filter((l) => l.bateu).length} de ${filtradas.length} sócio(s) bateram a meta de ${brl(metaValor)} (${brl(meta.valorMensal)} × ${meta.meses} meses)`,
        `Total de entradas de contribuições em ${ano}: ${brl(totalAno)}`,
      ];
    } else {
      // Detalhado mensal: uma linha por sócio da lista filtrada, com o
      // pagamento do mês (valor/data/forma) ou a parcela em aberto.
      const pagsMes = new Map<string, Pagamento[]>();
      pagamentos.forEach((pg) => {
        const comp = pg.mensalidade?.competencia ?? pg.data_pagamento.slice(0, 7);
        if (!comp.startsWith(competenciaRelatorio)) return;
        const lista = pagsMes.get(pg.associado_id) ?? [];
        lista.push(pg);
        pagsMes.set(pg.associado_id, lista);
      });
      const abertaMes = new Map<string, Mensalidade>();
      mensalidades.forEach((m) => {
        if (m.situacao !== 'pago' && m.competencia.startsWith(competenciaRelatorio)) {
          abertaMes.set(m.associado_id, m);
        }
      });
      colunas = [
        { rotulo: 'Matr.', peso: 1.1 }, { rotulo: 'Sócio(a)', peso: 3.6 },
        { rotulo: 'Situação no mês', peso: 2 }, { rotulo: 'Valor', peso: 1.6 },
        { rotulo: 'Data/forma', peso: 2.2 },
      ];
      let pagantes = 0;
      let totalMesFiltrado = 0;
      linhasRel = filtradas.map((l) => {
        const pags = pagsMes.get(l.associado.id) ?? [];
        if (pags.length > 0) {
          pagantes += 1;
          const total = pags.reduce((soma, pg) => soma + Number(pg.valor), 0);
          totalMesFiltrado += total;
          const ultimo = [...pags].sort((a, b) => b.data_pagamento.localeCompare(a.data_pagamento))[0];
          return [
            l.associado.matricula, l.associado.nome, '✅ Pago', brl(total),
            `${formatarData(ultimo.data_pagamento)} • ${ultimo.forma}${pags.length > 1 ? ` (${pags.length} lançamentos)` : ''}`,
          ];
        }
        const aberta = abertaMes.get(l.associado.id);
        return [
          l.associado.matricula, l.associado.nome,
          aberta ? '⏳ Em aberto' : '— Sem lançamento',
          aberta ? brl(Number(aberta.valor)) : '—',
          aberta ? `Venc. ${formatarData(aberta.vencimento)}` : '—',
        ];
      });
      rodape = [
        `TOTAL DE ENTRADAS EM ${competenciaLabel(competenciaRelatorio).toUpperCase()} (lista acima): ${brl(totalMesFiltrado)}`,
        `${pagantes} de ${filtradas.length} sócio(s) contribuíram no mês`,
        `Total de entradas do mês (base do filtro de situação): ${brl(mesSel.total)} • Acumulado em ${ano}: ${brl(totalAno)}`,
      ];
    }
    return { colunas, linhasRel, rodape, totalAno, mesSel };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pagamentos, mensalidades, baseResumo, filtradas, ano, mesRelatorio,
    tipoRelatorio, periodoRelatorio, metaValor, meta]);

  const tituloRelatorio = tipoRelatorio === 'detalhado'
    ? `RELATÓRIO ${periodoRelatorio === 'anual' ? 'ANUAL' : 'MENSAL'} DETALHADO DE CONTRIBUIÇÕES`
    : `RELATÓRIO ${periodoRelatorio === 'anual' ? 'ANUAL' : 'MENSAL'} DE ENTRADAS — CONTRIBUIÇÕES`;

  async function baixarRelatorioPdf() {
    setGerandoPdf(true);
    try {
      await gerarRelatorioPdf(
        tituloRelatorio,
        `${rotuloPeriodoRelatorio} • AMARBN • Contribuições baixadas por competência` +
          (tipoRelatorio === 'detalhado' ? ' • Lista conforme filtros do dashboard' : ' • Somente valores das entradas'),
        relatorio.colunas,
        relatorio.linhasRel.length ? relatorio.linhasRel : [['—']],
        relatorio.rodape,
        `relatorio-contribuicoes-${tipoRelatorio}-${periodoRelatorio}-${periodoRelatorio === 'anual' ? ano : competenciaRelatorio}.pdf`,
      );
      aoAvisar('Relatório em PDF gerado, assinado digitalmente por José Maurício Evaristo da Silva, presidente da AMARBN, com QR Code de verificação.');
    } catch (e) {
      aoErro(e instanceof Error ? e.message : 'Não foi possível gerar o relatório em PDF.');
    } finally { setGerandoPdf(false); }
  }

  function baixarRelatorioCsv() {
    const cabecalho = relatorio.colunas.map((c) => c.rotulo);
    const csv = '﻿' + [cabecalho, ...relatorio.linhasRel, [], ...relatorio.rodape.map((r) => [r])]
      .map((l) => l.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(';')).join('\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `relatorio-contribuicoes-${tipoRelatorio}-${periodoRelatorio}-${periodoRelatorio === 'anual' ? ano : competenciaRelatorio}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function baixarCsv() {
    const cabecalho = ['Matricula', 'Associado', 'Situacao', `Contribuido ${ano} (R$)`, 'Meta (R$)', 'Progresso %', 'Falta (R$)', 'Meses pagos', 'Bateu a meta'];
    const corpo = filtradas.map((l) => [
      l.associado.matricula, l.associado.nome, l.associado.situacao,
      l.totalAno.toFixed(2).replace('.', ','), metaValor.toFixed(2).replace('.', ','),
      l.percentual.toFixed(0), l.falta.toFixed(2).replace('.', ','),
      String(l.mesesPagos), l.bateu ? 'SIM' : 'NAO',
    ]);
    const csv = '﻿' + [cabecalho, ...corpo]
      .map((l) => l.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(';')).join('\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `dashboard-contribuicoes-${ano}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  if (compacto) {
    const linhaResumo = (l: LinhaDashboard) => (
      <div key={l.associado.id} style={{ display: 'flex', flexWrap: 'wrap', gap: '2px 10px', alignItems: 'center', padding: '6px 0', borderBottom: '1px solid var(--borda, #e5e7eb)', fontSize: '0.9rem' }}>
        <span style={{ flex: '1 1 180px' }}>{l.bateu ? '✅' : '⏳'} <b>{l.associado.matricula}</b> — {l.associado.nome}</span>
        <span style={{ fontWeight: 700, color: l.bateu ? '#16a34a' : 'inherit' }}>{brl(l.totalAno)} de {brl(metaValor)}</span>
        <span style={{ color: 'var(--muted)', minWidth: 44, textAlign: 'right' }}>{l.percentual.toFixed(0)}%</span>
      </div>
    );
    return (
      <Cartao titulo="📊 Dashboard de contribuições — meta por associado">
        <p style={{ marginTop: 0, color: 'var(--muted)', fontSize: '0.92rem' }}>
          Meta: <b>{brl(meta.valorMensal)} × {meta.meses} meses = {brl(metaValor)} por associado</b> em {ano}.
          Quem ainda não contribuiu em <b>dezembro</b> tem vencimento no <b>fim do mês (31/12)</b>.
        </p>
        {carregando && <Aviso tipo="info" texto="Carregando contribuições…" />}
        <div className="grade" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(150px,1fr))', marginBottom: 12 }}>
          <div className="cartao indicador destaque"><div className="valor">{brl(metaValor)}</div><div className="rotulo">Meta por associado</div></div>
          <div className="cartao indicador"><div className="valor">{bateram.length} de {baseResumo.length}</div><div className="rotulo">✅ Bateram a meta em {ano}</div></div>
          <div className="cartao indicador alerta"><div className="valor">{naoBateram.length}</div><div className="rotulo">⏳ Ainda não bateram</div></div>
          <div className="cartao indicador"><div className="valor">{brl(totalArrecadado)}</div><div className="rotulo">Contribuído em {ano} ({percentualColetivo.toFixed(0)}% da meta coletiva)</div></div>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(260px,1fr))', gap: 16 }}>
          <div>
            <h4 style={{ margin: '4px 0 6px' }}>✅ Bateram a meta ({bateram.length})</h4>
            {bateram.length === 0
              ? <p style={{ color: 'var(--muted)', margin: 0, fontSize: '0.9rem' }}>Nenhum associado atingiu a meta até o momento.</p>
              : [...bateram].sort((a, b) => b.percentual - a.percentual).map(linhaResumo)}
          </div>
          <div>
            <h4 style={{ margin: '4px 0 6px' }}>⏳ Ainda não bateram ({naoBateram.length})</h4>
            {naoBateram.length === 0
              ? <p style={{ color: 'var(--muted)', margin: 0, fontSize: '0.9rem' }}>Todos os associados atingiram a meta.</p>
              : [...naoBateram].sort((a, b) => b.percentual - a.percentual).map(linhaResumo)}
          </div>
        </div>
        {aoAbrirCompleto && (
          <div className="acoes" style={{ marginTop: 12 }}>
            <Botao onClick={aoAbrirCompleto}>📊 Abrir dashboard completo (filtros, meta e relatórios)</Botao>
          </div>
        )}
      </Cartao>
    );
  }

  return (
    <div className="grade">
      <Cartao titulo="📊 Dashboard de contribuições — meta por associado">
        <p style={{ marginTop: 0, color: 'var(--muted)', fontSize: '0.92rem' }}>
          Meta atual: <b>{brl(meta.valorMensal)} × {meta.meses} meses = {brl(metaValor)} por associado</b> em {ano}.
          Abaixo, quem já <b>bateu a meta</b> e quem <b>ainda não bateu</b>, com o progresso de cada um.
          São consideradas todas as contribuições baixadas no ano, incluindo registros pelo portal, baixas manuais e lançamentos retroativos.
        </p>
        <div className="form-linha">
          <Campo
            rotulo="Valor mensal da meta (R$)" type="number" min="0" step="0.01"
            value={editValor} disabled={somenteLeitura}
            onChange={(e) => setEditValor(e.target.value)}
          />
          <Campo
            rotulo="Meses da meta" type="number" min="1" max="60" step="1"
            value={editMeses} disabled={somenteLeitura}
            onChange={(e) => setEditMeses(e.target.value)}
          />
          <Campo rotulo="Meta por associado" value={brl(metaEditadaValor)} readOnly />
        </div>
        {!somenteLeitura && (
          <div className="acoes">
            <Botao disabled={!metaMudou || salvandoMeta || !(metaEditadaValor > 0)} onClick={salvarMeta}>
              {salvandoMeta ? 'Salvando…' : `Salvar nova meta (${brl(metaEditadaValor)} por associado)`}
            </Botao>
            {metaMudou && (
              <Botao
                variante="secundario" disabled={salvandoMeta}
                onClick={() => { setEditValor(meta.valorMensal.toFixed(2)); setEditMeses(String(meta.meses)); }}
              >
                Desfazer alteração
              </Botao>
            )}
          </div>
        )}
      </Cartao>

      <div className="grade" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(150px,1fr))' }}>
        <div className="cartao indicador destaque">
          <div className="valor">{brl(metaValor)}</div>
          <div className="rotulo">Meta por associado ({brl(meta.valorMensal)} × {meta.meses})</div>
        </div>
        <div className="cartao indicador">
          <div className="valor">{bateram.length} de {baseResumo.length}</div>
          <div className="rotulo">✅ Bateram a meta em {ano}</div>
        </div>
        <div className="cartao indicador alerta">
          <div className="valor">{naoBateram.length}</div>
          <div className="rotulo">⏳ Ainda não bateram</div>
        </div>
        <div className="cartao indicador">
          <div className="valor">{brl(totalArrecadado)}</div>
          <div className="rotulo">Contribuído em {ano} (meta coletiva {brl(metaColetiva)})</div>
        </div>
        <div className="cartao indicador">
          <div className="valor">{percentualColetivo.toFixed(0)}%</div>
          <div className="rotulo">Progresso coletivo da meta</div>
        </div>
        <div className="cartao indicador">
          <div className="valor">{brl(Math.max(0, metaColetiva - totalArrecadado))}</div>
          <div className="rotulo">Falta para a meta coletiva</div>
        </div>
      </div>

      <Cartao titulo="🔎 Filtros">
        <div className="form-linha">
          <SelectCampo rotulo="Ano" value={ano} onChange={(e) => setAno(e.target.value)}>
            {anos.map((a) => <option key={a} value={a}>{a}</option>)}
          </SelectCampo>
          <Campo rotulo="Buscar por nome ou matrícula" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Ex.: Maria ou 0004" />
          <SelectCampo rotulo="Situação do associado" value={situacao} onChange={(e) => setSituacao(e.target.value as typeof situacao)}>
            <option value="ativos">Só ativos</option>
            <option value="todos">Todos</option>
            <option value="inativo">Inativos</option>
            <option value="suspenso">Suspensos</option>
          </SelectCampo>
          <SelectCampo rotulo="Meta" value={statusMeta} onChange={(e) => setStatusMeta(e.target.value as typeof statusMeta)}>
            <option value="todos">Bateram e não bateram</option>
            <option value="bateram">✅ Só quem bateu</option>
            <option value="nao-bateram">⏳ Só quem não bateu</option>
            <option value="perto">Quase lá (75% ou mais)</option>
            <option value="zero">Sem contribuição no ano</option>
          </SelectCampo>
          <SelectCampo rotulo="Ordenar por" value={ordenacao} onChange={(e) => setOrdenacao(e.target.value as typeof ordenacao)}>
            <option value="progresso-desc">Maior progresso</option>
            <option value="progresso-asc">Menor progresso</option>
            <option value="falta-desc">Maior falta para a meta</option>
            <option value="nome">Nome (A–Z)</option>
          </SelectCampo>
        </div>
        <div className="acoes">
          <Botao variante="secundario" disabled={filtradas.length === 0} onClick={baixarCsv}>
            Baixar lista filtrada (CSV/Excel)
          </Botao>
        </div>
        {carregando && <Aviso tipo="info" texto="Carregando contribuições…" />}
      </Cartao>


      <Cartao titulo="🧾 Relatórios de contribuições — mensal e anual">
        <p style={{ marginTop: 0, color: 'var(--muted)', fontSize: '0.92rem' }}>
          <b>Detalhado:</b> com nome dos sócios, meses pagos, meta e parcelas em aberto (respeita os filtros acima).{' '}
          <b>Simples:</b> apenas os valores das entradas de contribuições, mês a mês e total do ano, sem nomes.
          O PDF sai assinado digitalmente por <b>José Maurício Evaristo da Silva</b>, presidente da AMARBN, com QR Code de verificação.
        </p>
        <div className="form-linha">
          <SelectCampo rotulo="Tipo de relatório" value={tipoRelatorio} onChange={(e) => setTipoRelatorio(e.target.value as typeof tipoRelatorio)}>
            <option value="detalhado">Detalhado — com nome dos sócios</option>
            <option value="simples">Simples — só valores das entradas</option>
          </SelectCampo>
          <SelectCampo rotulo="Período" value={periodoRelatorio} onChange={(e) => setPeriodoRelatorio(e.target.value as typeof periodoRelatorio)}>
            <option value="anual">Anual ({ano})</option>
            <option value="mensal">Mensal</option>
          </SelectCampo>
          {periodoRelatorio === 'mensal' && (
            <SelectCampo rotulo="Mês" value={mesRelatorio} onChange={(e) => setMesRelatorio(e.target.value)}>
              {MESES_NOMES.map((nome, i) => (
                <option key={nome} value={String(i + 1).padStart(2, '0')}>{nome}/{ano}</option>
              ))}
            </SelectCampo>
          )}
        </div>
        <div style={{ overflowX: 'auto', marginTop: 8 }}>
          <table style={{ width: '100%', minWidth: 560, borderCollapse: 'collapse', fontSize: '0.88rem' }}>
            <thead>
              <tr>
                {relatorio.colunas.map((c) => (
                  <th key={c.rotulo} style={{ textAlign: 'left', padding: '6px 8px', background: '#1e5aa8', color: '#fff' }}>{c.rotulo}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {relatorio.linhasRel.slice(0, 15).map((linha, i) => (
                <tr key={i} style={{ background: i % 2 ? '#f7f7f7' : '#fff' }}>
                  {linha.map((cel, j) => (
                    <td key={j} style={{ padding: '5px 8px', borderBottom: '1px solid #e5e7eb' }}>{cel}</td>
                  ))}
                </tr>
              ))}
              {relatorio.linhasRel.length === 0 && (
                <tr><td colSpan={relatorio.colunas.length} style={{ padding: '8px', color: 'var(--muted)' }}>Sem dados neste período/filtro.</td></tr>
              )}
            </tbody>
          </table>
        </div>
        {relatorio.linhasRel.length > 15 && (
          <p style={{ color: 'var(--muted)', fontSize: '0.85rem', margin: '6px 0 0' }}>
            Prévia das 15 primeiras linhas de {relatorio.linhasRel.length} — o PDF/CSV traz a lista completa.
          </p>
        )}
        <div style={{ marginTop: 8, fontWeight: 600, fontSize: '0.92rem' }}>
          {relatorio.rodape.map((r) => <div key={r}>{r}</div>)}
        </div>
        <div className="acoes">
          <Botao disabled={gerandoPdf || carregando} onClick={baixarRelatorioPdf}>
            {gerandoPdf ? 'Gerando PDF…' : `📄 Baixar relatório ${tipoRelatorio} ${periodoRelatorio} em PDF (assinado + QR)`}
          </Botao>
          <Botao variante="secundario" disabled={carregando || relatorio.linhasRel.length === 0} onClick={baixarRelatorioCsv}>
            Baixar em CSV/Excel
          </Botao>
        </div>
      </Cartao>

      {statusMeta !== 'nao-bateram' && statusMeta !== 'perto' && statusMeta !== 'zero' && (
        <Cartao titulo={`✅ Bateram a meta de ${brl(metaValor)} em ${ano} (${listaBateram.length})`}>
          {listaBateram.length === 0
            ? <p style={{ color: 'var(--muted)', margin: 0 }}>Nenhum associado do filtro selecionado atingiu a meta até o momento.</p>
            : listaBateram.map((l) => <LinhaAssociado key={l.associado.id} linha={l} meta={metaValor} />)}
        </Cartao>
      )}

      {statusMeta !== 'bateram' && (
        <Cartao titulo={`⏳ Ainda não bateram a meta de ${brl(metaValor)} em ${ano} (${listaNaoBateram.length})`}>
          {listaNaoBateram.length === 0
            ? <p style={{ color: 'var(--muted)', margin: 0 }}>Todos os associados do filtro selecionado atingiram a meta.</p>
            : listaNaoBateram.map((l) => <LinhaAssociado key={l.associado.id} linha={l} meta={metaValor} />)}
        </Cartao>
      )}
    </div>
  );
}
