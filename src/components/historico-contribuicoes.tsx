import { useEffect, useMemo, useState } from 'react';
import {
  getTodasConfigs, listAssociados, listMensalidades, listPagamentos, listRecibos,
  normalizarTexto, type Associado, type Mensalidade, type Pagamento, type Recibo,
} from '../lib/db';
import { brl, competenciaLabel, formatarData } from '../lib/format';
import { gerarReciboPdf } from '../lib/pdf';
import { Botao, Campo, Cartao, SelectCampo } from './ui';

/* Histórico de contribuições de fácil acesso (Alex, 17/12/2026):
 * - Diretoria: aba própria "📚 Histórico contribuições" com busca por
 *   nome/matrícula; tocar no associado abre o histórico completo dele.
 * - Associado: aba própria no menu dele e botão no painel.
 * Nos dois: total global já contribuído, meses pagos, progresso na
 * meta do ano (R$ 5 × 12 = R$ 60, editável no Dashboard), parcelas em
 * aberto, lista mês a mês (valor, data, forma), recibo para baixar e
 * CSV. Cartões empilháveis no celular, sem tabela cortando. */

const CHAVE_META = 'meta_contribuicoes_dashboard';

function metaDeConfig(config: Record<string, string>): { valorMensal: number; meses: number; total: number } {
  try {
    const salva = JSON.parse(config[CHAVE_META] || 'null') as { valorMensal?: number; meses?: number } | null;
    const valorMensal = Number(salva?.valorMensal) > 0 ? Number(salva?.valorMensal) : 5;
    const meses = Number(salva?.meses) > 0 ? Math.round(Number(salva?.meses)) : 12;
    return { valorMensal, meses, total: valorMensal * meses };
  } catch {
    return { valorMensal: 5, meses: 12, total: 60 };
  }
}

function competenciaDe(p: Pagamento): string {
  return p.mensalidade?.competencia ?? p.data_pagamento.slice(0, 7);
}

