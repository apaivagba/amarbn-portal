import { useEffect, useMemo, useState } from 'react';
import {
  getTodasConfigs, listAssociados, listMensalidades, listPagamentos, registrarLog, saveConfig,
  type Associado, type Mensalidade, type Pagamento,
} from '../lib/db';
import { brl, competenciaLabel, formatarData } from '../lib/format';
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

export function DashboardContribuicoesAdmin({ somenteLeitura, usuarioId, aoAvisar, aoErro }: {
  somenteLeitura: boolean;
  usuarioId: string | null;
  aoAvisar: (t: string) => void;
  aoErro: (t: string) => void;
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

  return (
    <div className="grade">
      <Cartao titulo="📊 Dashboard de contribuições — meta por associado">
        <p style={{ marginTop: 0, color: 'var(--muted)', fontSize: '0.92rem' }}>
          Meta atual: <b>{brl(meta.valorMensal)} × {meta.meses} meses = {brl(metaValor)} por associado</b> em {ano}.
          Abaixo, quem já <b>bateu a meta</b> e quem <b>ainda não bateu</b>, com o progresso de cada um.
          Conta toda contribuição baixada do ano (app, baixa manual e retroativo).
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

      {statusMeta !== 'nao-bateram' && statusMeta !== 'perto' && statusMeta !== 'zero' && (
        <Cartao titulo={`✅ Bateram a meta de ${brl(metaValor)} em ${ano} (${listaBateram.length})`}>
          {listaBateram.length === 0
            ? <p style={{ color: 'var(--muted)', margin: 0 }}>Nenhum associado bateu a meta neste filtro ainda.</p>
            : listaBateram.map((l) => <LinhaAssociado key={l.associado.id} linha={l} meta={metaValor} />)}
        </Cartao>
      )}

      {statusMeta !== 'bateram' && (
        <Cartao titulo={`⏳ Ainda não bateram a meta de ${brl(metaValor)} em ${ano} (${listaNaoBateram.length})`}>
          {listaNaoBateram.length === 0
            ? <p style={{ color: 'var(--muted)', margin: 0 }}>Todo mundo bateu a meta neste filtro 🎉</p>
            : listaNaoBateram.map((l) => <LinhaAssociado key={l.associado.id} linha={l} meta={metaValor} />)}
        </Cartao>
      )}
    </div>
  );
}
