import { useEffect, useMemo, useState } from 'react';
import {
  baixarContribuicaoManual, getTodasConfigs, listMensalidades, listPagamentos,
  registrarLog, type Associado, type Mensalidade, type Pagamento,
} from '../lib/db';
import { brl, competenciaLabel, formatarData } from '../lib/format';
import { Aviso, Botao, Campo, Cartao, Modal, SelectCampo } from './ui';

/* Lançamento retroativo em lote + histórico completo por associado
 * (Alex, 17/12/2026): ao cadastrar as contribuições que já foram pagas,
 * cada mês entra baixado com a data lançada — aparece no financeiro
 * (pagamentos), no painel do associado como contribuição paga e com
 * recibo, montando todo o histórico. Mês já pago é pulado (sem duplicar).
 * O histórico filtra por associado/ano/situação e mostra o valor global
 * que cada um já contribuiu, quais meses e os meses em aberto. */

function mesesEntre(inicio: string, fim: string): string[] {
  if (!/^\d{4}-\d{2}$/.test(inicio) || !/^\d{4}-\d{2}$/.test(fim) || fim < inicio) return [];
  const out: string[] = [];
  let [ano, mes] = inicio.split('-').map(Number);
  const [anoFim, mesFim] = fim.split('-').map(Number);
  while ((ano < anoFim || (ano === anoFim && mes <= mesFim)) && out.length < 240) {
    out.push(`${ano}-${String(mes).padStart(2, '0')}`);
    mes += 1;
    if (mes > 12) { mes = 1; ano += 1; }
  }
  return out;
}