export function HistoricoContribuicoesAssociado({ associado, mensalidades, pagamentos, recibos, config }: {
  associado: Associado;
  mensalidades: Mensalidade[];
  pagamentos: Pagamento[];
  recibos: Recibo[];
  config?: Record<string, string>;
}) {
  const anoAtual = String(new Date().getFullYear());
  const [ano, setAno] = useState(anoAtual);
  const [situacao, setSituacao] = useState<'todas' | 'pagas' | 'abertas'>('todas');
  const [busca, setBusca] = useState('');
  const [configLocal, setConfigLocal] = useState<Record<string, string>>(config ?? {});
  useEffect(() => {
    if (config) { setConfigLocal(config); return; }
    getTodasConfigs().then(setConfigLocal).catch(() => undefined);
  }, [config]);
  const meta = metaDeConfig(configLocal);

  const anos = useMemo(() => {
    const s = new Set<string>([anoAtual]);
    mensalidades.forEach((m) => s.add(m.competencia.slice(0, 4)));
    pagamentos.forEach((p) => s.add(competenciaDe(p).slice(0, 4)));
    return [...s].filter((a) => /^\d{4}$/.test(a)).sort().reverse();
  }, [mensalidades, pagamentos, anoAtual]);

  const totalGlobal = pagamentos.reduce((s, p) => s + Number(p.valor), 0);
  const mesesPagosGlobal = new Set(pagamentos.map(competenciaDe)).size;
  const doAno = pagamentos.filter((p) => competenciaDe(p).startsWith(ano));
  const totalAno = doAno.reduce((s, p) => s + Number(p.valor), 0);
  const mesesPagosAno = new Set(doAno.map(competenciaDe)).size;
  const percentual = meta.total > 0 ? (totalAno / meta.total) * 100 : 0;
  const bateu = meta.total > 0 && totalAno >= meta.total;
  const abertas = mensalidades.filter((m) => m.situacao !== 'pago');
  const abertasAno = abertas.filter((m) => m.competencia.startsWith(ano));
  const reciboPorPagamento = new Map(
    recibos.filter((r) => r.pagamento_id).map((r) => [r.pagamento_id as string, r]),
  );
  const pagamentoPorMensalidade = new Map(pagamentos.map((p) => [p.mensalidade_id, p]));

  type Linha = {
    chave: string; competencia: string; pago: boolean; valor: number;
    data?: string; forma?: string; vencimento?: string; recibo?: Recibo;
  };
  const linhas = useMemo<Linha[]>(() => {
    const porCompetencia = new Map<string, Linha>();
    mensalidades
      .filter((m) => ano === 'todos' || m.competencia.startsWith(ano))
      .forEach((m) => {
        const p = pagamentoPorMensalidade.get(m.id);
        porCompetencia.set(m.competencia, m.situacao === 'pago' || p
          ? {
              chave: m.id, competencia: m.competencia, pago: true,
              valor: p ? Number(p.valor) : Number(m.valor),
              data: p?.data_pagamento, forma: p?.forma,
              recibo: p ? reciboPorPagamento.get(p.id) : undefined,
            }
          : {
              chave: m.id, competencia: m.competencia, pago: false,
              valor: Number(m.valor), vencimento: m.vencimento,
            });
      });
    pagamentos
      .filter((p) => ano === 'todos' || competenciaDe(p).startsWith(ano))
      .forEach((p) => {
        const comp = competenciaDe(p);
        if (!porCompetencia.has(comp)) {
          porCompetencia.set(comp, {
            chave: p.id, competencia: comp, pago: true, valor: Number(p.valor),
            data: p.data_pagamento, forma: p.forma, recibo: reciboPorPagamento.get(p.id),
          });
        }
      });
    const termo = normalizarTexto(busca);
    return [...porCompetencia.values()]
      .filter((l) => situacao === 'todas' || (situacao === 'pagas' ? l.pago : !l.pago))
      .filter((l) => !termo
        || normalizarTexto(competenciaLabel(l.competencia)).includes(termo)
        || l.competencia.includes(busca.trim())
        || (l.pago ? 'pago paga baixada' : 'aberto pendente vencida').includes(termo))
      .sort((a, b) => b.competencia.localeCompare(a.competencia));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mensalidades, pagamentos, recibos, ano, situacao, busca]);

  function baixarCsv() {
    const dados = [
      ['Associado', 'Matricula', 'Mes', 'Situacao', 'Valor', 'Data pagamento', 'Forma', 'Recibo'],
      ...linhas.map((l) => [
        associado.nome, associado.matricula, competenciaLabel(l.competencia),
        l.pago ? 'paga' : 'em aberto', l.valor.toFixed(2).replace('.', ','),
        l.data ? formatarData(l.data) : '', l.forma ?? '',
        l.recibo ? String(l.recibo.numero).padStart(4, '0') : '',
      ]),
      ['', '', 'TOTAL GLOBAL CONTRIBUIDO', '', totalGlobal.toFixed(2).replace('.', ','), '', '', ''],
    ];
    const csv = '﻿' + dados.map((l) => l.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(';')).join('\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `historico-contribuicoes-${associado.matricula}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const hoje = new Date().toISOString().slice(0, 10);
  return (
    <div>
      <div className="grade" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(150px,1fr))' }}>
        <div className="cartao indicador"><div className="valor">{brl(totalGlobal)}</div><div className="rotulo">Total de contribuições realizadas</div></div>
        <div className="cartao indicador"><div className="valor">{mesesPagosGlobal}</div><div className="rotulo">Meses com contribuição registrada (histórico completo)</div></div>
        <div className="cartao indicador"><div className="valor">{brl(totalAno)}</div><div className="rotulo">Contribuído em {ano} ({mesesPagosAno} mês(es))</div></div>
        <div className="cartao indicador"><div className="valor">{abertas.length}</div><div className="rotulo">Parcelas em aberto ({abertasAno.length} em {ano})</div></div>
      </div>

      <div style={{ border: '1px solid var(--borda, #e5e7eb)', borderRadius: 12, padding: '10px 12px', margin: '10px 0', background: '#fff' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, justifyContent: 'space-between', alignItems: 'baseline' }}>
          <strong>{bateu ? '✅ Meta de ' : '🎯 Meta de '}{ano}: {brl(meta.valorMensal)} × {meta.meses} meses = {brl(meta.total)}</strong>
          <span style={{ fontWeight: 700, color: bateu ? '#16a34a' : 'inherit' }}>
            {brl(totalAno)} de {brl(meta.total)} • {percentual.toFixed(0)}%
          </span>
        </div>
        <div role="progressbar" aria-valuenow={Math.round(percentual)} aria-valuemin={0} aria-valuemax={100}
          style={{ height: 10, borderRadius: 999, background: '#e5e7eb', overflow: 'hidden', marginTop: 8 }}>
          <div style={{
            width: `${Math.min(100, Math.max(0, percentual))}%`, height: '100%', borderRadius: 999,
            background: bateu ? '#16a34a' : percentual >= 75 ? '#f59e0b' : '#2563eb',
          }} />
        </div>
        <p style={{ margin: '6px 0 0', fontSize: '0.88rem', color: 'var(--muted)' }}>
          {bateu
            ? 'Meta alcançada. Agradecemos a sua contribuição à AMARBN e à Rádio Nordeste FM.'
            : `Restam ${brl(Math.max(0, meta.total - totalAno))} para o alcance da meta de ${ano}.`}
        </p>
      </div>

      <div className="form-linha">
        <Campo rotulo="Buscar mês (ex.: dezembro, 2026-12, paga, aberta)" value={busca}
          onChange={(e) => setBusca(e.target.value)} placeholder="Digite para filtrar…" />
        <SelectCampo rotulo="Ano" value={ano} onChange={(e) => setAno(e.target.value)}>
          {anos.map((a) => <option key={a} value={a}>{a}</option>)}
          <option value="todos">Todos os anos</option>
        </SelectCampo>
        <SelectCampo rotulo="Situação" value={situacao} onChange={(e) => setSituacao(e.target.value as typeof situacao)}>
          <option value="todas">Realizadas e em aberto</option>
          <option value="pagas">Somente realizadas</option>
          <option value="abertas">Somente em aberto</option>
        </SelectCampo>
      </div>

      {linhas.length === 0 ? (
        <p style={{ color: 'var(--muted)' }}>Não há contribuições correspondentes ao filtro selecionado.</p>
      ) : (
        <div style={{ display: 'grid', gap: 8 }}>
          {linhas.map((l) => {
            const vencida = !l.pago && !!l.vencimento && l.vencimento < hoje;
            return (
              <div key={l.chave} style={{ border: '1px solid var(--borda, #e5e7eb)', borderRadius: 10, padding: '10px 12px', background: '#fff' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
                  <b>{competenciaLabel(l.competencia)} — {brl(l.valor)}</b>
                  <span className={`etiqueta ${l.pago ? 'etiqueta-pago' : vencida ? 'etiqueta-atrasado' : 'etiqueta-pendente'}`}>
                    {l.pago ? '✅ Paga' : vencida ? '⚠️ Vencida em aberto' : '⏳ Em aberto'}
                  </span>
                </div>
                <p style={{ margin: '5px 0 0', fontSize: '0.88rem', color: 'var(--muted)' }}>
                  {l.pago
                    ? `${l.data ? `Baixa em ${formatarData(l.data)}` : 'Baixada'}${l.forma ? ` via ${l.forma}` : ''}${l.recibo ? ` • Recibo nº ${String(l.recibo.numero).padStart(4, '0')}` : ''}`
                    : `Vencimento: ${l.vencimento ? formatarData(l.vencimento) : '—'}`}
                </p>
                {l.recibo && (
                  <div className="acoes" style={{ marginTop: 8 }}>
                    <Botao variante="secundario"
                      onClick={() => gerarReciboPdf(l.recibo as Recibo, associado, { chaveArquivo: `recibo-associado-${(l.recibo as Recibo).id}`, pessoaId: associado.id })}>
                      🧾 Baixar recibo nº {String(l.recibo.numero).padStart(4, '0')}
                    </Botao>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
      <div className="acoes">
        <Botao variante="secundario" disabled={linhas.length === 0} onClick={baixarCsv}>
          Baixar histórico filtrado (CSV/Excel)
        </Botao>
      </div>
    </div>
  );
}

export function HistoricoContribuicoesAdmin({ aoErro }: { aoErro: (t: string) => void }) {
  const anoAtual = String(new Date().getFullYear());
  const [associados, setAssociados] = useState<Associado[]>([]);
  const [pagamentos, setPagamentos] = useState<Pagamento[]>([]);
  const [mensalidades, setMensalidades] = useState<Mensalidade[]>([]);
  const [config, setConfig] = useState<Record<string, string>>({});
  const [busca, setBusca] = useState('');
  const [selecionadoId, setSelecionadoId] = useState('');
  const [recibos, setRecibos] = useState<Recibo[]>([]);
  const [carregando, setCarregando] = useState(true);

  useEffect(() => {
    Promise.all([
      listAssociados(), listPagamentos({}), listMensalidades({}),
      getTodasConfigs().catch(() => ({} as Record<string, string>)),
    ])
      .then(([a, p, m, cfg]) => { setAssociados(a); setPagamentos(p); setMensalidades(m); setConfig(cfg); })
      .catch((e) => aoErro(e instanceof Error ? e.message : 'Erro ao carregar o histórico de contribuições.'))
      .finally(() => setCarregando(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!selecionadoId) { setRecibos([]); return; }
    listRecibos(selecionadoId).then(setRecibos).catch(() => setRecibos([]));
  }, [selecionadoId]);

  const meta = metaDeConfig(config);
  const resumo = useMemo(() => {
    const mapa = new Map<string, { totalGlobal: number; meses: Set<string>; totalAno: number; abertas: number }>();
    associados.forEach((a) => mapa.set(a.id, { totalGlobal: 0, meses: new Set(), totalAno: 0, abertas: 0 }));
    pagamentos.forEach((p) => {
      const r = mapa.get(p.associado_id);
      if (!r) return;
      r.totalGlobal += Number(p.valor);
      r.meses.add(competenciaDe(p));
      if (competenciaDe(p).startsWith(anoAtual)) r.totalAno += Number(p.valor);
    });
    mensalidades.forEach((m) => {
      if (m.situacao !== 'pago') {
        const r = mapa.get(m.associado_id);
        if (r) r.abertas += 1;
      }
    });
    return mapa;
  }, [associados, pagamentos, mensalidades, anoAtual]);

  const termo = normalizarTexto(busca);
  const filtrados = associados
    .filter((a) => !termo
      || normalizarTexto(a.nome).includes(termo)
      || normalizarTexto(a.matricula).includes(termo)
      || normalizarTexto(a.cpf ?? '').includes(termo))
    .sort((a, b) => a.nome.localeCompare(b.nome));
  const selecionado = associados.find((a) => a.id === selecionadoId) ?? null;

  return (
    <Cartao titulo="📚 Histórico de contribuições do associado">
      <p style={{ marginTop: 0, color: 'var(--muted)', fontSize: '0.9rem' }}>
        Pesquise pelo <b>nome ou matrícula</b> e selecione o associado para consultar o histórico completo:
        total global, meses pagos e em aberto, progresso na meta de {anoAtual} ({brl(meta.total)}),
        recibos para baixar e CSV. O mesmo histórico aparece na área do próprio associado.
      </p>
      <div className="form-linha">
        <Campo rotulo="Buscar associado (nome ou matrícula)" value={busca}
          onChange={(e) => setBusca(e.target.value)} placeholder="Ex.: Maria, 0010…" autoFocus />
      </div>
      {carregando && <p style={{ color: 'var(--muted)' }}>Carregando associados…</p>}
      {!carregando && filtrados.length === 0 && (
        <p style={{ color: 'var(--muted)' }}>Nenhum associado encontrado para “{busca}”.</p>
      )}
      <div style={{ display: 'grid', gap: 8, maxHeight: selecionado ? '38vh' : undefined, overflowY: selecionado ? 'auto' : undefined, paddingRight: 2 }}>
        {filtrados.slice(0, 60).map((a) => {
          const r = resumo.get(a.id);
          const bateu = !!r && meta.total > 0 && r.totalAno >= meta.total;
          const ativo = a.id === selecionadoId;
          return (
            <button key={a.id} type="button"
              onClick={() => setSelecionadoId(ativo ? '' : a.id)}
              style={{
                textAlign: 'left', cursor: 'pointer', background: ativo ? '#f0fdf4' : '#fff',
                border: `1px solid ${ativo ? '#16a34a' : 'var(--borda, #e5e7eb)'}`,
                borderRadius: 10, padding: '10px 12px', font: 'inherit', color: 'inherit', width: '100%',
              }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
                <b>{bateu ? '✅ ' : ''}{a.matricula} — {a.nome}{a.situacao !== 'ativo' ? ` (${a.situacao})` : ''}</b>
                <span style={{ fontWeight: 700 }}>{brl(r?.totalGlobal ?? 0)} <span style={{ color: 'var(--muted)', fontWeight: 400 }}>no total</span></span>
              </div>
              <div style={{ fontSize: '0.86rem', color: 'var(--muted)', marginTop: 3 }}>
                {r?.meses.size ?? 0} mês(es) pago(s) • {brl(r?.totalAno ?? 0)} de {brl(meta.total)} na meta de {anoAtual}
                {bateu ? ' • meta alcançada' : ''} • {r?.abertas ?? 0} em aberto
                {ativo ? ' • selecione para recolher' : ' • selecione para consultar o histórico'}
              </div>
            </button>
          );
        })}
      </div>
      {filtrados.length > 60 && (
        <p style={{ fontSize: '0.86rem', color: 'var(--muted)' }}>
          Mostrando os 60 primeiros de {filtrados.length} — refine a busca pelo nome ou matrícula.
        </p>
      )}
      {selecionado && (
        <div style={{ marginTop: 16, borderTop: '2px solid var(--borda, #e5e7eb)', paddingTop: 14 }}>
          <h3 style={{ marginTop: 0 }}>📚 {selecionado.matricula} — {selecionado.nome}</h3>
          <HistoricoContribuicoesAssociado
            associado={selecionado}
            mensalidades={mensalidades.filter((m) => m.associado_id === selecionado.id)}
            pagamentos={pagamentos.filter((p) => p.associado_id === selecionado.id)}
            recibos={recibos}
            config={config}
          />
        </div>
      )}
    </Cartao>
  );
}