export function RetroativoAssociadoAdmin({ associados, idsComAcesso, usuarioId, aoAvisar, aoErro, aoMudar }: {
  associados: Associado[];
  idsComAcesso: Set<string>;
  usuarioId: string | null;
  aoAvisar: (t: string) => void;
  aoErro: (t: string) => void;
  aoMudar: () => void | Promise<void>;
}) {
  const hoje = new Date().toISOString().slice(0, 10);
  const [associadoId, setAssociadoId] = useState('');
  const [inicio, setInicio] = useState('');
  const [fim, setFim] = useState('');
  const [valor, setValor] = useState('5.00');
  const [forma, setForma] = useState<'dinheiro' | 'pix' | 'transferencia'>('dinheiro');
  const [modoData, setModoData] = useState<'mes' | 'unica'>('mes');
  const [diaMes, setDiaMes] = useState('10');
  const [dataUnica, setDataUnica] = useState(hoje);
  const [observacao, setObservacao] = useState('Contribuição retroativa lançada pela diretoria');
  const [mensalidades, setMensalidades] = useState<Mensalidade[]>([]);
  const [confirmando, setConfirmando] = useState(false);
  const [lancando, setLancando] = useState(false);
  const [progresso, setProgresso] = useState('');

  const associado = associados.find((a) => a.id === associadoId) ?? null;
  const meses = useMemo(() => mesesEntre(inicio, fim), [inicio, fim]);
  const jaPagos = useMemo(
    () => new Set(mensalidades.filter((m) => m.situacao === 'pago').map((m) => m.competencia)),
    [mensalidades],
  );
  const aLancar = meses.filter((m) => !jaPagos.has(m));
  const pulados = meses.filter((m) => jaPagos.has(m));
  const total = aLancar.length * (Number(valor) || 0);

  useEffect(() => {
    if (!associadoId) { setMensalidades([]); return; }
    listMensalidades({ associadoId }).then(setMensalidades).catch(() => undefined);
    const a = associados.find((x) => x.id === associadoId);
    if (a?.valor_mensalidade) setValor(Number(a.valor_mensalidade).toFixed(2));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [associadoId]);

  function dataDoMes(comp: string) {
    if (modoData === 'unica') return dataUnica;
    const dia = Math.min(Math.max(Number(diaMes) || 10, 1), 28);
    return `${comp}-${String(dia).padStart(2, '0')}`;
  }

  async function lancar() {
    if (!associado) return;
    setLancando(true);
    let ok = 0;
    const falhas: string[] = [];
    try {
      const config = await getTodasConfigs();
      const responsavel = config.responsavel || 'Administração AMARBN';
      // Reconferência na hora de lançar (Alex, 17/12/2026): a prévia pode
      // estar velha — mês que já foi pago (manual/app/retroativo) é pulado,
      // nunca duplicado. A baixa manual também recusa mês já pago no banco.
      const frescas = await listMensalidades({ associadoId: associado.id }).catch(() => mensalidades);
      setMensalidades(frescas);
      const pagosFrescos = new Set(frescas.filter((m) => m.situacao === 'pago').map((m) => m.competencia));
      const aLancarFresco = meses.filter((m) => !pagosFrescos.has(m));
      const puladosFrescos = meses.filter((m) => pagosFrescos.has(m));
      if (aLancarFresco.length === 0) {
        setConfirmando(false);
        aoAvisar(`⚠️ Todos os meses de ${competenciaLabel(inicio)} a ${competenciaLabel(fim)} já estão PAGOS para ${associado.nome}. Nada foi lançado, para não duplicar pagamento.`);
        return;
      }
      for (const comp of aLancarFresco) {
        setProgresso(`Lançando ${competenciaLabel(comp)} (${ok + falhas.length + 1}/${aLancarFresco.length})…`);
        try {
          await baixarContribuicaoManual({
            associado, competencia: comp, valor: Number(valor),
            dataPagamento: dataDoMes(comp), forma,
            observacao: observacao.trim() || undefined,
            registradoPor: usuarioId ?? 'admin', responsavel,
          });
          ok += 1;
        } catch (e) {
          falhas.push(`${competenciaLabel(comp)}: ${e instanceof Error ? e.message : 'erro'}`);
        }
      }
      await registrarLog(usuarioId, 'baixa_manual',
        `Retroativo em lote de ${associado.nome} (${associado.matricula}): ${ok} mês(es) baixado(s) de ${competenciaLabel(inicio)} a ${competenciaLabel(fim)}, ${brl(Number(valor))}/mês, total ${brl(ok * Number(valor))}${puladosFrescos.length ? `; ${puladosFrescos.length} já pago(s) pulado(s)` : ''}`);
      setConfirmando(false);
      setProgresso('');
      aoAvisar(`Retroativo de ${associado.nome}: ${ok} mês(es) lançado(s) e baixado(s), total ${brl(ok * Number(valor))} — já no financeiro e no histórico dele${idsComAcesso.has(associado.id) ? '' : ' (aparece quando ele criar o acesso)'}.${puladosFrescos.length ? ` ${puladosFrescos.length} mês(es) já pago(s) foram pulados, sem duplicar.` : ''}${falhas.length ? ` Falhas: ${falhas.join(' | ')}` : ''}`);
      setMensalidades(await listMensalidades({ associadoId: associado.id }).catch(() => mensalidades));
      await aoMudar();
    } catch (e) {
      aoErro(e instanceof Error ? e.message : 'Não foi possível lançar o retroativo.');
    } finally { setLancando(false); setProgresso(''); }
  }

  return (
    <Cartao titulo="🕘 Lançar contribuições retroativas em lote (histórico já pago)">
      <p style={{ marginTop: 0, color: 'var(--muted)', fontSize: '0.9rem' }}>
        Para cadastrar de uma vez os meses que o associado <b>já pagou</b>: escolha o associado
        (se ele ainda não estiver cadastrado, utilize a área de <b>pré-cadastro</b> e, em seguida, retorne
        aqui), o período e o valor mensal. Cada mês entra <b>baixado com a data lançada</b>, com
        recibo, no <b>financeiro</b> e no <b>painel do associado</b> como contribuição paga —
        montando todo o histórico. Mês já pago é <b>pulado</b>, sem duplicar.
      </p>
      <div className="form-linha">
        <SelectCampo rotulo="Associado" value={associadoId} onChange={(e) => setAssociadoId(e.target.value)}>
          <option value="">Selecione…</option>
          {associados.map((a) => (
            <option key={a.id} value={a.id}>
              {a.matricula} — {a.nome}{idsComAcesso.has(a.id) ? '' : ' (sem acesso ao portal)'}
            </option>
          ))}
        </SelectCampo>
        <Campo rotulo="Primeiro mês pago" type="month" value={inicio} onChange={(e) => setInicio(e.target.value)} />
        <Campo rotulo="Último mês pago" type="month" value={fim} onChange={(e) => setFim(e.target.value)} />
        <Campo rotulo="Valor de cada mês (R$)" type="number" min="0" step="0.01" value={valor} onChange={(e) => setValor(e.target.value)} />
        <SelectCampo rotulo="Forma de pagamento" value={forma} onChange={(e) => setForma(e.target.value as typeof forma)}>
          <option value="dinheiro">Dinheiro</option>
          <option value="pix">Pix</option>
          <option value="transferencia">Transferência</option>
        </SelectCampo>
        <SelectCampo rotulo="Data de cada contribuição" value={modoData} onChange={(e) => setModoData(e.target.value as typeof modoData)}>
          <option value="mes">No próprio mês (dia abaixo)</option>
          <option value="unica">Mesma data para todos (acerto de uma vez)</option>
        </SelectCampo>
        {modoData === 'mes'
          ? <Campo rotulo="Dia do mês do pagamento" type="number" min="1" max="28" value={diaMes} onChange={(e) => setDiaMes(e.target.value)} />
          : <Campo rotulo="Data do acerto" type="date" value={dataUnica} onChange={(e) => setDataUnica(e.target.value)} />}
        <Campo rotulo="Observação" value={observacao} onChange={(e) => setObservacao(e.target.value)} />
      </div>
      {associado && meses.length > 0 && (
        <Aviso
          tipo="info"
          texto={`${associado.nome}: ${aLancar.length} mês(es) a lançar (${aLancar.map(competenciaLabel).join(', ') || 'nenhum'}), total ${brl(total)}.${pulados.length ? ` ⚠️ Já PAGOS e pulados (sem duplicar): ${pulados.map((c) => { const m = mensalidades.find((x) => x.competencia === c); return `${competenciaLabel(c)}${m ? ` (${brl(m.valor)})` : ''}`; }).join(', ')}.` : ''}`}
        />
      )}
      {progresso && <Aviso tipo="info" texto={progresso} />}
      <Botao
        disabled={!associado || aLancar.length === 0 || !(Number(valor) > 0) || lancando}
        onClick={() => setConfirmando(true)}
      >
        {lancando ? 'Lançando…' : `Lançar ${aLancar.length || ''} mês(es) retroativo(s) — ${brl(total)}`}
      </Botao>
      {confirmando && associado && (
        <Modal titulo="Confirmar lançamento retroativo?" aoFechar={() => !lancando && setConfirmando(false)}>
          <p>
            Lançar e baixar <strong>{aLancar.length} mês(es)</strong> de{' '}
            <strong>{associado.nome} ({associado.matricula})</strong>, de {competenciaLabel(inicio)} a{' '}
            {competenciaLabel(fim)}, {brl(Number(valor))} por mês, total <strong>{brl(total)}</strong>,
            via {forma}, com data {modoData === 'mes' ? `dia ${diaMes} de cada mês` : formatarData(dataUnica)}.
            Cada mês gera recibo e entra no financeiro e no histórico do associado.
            {pulados.length > 0 && <> {pulados.length} mês(es) já pago(s) serão pulados.</>}
          </p>
          <div className="acoes">
            <Botao variante="secundario" disabled={lancando} onClick={() => setConfirmando(false)}>Cancelar</Botao>
            <Botao disabled={lancando} onClick={lancar}>
              {lancando ? 'Lançando…' : 'Confirmar e lançar'}
            </Botao>
          </div>
        </Modal>
      )}
    </Cartao>
  );
}

export function HistoricoAssociadoAdmin({ associados }: { associados: Associado[] }) {
  const [associadoId, setAssociadoId] = useState('');
  const [ano, setAno] = useState('todos');
  const [situacao, setSituacao] = useState<'todas' | 'pagas' | 'abertas'>('todas');
  const [pagamentos, setPagamentos] = useState<Pagamento[]>([]);
  const [mensalidades, setMensalidades] = useState<Mensalidade[]>([]);
  const [carregando, setCarregando] = useState(false);

  const associado = associados.find((a) => a.id === associadoId) ?? null;

  useEffect(() => {
    if (!associadoId) { setPagamentos([]); setMensalidades([]); return; }
    setCarregando(true);
    Promise.all([
      listPagamentos({ associadoId }).catch(() => [] as Pagamento[]),
      listMensalidades({ associadoId }).catch(() => [] as Mensalidade[]),
    ]).then(([p, m]) => { setPagamentos(p); setMensalidades(m); })
      .finally(() => setCarregando(false));
  }, [associadoId]);

  const anos = useMemo(() => {
    const s = new Set<string>();
    mensalidades.forEach((m) => s.add(m.competencia.slice(0, 4)));
    pagamentos.forEach((p) => s.add(p.data_pagamento.slice(0, 4)));
    return [...s].sort().reverse();
  }, [mensalidades, pagamentos]);

  const pagFiltrados = pagamentos.filter((p) =>
    ano === 'todos' || (p.mensalidade?.competencia ?? p.data_pagamento).startsWith(ano));
  const abertas = mensalidades
    .filter((m) => m.situacao !== 'pago' && (ano === 'todos' || m.competencia.startsWith(ano)))
    .sort((a, b) => a.competencia.localeCompare(b.competencia));
  const totalGlobal = pagamentos.reduce((s, p) => s + Number(p.valor), 0);
  const totalFiltrado = pagFiltrados.reduce((s, p) => s + Number(p.valor), 0);
  const mesesPagos = new Set(pagamentos.map((p) => p.mensalidade?.competencia).filter(Boolean)).size;

  function baixarCsv() {
    if (!associado) return;
    const linhas = [
      ['Associado', 'Matricula', 'Mes', 'Valor', 'Data pagamento', 'Forma'],
      ...pagFiltrados.map((p) => [
        associado.nome, associado.matricula,
        competenciaLabel(p.mensalidade?.competencia ?? ''),
        Number(p.valor).toFixed(2).replace('.', ','),
        formatarData(p.data_pagamento), p.forma,
      ]),
      ['', '', 'TOTAL', totalFiltrado.toFixed(2).replace('.', ','), '', ''],
    ];
    const csv = '﻿' + linhas.map((l) => l.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(';')).join('\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `historico-contribuicoes-${associado.matricula}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <Cartao titulo="📚 Histórico de contribuições por associado (valor global e meses)">
      <div className="form-linha">
        <SelectCampo rotulo="Associado" value={associadoId} onChange={(e) => setAssociadoId(e.target.value)}>
          <option value="">Selecione…</option>
          {associados.map((a) => (
            <option key={a.id} value={a.id}>{a.matricula} — {a.nome}</option>
          ))}
        </SelectCampo>
        <SelectCampo rotulo="Ano" value={ano} onChange={(e) => setAno(e.target.value)}>
          <option value="todos">Todos os anos</option>
          {anos.map((a) => <option key={a} value={a}>{a}</option>)}
        </SelectCampo>
        <SelectCampo rotulo="Situação" value={situacao} onChange={(e) => setSituacao(e.target.value as typeof situacao)}>
          <option value="todas">Pagas e em aberto</option>
          <option value="pagas">Só pagas</option>
          <option value="abertas">Só em aberto</option>
        </SelectCampo>
      </div>
      {associado && (
        <>
          <div className="grade" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(150px,1fr))' }}>
            <div className="cartao indicador"><div className="valor">{brl(totalGlobal)}</div><div className="rotulo">Total global já contribuído</div></div>
            <div className="cartao indicador"><div className="valor">{mesesPagos}</div><div className="rotulo">Meses pagos</div></div>
            <div className="cartao indicador"><div className="valor">{brl(totalFiltrado)}</div><div className="rotulo">Total no filtro ({pagFiltrados.length} lançamento(s))</div></div>
            <div className="cartao indicador"><div className="valor">{abertas.length}</div><div className="rotulo">Parcelas em aberto no filtro</div></div>
          </div>
          {carregando && <p style={{ color: 'var(--muted)' }}>Carregando histórico…</p>}
          {situacao !== 'abertas' && (
            <div className="tabela-wrap">
              <table className="tabela">
                <thead><tr><th>Mês</th><th>Valor</th><th>Pago em</th><th>Forma</th></tr></thead>
                <tbody>
                  {[...pagFiltrados]
                    .sort((a, b) => (a.mensalidade?.competencia ?? '').localeCompare(b.mensalidade?.competencia ?? ''))
                    .map((p) => (
                      <tr key={p.id}>
                        <td>{p.mensalidade ? competenciaLabel(p.mensalidade.competencia) : '—'}</td>
                        <td>{brl(p.valor)}</td>
                        <td>{formatarData(p.data_pagamento)}</td>
                        <td>{p.forma}</td>
                      </tr>
                    ))}
                  {pagFiltrados.length === 0 && (
                    <tr><td colSpan={4}>Nenhuma contribuição paga neste filtro.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
          {situacao !== 'pagas' && abertas.length > 0 && (
            <p style={{ fontSize: '0.9rem' }}>
              <b>Em aberto:</b>{' '}
              {abertas.map((m) => `${competenciaLabel(m.competencia)} (${brl(m.valor)}, vence ${formatarData(m.vencimento)})`).join(' • ')}
            </p>
          )}
          <Botao variante="secundario" disabled={pagFiltrados.length === 0} onClick={baixarCsv}>
            Baixar histórico filtrado (CSV/Excel)
          </Botao>
        </>
      )}
    </Cartao>
  );
}
