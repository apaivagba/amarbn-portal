import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useAuth, hashSenha } from '../lib/auth';
import {
  competenciaAtual, criarAdmin, deleteAdmin, deleteAssociado, deleteComunicado,
  deleteDocumento, deleteMensalidade, deleteNoticia, deletePagamento, deleteRecibo, exportarBackup,
  gerarMensalidadesPeriodo, gerarParcelasAnoInteiro, atualizarValorDoacaoMensal, getTodasConfigs, listAdmins, listAssociados, listComunicados,
  listDocumentos, listLogs, listMensalidades, listNoticias, listPagamentos, listRecibos, registrarLog,
  listRegistroAcessos, gerarCsvRegistroAcessos,
  registrarPagamento, saveAssociado, saveComunicado, saveConfig, saveDocumento, saveNoticia, uploadFoto,
  listConfirmacoesPagamento, type ConfirmacaoPagamento, contribuicoesVencidasEmAberto, normalizarTexto,
  baixarContribuicaoManual, listNotificacoes,
  adicionarContribuicaoAvulsa, gerarParcelasAssociadoIndividual,
  identificarAssociadosPendentes, listIdsAssociadosComAcesso, updatePagamento,
  type AssociadoPendenteIdentificado,
  listLancamentosAmarbn, saveLancamentoAmarbn, deleteLancamentoAmarbn, type LancamentoAmarbn,
  listComprovantes, type ComprovanteFinanceiro,
  listEnquetes, statusEfetivoEnquete,
  updateAdminNivel, updateMensalidade,
  type AdminRow, type Associado, type Comunicado, type Documento, type LogAdmin,
  type Mensalidade, type Noticia, type Pagamento, type Recibo,
} from '../lib/db';
import { brl, competenciaLabel, ehCompetenciaAvulsa, formatarData, formatarDataHora } from '../lib/format';
import { gerarDeclaracaoAdimplenciaPdf, gerarListaAdimplenciaAmarbnPdf, gerarPrestacaoSemestralAmarbnPdf, gerarReciboPdf, gerarRelatorioPdf } from '../lib/pdf';
import { NIVEIS_ACESSO, podeEditarDados, podeGerenciarEnquetes, podeVerAba, podeVerFinanceiro, relatoriosCompletos, rotuloNivel } from '../lib/permissoes';
import { Botao, Campo, Cartao, Aviso, Modal, SelectCampo } from '../components/ui';
import MemberArea, { DadosAssociado, TabelaMensalidades } from './Member';
import RadioAdmin from './RadioAdmin';
import { ConfirmacoesPendentesAdmin } from '../components/confirmacoes';
import { EnquetesAdmin } from '../components/enquetes';
import { ArquivoDocumentos } from '../components/arquivo';
import { SecaoComprovante } from '../components/comprovante';
import { CentralNotificacoes, FilaWhatsApp } from '../components/notificacoes';
import { FiltrosFinanceiro, type ItemFinanceiroFiltrado } from '../components/filtros-financeiro';
import { ModalIdentificacaoPendente } from '../components/identificacao-pendente';
import { BotaoAlterarSenha } from '../components/alterar-senha';
import { RetroativoAssociadoAdmin } from '../components/retroativo-associado';
import { HistoricoContribuicoesAdmin } from '../components/historico-contribuicoes';
import { DashboardContribuicoesAdmin } from '../components/dashboard-contribuicoes';

type AbaAdmin =
  | 'painel' | 'dashboard' | 'historico' | 'minha-area' | 'notificacoes' | 'associados' | 'mensalidades' | 'pagamentos' | 'financeiro' | 'recibos' | 'prestacao'
  | 'relatorios' | 'declaracao' | 'comunicados' | 'noticias' | 'enquetes' | 'arquivo' | 'documentos' | 'configuracoes' | 'logs' | 'radio';

const ABAS: { id: AbaAdmin; rotulo: string }[] = [
  { id: 'painel', rotulo: 'Painel' },
  { id: 'dashboard', rotulo: '📊 Dashboard contribuições' },
  { id: 'historico', rotulo: '📚 Histórico contribuições' },
  { id: 'minha-area', rotulo: '💚 Minha área' },
  { id: 'notificacoes', rotulo: '🔔 Notificações' },
  { id: 'associados', rotulo: 'Associados AMARBN' },
  { id: 'mensalidades', rotulo: 'Mensalidades' },
  { id: 'pagamentos', rotulo: '⬇️ Baixa manual / Pagamentos' },
  { id: 'financeiro', rotulo: '💰 Financeiro' },
  { id: 'recibos', rotulo: 'Recibos' },
  { id: 'prestacao', rotulo: 'Prestação de contas' },
  { id: 'relatorios', rotulo: 'Relatórios' },
  { id: 'declaracao', rotulo: 'Declaração de adimplência' },
  { id: 'documentos', rotulo: 'Documentos' },
  { id: 'comunicados', rotulo: 'Comunicados' },
  { id: 'noticias', rotulo: 'Notícias' },
  { id: 'enquetes', rotulo: '🗳️ Enquetes' },
  { id: 'arquivo', rotulo: '🗂️ Arquivo de documentos' },
  { id: 'configuracoes', rotulo: 'Configurações' },
];

export default function Admin({ aoMudarIdentidadeFinanceiro }: { aoMudarIdentidadeFinanceiro?: (identidade: 'amarbn' | 'radio' | null) => void } = {}) {
  const { sessao } = useAuth();
  const [aba, setAba] = useState<AbaAdmin>(() => (podeVerAba(sessao?.nivel ?? null, 'painel') ? 'painel' : 'associados'));
  const [erro, setErro] = useState('');
  const [ok, setOk] = useState('');
  const nivel = sessao?.nivel ?? null;
  const [confPendentes, setConfPendentes] = useState(0);
  const [enqPendentes, setEnqPendentes] = useState(0);
  const [notifNaoLidas, setNotifNaoLidas] = useState(0);
  useEffect(() => {
    if (!podeVerAba(nivel, 'notificacoes')) return;
    listNotificacoes('amarbn')
      .then((l) => setNotifNaoLidas(l.filter((n) => !n.lida_em && (podeVerFinanceiro(nivel) || !['pagamento_informado', 'baixa_pagamento', 'pagamento_recusado', 'comprovante', 'lancamento_financeiro'].includes(n.tipo))).length))
      .catch(() => undefined);
  }, [nivel, aba]);
  useEffect(() => {
    if (!podeGerenciarEnquetes(nivel, 'amarbn')) return;
    listEnquetes('amarbn')
      .then((l) => setEnqPendentes(l.filter((e) => ['aguardando_aprovacao', 'encerrada_aguardando_resultado'].includes(statusEfetivoEnquete(e))).length))
      .catch(() => undefined);
  }, [nivel, aba]);
  useEffect(() => {
    if (!podeVerFinanceiro(nivel)) return;
    listConfirmacoesPagamento('amarbn')
      .then((l) => setConfPendentes(l.filter((c) => c.status === 'aguardando').length))
      .catch(() => undefined);
  }, [nivel, aba]);
  const somenteLeitura = !podeEditarDados(nivel);
  const abasVisiveis = ABAS.filter((a) => podeVerAba(nivel, a.id));
  const abaPermitida = podeVerAba(nivel, aba);
  useEffect(() => {
    // Cabeçalho acompanha a área: financeiro AMARBN com logo AMARBN;
    // área/financeiro da rádio com logo Nordeste FM (Alex, 16/12/2026).
    aoMudarIdentidadeFinanceiro?.(aba === 'radio' ? 'radio' : 'amarbn');
    return () => aoMudarIdentidadeFinanceiro?.(null);
  }, [aba, aoMudarIdentidadeFinanceiro]);
  const irParaSeguro = (a: AbaAdmin) => { if (podeVerAba(nivel, a)) setAba(a); };

  return (
    <main className="pagina">
      <div className="menu-lateral abas-topo">
        {abasVisiveis.map((a) => (
          <button
            key={a.id}
            className={`btn ${aba === a.id ? 'btn-primario ativo' : 'btn-fantasma-escuro'}`}
            onClick={() => { setAba(a.id); setErro(''); setOk(''); }}
          >
            {a.rotulo}{a.id === 'notificacoes' && notifNaoLidas > 0 ? ` ${notifNaoLidas}` : ''}{a.id === 'pagamentos' && confPendentes > 0 ? ` 🔔 ${confPendentes}` : ''}{a.id === 'enquetes' && enqPendentes > 0 ? ` 🔔 ${enqPendentes}` : ''}
          </button>
        ))}
      </div>
      {erro && <Aviso tipo="erro" texto={erro} />}
      {ok && <Aviso tipo="sucesso" texto={ok} />}
      {/* Barra compacta de comprovante DEPOIS do menu (Alex, 15/12/2026
          22:58): uma linha discreta, sem empurrar menu nem histórico.
          No Financeiro ela não duplica — lá dentro já tem a mesma barra
          compacta, com recarga da lista ao lançar (igual à rádio). */}
      {aba !== 'financeiro' && aba !== 'prestacao' && (
        <div style={{ marginBottom: 10 }}>
          <SecaoComprovante origem="amarbn" aoAvisar={(t) => setOk(t)} aoErro={(t) => setErro(t)} />
        </div>
      )}
      {abaPermitida && podeVerFinanceiro(nivel) && !somenteLeitura && (
        <div
          style={{
            display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center',
            background: '#fff7ed', border: '1px solid #fed7aa', borderRadius: 10,
            padding: '8px 10px', marginBottom: 10,
          }}
        >
          <button
            className="btn"
            style={{ background: 'var(--laranja)', color: '#fff', padding: '8px 14px' }}
            onClick={() => {
              setAba('pagamentos'); setErro(''); setOk('');
              window.setTimeout(() => document.getElementById('baixa-manual-associado')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
            }}
          >
            ⬇️ Baixa manual do Associado AMARBN
          </button>
          <span style={{ fontSize: '0.88rem', color: 'var(--muted)' }}>
            Contribuições pagas fora do portal ou não comunicadas podem ser baixadas manualmente, com emissão do respectivo recibo.
          </span>
        </div>
      )}
      {!abaPermitida ? (
        <Aviso tipo="erro" texto="Você não tem acesso a esta área. Fale com a administração para liberar o acesso." />
      ) : (
        <>
          {aba === 'painel' && <Painel irPara={irParaSeguro} nivel={nivel} somenteLeitura={somenteLeitura} usuarioId={sessao?.usuarioId ?? null} aoAvisar={(t) => setOk(t)} aoErro={(t) => setErro(t)} />}
          {aba === 'dashboard' && <DashboardContribuicoesAdmin somenteLeitura={somenteLeitura} usuarioId={sessao?.usuarioId ?? null} aoAvisar={(t) => setOk(t)} aoErro={(t) => setErro(t)} />}
          {aba === 'historico' && <HistoricoContribuicoesAdmin aoErro={(t) => setErro(t)} />}
          {aba === 'minha-area' && <MinhaAreaDiretor sessao={sessao} />}
          {aba === 'notificacoes' && (<>
            <CentralNotificacoes
              origem="amarbn"
              nomeLeitor={sessao?.nome ?? 'Diretoria AMARBN'}
              podeEditar={!somenteLeitura}
              ocultarFinanceiro={!podeVerFinanceiro(nivel)}
              aoAbrirAba={(a) => irParaSeguro(a as AbaAdmin)}
              aoAvisar={(t) => setOk(t)}
              aoErro={(t) => setErro(t)}
              aoMudarNaoLidas={setNotifNaoLidas}
            />
            {podeVerFinanceiro(nivel) && (<FilaWhatsApp origem="amarbn" nomeLeitor={sessao?.nome ?? 'Diretoria AMARBN'} podeEditar={!somenteLeitura} aoAvisar={(t) => setOk(t)} aoErro={(t) => setErro(t)} />)}
            </>
          )}
          {aba === 'associados' && <Associados veFinanceiro={podeVerFinanceiro(nivel)} somenteLeitura={somenteLeitura} aoAvisar={(t) => setOk(t)} aoErro={(t) => setErro(t)} />}
          {aba === 'mensalidades' && <MensalidadesAdmin somenteLeitura={somenteLeitura} aoAvisar={(t) => setOk(t)} aoErro={(t) => setErro(t)} />}
          {aba === 'pagamentos' && <PagamentosAdmin somenteLeitura={somenteLeitura} usuarioId={sessao?.usuarioId ?? null} nomeDecisor={sessao?.nome ?? 'Diretoria AMARBN'} aoAvisar={(t) => setOk(t)} aoErro={(t) => setErro(t)} />}
          {aba === 'financeiro' && <FinanceiroAmarbn somenteLeitura={somenteLeitura} podeFinanceiro={podeVerFinanceiro(nivel)} usuarioId={sessao?.usuarioId ?? null} nomeRegistrador={sessao?.nome ?? 'Diretoria AMARBN'} aoAvisar={(t) => setOk(t)} aoErro={(t) => setErro(t)} />}
          {aba === 'recibos' && <RecibosAdmin somenteLeitura={somenteLeitura} aoAvisar={(t) => setOk(t)} aoErro={(t) => setErro(t)} />}
          {aba === 'prestacao' && <PrestacaoSemestralAmarbn podeFinanceiro={podeVerFinanceiro(nivel)} aoIrFinanceiro={() => irParaSeguro('financeiro')} aoAvisar={(t) => setOk(t)} aoErro={(t) => setErro(t)} />}
          {aba === 'relatorios' && <Relatorios completo={relatoriosCompletos(nivel)} />}
          {aba === 'declaracao' && <DeclaracaoAdimplencia />}
          {aba === 'comunicados' && <ComunicadosAdmin aoAvisar={(t) => setOk(t)} aoErro={(t) => setErro(t)} />}
          {aba === 'noticias' && <NoticiasAdmin aoAvisar={(t) => setOk(t)} aoErro={(t) => setErro(t)} />}
          {aba === 'enquetes' && <EnquetesAdmin origem="amarbn" nomeDiretor={sessao?.nome ?? 'Diretoria AMARBN'} aoAvisar={(t) => setOk(t)} aoErro={(t) => setErro(t)} />}
          {aba === 'arquivo' && <ArquivoDocumentos origem="amarbn" podeEditar={!somenteLeitura} aoAvisar={(t) => setOk(t)} aoErro={(t) => setErro(t)} />}
          {aba === 'documentos' && <DocumentosAdmin aoAvisar={(t) => setOk(t)} aoErro={(t) => setErro(t)} />}
          {aba === 'configuracoes' && <Configuracoes aoAvisar={(t) => setOk(t)} aoErro={(t) => setErro(t)} />}
          {aba === 'logs' && <LogsAdmin />}
          {aba === 'radio' && <RadioAdmin aoMudarIdentidadeFinanceiro={aoMudarIdentidadeFinanceiro} aoAvisar={(t) => setOk(t)} aoErro={(t) => setErro(t)} nivel={nivel} />}
        </>
      )}
    </main>
  );
}

/* ------------------------------- Painel ------------------------------ */

function Painel({ irPara, nivel, somenteLeitura, usuarioId, aoAvisar, aoErro }: {
  irPara: (aba: AbaAdmin) => void; nivel: string | null;
  somenteLeitura: boolean; usuarioId: string | null;
  aoAvisar: (t: string) => void; aoErro: (t: string) => void;
}) {
  const veFinanceiro = podeVerFinanceiro(nivel);
  const [associados, setAssociados] = useState<Associado[]>([]);
  const [mensalidades, setMensalidades] = useState<Mensalidade[]>([]);
  const [pagamentos, setPagamentos] = useState<Pagamento[]>([]);
  const [erro, setErro] = useState('');

  useEffect(() => {
    Promise.all([
      listAssociados(),
      veFinanceiro ? listMensalidades({}) : Promise.resolve([] as Mensalidade[]),
      veFinanceiro ? listPagamentos({}) : Promise.resolve([] as Pagamento[]),
    ])
      .then(([a, m, p]) => { setAssociados(a); setMensalidades(m); setPagamentos(p); })
      .catch((e) => setErro(e instanceof Error ? e.message : 'Erro ao carregar o painel.'));
  }, []);

  const hoje = new Date().toISOString().slice(0, 10);
  const mesAtual = competenciaAtual();
  const anoAtual = new Date().getFullYear();

  const ind = useMemo(() => {
    const ativos = associados.filter((a) => a.situacao === 'ativo');
    const vencidas = mensalidades.filter((m) => m.situacao !== 'pago' && m.vencimento < hoje);
    const idsInadimplentes = new Set(vencidas.map((m) => m.associado_id));
    const emDia = ativos.filter((a) => !idsInadimplentes.has(a.id)).length;
    const arrecMes = pagamentos
      .filter((p) => p.data_pagamento.slice(0, 7) === mesAtual)
      .reduce((s, p) => s + p.valor, 0);
    const arrecAno = pagamentos
      .filter((p) => Number(p.data_pagamento.slice(0, 4)) === anoAtual)
      .reduce((s, p) => s + p.valor, 0);
    const novos = associados.filter((a) => (a.created_at ?? '').slice(0, 7) === mesAtual).length;
    return {
      total: associados.length,
      ativos: ativos.length,
      inativos: associados.filter((a) => a.situacao === 'inativo').length,
      suspensos: associados.filter((a) => a.situacao === 'suspenso').length,
      inadimplentes: idsInadimplentes.size,
      emDia,
      arrecMes,
      arrecAno,
      pendentes: mensalidades.filter((m) => m.situacao === 'pendente').length,
      vencidas: vencidas.length,
      novos,
    };
  }, [associados, mensalidades, pagamentos, hoje, mesAtual, anoAtual]);

  const mesesGrafico = useMemo(() => {
    const mapa = new Map<string, number>();
    for (let i = 5; i >= 0; i--) {
      const d = new Date();
      d.setMonth(d.getMonth() - i);
      mapa.set(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`, 0);
    }
    pagamentos.forEach((p) => {
      const chave = p.data_pagamento.slice(0, 7);
      if (mapa.has(chave)) mapa.set(chave, (mapa.get(chave) ?? 0) + p.valor);
    });
    return [...mapa.entries()].map(([comp, valor]) => ({ comp, valor }));
  }, [pagamentos]);

  const anosGrafico = useMemo(() => {
    const mapa = new Map<number, number>();
    pagamentos.forEach((p) => {
      const ano = Number(p.data_pagamento.slice(0, 4));
      mapa.set(ano, (mapa.get(ano) ?? 0) + p.valor);
    });
    return [...mapa.entries()].sort((a, b) => a[0] - b[0]).map(([ano, valor]) => ({ ano, valor }));
  }, [pagamentos]);

  const maxMes = Math.max(1, ...mesesGrafico.map((m) => m.valor));
  const maxAno = Math.max(1, ...anosGrafico.map((m) => m.valor));

  return (
    <div className="grade">
      {erro && <Aviso tipo="erro" texto={erro} />}
      {/* Dashboard de contribuições na tela inicial da diretoria, bem
          visível no topo do Painel (Alex, 17/12/2026). Versão resumida
          com meta, quem bateu e quem não bateu; o completo (filtros,
          relatórios, editar meta) fica na aba Dashboard contribuições. */}
      {veFinanceiro && (
        <DashboardContribuicoesAdmin
          compacto
          somenteLeitura={somenteLeitura}
          usuarioId={usuarioId}
          aoAvisar={aoAvisar}
          aoErro={aoErro}
          aoAbrirCompleto={() => irPara('dashboard')}
        />
      )}
      <div className="grade grade-4">
        <div className="cartao indicador"><div className="valor">{ind.total}</div><div className="rotulo">Associados AMARBN</div></div>
        <div className="cartao indicador destaque"><div className="valor">{ind.ativos}</div><div className="rotulo">Ativos</div></div>
        {veFinanceiro && (<div className="cartao indicador erro"><div className="valor">{ind.inadimplentes}</div><div className="rotulo">Inadimplentes</div></div>)}
        {veFinanceiro && (<div className="cartao indicador"><div className="valor">{brl(ind.arrecMes)}</div><div className="rotulo">Arrecadado no mês</div></div>)}
        {veFinanceiro && (<div className="cartao indicador alerta"><div className="valor">{ind.pendentes}</div><div className="rotulo">Mensalidades pendentes</div></div>)}
        {veFinanceiro && (<div className="cartao indicador erro"><div className="valor">{ind.vencidas}</div><div className="rotulo">Mensalidades vencidas</div></div>)}
      </div>

      {veFinanceiro && (
      <Cartao titulo="Arrecadação mensal (últimos 6 meses)">
          <div className="grafico">
            {mesesGrafico.map((m) => (
              <div className="barra-wrap" key={m.comp}>
                <span className="val">{m.valor > 0 ? brl(m.valor) : ''}</span>
                <div className="barra" style={{ height: `${Math.max(2, (m.valor / maxMes) * 100)}%` }} />
                <span className="rot">{competenciaLabel(m.comp).slice(0, 3)}</span>
              </div>
            ))}
          </div>
      </Cartao>
      )}

      <Cartao titulo="Atalhos">
        <div className="acoes">
          <Botao onClick={() => irPara('associados')}>Cadastrar Associado AMARBN</Botao>
          {veFinanceiro && (<Botao onClick={() => irPara('pagamentos')}>⬇️ Baixa manual do associado</Botao>)}
          {veFinanceiro && (<Botao onClick={() => irPara('dashboard')}>📊 Dashboard de contribuições — meta</Botao>)}
          {veFinanceiro && (<Botao variante="secundario" onClick={() => irPara('historico')}>📚 Histórico de contribuições do Associado AMARBN</Botao>)}
          {veFinanceiro && (<Botao onClick={() => irPara('financeiro')}>💰 Financeiro — entradas e saídas</Botao>)}
          {veFinanceiro && (<Botao onClick={() => irPara('prestacao')}>Prestação de contas</Botao>)}
          {veFinanceiro && (<Botao onClick={() => irPara('mensalidades')}>Consultar inadimplência</Botao>)}
          {veFinanceiro && (<Botao onClick={() => irPara('recibos')}>Emitir recibos</Botao>)}
          <Botao onClick={() => irPara('relatorios')}>Emitir relatórios</Botao>
        </div>
      </Cartao>
    </div>
  );
}

/* ---------------------------- Associados ----------------------------- */

function Associados({ veFinanceiro, somenteLeitura, aoAvisar, aoErro }: { veFinanceiro: boolean; somenteLeitura: boolean; aoAvisar: (t: string) => void; aoErro: (t: string) => void }) {
  const { sessao } = useAuth();
  const [lista, setLista] = useState<Associado[]>([]);
  const [busca, setBusca] = useState('');
  const [editando, setEditando] = useState<Associado | null>(null);
  const [novo, setNovo] = useState(false);
  const [ver, setVer] = useState<Associado | null>(null);
  const [excluindo, setExcluindo] = useState<Associado | null>(null);
  const [apagando, setApagando] = useState(false);
  const [confirmouExcluir, setConfirmouExcluir] = useState(false);
  const [idsComAcesso, setIdsComAcesso] = useState<Set<string>>(new Set());

  async function carregar() {
    try {
      setLista(await listAssociados(busca));
      listIdsAssociadosComAcesso().then(setIdsComAcesso).catch(() => undefined);
    } catch (e) {
      aoErro(e instanceof Error ? e.message : 'Erro ao listar associados.');
    }
  }
  useEffect(() => { carregar(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [busca]);

  return (
    <div className="grade">
      <Cartao titulo="Associados AMARBN" acao={somenteLeitura ? undefined : <Botao onClick={() => { setEditando(null); setNovo(true); }}>+ Cadastrar Associado AMARBN</Botao>}>
        <input
          placeholder="Pesquisar por nome, matrícula ou CPF…"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          style={{ width: '100%', padding: 9, border: '1px solid var(--borda)', borderRadius: 8, marginBottom: 12 }}
        />
        <div className="tabela-wrap">
          <table className="tabela">
            <thead>
              <tr><th>Matrícula</th><th>Nome</th><th>CPF</th><th>Situação</th>{veFinanceiro && <th>Mensalidade</th>}<th></th></tr>
            </thead>
            <tbody>
              {lista.map((a) => (
                <tr key={a.id}>
                  <td>{a.matricula}</td>
                  <td>{a.nome} <span className="etiqueta etiqueta-ativo">Associado AMARBN</span>{!idsComAcesso.has(a.id) && (
                    <div><span className="etiqueta etiqueta-pendente">⏳ sem acesso ao portal — pré-cadastro</span></div>
                  )}</td>
                  <td>{a.cpf || '—'}</td>
                  <td><span className={`etiqueta etiqueta-${a.situacao}`}>{a.situacao}</span></td>
                  {veFinanceiro && <td>{brl(a.valor_mensalidade)}</td>}
                  <td>
                    <button className="btn btn-fantasma-escuro" onClick={() => setVer(a)}>Ver</button>{' '}
                    {sessao?.nivel === 'master' && (
                      <><BotaoAlterarSenha alvo={{ nome: a.nome, login: a.matricula, papel: 'associado', associadoId: a.id }} aoAvisar={aoAvisar} aoErro={aoErro} />{' '}</>
                    )}
                    {!somenteLeitura && (
                      <>
                        <button className="btn btn-fantasma-escuro" onClick={() => { setEditando(a); setNovo(false); }}>Editar</button>{' '}
                        <button className="btn btn-perigo" onClick={() => { setConfirmouExcluir(false); setExcluindo(a); }}>Excluir</button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {lista.length === 0 && <p>Nenhum Associado AMARBN encontrado.</p>}
      </Cartao>

      {ver && (
        <Modal titulo={`${ver.nome} — matrícula ${ver.matricula}`} aoFechar={() => setVer(null)}>
          <DadosAssociado associado={ver} />
          <p style={{ fontSize: '0.85rem', color: 'var(--muted)' }}>
            O histórico financeiro é preservado mesmo quando o associado é inativado.
          </p>
        </Modal>
      )}

      {excluindo && (
        <Modal titulo={`⚠️ Confirmar exclusão — Associado AMARBN`} aoFechar={() => { setExcluindo(null); setConfirmouExcluir(false); }}>
          <p><span className="etiqueta etiqueta-ativo">Associado AMARBN</span></p>
          <p>
            Você confirma a exclusão deste <strong>Associado AMARBN</strong>? Esta ação apaga <strong>{excluindo.nome}</strong> (matrícula{' '}
            {excluindo.matricula}) e todo o seu histórico: mensalidades, pagamentos, recibos e
            carteirinha. Não é possível desfazer.
          </p>
          <label style={{ display: 'flex', gap: 8, alignItems: 'flex-start', margin: '12px 0' }}>
            <input type="checkbox" checked={confirmouExcluir} onChange={(e) => setConfirmouExcluir(e.target.checked)} />
            <span>Confirmo que quero excluir este Associado AMARBN e todo o seu histórico.</span>
          </label>
          <div className="botoes">
            <Botao variante="secundario" onClick={() => { setExcluindo(null); setConfirmouExcluir(false); }}>Cancelar</Botao>
            <button
              className="btn btn-perigo"
              disabled={apagando || !confirmouExcluir}
              onClick={async () => {
                const alvo = excluindo;
                setApagando(true);
                try {
                  await deleteAssociado(alvo.id);
                  setExcluindo(null);
                  await carregar();
                  aoAvisar('Associado AMARBN excluído com sucesso.');
                  await registrarLog(sessao?.usuarioId ?? null, 'exclusao_associado', `Exclusão de ${alvo.nome} (matrícula ${alvo.matricula})`);
                } catch (e) {
                  aoErro(e instanceof Error ? e.message : 'Erro ao excluir Associado AMARBN.');
                } finally {
                  setApagando(false);
                }
              }}
            >
              {apagando ? 'Excluindo…' : 'Sim, excluir Associado AMARBN'}
            </button>
          </div>
        </Modal>
      )}

      {(novo || editando) && (
        <Modal titulo={novo ? 'Cadastrar associado' : `Editar ${editando?.nome}`} aoFechar={() => { setNovo(false); setEditando(null); }}>
          <FormularioAssociado
            veFinanceiro={veFinanceiro}
            associado={editando ?? undefined}
            aoSalvar={async () => {
              setNovo(false);
              setEditando(null);
              await carregar();
              aoAvisar('Associado salvo com sucesso.');
              await registrarLog(sessao?.usuarioId ?? null, 'cadastro_associado', editando ? `Edição de ${editando.nome}` : 'Novo associado');
            }}
            aoErro={aoErro}
          />
        </Modal>
      )}
    </div>
  );
}

function FormularioAssociado({
  veFinanceiro, associado, aoSalvar, aoErro,
}: {
  veFinanceiro: boolean;
  associado?: Associado;
  aoSalvar: () => Promise<void>;
  aoErro: (t: string) => void;
}) {
  const [foto, setFoto] = useState<File | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [config, setConfig] = useState<Record<string, string>>({});

  useEffect(() => {
    getTodasConfigs().then(setConfig).catch(() => undefined);
  }, []);

  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSalvando(true);
    try {
      const fd = new FormData(e.currentTarget);
      const dados: Partial<Associado> & { id?: string } = {
        nome: String(fd.get('nome')),
        cpf: String(fd.get('cpf') || '') || null,
        rg: String(fd.get('rg') || ''),
        nascimento: String(fd.get('nascimento') || '') || null,
        telefone: String(fd.get('telefone') || ''),
        whatsapp: String(fd.get('whatsapp') || ''),
        email: String(fd.get('email') || ''),
        endereco: String(fd.get('endereco') || ''),
        bairro: String(fd.get('bairro') || ''),
        cidade: String(fd.get('cidade') || 'Guarabira'),
        estado: String(fd.get('estado') || 'PB'),
        cep: String(fd.get('cep') || ''),
        data_filiacao: String(fd.get('data_filiacao') || new Date().toISOString().slice(0, 10)),
        categoria: String(fd.get('categoria') || 'associado'),
        valor_mensalidade: Number(fd.get('valor_mensalidade') || associado?.valor_mensalidade || config.valor_mensalidade || 5),
        dia_vencimento: Number(fd.get('dia_vencimento') || associado?.dia_vencimento || config.dia_vencimento || 10),
        situacao: String(fd.get('situacao') || 'ativo') as Associado['situacao'],
        agricultor: fd.get('agricultor') === 'sim',
        tipo_producao: String(fd.get('tipo_producao') || ''),
        comunidade: String(fd.get('comunidade') || ''),
        area_atuacao: String(fd.get('area_atuacao') || ''),
        programas: String(fd.get('programas') || ''),
        observacoes: String(fd.get('observacoes') || ''),
      };
      if (associado?.id) dados.id = associado.id;
      const salvo = await saveAssociado(dados);
      if (foto) {
        const url = await uploadFoto(salvo.id, foto);
        await saveAssociado({ id: salvo.id, foto_url: url });
      }
      await aoSalvar();
    } catch (err) {
      aoErro(err instanceof Error ? err.message : 'Não foi possível salvar.');
    } finally {
      setSalvando(false);
    }
  }

  const a = associado;
  return (
    <form onSubmit={enviar}>
      <div className="form-linha">
        <Campo name="nome" required rotulo="Nome completo" defaultValue={a?.nome ?? ''} />
        <Campo name="cpf" rotulo="CPF" defaultValue={a?.cpf ?? ''} />
        <Campo name="rg" rotulo="RG" defaultValue={a?.rg ?? ''} />
        <Campo name="nascimento" type="date" rotulo="Data de nascimento" defaultValue={a?.nascimento ?? ''} />
        <Campo name="telefone" rotulo="Telefone" defaultValue={a?.telefone ?? ''} />
        <Campo name="whatsapp" rotulo="WhatsApp" defaultValue={a?.whatsapp ?? ''} />
        <Campo name="email" type="email" rotulo="E-mail" defaultValue={a?.email ?? ''} />
        <Campo name="cep" rotulo="CEP" defaultValue={a?.cep ?? ''} />
        <Campo name="endereco" rotulo="Endereço completo" defaultValue={a?.endereco ?? ''} />
        <Campo name="bairro" rotulo="Bairro" defaultValue={a?.bairro ?? ''} />
        <Campo name="cidade" rotulo="Cidade" defaultValue={a?.cidade ?? 'Guarabira'} />
        <Campo name="estado" rotulo="Estado" defaultValue={a?.estado ?? 'PB'} />
        <Campo name="data_filiacao" type="date" rotulo="Data de filiação" defaultValue={a?.data_filiacao ?? new Date().toISOString().slice(0, 10)} />
        <Campo name="categoria" rotulo="Categoria" defaultValue={a?.categoria ?? 'associado'} />
        {veFinanceiro && (
          <>
            <Campo name="valor_mensalidade" type="number" step="0.01" min="0" rotulo="Valor da contribuição mensal (R$)" defaultValue={a?.valor_mensalidade ?? config.valor_mensalidade ?? ''} />
            <Campo name="dia_vencimento" type="number" min="1" max="28" rotulo="Dia de vencimento" defaultValue={a?.dia_vencimento ?? config.dia_vencimento ?? ''} />
          </>
        )}
        <SelectCampo name="situacao" rotulo="Situação cadastral" defaultValue={a?.situacao ?? 'ativo'}>
          <option value="ativo">Ativo</option>
          <option value="inativo">Inativo</option>
          <option value="suspenso">Suspenso</option>
        </SelectCampo>
        <label className="campo">
          <span>Fotografia</span>
          <input type="file" accept="image/*" onChange={(e) => setFoto(e.target.files?.[0] ?? null)} />
        </label>
      </div>
      <h4 style={{ color: 'var(--azul)' }}>Agricultor rural</h4>
      <div className="form-linha">
        <SelectCampo name="agricultor" rotulo="Trabalha na agricultura?" defaultValue={a?.agricultor ? 'sim' : 'nao'}>
          <option value="nao">Não</option>
          <option value="sim">Sim</option>
        </SelectCampo>
        <Campo name="tipo_producao" rotulo="Tipo de produção" defaultValue={a?.tipo_producao ?? ''} />
        <Campo name="comunidade" rotulo="Comunidade ou propriedade rural" defaultValue={a?.comunidade ?? ''} />
        <Campo name="area_atuacao" rotulo="Área de atuação" defaultValue={a?.area_atuacao ?? ''} />
        <Campo name="programas" rotulo="Participação em programas agrícolas" defaultValue={a?.programas ?? ''} />
        <Campo name="observacoes" rotulo="Observações" defaultValue={a?.observacoes ?? ''} />
      </div>
      <Botao disabled={salvando}>{salvando ? 'Salvando…' : 'Salvar associado'}</Botao>
    </form>
  );
}

/* --------------------------- Mensalidades ---------------------------- */

function MensalidadesAdmin({ somenteLeitura, aoAvisar, aoErro }: { somenteLeitura: boolean; aoAvisar: (t: string) => void; aoErro: (t: string) => void }) {
  const [lista, setLista] = useState<Mensalidade[]>([]);
  const [competencia, setCompetencia] = useState(competenciaAtual());
  const [situacao, setSituacao] = useState('');
  const [quantidade, setQuantidade] = useState('12');
  const [anoInteiro, setAnoInteiro] = useState('2027');
  const [valorAnoInteiro, setValorAnoInteiro] = useState('5,00');
  const [gerandoAno, setGerandoAno] = useState(false);
  const [gerando, setGerando] = useState(false);
  const [excluindo, setExcluindo] = useState<Mensalidade | null>(null);
  const [apagando, setApagando] = useState(false);
  const [editando, setEditando] = useState<Mensalidade | null>(null);
  const [salvandoEdicao, setSalvandoEdicao] = useState(false);

  async function carregar() {
    try {
      setLista(await listMensalidades({ competencia, situacao: situacao || undefined }));
    } catch (e) {
      aoErro(e instanceof Error ? e.message : 'Erro ao listar mensalidades.');
    }
  }
  useEffect(() => { carregar(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [competencia, situacao]);

  return (
    <div className="grade">
      <Cartao titulo="Gerar mensalidades">
        <p>
          Gera uma mensalidade para cada associado ativo, a partir da competência
          escolhida, pela quantidade de meses informada (6 para o semestre, 12
          para o ano). Meses já gerados não são duplicados — nem os já pagos.
        </p>
        {somenteLeitura ? (
          <p style={{ fontSize: '0.9rem', color: 'var(--muted)' }}>Seu acesso é somente leitura: a geração de mensalidades está desativada.</p>
        ) : (
          <>
            <div className="form-linha">
              <Campo type="month" rotulo="Competência inicial" value={competencia} onChange={(e) => setCompetencia(e.target.value)} />
              <Campo type="number" min="1" max="24" rotulo="Quantidade de meses" value={quantidade} onChange={(e) => setQuantidade(e.target.value)} />
            </div>
            <Botao
              disabled={gerando}
              onClick={async () => {
                setGerando(true);
                try {
                  const [ano, mes] = competencia.split('-').map(Number);
                  const qtd = Math.max(1, Math.min(24, Number(quantidade) || 1));
                  const total = await gerarMensalidadesPeriodo(ano, mes, qtd);
                  const fimAbs = ano * 12 + (mes - 1) + (qtd - 1);
                  const fimComp = `${Math.floor(fimAbs / 12)}-${String((fimAbs % 12) + 1).padStart(2, '0')}`;
                  aoAvisar(`${total} mensalidade(s) confirmada(s) de ${competenciaLabel(competencia)} a ${competenciaLabel(fimComp)}.`);
                  await carregar();
                } catch (e) {
                  aoErro(e instanceof Error ? e.message : 'Não foi possível gerar.');
                } finally {
                  setGerando(false);
                }
              }}
            >
              {gerando ? 'Gerando…' : 'Gerar mensalidades'}
            </Botao>
            <hr style={{ margin: '16px 0', border: 'none', borderTop: '1px solid var(--borda)' }} />
            <p style={{ marginTop: 0 }}>
              <b>📅 Ano inteiro para todos os cadastrados</b> — gera as <b>12 parcelas
              (janeiro a dezembro)</b> do ano para <b>todos os associados cadastrados</b>,
              com o valor predefinido abaixo e vencimento no dia do cadastro (padrão dia 10).
              Parcela que já existe — paga, pendente ou com valor de doação alterado —
              <b> não é duplicada nem alterada</b>.
            </p>
            <div className="form-linha">
              <Campo type="number" min="2026" max="2100" rotulo="Ano" value={anoInteiro} onChange={(e) => setAnoInteiro(e.target.value)} />
              <Campo type="text" inputMode="decimal" rotulo="Valor predefinido de cada parcela (R$)" value={valorAnoInteiro} onChange={(e) => setValorAnoInteiro(e.target.value)} />
            </div>
            <Botao
              disabled={gerandoAno}
              onClick={async () => {
                const ano = Number(anoInteiro);
                const valor = Number(valorAnoInteiro.replace(/\./g, '').replace(',', '.'));
                if (!ano || !(valor > 0)) { aoErro('Informe o ano e um valor predefinido maior que zero.'); return; }
                if (!window.confirm(`Gerar as 12 parcelas de ${ano} (${valor.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })} cada) para todos os associados cadastrados? As que já existem não serão duplicadas nem alteradas.`)) return;
                setGerandoAno(true);
                try {
                  const r = await gerarParcelasAnoInteiro(ano, valor);
                  aoAvisar(`${ano}: ${r.associados} associado(s) cadastrado(s) × 12 meses = ${r.esperadas} parcela(s). Criadas agora: ${r.criadas}; já existiam: ${r.jaExistiam}; total no ano: ${r.total}. Nenhuma duplicada.`);
                  await carregar();
                } catch (e) {
                  aoErro(e instanceof Error ? e.message : 'Não foi possível gerar o ano inteiro.');
                } finally {
                  setGerandoAno(false);
                }
              }}
            >
              {gerandoAno ? 'Gerando…' : `Gerar 12 parcelas de ${anoInteiro || '2027'} para todos os cadastrados`}
            </Botao>
          </>
        )}
      </Cartao>
      <Cartao titulo="Mensalidades">
        <p style={{ marginTop: 0, fontSize: '0.88rem', color: 'var(--muted)' }}>
          Mostra as parcelas do mês escolhido, incluindo as <b>contribuições avulsas</b> dele
          (lançadas em Baixa manual / Pagamentos). Ao lado de cada parcela há o campo
          <b> Doar outro valor</b>, para colocar um valor diferente da mensalidade naquele mês.
          Editar/Excluir vale para parcela pendente
          ou atrasada; a paga fica travada (exclua a baixa primeiro).
        </p>
        <SelectCampo rotulo="Filtrar por situação" value={situacao} onChange={(e) => setSituacao(e.target.value)}>
          <option value="">Todas</option>
          <option value="pendente">Pendentes</option>
          <option value="pago">Pagas</option>
          <option value="atrasado">Atrasadas</option>
        </SelectCampo>
        <TabelaMensalidades
          lista={lista}
          mostrarAssociado
          onEditar={somenteLeitura ? undefined : (m) => setEditando(m)}
          onExcluir={somenteLeitura ? undefined : (m) => setExcluindo(m)}
          aoSalvarValor={somenteLeitura ? undefined : async (m, valor) => {
            await atualizarValorDoacaoMensal(m.id, valor);
            await carregar();
            aoAvisar(`Valor de ${competenciaLabel(m.competencia)} de ${m.associado?.nome ?? 'associado'} atualizado para ${brl(valor)} (doação diferente da mensalidade).`);
          }}
        />
      </Cartao>

      {editando && (
        <Modal titulo={`Editar mensalidade — ${competenciaLabel(editando.competencia)}`} aoFechar={() => setEditando(null)}>
          <p>
            {editando.associado?.nome ?? 'Associado'} ({brl(editando.valor)}) — só é possível
            editar mensalidades pendentes ou atrasadas; as pagas ficam travadas.
          </p>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setSalvandoEdicao(true);
              try {
                const fd = new FormData(e.currentTarget);
                await updateMensalidade(editando.id, {
                  valor: Number(String(fd.get('valor')).replace(',', '.')),
                  vencimento: String(fd.get('vencimento')),
                });
                setEditando(null);
                await carregar();
                aoAvisar('Mensalidade atualizada.');
              } catch (err) {
                aoErro(err instanceof Error ? err.message : 'Não foi possível salvar.');
              } finally {
                setSalvandoEdicao(false);
              }
            }}
          >
            <div className="form-linha">
              <Campo name="valor" type="number" min="0" step="0.01" required rotulo="Valor (R$)" defaultValue={String(editando.valor)} />
              <Campo name="vencimento" type="date" required rotulo="Vencimento" defaultValue={editando.vencimento} />
            </div>
            <Botao disabled={salvandoEdicao}>{salvandoEdicao ? 'Salvando…' : 'Salvar alterações'}</Botao>
          </form>
        </Modal>
      )}

      {excluindo && (
        <Modal titulo="Excluir mensalidade?" aoFechar={() => setExcluindo(null)}>
          <p>
            A mensalidade de <strong>{competenciaLabel(excluindo.competencia)}</strong> de{' '}
            {excluindo.associado?.nome ?? 'associado'} ({brl(excluindo.valor)}) será excluída.
            Se já houver pagamento e recibo vinculados, eles também serão apagados.
            Não é possível desfazer.
          </p>
          <div className="botoes">
            <Botao variante="secundario" onClick={() => setExcluindo(null)}>Cancelar</Botao>
            <button
              className="btn btn-perigo"
              disabled={apagando}
              onClick={async () => {
                const alvo = excluindo;
                setApagando(true);
                try {
                  await deleteMensalidade(alvo.id);
                  setExcluindo(null);
                  await carregar();
                  aoAvisar('Mensalidade excluída com sucesso.');
                } catch (e) {
                  aoErro(e instanceof Error ? e.message : 'Erro ao excluir mensalidade.');
                } finally {
                  setApagando(false);
                }
              }}
            >
              {apagando ? 'Excluindo…' : 'Excluir definitivamente'}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}

/* ---------------------------- Pagamentos ----------------------------- */

/* ---- Editar baixa/pagamento (valor, data, forma, txid) ---- */
function EditarPagamentoModal({ pagamento, aoFechar, aoSalvar, aoErro }: {
  pagamento: Pagamento;
  aoFechar: () => void;
  aoSalvar: () => void | Promise<void>;
  aoErro: (t: string) => void;
}) {
  const [valor, setValor] = useState(Number(pagamento.valor).toFixed(2));
  const [data, setData] = useState(String(pagamento.data_pagamento).slice(0, 10));
  const [forma, setForma] = useState<Pagamento['forma']>(pagamento.forma);
  const [txid, setTxid] = useState(pagamento.txid ?? '');
  const [salvando, setSalvando] = useState(false);
  return (
    <Modal titulo="Editar pagamento" aoFechar={aoFechar}>
      <p style={{ marginTop: 0 }}>
        Baixa de <strong>{pagamento.associado?.nome ?? 'associado'}</strong>
        {pagamento.mensalidade ? ` (${competenciaLabel(pagamento.mensalidade.competencia)})` : ''}.
        Corrigir aqui atualiza o pagamento <b>e o recibo</b> do associado, que é notificado.
        Para alterar o mês ou a parcela, exclua a baixa registrada e realize novo lançamento manual.
      </p>
      <div className="form-linha">
        <Campo rotulo="Valor pago (R$)" type="number" min="0" step="0.01" value={valor} onChange={(e) => setValor(e.target.value)} />
        <Campo rotulo="Data do pagamento" type="date" value={data} onChange={(e) => setData(e.target.value)} />
        <SelectCampo rotulo="Forma de pagamento" value={forma} onChange={(e) => setForma(e.target.value as Pagamento['forma'])}>
          <option value="pix">Pix</option>
          <option value="dinheiro">Dinheiro</option>
          <option value="transferencia">Transferência</option>
        </SelectCampo>
        <Campo rotulo="Identificação da transação (Pix)" value={txid} onChange={(e) => setTxid(e.target.value)} placeholder="Opcional" />
      </div>
      <div className="acoes">
        <Botao
          disabled={salvando || !(Number(valor) > 0) || !data}
          onClick={async () => {
            setSalvando(true);
            try {
              await updatePagamento(pagamento.id, {
                valor: Number(valor), dataPagamento: data, forma, txid: txid || null,
              });
              aoFechar();
              await aoSalvar();
            } catch (e) {
              aoErro(e instanceof Error ? e.message : 'Não foi possível editar o pagamento.');
            } finally { setSalvando(false); }
          }}
        >
          {salvando ? 'Salvando…' : 'Salvar alterações'}
        </Botao>
        <Botao variante="secundario" onClick={aoFechar}>Cancelar</Botao>
      </div>
    </Modal>
  );
}

/* ---- Pré-cadastro: associado sem cadastro/acesso no app (Alex, 17/12/2026) ----
 * Mesmo padrão do colaborador pendente: a diretoria pré-cadastra, lança
 * as parcelas mensais e dá baixa mês a mês; quando a pessoa criar o
 * acesso, o histórico (parcelas abertas, baixas e recibos) já está
 * vinculado a este cadastro, sem duplicar. */
function PreCadastroAssociado({ aoCriar, aoAvisar, aoErro }: {
  aoCriar: (associado: Associado) => void | Promise<void>;
  aoAvisar: (t: string) => void;
  aoErro: (t: string) => void;
}) {
  const [nome, setNome] = useState('');
  const [cpf, setCpf] = useState('');
  const [nascimento, setNascimento] = useState('');
  const [telefone, setTelefone] = useState('');
  const [email, setEmail] = useState('');
  const [valorMensal, setValorMensal] = useState('5.00');
  const [diaVencimento, setDiaVencimento] = useState('10');
  const [competenciaInicial, setCompetenciaInicial] = useState(competenciaAtual());
  const [quantidade, setQuantidade] = useState('12');
  const [salvando, setSalvando] = useState(false);

  async function criar() {
    if (nome.trim().length < 3) { aoErro('Informe o nome completo do associado.'); return; }
    const cpfDigitos = cpf.replace(/\D/g, '');
    if (cpfDigitos && cpfDigitos.length !== 11) { aoErro('CPF incompleto: informe os 11 dígitos ou deixe em branco.'); return; }
    if (!cpfDigitos && !nascimento && !telefone.trim() && !email.trim()) {
      aoErro('Informe pelo menos CPF, data de nascimento, telefone/WhatsApp ou e-mail: é por um deles que o acesso da pessoa vai ser vinculado a este pré-cadastro, sem duplicar o histórico.');
      return;
    }
    if (!(Number(valorMensal) > 0)) { aoErro('Informe o valor da contribuição mensal.'); return; }
    setSalvando(true);
    try {
      const hoje = new Date();
      const criado = await saveAssociado({
        nome: nome.trim(),
        cpf: cpf.trim() || null,
        nascimento: nascimento || null,
        telefone: telefone.trim(),
        whatsapp: telefone.trim(),
        email: email.trim() || null,
        cidade: 'Guarabira',
        estado: 'PB',
        data_filiacao: hoje.toISOString().slice(0, 10),
        categoria: 'associado',
        valor_mensalidade: Number(valorMensal),
        dia_vencimento: Math.min(Math.max(Number(diaVencimento) || 10, 1), 28),
        situacao: 'ativo',
        observacoes: `Pré-cadastro feito pela diretoria em ${formatarData(hoje.toISOString().slice(0, 10))} — associado ainda sem acesso ao aplicativo; parcelas e baixas lançadas pela diretoria e vinculadas quando ele criar o acesso.`,
      }, { gerarParcelasDoCadastro: false });
      const qtd = await gerarParcelasAssociadoIndividual({
        associadoId: criado.id,
        competenciaInicial,
        quantidade: Number(quantidade) || 12,
        valor: Number(valorMensal),
        diaVencimento: Number(diaVencimento) || 10,
      });
      aoAvisar(`Pré-cadastro de ${criado.nome} criado (matrícula ${criado.matricula}), com ${qtd} parcela(s) mensal(is) lançada(s) a partir de ${competenciaLabel(competenciaInicial)}. As baixas mensais devem ser registradas na área correspondente; quando o associado concluir o cadastro, parcelas abertas, baixas e recibos estarão disponíveis em sua área, sem duplicidade.`);
      setNome(''); setCpf(''); setNascimento(''); setTelefone(''); setEmail('');
      await aoCriar(criado);
    } catch (e) {
      aoErro(e instanceof Error ? e.message : 'Não foi possível criar o pré-cadastro.');
    } finally { setSalvando(false); }
  }

  return (
    <Cartao titulo="👤 Associado sem acesso ao portal — pré-cadastro e parcelas mensais">
      <p style={{ marginTop: 0, color: 'var(--muted)', fontSize: '0.9rem' }}>
        Para associados que ainda não possuem acesso ao portal, realize o <b>pré-cadastro</b>. As parcelas mensais serão lançadas e poderão ser baixadas mensalmente. Quando o associado concluir o cadastro, o acesso será vinculado a este registro, preservando parcelas, baixas e recibos, sem duplicidade. Informe CPF, data de nascimento, telefone ou e-mail para permitir a identificação do vínculo.
      </p>
      <div className="form-linha">
        <Campo rotulo="Nome completo *" value={nome} onChange={(e) => setNome(e.target.value)} />
        <Campo rotulo="CPF (recomendado p/ vincular)" value={cpf} onChange={(e) => setCpf(e.target.value)} placeholder="Só números ou formatado" />
        <Campo rotulo="Data de nascimento" type="date" value={nascimento} onChange={(e) => setNascimento(e.target.value)} />
        <Campo rotulo="Telefone / WhatsApp" value={telefone} onChange={(e) => setTelefone(e.target.value)} placeholder="Com DDD" />
        <Campo rotulo="E-mail" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        <Campo rotulo="Contribuição mensal (R$)" type="number" min="0" step="0.01" value={valorMensal} onChange={(e) => setValorMensal(e.target.value)} />
        <Campo rotulo="Dia de vencimento" type="number" min="1" max="28" value={diaVencimento} onChange={(e) => setDiaVencimento(e.target.value)} />
        <Campo rotulo="Parcelas a partir de" type="month" value={competenciaInicial} onChange={(e) => setCompetenciaInicial(e.target.value)} />
        <Campo rotulo="Quantidade de meses" type="number" min="1" max="24" value={quantidade} onChange={(e) => setQuantidade(e.target.value)} />
      </div>
      <Botao disabled={salvando} onClick={criar}>
        {salvando ? 'Criando…' : 'Criar pré-cadastro e lançar parcelas'}
      </Botao>
    </Cartao>
  );
}

/* ---- Contribuição avulsa individual (Alex, 17/12/2026) ---- */
function ContribuicaoAvulsaAdmin({ associados, idsComAcesso, usuarioId, aoAvisar, aoErro, aoMudar }: {
  associados: Associado[];
  idsComAcesso: Set<string>;
  usuarioId: string | null;
  aoAvisar: (t: string) => void;
  aoErro: (t: string) => void;
  aoMudar: () => void | Promise<void>;
}) {
  const [associadoId, setAssociadoId] = useState('');
  const [descricao, setDescricao] = useState('');
  const [valor, setValor] = useState('');
  const [vencimento, setVencimento] = useState(new Date().toISOString().slice(0, 10));
  const [modo, setModo] = useState<'pendente' | 'baixar'>('pendente');
  const [forma, setForma] = useState<'dinheiro' | 'pix' | 'transferencia'>('pix');
  const [dataPagamento, setDataPagamento] = useState(new Date().toISOString().slice(0, 10));
  const [salvando, setSalvando] = useState(false);
  const [avulsasPendentes, setAvulsasPendentes] = useState<Mensalidade[]>([]);
  const [excluindo, setExcluindo] = useState<Mensalidade | null>(null);
  const [baixandoId, setBaixandoId] = useState('');

  async function carregarAvulsas() {
    try {
      const todas = await listMensalidades({});
      setAvulsasPendentes(todas.filter((m) => ehCompetenciaAvulsa(m.competencia) && m.situacao !== 'pago'));
    } catch { /* mantém a lista atual */ }
  }
  useEffect(() => { carregarAvulsas(); }, []);

  const associado = associados.find((a) => a.id === associadoId) ?? null;

  async function baixarParcela(m: Mensalidade, dono: Associado, valorBaixa: number, dataBaixa: string) {
    const config = await getTodasConfigs();
    const { recibo } = await registrarPagamento(
      { ...m, associado: dono }, forma, null, usuarioId ?? 'admin',
      config.responsavel || 'Administração AMARBN',
      { valor: valorBaixa, dataPagamento: dataBaixa, manual: true, observacao: 'Contribuição avulsa baixada pela diretoria' },
    );
    return recibo;
  }

  return (
    <Cartao titulo="➕ Contribuição avulsa individual (parcela extra de um associado)">
      <p style={{ marginTop: 0, color: 'var(--muted)', fontSize: '0.9rem' }}>
        Parcela adicional à mensalidade, destinada a um associado específico, como campanha ou taxa extraordinária. Ao <b>adicionar como pendente</b>, a parcela será apresentada na área do associado para pagamento via Pix e comunicação à diretoria; o recibo será emitido após a confirmação. Ao selecionar <b>pagamento já realizado</b>, a parcela será registrada e baixada, com emissão do recibo. O procedimento também se aplica a pré-cadastros sem acesso ao portal.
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
        <Campo rotulo="Descrição da avulsa" value={descricao} onChange={(e) => setDescricao(e.target.value)} placeholder="Ex.: cesta de Natal" />
        <Campo rotulo="Valor (R$)" type="number" min="0" step="0.01" value={valor} onChange={(e) => setValor(e.target.value)} />
        <Campo rotulo="Vencimento" type="date" value={vencimento} onChange={(e) => setVencimento(e.target.value)} />
        <SelectCampo rotulo="O que fazer" value={modo} onChange={(e) => setModo(e.target.value as typeof modo)}>
          <option value="pendente">Adicionar parcela pendente para pagamento e comunicação</option>
          <option value="baixar">Pagamento realizado — registrar baixa e emitir recibo</option>
        </SelectCampo>
        {modo === 'baixar' && (
          <>
            <Campo rotulo="Data do pagamento" type="date" value={dataPagamento} onChange={(e) => setDataPagamento(e.target.value)} />
            <SelectCampo rotulo="Forma de pagamento" value={forma} onChange={(e) => setForma(e.target.value as typeof forma)}>
              <option value="pix">Pix</option>
              <option value="dinheiro">Dinheiro</option>
              <option value="transferencia">Transferência</option>
            </SelectCampo>
          </>
        )}
      </div>
      <Botao
        disabled={salvando || !associado || descricao.trim().length < 3 || !(Number(valor) > 0) || !vencimento}
        onClick={async () => {
          if (!associado) return;
          setSalvando(true);
          try {
            const criada = await adicionarContribuicaoAvulsa({
              associado, descricao, valor: Number(valor), vencimento,
            });
            if (modo === 'baixar') {
              const recibo = await baixarParcela(criada, associado, Number(valor), dataPagamento);
              aoAvisar(`Contribuição avulsa de ${associado.nome} baixada. Recibo nº ${String(recibo.numero).padStart(4, '0')} liberado${idsComAcesso.has(associado.id) ? ' na área dele' : ' (aparece quando ele criar o acesso)'}.`);
            } else {
              aoAvisar(`Contribuição avulsa lançada para ${associado.nome}: ${competenciaLabel(criada.competencia)}, ${brl(Number(valor))}, vence ${formatarData(vencimento)}. Parcela pendente na área dele; recibo só após a confirmação do pagamento.`);
            }
            setDescricao(''); setValor('');
            await carregarAvulsas();
            await aoMudar();
          } catch (e) {
            aoErro(e instanceof Error ? e.message : 'Não foi possível lançar a contribuição avulsa.');
          } finally { setSalvando(false); }
        }}
      >
        {salvando ? 'Lançando…' : modo === 'baixar' ? 'Adicionar avulsa e dar baixa' : 'Adicionar contribuição avulsa pendente'}
      </Botao>

      {avulsasPendentes.length > 0 && (
        <>
          <h4 style={{ margin: '16px 0 6px', color: 'var(--azul)' }}>
            Avulsas em aberto ({avulsasPendentes.length})
          </h4>
          <div className="financeiro-lista">
            {avulsasPendentes.map((m) => (
              <article className="financeiro-item" key={m.id}>
                <div className="financeiro-item-principal">
                  <strong>{m.associado?.nome ?? 'Associado'}{m.associado?.matricula ? ` (${m.associado.matricula})` : ''}</strong>
                  <span>{competenciaLabel(m.competencia)}</span>
                  <small>Vence {formatarData(m.vencimento)} • {m.situacao}</small>
                </div>
                <div className="financeiro-item-valor">
                  <strong>{brl(m.valor)}</strong>
                  <div className="financeiro-item-acoes">
                    <Botao
                      variante="secundario"
                      disabled={baixandoId === m.id || !m.associado}
                      onClick={async () => {
                        if (!m.associado) return;
                        setBaixandoId(m.id);
                        try {
                          const recibo = await baixarParcela(m, m.associado, Number(m.valor), new Date().toISOString().slice(0, 10));
                          aoAvisar(`Avulsa de ${m.associado.nome} baixada. Recibo nº ${String(recibo.numero).padStart(4, '0')} liberado e associado notificado.`);
                          await carregarAvulsas();
                          await aoMudar();
                        } catch (e) {
                          aoErro(e instanceof Error ? e.message : 'Não foi possível dar baixa na avulsa.');
                        } finally { setBaixandoId(''); }
                      }}
                    >
                      {baixandoId === m.id ? 'Baixando…' : 'Dar baixa'}
                    </Botao>
                    <Botao variante="perigo" onClick={() => setExcluindo(m)}>Excluir</Botao>
                  </div>
                </div>
              </article>
            ))}
          </div>
          <p style={{ fontSize: '0.85rem', color: 'var(--muted)' }}>
            Para editar valor/vencimento de uma avulsa pendente, use a aba Mensalidades
            (mês do vencimento) — lá ela aparece junto das parcelas do mês.
          </p>
        </>
      )}

      {excluindo && (
        <Modal titulo="Excluir contribuição avulsa?" aoFechar={() => setExcluindo(null)}>
          <p>
            A avulsa <strong>{competenciaLabel(excluindo.competencia)}</strong> de{' '}
            {excluindo.associado?.nome ?? 'associado'} ({brl(excluindo.valor)}) será excluída.
            Não é possível desfazer.
          </p>
          <div className="acoes">
            <Botao variante="secundario" onClick={() => setExcluindo(null)}>Cancelar</Botao>
            <Botao
              variante="perigo"
              onClick={async () => {
                try {
                  await deleteMensalidade(excluindo.id);
                  setExcluindo(null);
                  aoAvisar('Contribuição avulsa excluída.');
                  await carregarAvulsas();
                  await aoMudar();
                } catch (e) {
                  aoErro(e instanceof Error ? e.message : 'Erro ao excluir a avulsa.');
                }
              }}
            >
              Excluir definitivamente
            </Botao>
          </div>
        </Modal>
      )}
    </Cartao>
  );
}

function PagamentosAdmin({ somenteLeitura, usuarioId, nomeDecisor, aoAvisar, aoErro }: { somenteLeitura: boolean; usuarioId: string | null; nomeDecisor: string; aoAvisar: (t: string) => void; aoErro: (t: string) => void }) {
  const [associados, setAssociados] = useState<Associado[]>([]);
  const [busca, setBusca] = useState('');
  const [associadoId, setAssociadoId] = useState('');
  const [mensalidades, setMensalidades] = useState<Mensalidade[]>([]);
  const [competencia, setCompetencia] = useState(competenciaAtual());
  const [valor, setValor] = useState('5.00');
  const [dataPagamento, setDataPagamento] = useState(new Date().toISOString().slice(0, 10));
  const [forma, setForma] = useState<'dinheiro' | 'pix' | 'transferencia'>('pix');
  const [txid, setTxid] = useState('');
  const [observacao, setObservacao] = useState('');
  const [ultimos, setUltimos] = useState<Pagamento[]>([]);
  const [registrando, setRegistrando] = useState(false);
  const [excluindo, setExcluindo] = useState<Pagamento | null>(null);
  const [editando, setEditando] = useState<Pagamento | null>(null);
  const [apagando, setApagando] = useState(false);
  const [idsComAcesso, setIdsComAcesso] = useState<Set<string>>(new Set());
  const [parcelaId, setParcelaId] = useState('');
  const [pagamentosAssociado, setPagamentosAssociado] = useState<Pagamento[]>([]);

  const associado = associados.find((a) => a.id === associadoId) ?? null;
  const associadoSemAcesso = Boolean(associado && !idsComAcesso.has(associado.id));
  const doMes = mensalidades.find((m) => m.competencia === competencia) ?? null;
  const pendentes = mensalidades.filter((m) => m.situacao !== 'pago');
  const parcelaSelecionada = pendentes.find((m) => m.id === parcelaId) ?? null;
  const filtrados = associados.filter((a) =>
    !busca.trim() || `${a.nome} ${a.matricula}`.toLowerCase().includes(busca.trim().toLowerCase()));

  async function carregarMensalidades(id: string) {
    try { setMensalidades(await listMensalidades({ associadoId: id })); }
    catch { /* mantém a lista atual */ }
    listPagamentos({ associadoId: id }).then(setPagamentosAssociado).catch(() => undefined);
  }
  async function carregarUltimos() {
    setUltimos(await listPagamentos({}).then((p) => p.slice(0, 15)).catch(() => [] as Pagamento[]));
  }

  useEffect(() => {
    listAssociados().then(setAssociados).catch(() => {});
    listIdsAssociadosComAcesso().then(setIdsComAcesso).catch(() => undefined);
  }, []);
  useEffect(() => {
    setParcelaId('');
    if (!associadoId) { setMensalidades([]); setPagamentosAssociado([]); return; }
    carregarMensalidades(associadoId);
    const a = associados.find((x) => x.id === associadoId);
    if (a?.valor_mensalidade) setValor(Number(a.valor_mensalidade).toFixed(2));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [associadoId]);
  useEffect(() => { carregarUltimos(); }, []);
  useEffect(() => {
    if (doMes && doMes.situacao !== 'pago') setValor(Number(doMes.valor).toFixed(2));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [competencia, mensalidades.length]);

  /** Diretoria confirmou que o Pix caiu: dá baixa, registra o pagamento e
   * emite o recibo (que só então fica liberado para o associado). */
  async function confirmarRecebimento(c: ConfirmacaoPagamento) {
    const lista = await listMensalidades({ associadoId: c.pessoa_id });
    const m = lista.find((x) => x.id === c.mensalidade_id);
    if (!m) throw new Error('Mensalidade da confirmação não encontrada.');
    if (m.situacao === 'pago') return; // já baixada: só marca a confirmação
    const config = await getTodasConfigs();
    const { recibo } = await registrarPagamento(m, 'pix', null, usuarioId ?? 'admin', config.responsavel || 'Administração AMARBN');
    await registrarLog(usuarioId, 'confirmacao_pagamento', `Recebimento confirmado de ${c.nome} (${c.identificacao}) — ${competenciaLabel(c.competencia)}, ${brl(c.valor)}; recibo nº ${String(recibo.numero).padStart(4, '0')} liberado`);
  }

  return (
    <div className="grade">
      {!somenteLeitura && (
      <div id="baixa-manual-associado" style={{ scrollMarginTop: 12 }}>
      <Cartao titulo="⬇️ Baixa manual de contribuição paga fora do portal">
        <p style={{ marginTop: 0, color: 'var(--muted)', fontSize: '0.9rem' }}>
          Para contribuições pagas fora do portal ou não comunicadas pelo associado, selecione o associado e informe mês, valor, data e forma de pagamento. A baixa gera o recibo correspondente, disponível na área do associado. Caso a mensalidade ainda não tenha sido lançada, ela será criada no ato do registro.
        </p>
        <div className="form-linha">
          <Campo rotulo="Buscar associado" placeholder="Nome ou matrícula…" value={busca} onChange={(e) => setBusca(e.target.value)} />
          <SelectCampo rotulo="Associado" value={associadoId} onChange={(e) => setAssociadoId(e.target.value)}>
            <option value="">Selecione…</option>
            {filtrados.map((a) => (
              <option key={a.id} value={a.id}>
                {a.matricula} — {a.nome}{idsComAcesso.has(a.id) ? '' : ' (sem acesso ao portal)'}
              </option>
            ))}
          </SelectCampo>
          <Campo rotulo="Mês da contribuição" type="month" value={competencia} onChange={(e) => setCompetencia(e.target.value)} />
          <Campo rotulo="Valor pago (R$)" type="number" min="0" step="0.01" value={valor} onChange={(e) => setValor(e.target.value)} />
          <Campo rotulo="Data do pagamento" type="date" value={dataPagamento} onChange={(e) => setDataPagamento(e.target.value)} />
          <SelectCampo rotulo="Forma de pagamento" value={forma} onChange={(e) => setForma(e.target.value as typeof forma)}>
            <option value="pix">Pix</option>
            <option value="dinheiro">Dinheiro</option>
            <option value="transferencia">Transferência</option>
          </SelectCampo>
          <Campo rotulo="Identificação da transação (Pix)" value={txid} onChange={(e) => setTxid(e.target.value)} placeholder="Opcional" />
          <Campo rotulo="Observação" value={observacao} onChange={(e) => setObservacao(e.target.value)} placeholder="Ex.: pagou em espécie na associação" />
          {associado && pendentes.length > 0 && (
            <SelectCampo
              rotulo="Parcela pendente específica (opcional — inclui avulsa)"
              value={parcelaId}
              onChange={(e) => {
                setParcelaId(e.target.value);
                const m = pendentes.find((x) => x.id === e.target.value);
                if (m) {
                  setValor(Number(m.valor).toFixed(2));
                  if (!ehCompetenciaAvulsa(m.competencia)) setCompetencia(m.competencia);
                }
              }}
            >
              <option value="">Baixar pelo mês escolhido acima</option>
              {pendentes.map((m) => (
                <option key={m.id} value={m.id}>
                  {competenciaLabel(m.competencia)} — {brl(m.valor)} (vence {formatarData(m.vencimento)})
                </option>
              ))}
            </SelectCampo>
          )}
        </div>
        {associadoSemAcesso && (
          <Aviso
            tipo="info"
            texto={`⏳ ${associado?.nome} ainda não possui acesso ao portal, pois consta apenas o pré-cadastro realizado pela diretoria. A baixa e o recibo serão preservados neste registro e disponibilizados ao associado após a conclusão do cadastro, sem duplicidade.`}
          />
        )}
        {parcelaSelecionada && (
          <Aviso
            tipo="info"
            texto={`Baixa da parcela específica: ${competenciaLabel(parcelaSelecionada.competencia)} (${brl(parcelaSelecionada.valor)}). Será considerada exclusivamente a parcela selecionada.`}
          />
        )}
        {associado && (
          <Aviso
            tipo={doMes?.situacao === 'pago' ? 'erro' : 'info'}
            texto={doMes?.situacao === 'pago'
              ? (() => { const pg = pagamentosAssociado.find((x) => x.mensalidade_id === doMes.id); return `⚠️ ${competenciaLabel(competencia)} já está PAGO para ${associado.nome}${pg ? ` — ${brl(pg.valor)} via ${pg.forma} em ${formatarData(pg.data_pagamento)}` : ` (${brl(doMes.valor)})`}. Baixa não permitida, a fim de evitar duplicidade. Para corrigir o registro, edite ou exclua o pagamento anterior na relação correspondente.`; })()
              : doMes
                ? `${competenciaLabel(competencia)} está ${doMes.situacao} (${brl(doMes.valor)}, vence ${formatarData(doMes.vencimento)}). A baixa manual registrará a quitação da competência e permitirá a emissão do recibo.`
                : `${competenciaLabel(competencia)} ainda não tem mensalidade lançada para ${associado.nome}; ela será criada e baixada com o valor informado.`}
          />
        )}
        {associado && pendentes.length > 0 && (
          <p style={{ fontSize: '0.88rem', color: 'var(--muted)' }}>
            Meses em aberto de {associado.nome}:{' '}
            {pendentes.map((m) => (
              <button
                key={m.id}
                className="btn btn-fantasma-escuro"
                style={{ padding: '3px 10px', margin: '2px 4px 2px 0', fontSize: '0.82rem' }}
                onClick={() => {
                  setParcelaId(m.id);
                  setValor(Number(m.valor).toFixed(2));
                  if (!ehCompetenciaAvulsa(m.competencia)) setCompetencia(m.competencia);
                }}
              >
                {competenciaLabel(m.competencia)} — {brl(m.valor)}
              </button>
            ))}
          </p>
        )}
        <Botao
          disabled={!associado || (!parcelaSelecionada && !competencia) || !(Number(valor) > 0) || !dataPagamento || (!parcelaSelecionada && doMes?.situacao === 'pago') || registrando}
          onClick={async () => {
            if (!associado) return;
            setRegistrando(true);
            try {
              const config = await getTodasConfigs();
              const responsavel = config.responsavel || 'Administração AMARBN';
              const { recibo } = parcelaSelecionada
                ? await registrarPagamento(
                  { ...parcelaSelecionada, associado }, forma, txid || null,
                  usuarioId ?? 'admin', responsavel,
                  { valor: Number(valor), dataPagamento, manual: true, observacao: observacao.trim() || undefined },
                )
                : await baixarContribuicaoManual({
                  associado, competencia, valor: Number(valor), dataPagamento, forma,
                  txid: txid || null, observacao: observacao.trim() || undefined,
                  registradoPor: usuarioId ?? 'admin',
                  responsavel,
                });
              const referenciaBaixa = parcelaSelecionada
                ? competenciaLabel(parcelaSelecionada.competencia)
                : competenciaLabel(competencia);
              aoAvisar(`Baixa manual registrada para ${associado.nome} (${referenciaBaixa}). Recibo nº ${String(recibo.numero).padStart(4, '0')} ${associadoSemAcesso ? 'guardado neste cadastro — aparece quando ele criar o acesso' : 'já aparece para o associado'}.`);
              await registrarLog(usuarioId, 'baixa_manual', `Baixa manual de ${associado.nome} (${associado.matricula}) — ${referenciaBaixa}, ${brl(Number(valor))} (${forma}), pago em ${formatarData(dataPagamento)}; recibo nº ${String(recibo.numero).padStart(4, '0')}`);
              await carregarUltimos();
              await carregarMensalidades(associado.id);
              setTxid(''); setObservacao(''); setParcelaId('');
            } catch (e) {
              aoErro(e instanceof Error ? e.message : 'Não foi possível registrar a baixa.');
            } finally { setRegistrando(false); }
          }}
        >
          {registrando ? 'Registrando…' : 'Dar baixa manual e liberar recibo'}
        </Botao>
      </Cartao>
      </div>
      )}
      {!somenteLeitura && (
        <RetroativoAssociadoAdmin
          associados={associados}
          idsComAcesso={idsComAcesso}
          usuarioId={usuarioId}
          aoAvisar={aoAvisar}
          aoErro={aoErro}
          aoMudar={async () => {
            await carregarUltimos();
            if (associadoId) await carregarMensalidades(associadoId);
          }}
        />
      )}
      {!somenteLeitura && (
        <PreCadastroAssociado
          aoAvisar={aoAvisar}
          aoErro={aoErro}
          aoCriar={async (criado) => {
            const lista = await listAssociados().catch(() => [] as Associado[]);
            setAssociados(lista);
            listIdsAssociadosComAcesso().then(setIdsComAcesso).catch(() => undefined);
            setAssociadoId(criado.id);
            await carregarMensalidades(criado.id);
          }}
        />
      )}
      {!somenteLeitura && (
        <ContribuicaoAvulsaAdmin
          associados={associados}
          idsComAcesso={idsComAcesso}
          usuarioId={usuarioId}
          aoAvisar={aoAvisar}
          aoErro={aoErro}
          aoMudar={async () => {
            await carregarUltimos();
            if (associadoId) await carregarMensalidades(associadoId);
          }}
        />
      )}
      <ConfirmacoesPendentesAdmin
        origem="amarbn"
        titulo="Confirmações de Pix dos associados"
        nomeDecisor={nomeDecisor}
        somenteLeitura={somenteLeitura}
        aoConfirmarRecebimento={confirmarRecebimento}
        aoAvisar={aoAvisar}
        aoErro={aoErro}
        aoMudar={async () => {
          await carregarUltimos();
          if (associadoId) await carregarMensalidades(associadoId);
        }}
      />
      <Cartao titulo="Últimos pagamentos">
        <div className="tabela-wrap">
          <table className="tabela">
            <thead>
              <tr><th>Data</th><th>Associado</th><th>Referência</th><th>Valor</th><th>Forma</th><th></th></tr>
            </thead>
            <tbody>
              {ultimos.map((p) => (
                <tr key={p.id}>
                  <td>{formatarData(p.data_pagamento)}</td>
                  <td>{p.associado?.nome ?? p.associado_id}</td>
                  <td>{p.mensalidade ? competenciaLabel(p.mensalidade.competencia) : '—'}</td>
                  <td>{brl(p.valor)}</td>
                  <td>{p.forma}</td>
                  <td>
                    {!somenteLeitura && (
                      <>
                        <button className="btn btn-fantasma-escuro" onClick={() => setEditando(p)}>Editar</button>{' '}
                        <button className="btn btn-perigo" onClick={() => setExcluindo(p)}>Excluir</button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p style={{ fontSize: '0.85rem', color: 'var(--muted)' }}>
          Editar corrige valor, data, forma e txid da baixa e do recibo juntos.
          Excluir desfaz a baixa: a parcela volta para pendente e o recibo é apagado.
        </p>
      </Cartao>

      {editando && (
        <EditarPagamentoModal
          pagamento={editando}
          aoFechar={() => setEditando(null)}
          aoErro={aoErro}
          aoSalvar={async () => {
            aoAvisar('Pagamento e recibo atualizados. Associado notificado.');
            await carregarUltimos();
            if (associadoId) await carregarMensalidades(associadoId);
          }}
        />
      )}

      {excluindo && (
        <Modal titulo="Excluir pagamento?" aoFechar={() => setExcluindo(null)}>
          <p>
            O pagamento de <strong>{brl(excluindo.valor)}</strong> de{' '}
            {excluindo.associado?.nome ?? 'associado'}
            {excluindo.mensalidade ? ` (${competenciaLabel(excluindo.mensalidade.competencia)})` : ''} será
            excluído. O recibo vinculado também será apagado e a mensalidade voltará para
            'pendente'. Não é possível desfazer.
          </p>
          <div className="botoes">
            <Botao variante="secundario" onClick={() => setExcluindo(null)}>Cancelar</Botao>
            <button
              className="btn btn-perigo"
              disabled={apagando}
              onClick={async () => {
                const alvo = excluindo;
                setApagando(true);
                try {
                  await deletePagamento(alvo.id);
                  setExcluindo(null);
                  await carregarUltimos();
                  if (associadoId) await carregarMensalidades(associadoId);
                  aoAvisar('Pagamento excluído. A mensalidade voltou para pendente.');
                } catch (e) {
                  aoErro(e instanceof Error ? e.message : 'Erro ao excluir pagamento.');
                } finally { setApagando(false); }
              }}
            >
              {apagando ? 'Excluindo…' : 'Excluir definitivamente'}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}

/* ------------------------------ Recibos ------------------------------ */

function RecibosAdmin({ somenteLeitura, aoAvisar, aoErro }: { somenteLeitura: boolean; aoAvisar: (t: string) => void; aoErro: (t: string) => void }) {
  const [lista, setLista] = useState<Recibo[]>([]);
  const [associados, setAssociados] = useState<Record<string, Associado>>({});
  const [excluindo, setExcluindo] = useState<Recibo | null>(null);
  const [apagando, setApagando] = useState(false);
  async function carregar() {
    try {
      setLista(await listRecibos());
    } catch (e) {
      aoErro(e instanceof Error ? e.message : 'Erro ao listar recibos.');
    }
  }
  useEffect(() => {
    carregar();
    listAssociados().then((a) => {
      const mapa: Record<string, Associado> = {};
      a.forEach((x) => { mapa[x.id] = x; });
      setAssociados(mapa);
    }).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <Cartao titulo="Recibos emitidos">
      {lista.length === 0 ? (
        <p>Nenhum recibo emitido ainda.</p>
      ) : (
        <div className="tabela-wrap">
          <table className="tabela">
            <thead>
              <tr><th>Nº</th><th>Associado</th><th>Referência</th><th>Valor</th><th>Data</th><th>Forma</th><th></th></tr>
            </thead>
            <tbody>
              {lista.map((r) => (
                <tr key={r.id}>
                  <td>{String(r.numero).padStart(4, '0')}</td>
                  <td>{r.associado?.nome ?? associados[r.associado_id]?.nome ?? '—'}</td>
                  <td>{r.referencia}</td>
                  <td>{brl(r.valor)}</td>
                  <td>{formatarData(r.data_pagamento)}</td>
                  <td>{r.forma}</td>
                  <td>
                    <button
                      className="btn btn-fantasma-escuro"
                      onClick={() => {
                        const a = r.associado ?? associados[r.associado_id];
                        if (a) gerarReciboPdf(r, a, { chaveArquivo: `recibo-associado-${r.id}`, pessoaId: a.id });
                      }}
                    >
                      PDF
                    </button>{' '}
                    {!somenteLeitura && <button className="btn btn-perigo" onClick={() => setExcluindo(r)}>Excluir</button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {excluindo && (
        <Modal titulo="Excluir recibo?" aoFechar={() => setExcluindo(null)}>
          <p>
            O recibo nº <strong>{String(excluindo.numero).padStart(4, '0')}</strong> de{' '}
            {excluindo.associado?.nome ?? associados[excluindo.associado_id]?.nome ?? 'associado'}{' '}
            ({brl(excluindo.valor)}) será excluído. O pagamento continua registrado, mas o recibo
            não poderá ser baixado novamente. Não é possível desfazer.
          </p>
          <div className="botoes">
            <Botao variante="secundario" onClick={() => setExcluindo(null)}>Cancelar</Botao>
            <button
              className="btn btn-perigo"
              disabled={apagando}
              onClick={async () => {
                const alvo = excluindo;
                setApagando(true);
                try {
                  await deleteRecibo(alvo.id);
                  setExcluindo(null);
                  await carregar();
                  aoAvisar('Recibo excluído com sucesso.');
                } catch (e) {
                  aoErro(e instanceof Error ? e.message : 'Erro ao excluir recibo.');
                } finally {
                  setApagando(false);
                }
              }}
            >
              {apagando ? 'Excluindo…' : 'Excluir definitivamente'}
            </button>
          </div>
        </Modal>
      )}
    </Cartao>
  );
}

/* ----------------------------- Relatórios ---------------------------- */

/* ------------------------- Financeiro da AMARBN ------------------------ */
/* Igual ao financeiro da rádio (Alex, 17/12/2026): aba própria com
 * entradas/saídas do mês, filtros, lançamento manual, lista do mês e
 * extrato detalhado/simplificado. As contribuições baixadas dos
 * associados entram automaticamente como entrada (não lançar de novo no
 * caixa); lançamento manual em nome de associado com parcela pendente é
 * identificado ANTES de confirmar, para baixar a parcela e notificar. */

function itensFinanceiroAmarbn(
  lancamentos: LancamentoAmarbn[],
  pagamentos: Pagamento[],
  comprovantes: ComprovanteFinanceiro[],
  associados: Associado[] = [],
): ItemFinanceiroFiltrado[] {
  const nomePorId = new Map(associados.map((a) => [a.id, a.nome]));
  const nomeCadastradoNoTexto = (texto: string) => {
    const alvo = ` ${normalizarTexto(texto)} `;
    return associados
      .filter((a) => {
        const nome = normalizarTexto(a.nome);
        return nome.length >= 5 && alvo.includes(` ${nome} `);
      })
      .sort((a, b) => b.nome.length - a.nome.length)[0]?.nome;
  };
  return [
    ...lancamentos.map((l): ItemFinanceiroFiltrado => {
      const comprovante = comprovantes.find((c) => c.lancamento_id === l.id);
      return {
        id: `caixa-${l.id}`, data: l.data, descricao: l.descricao,
        pessoa: l.pessoa_nome
          || (l.associado_id ? nomePorId.get(l.associado_id) : undefined)
          || nomeCadastradoNoTexto(`${l.descricao} ${l.referencia ?? ''}`)
          || comprovante?.destinatario
          || undefined,
        categoria: l.categoria || 'Sem categoria', tipo: l.tipo, valor: Number(l.valor),
        referencia: l.referencia || undefined, editavel: true,
        comprovanteUrl: comprovante?.url,
      };
    }),
    ...pagamentos.map((pg): ItemFinanceiroFiltrado => ({
      id: `contribuicao-${pg.id}`, data: String(pg.data_pagamento).slice(0, 10),
      descricao: `Contribuição de associado${pg.mensalidade?.competencia ? ` (${competenciaLabel(pg.mensalidade.competencia)})` : ''} — ${pg.forma}`,
      pessoa: pg.associado?.nome ?? nomePorId.get(pg.associado_id) ?? 'Associado sem cadastro localizado',
      categoria: ehCompetenciaAvulsa(pg.mensalidade?.competencia)
        ? 'Contribuições avulsas de associados'
        : 'Contribuições de associados',
      tipo: 'entrada', valor: Number(pg.valor),
      referencia: pg.txid ? `Pix ${pg.txid}` : undefined,
      editavel: true,
      comprovanteUrl: comprovantes.find((c) => c.lancamento_id === pg.id)?.url,
    })),
  ];
}

/** Saldo acumulado (entradas - saídas) de tudo antes da data inicial. */
function saldoAmarbnAntesDe(
  lancamentos: LancamentoAmarbn[],
  pagamentos: Pagamento[],
  dataInicio: string,
): number {
  const entradasCaixa = lancamentos
    .filter((l) => l.tipo === 'entrada' && l.data.slice(0, 10) < dataInicio)
    .reduce((s, l) => s + Number(l.valor), 0);
  const contribuicoes = pagamentos
    .filter((pg) => String(pg.data_pagamento).slice(0, 10) < dataInicio)
    .reduce((s, pg) => s + Number(pg.valor), 0);
  const saidas = lancamentos
    .filter((l) => l.tipo === 'saida' && l.data.slice(0, 10) < dataInicio)
    .reduce((s, l) => s + Number(l.valor), 0);
  return entradasCaixa + contribuicoes - saidas;
}

function FinanceiroAmarbn({ somenteLeitura, podeFinanceiro, usuarioId, nomeRegistrador, aoAvisar, aoErro }: {
  somenteLeitura: boolean;
  podeFinanceiro: boolean;
  usuarioId: string | null;
  nomeRegistrador: string;
  aoAvisar: (t: string) => void;
  aoErro: (t: string) => void;
}) {
  const [lancamentos, setLancamentos] = useState<LancamentoAmarbn[]>([]);
  const [pagamentos, setPagamentos] = useState<Pagamento[]>([]);
  const [comprovantes, setComprovantes] = useState<ComprovanteFinanceiro[]>([]);
  const [associados, setAssociados] = useState<Associado[]>([]);
  const [associadoId, setAssociadoId] = useState('');
  const [mes, setMes] = useState(new Date().toISOString().slice(0, 7));
  const [editando, setEditando] = useState<LancamentoAmarbn | null>(null);
  const [tipo, setTipo] = useState<'entrada' | 'saida'>('saida');
  const [descricao, setDescricao] = useState('');
  const [categoria, setCategoria] = useState('');
  const [valor, setValor] = useState('');
  const [data, setData] = useState(new Date().toISOString().slice(0, 10));
  const [referencia, setReferencia] = useState('');
  const [salvando, setSalvando] = useState(false);
  const [excluindo, setExcluindo] = useState<LancamentoAmarbn | null>(null);
  const [editandoPagamento, setEditandoPagamento] = useState<Pagamento | null>(null);
  const [excluindoPagamento, setExcluindoPagamento] = useState<Pagamento | null>(null);
  const [modoExtrato, setModoExtrato] = useState<'detalhado' | 'simplificado'>('detalhado');
  const [filtroTipo, setFiltroTipo] = useState<'todas' | 'entrada' | 'saida'>('todas');
  const [candidatos, setCandidatos] = useState<AssociadoPendenteIdentificado[]>([]);
  const [processandoIdentificacao, setProcessandoIdentificacao] = useState(false);
  const formRef = useRef<HTMLDivElement>(null);

  async function carregar() {
    try {
      const [lancs, pags] = await Promise.all([listLancamentosAmarbn(), listPagamentos({})]);
      setLancamentos(lancs);
      setPagamentos(pags);
      listComprovantes('amarbn').then(setComprovantes).catch(() => undefined);
      listAssociados().then(setAssociados).catch(() => undefined);
    } catch (e) {
      aoErro(e instanceof Error ? e.message : 'Erro ao listar o financeiro da AMARBN.');
    }
  }
  useEffect(() => { carregar(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);

  const itensTodos = useMemo(
    () => itensFinanceiroAmarbn(lancamentos, pagamentos, comprovantes, associados),
    [lancamentos, pagamentos, comprovantes, associados],
  );
  const itensMes = useMemo(
    () => itensTodos.filter((i) => i.data.slice(0, 7) === mes),
    [itensTodos, mes],
  );
  const totais = useMemo(() => {
    const entradas = itensMes.filter((i) => i.tipo === 'entrada').reduce((s, i) => s + Number(i.valor), 0);
    const saidas = itensMes.filter((i) => i.tipo === 'saida').reduce((s, i) => s + Number(i.valor), 0);
    return { entradas, saidas, saldo: entradas - saidas };
  }, [itensMes]);
  const saldoInicial = useMemo(
    () => saldoAmarbnAntesDe(lancamentos, pagamentos, `${mes}-01`),
    [lancamentos, pagamentos, mes],
  );
  const saldoFinal = saldoInicial + totais.saldo;
  const listaMes = useMemo(() => {
    const filtrada = filtroTipo === 'todas' ? itensMes : itensMes.filter((i) => i.tipo === filtroTipo);
    return [...filtrada].sort((a, b) => b.data.localeCompare(a.data));
  }, [itensMes, filtroTipo]);
  const extratoOrdenado = useMemo(
    () => [...itensMes].sort((a, b) => a.data.localeCompare(b.data)),
    [itensMes],
  );
  const saldosCorridos = useMemo(() => {
    let acumulado = saldoInicial;
    const mapa = new Map<string, number>();
    extratoOrdenado.forEach((i) => {
      acumulado += i.tipo === 'entrada' ? Number(i.valor) : -Number(i.valor);
      mapa.set(i.id, acumulado);
    });
    return mapa;
  }, [extratoOrdenado, saldoInicial]);

  function limparForm() {
    setEditando(null); setTipo('saida'); setDescricao(''); setCategoria('');
    setValor(''); setReferencia(''); setAssociadoId(''); setData(new Date().toISOString().slice(0, 10));
  }

  function preencherEdicao(l: LancamentoAmarbn) {
    setEditando(l); setTipo(l.tipo); setDescricao(l.descricao);
    setCategoria(l.categoria ?? ''); setValor(String(l.valor).replace('.', ','));
    setData(l.data.slice(0, 10)); setReferencia(l.referencia ?? ''); setAssociadoId(l.associado_id ?? '');
    setMes(l.data.slice(0, 7));
    window.setTimeout(() => formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
  }

  async function salvarLancamento(ignorarIdentificacao = false) {
    const v = Number(valor.replace(/\./g, '').replace(',', '.'));
    if (!descricao.trim() || !data || !(v > 0)) {
      aoErro('Preencha descrição, data e um valor maior que zero.');
      return;
    }
    // Antes de confirmar: lançamento em nome de associado com parcela
    // pendente é identificado (entrada ou saída) para baixar a parcela
    // e notificar, sem duplicar a contribuição no caixa.
    if (!editando && !ignorarIdentificacao) {
      try {
        const identificados = await identificarAssociadosPendentes(
          `${descricao} ${categoria} ${referencia}`, v,
        );
        if (identificados.length > 0) {
          setCandidatos(identificados);
          return;
        }
      } catch { /* identificação nunca trava o lançamento */ }
    }
    setSalvando(true);
    try {
      const salvo = await saveLancamentoAmarbn({
        id: editando?.id, tipo, descricao: descricao.trim(),
        categoria: categoria.trim() || undefined, valor: v, data,
        referencia: referencia.trim() || undefined,
        registrado_por: nomeRegistrador,
        associado_id: associadoId || undefined,
        pessoa_nome: associados.find((a) => a.id === associadoId)?.nome,
      });
      aoAvisar(editando ? 'Lançamento atualizado.' : `${tipo === 'entrada' ? 'Entrada' : 'Saída'} lançada no financeiro da AMARBN.`);
      limparForm();
      setMes(salvo.data.slice(0, 7));
      await carregar();
    } catch (e) {
      aoErro(e instanceof Error ? e.message : 'Não foi possível salvar o lançamento.');
    } finally { setSalvando(false); }
  }

  async function baixarIdentificado(
    candidato: AssociadoPendenteIdentificado,
    forma: 'dinheiro' | 'pix' | 'transferencia',
  ) {
    const v = Number(valor.replace(/\./g, '').replace(',', '.'));
    setProcessandoIdentificacao(true);
    try {
      const config = await getTodasConfigs();
      const { recibo } = await registrarPagamento(
        { ...candidato.parcelaSugerida, associado: candidato.associado },
        forma, null, usuarioId ?? 'admin',
        config.responsavel || 'Administração AMARBN',
        {
          valor: v, dataPagamento: data, manual: true,
          observacao: `Identificado no lançamento manual: ${descricao.trim()}`,
        },
      );
      await registrarLog(usuarioId, 'baixa_manual',
        `Baixa identificada no lançamento manual — ${candidato.associado.nome} (${candidato.associado.matricula}), ${competenciaLabel(candidato.parcelaSugerida.competencia)}, ${brl(v)} (${forma}); recibo nº ${String(recibo.numero).padStart(4, '0')}`);
      aoAvisar(`Parcela de ${candidato.associado.nome} (${competenciaLabel(candidato.parcelaSugerida.competencia)}) baixada e associado notificado. Recibo nº ${String(recibo.numero).padStart(4, '0')} liberado. Nada foi lançado em duplicidade no caixa.`);
      setCandidatos([]);
      limparForm();
      await carregar();
    } catch (e) {
      aoErro(e instanceof Error ? e.message : 'Não foi possível baixar a parcela identificada.');
    } finally { setProcessandoIdentificacao(false); }
  }

  function aoEditarItem(id: string) {
    if (id.startsWith('caixa-')) {
      const l = lancamentos.find((x) => `caixa-${x.id}` === id);
      if (l) preencherEdicao(l);
    } else {
      const pg = pagamentos.find((x) => `contribuicao-${x.id}` === id);
      if (pg) setEditandoPagamento(pg);
    }
  }
  function aoExcluirItem(id: string) {
    if (id.startsWith('caixa-')) {
      const l = lancamentos.find((x) => `caixa-${x.id}` === id);
      if (l) setExcluindo(l);
    } else {
      const pg = pagamentos.find((x) => `contribuicao-${x.id}` === id);
      if (pg) setExcluindoPagamento(pg);
    }
  }

  return (
    <div className="grade">
      {/* Lançamentos em cima, fácil localização (Alex, 17/12/2026). */}
      {!somenteLeitura && (
        <div ref={formRef}>
          <Cartao titulo={editando ? 'Editar lançamento' : 'Novo lançamento — entrada ou saída'}>
            <div className="form-linha">
              <SelectCampo rotulo="Tipo" value={tipo} onChange={(e) => setTipo(e.target.value as 'entrada' | 'saida')}>
                <option value="entrada">Entrada (outra receita/doação)</option>
                <option value="saida">Saída (despesa)</option>
              </SelectCampo>
              <SelectCampo rotulo="Pessoa/destinatário cadastrado" value={associadoId} onChange={(e) => setAssociadoId(e.target.value)}>
                <option value="">Sem vínculo / outra pessoa</option>
                {associados.map((a) => <option key={a.id} value={a.id}>{a.nome}{a.matricula ? ` — matrícula ${a.matricula}` : ''}</option>)}
              </SelectCampo>
              <Campo rotulo="Descrição" value={descricao} onChange={(e) => setDescricao(e.target.value)} placeholder="Ex.: energia elétrica da sede" />
              <Campo rotulo="Categoria" value={categoria} onChange={(e) => setCategoria(e.target.value)} placeholder="Ex.: manutenção, contas" />
              <Campo rotulo="Valor (R$)" inputMode="decimal" value={valor} onChange={(e) => setValor(e.target.value)} placeholder="Ex.: 150,00" />
              <Campo rotulo="Data" type="date" value={data} onChange={(e) => setData(e.target.value)} />
              <Campo rotulo="Referência" value={referencia} onChange={(e) => setReferencia(e.target.value)} placeholder="Ex.: nota fiscal, comprovante" />
            </div>
            <div className="acoes">
              <Botao disabled={salvando} onClick={() => salvarLancamento()}>
                {salvando ? 'Salvando…' : editando ? 'Salvar alteração' : 'Registrar lançamento'}
              </Botao>
              {editando && <Botao variante="secundario" onClick={limparForm}>Cancelar edição</Botao>}
            </div>
          </Cartao>
        </div>
      )}

      <Cartao titulo="Lançamentos do mês">
        <div className="form-linha">
          <Campo type="month" rotulo="Mês" value={mes} onChange={(e) => setMes(e.target.value)} />
          <SelectCampo rotulo="Tipo" value={filtroTipo} onChange={(e) => setFiltroTipo(e.target.value as typeof filtroTipo)}>
            <option value="todas">Todas</option>
            <option value="entrada">Entradas</option>
            <option value="saida">Saídas</option>
          </SelectCampo>
        </div>
        {listaMes.length === 0 ? (
          <p>{filtroTipo === 'todas' ? 'Nenhum lançamento neste mês.' : filtroTipo === 'entrada' ? 'Nenhuma entrada neste mês.' : 'Nenhuma saída neste mês.'}</p>
        ) : (
          <div className="financeiro-lista">
            {listaMes.map((item) => (
              <article className="financeiro-item" key={item.id}>
                <div className="financeiro-item-principal">
                  <strong>{item.pessoa ?? item.descricao}</strong>
                  {item.pessoa && <span>{item.descricao}</span>}
                  <small>
                    {formatarData(item.data)} • {item.categoria || 'Sem categoria'}
                    {item.referencia ? ` • ${item.referencia}` : ''}
                    {item.comprovanteUrl ? <> • <a href={item.comprovanteUrl} target="_blank" rel="noreferrer">🧾 comprovante</a></> : null}
                  </small>
                </div>
                <div className="financeiro-item-valor">
                  <span className={`etiqueta ${item.tipo === 'entrada' ? 'etiqueta-ativo' : 'etiqueta-atrasado'}`}>
                    {item.tipo === 'entrada' ? 'Entrada' : 'Saída'}
                  </span>
                  <strong>{brl(item.valor)}</strong>
                  {!somenteLeitura && (
                    <div className="financeiro-item-acoes">
                      <Botao variante="secundario" onClick={() => aoEditarItem(item.id)}>Editar</Botao>
                      <Botao variante="perigo" onClick={() => aoExcluirItem(item.id)}>Excluir</Botao>
                    </div>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}
      </Cartao>

      {podeFinanceiro && !somenteLeitura && (
        <SecaoComprovante origem="amarbn" aoAvisar={aoAvisar} aoErro={aoErro} aoLancar={carregar} mostrarAcesso={false} />
      )}
      <div className="grade grade-3">
        <div className="cartao indicador destaque"><div className="valor">{brl(totais.entradas)}</div><div className="rotulo">Entradas no mês</div></div>
        <div className="cartao indicador erro"><div className="valor">{brl(totais.saidas)}</div><div className="rotulo">Saídas no mês</div></div>
        <div className="cartao indicador"><div className="valor">{brl(totais.saldo)}</div><div className="rotulo">Saldo no mês</div></div>
      </div>
      <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--muted)' }}>
        As entradas correspondem às contribuições de associados já baixadas, consideradas pela data do pagamento, acrescidas de outras receitas do caixa. Contribuições de associados não devem ser lançadas novamente como entrada. Quando um lançamento manual estiver associado a parcela pendente, o portal apresentará a opção de baixa antes da confirmação.
      </p>

      <FiltrosFinanceiro
        origem="amarbn"
        somenteLeitura={somenteLeitura}
        aoErro={aoErro}
        itens={itensTodos}
        aoEditar={aoEditarItem}
        aoExcluir={aoExcluirItem}
      />

      <Cartao titulo={`Extrato do mês — ${competenciaLabel(mes)}`}>
        <div className="impressao">
          <div style={{ textAlign: 'center' }}>
            <img src="/logo-amarbn.jpg" alt="Logomarca da AMARBN" style={{ maxWidth: 220, width: '100%' }} />
            <h2 style={{ margin: '8px 0 2px' }}>
              {modoExtrato === 'simplificado' ? 'Relatório simplificado — AMARBN' : 'Extrato — AMARBN'}
            </h2>
            <p style={{ margin: 0 }}>{competenciaLabel(mes)}</p>
          </div>
          {modoExtrato === 'simplificado' ? (
            <div className="tabela-wrap">
              <table className="tabela">
                <tbody>
                  <tr><td>Saldo inicial</td><td>{brl(saldoInicial)}</td></tr>
                  <tr><td>Total de entradas</td><td>{brl(totais.entradas)}</td></tr>
                  <tr><td>Total de saídas</td><td>{brl(totais.saidas)}</td></tr>
                  <tr><td><b>Saldo final</b></td><td><b>{brl(saldoFinal)}</b></td></tr>
                </tbody>
              </table>
            </div>
          ) : (
            <>
              <p><b>Saldo inicial:</b> {brl(saldoInicial)}</p>
              {extratoOrdenado.length === 0 ? (
                <p>Sem lançamentos neste mês.</p>
              ) : (
                <div className="tabela-wrap">
                  <table className="tabela">
                    <thead>
                      <tr><th>Data</th><th>Descrição</th><th>Categoria</th><th>Tipo</th><th>Valor</th><th>Saldo</th></tr>
                    </thead>
                    <tbody>
                      {extratoOrdenado.map((i) => (
                        <tr key={i.id}>
                          <td>{formatarData(i.data)}</td>
                          <td>{i.pessoa ? `${i.pessoa} — ${i.descricao}` : i.descricao}</td>
                          <td>{i.categoria || '—'}</td>
                          <td>{i.tipo === 'entrada' ? 'Entrada' : 'Saída'}</td>
                          <td>{brl(i.valor)}</td>
                          <td>{brl(saldosCorridos.get(i.id) ?? 0)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <p><b>Entradas no mês:</b> {brl(totais.entradas)} • <b>Saídas no mês:</b> {brl(totais.saidas)}</p>
              <p><b>Saldo final:</b> {brl(saldoFinal)}</p>
            </>
          )}
          <p style={{ fontSize: '0.85rem' }}>
            Emitido em {formatarData(new Date().toISOString().slice(0, 10))}. Relatório financeiro
            assinado digitalmente por José Maurício Evaristo da Silva, presidente da AMARBN — baixe
            o PDF assinado com QR Code nos filtros acima ou na prestação de contas.
          </p>
        </div>
        <div className="acoes" style={{ marginTop: 12 }}>
          <Botao onClick={() => { setModoExtrato('detalhado'); setTimeout(() => window.print(), 120); }}>
            Imprimir extrato detalhado
          </Botao>
          <Botao variante="secundario" onClick={() => { setModoExtrato('simplificado'); setTimeout(() => window.print(), 120); }}>
            Imprimir relatório simplificado
          </Botao>
        </div>
      </Cartao>

      {candidatos.length > 0 && (
        <ModalIdentificacaoPendente
          candidatos={candidatos}
          tipoLancamento={tipo}
          valor={Number(valor.replace(/\./g, '').replace(',', '.')) || 0}
          data={data}
          processando={processandoIdentificacao}
          aoBaixar={baixarIdentificado}
          aoLancarMesmoAssim={async () => {
            setCandidatos([]);
            await salvarLancamento(true);
          }}
          aoCancelar={() => setCandidatos([])}
        />
      )}

      {editandoPagamento && (
        <EditarPagamentoModal
          pagamento={editandoPagamento}
          aoFechar={() => setEditandoPagamento(null)}
          aoErro={aoErro}
          aoSalvar={async () => {
            aoAvisar('Pagamento e recibo atualizados. Associado notificado.');
            await carregar();
          }}
        />
      )}

      {excluindo && (
        <Modal titulo="Excluir lançamento?" aoFechar={() => setExcluindo(null)}>
          <p>
            O lançamento <strong>{excluindo.descricao}</strong> ({brl(excluindo.valor)},{' '}
            {formatarData(excluindo.data)}) será excluído do financeiro da AMARBN.
            Não é possível desfazer.
          </p>
          <div className="acoes">
            <Botao variante="secundario" onClick={() => setExcluindo(null)}>Cancelar</Botao>
            <Botao
              variante="perigo"
              onClick={async () => {
                try {
                  await deleteLancamentoAmarbn(excluindo.id);
                  setExcluindo(null);
                  aoAvisar('Lançamento excluído.');
                  await carregar();
                } catch (e) {
                  aoErro(e instanceof Error ? e.message : 'Não foi possível excluir.');
                }
              }}
            >
              Excluir definitivamente
            </Botao>
          </div>
        </Modal>
      )}

      {excluindoPagamento && (
        <Modal titulo="Excluir baixa de contribuição?" aoFechar={() => setExcluindoPagamento(null)}>
          <p>
            A baixa de <strong>{brl(excluindoPagamento.valor)}</strong> de{' '}
            {excluindoPagamento.associado?.nome ?? 'associado'}
            {excluindoPagamento.mensalidade
              ? ` (${competenciaLabel(excluindoPagamento.mensalidade.competencia)})`
              : ''} será excluída. O recibo vinculado também será apagado e a parcela
            voltará para pendente. Não é possível desfazer.
          </p>
          <div className="acoes">
            <Botao variante="secundario" onClick={() => setExcluindoPagamento(null)}>Cancelar</Botao>
            <Botao
              variante="perigo"
              onClick={async () => {
                try {
                  await deletePagamento(excluindoPagamento.id);
                  setExcluindoPagamento(null);
                  aoAvisar('Baixa excluída. A parcela voltou para pendente e o associado foi notificado.');
                  await carregar();
                } catch (e) {
                  aoErro(e instanceof Error ? e.message : 'Erro ao excluir a baixa.');
                }
              }}
            >
              Excluir definitivamente
            </Botao>
          </div>
        </Modal>
      )}
    </div>
  );
}

/* -------- Prestação de contas semestral/anual da AMARBN -------- */
/* Pedidos de Alex (14 e 17/12/2026): prestação SIMPLES (valores globais
 * mês a mês) ou ANALÍTICA (lançamento por lançamento, saldo inicial e
 * final), por mês, semestre ou ano — igual à da rádio. Junto vai a lista
 * de associados adimplentes x inadimplentes (com parcelas abertas), na
 * prévia e em folha A4 anexa ao PDF. Entradas = contribuições baixadas
 * (data do pagamento) + outras entradas do caixa; saídas = caixa. O
 * lançamento de entrada/saída fica na aba Financeiro, sem duplicar aqui. */

const MESES_PRESTACAO = [
  'janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
  'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro',
];

function PrestacaoSemestralAmarbn({ podeFinanceiro, aoIrFinanceiro, aoAvisar, aoErro }: {
  podeFinanceiro: boolean;
  aoIrFinanceiro: () => void;
  aoAvisar: (t: string) => void;
  aoErro: (t: string) => void;
}) {
  const hoje = new Date();
  const [tipoRelatorio, setTipoRelatorio] = useState<'simples' | 'analitica'>('simples');
  const [periodo, setPeriodo] = useState<'mes' | 'sem1' | 'sem2' | 'ano'>(hoje.getMonth() < 6 ? 'sem1' : 'sem2');
  const [ano, setAno] = useState(hoje.getFullYear());
  const [mes, setMes] = useState(hoje.toISOString().slice(0, 7));
  const [pagamentos, setPagamentos] = useState<Pagamento[]>([]);
  const [lancamentos, setLancamentos] = useState<LancamentoAmarbn[]>([]);
  const [listaAdimplencia, setListaAdimplencia] = useState<DadosListaAdimplencia | null>(null);
  const [erroLista, setErroLista] = useState('');
  const [carregando, setCarregando] = useState(true);
  const [previa, setPrevia] = useState(false);
  const [gerando, setGerando] = useState(false);

  async function carregar() {
    setCarregando(true);
    try {
      const [pags, lancs] = await Promise.all([listPagamentos({}), listLancamentosAmarbn()]);
      setPagamentos(pags);
      setLancamentos(lancs);
      try {
        setListaAdimplencia(await montarListaAdimplenciaAssociados());
        setErroLista('');
      } catch (e) {
        setListaAdimplencia(null);
        setErroLista(e instanceof Error ? e.message : 'Não foi possível montar a lista de associados.');
      }
    } catch (e) {
      aoErro(e instanceof Error ? e.message : 'Erro ao carregar a prestação de contas.');
    } finally { setCarregando(false); }
  }
  useEffect(() => { carregar(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);

  const analitica = tipoRelatorio === 'analitica';
  const anual = periodo === 'ano';
  const mensal = periodo === 'mes';
  const chavesMeses = useMemo(() => {
    if (mensal) return [mes];
    const primeiro = periodo === 'sem2' ? 7 : 1;
    return Array.from({ length: anual ? 12 : 6 }, (_, i) =>
      `${ano}-${String(primeiro + i).padStart(2, '0')}`);
  }, [mensal, mes, periodo, anual, ano]);

  const meses = useMemo(() => chavesMeses.map((chave) => {
    const [anoChave, mesNum] = chave.split('-').map(Number);
    const contribuicoes = pagamentos
      .filter((p) => String(p.data_pagamento).slice(0, 7) === chave)
      .reduce((s, p) => s + Number(p.valor), 0);
    const doMes = lancamentos.filter((l) => l.data.slice(0, 7) === chave);
    const outrasEntradas = doMes.filter((l) => l.tipo === 'entrada').reduce((s, l) => s + Number(l.valor), 0);
    const saidas = doMes.filter((l) => l.tipo === 'saida').reduce((s, l) => s + Number(l.valor), 0);
    const entradas = contribuicoes + outrasEntradas;
    return {
      chave,
      rotulo: `${MESES_PRESTACAO[mesNum - 1]}/${anoChave}`,
      entradas, saidas, saldo: entradas - saidas,
    };
  }), [chavesMeses, pagamentos, lancamentos]);

  const totalEntradas = meses.reduce((s, m) => s + m.entradas, 0);
  const totalSaidas = meses.reduce((s, m) => s + m.saidas, 0);
  const saldoPeriodo = totalEntradas - totalSaidas;
  const periodoRotulo = mensal
    ? competenciaLabel(mes)
    : anual
      ? `ano de ${ano} (janeiro a dezembro)`
      : `${periodo === 'sem1' ? 1 : 2}º semestre de ${ano} (${MESES_PRESTACAO[periodo === 'sem1' ? 0 : 6]} a ${MESES_PRESTACAO[periodo === 'sem1' ? 5 : 11]})`;
  const itensPeriodo = useMemo(
    () => itensFinanceiroAmarbn(lancamentos, pagamentos, [])
      .filter((i) => chavesMeses.includes(i.data.slice(0, 7)))
      .sort((a, b) => a.data.localeCompare(b.data)),
    [lancamentos, pagamentos, chavesMeses],
  );
  const saldoInicial = saldoAmarbnAntesDe(lancamentos, pagamentos, `${chavesMeses[0]}-01`);
  const saldoFinal = saldoInicial + saldoPeriodo;

  async function gerarPdf(): Promise<{ blob: Blob; nome: string }> {
    const blob = await gerarPrestacaoSemestralAmarbnPdf({
      periodoRotulo,
      tipoPeriodo: mensal ? 'mensal' : anual ? 'anual' : 'semestral',
      analitica,
      meses, totalEntradas, totalSaidas, saldo: saldoPeriodo,
      itens: analitica ? itensPeriodo.map((i) => ({
        data: i.data,
        descricao: i.pessoa ? `${i.pessoa} — ${i.descricao}` : i.descricao,
        categoria: i.categoria, tipo: i.tipo, valor: Number(i.valor),
      })) : undefined,
      saldoInicial: analitica ? saldoInicial : undefined,
      saldoFinal: analitica ? saldoFinal : undefined,
      listaAssociados: listaAdimplencia ? {
        emitidoEm: listaAdimplencia.emitidoEm,
        adimplentes: listaAdimplencia.adimplentes.map((a) => ({
          nome: a.nome, identificacao: a.matricula, abertas: a.abertas,
        })),
        inadimplentes: listaAdimplencia.inadimplentes.map((a) => ({
          nome: a.nome, identificacao: a.matricula,
          vencidas: a.vencidas, desdeCompetencia: a.desdeCompetencia, abertas: a.abertas,
        })),
        foraDaLista: listaAdimplencia.foraDaLista,
      } : undefined,
    });
    const sufixo = mensal ? mes : anual ? `anual-${ano}` : `${ano}-${periodo === 'sem1' ? '1' : '2'}semestre`;
    return { blob, nome: `prestacao-${analitica ? 'analitica' : 'simples'}-amarbn-${sufixo}.pdf` };
  }

  function baixarBlob(blob: Blob, nome: string) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = nome; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  async function gerarPdfLista(): Promise<{ blob: Blob; nome: string }> {
    if (!listaAdimplencia) throw new Error('A lista de associados ainda não foi montada.');
    const blob = await gerarListaAdimplenciaAmarbnPdf(listaAdimplencia);
    const sufixo = mensal ? mes : anual ? `anual-${ano}` : `${ano}-${periodo === 'sem1' ? '1' : '2'}semestre`;
    return { blob, nome: `lista-adimplentes-inadimplentes-amarbn-${sufixo}.pdf` };
  }

  async function baixar(qual: 'prestacao' | 'lista' = 'prestacao') {
    setGerando(true);
    try {
      const { blob, nome } = qual === 'lista' ? await gerarPdfLista() : await gerarPdf();
      baixarBlob(blob, nome);
    } catch (e) {
      aoErro(e instanceof Error ? e.message : 'Não foi possível gerar o PDF.');
    } finally { setGerando(false); }
  }

  async function compartilharWhatsApp(qual: 'ambos' | 'prestacao' | 'lista' = 'ambos') {
    setGerando(true);
    try {
      const arquivos: File[] = [];
      if (qual !== 'lista') {
        const { blob, nome } = await gerarPdf();
        arquivos.push(new File([blob], nome, { type: 'application/pdf' }));
      }
      if (qual !== 'prestacao' && listaAdimplencia) {
        const { blob, nome } = await gerarPdfLista();
        arquivos.push(new File([blob], nome, { type: 'application/pdf' }));
      }
      const texto = `Prestação de contas ${analitica ? 'analítica' : 'simples (valores globais)'} da AMARBN — ${periodoRotulo}: entradas ${brl(totalEntradas)}, saídas ${brl(totalSaidas)}, saldo ${brl(analitica ? saldoFinal : saldoPeriodo)}.${listaAdimplencia ? ` Acompanha a lista de associados: ${listaAdimplencia.adimplentes.length} adimplentes e ${listaAdimplencia.inadimplentes.length} inadimplentes.` : ''}`;
      if (arquivos.length > 0 && navigator.canShare?.({ files: arquivos })) {
        await navigator.share({ files: arquivos, title: 'Prestação de contas — AMARBN', text: texto });
      } else {
        for (const arquivo of arquivos) baixarBlob(arquivo, arquivo.name);
        window.open(`https://wa.me/?text=${encodeURIComponent(texto + ' (PDFs baixados neste aparelho, anexe na conversa.)')}`, '_blank');
      }
    } catch (e) {
      if ((e as Error)?.name !== 'AbortError') aoErro('Não foi possível compartilhar. Baixe os PDFs e envie pelo WhatsApp.');
    } finally { setGerando(false); }
  }

  const tabelaMeses = (
    <div className="tabela-wrap" style={{ marginTop: 12 }}>
      <table className="tabela">
        <thead><tr><th>Mês</th><th>Entradas</th><th>Saídas</th><th>Saldo</th></tr></thead>
        <tbody>
          {meses.map((m) => (
            <tr key={m.chave}>
              <td>{m.rotulo}</td><td>{brl(m.entradas)}</td><td>{brl(m.saidas)}</td><td>{brl(m.saldo)}</td>
            </tr>
          ))}
          <tr>
            <td><b>{anual ? 'TOTAL DO ANO' : mensal ? 'TOTAL DO MÊS' : 'TOTAL DO SEMESTRE'}</b></td>
            <td><b>{brl(totalEntradas)}</b></td>
            <td><b>{brl(totalSaidas)}</b></td>
            <td><b>{brl(saldoPeriodo)}</b></td>
          </tr>
        </tbody>
      </table>
    </div>
  );

  const tabelaAnalitica = (
    <>
      {itensPeriodo.length === 0 ? (
        <p>Sem lançamentos neste período.</p>
      ) : (
        <div className="tabela-wrap" style={{ marginTop: 12 }}>
          <table className="tabela">
            <thead><tr><th>Data</th><th>Descrição</th><th>Tipo</th><th>Valor</th></tr></thead>
            <tbody>
              {itensPeriodo.map((i) => (
                <tr key={i.id}>
                  <td>{formatarData(i.data)}</td>
                  <td>{i.pessoa ? `${i.pessoa} — ${i.descricao}` : i.descricao}{i.categoria ? ` (${i.categoria})` : ''}</td>
                  <td>{i.tipo === 'entrada' ? 'Entrada' : 'Saída'}</td>
                  <td>{brl(i.valor)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="tabela-wrap" style={{ marginTop: 12 }}>
        <table className="tabela">
          <tbody>
            <tr><td>Saldo inicial do período</td><td>{brl(saldoInicial)}</td></tr>
            <tr><td>Total de entradas</td><td>{brl(totalEntradas)}</td></tr>
            <tr><td>Total de saídas</td><td>{brl(totalSaidas)}</td></tr>
            <tr><td><b>Saldo final do período</b></td><td><b>{brl(saldoFinal)}</b></td></tr>
          </tbody>
        </table>
      </div>
    </>
  );

  return (
    <div className="grade">
      <Cartao titulo="Prestação de contas — AMARBN">
        <p style={{ marginTop: 0, fontSize: '0.9rem', color: 'var(--muted)' }}>
          <b>Simples</b>: valores globais, mês a mês (entradas, saídas e saldo) e o total do
          período. <b>Analítica</b>: lançamento por lançamento do período, com saldo inicial e
          final. Nas duas, a lista de associados adimplentes e inadimplentes (com a quantidade
          de parcelas abertas) vai na prévia e em folha anexa ao PDF. As contribuições baixadas são incorporadas ao relatório; as demais entradas e as saídas são registradas na aba{' '}
          <b>💰 Financeiro</b> (contribuições de associados não devem ser lançadas novamente, a fim de evitar duplicidade).
        </p>
        <div className="form-linha">
          <SelectCampo rotulo="Tipo de prestação" value={tipoRelatorio} onChange={(e) => setTipoRelatorio(e.target.value as typeof tipoRelatorio)}>
            <option value="simples">Simples — valores globais mês a mês</option>
            <option value="analitica">Analítica — lançamento por lançamento</option>
          </SelectCampo>
          <SelectCampo rotulo="Período" value={periodo} onChange={(e) => setPeriodo(e.target.value as typeof periodo)}>
            <option value="mes">Mês</option>
            <option value="sem1">1º semestre (janeiro a junho)</option>
            <option value="sem2">2º semestre (julho a dezembro)</option>
            <option value="ano">Ano todo (janeiro a dezembro)</option>
          </SelectCampo>
          {mensal ? (
            <Campo rotulo="Mês de referência" type="month" value={mes} onChange={(e) => setMes(e.target.value)} />
          ) : (
            <Campo rotulo="Ano" type="number" min={2020} max={2100} value={ano}
              onChange={(e) => setAno(Number(e.target.value) || hoje.getFullYear())} />
          )}
        </div>
        {carregando ? <p>Carregando…</p> : (
          <>
            <div className="grade grade-3" style={{ marginTop: 8 }}>
              <div className="cartao indicador destaque"><div className="valor">{brl(totalEntradas)}</div><div className="rotulo">Entradas no período</div></div>
              <div className="cartao indicador erro"><div className="valor">{brl(totalSaidas)}</div><div className="rotulo">Saídas no período</div></div>
              <div className="cartao indicador"><div className="valor">{brl(analitica ? saldoFinal : saldoPeriodo)}</div><div className="rotulo">{analitica ? 'Saldo final' : 'Saldo (entradas - saídas)'}</div></div>
            </div>
            {analitica ? tabelaAnalitica : tabelaMeses}
            {listaAdimplencia && (
              <p style={{ fontSize: '0.9rem', margin: '10px 0 0' }}>
                Associados: ✅ <b>{listaAdimplencia.adimplentes.length} adimplentes</b> • ⚠️{' '}
                <b>{listaAdimplencia.inadimplentes.length} inadimplentes</b> (lista completa, com
                parcelas abertas, na prévia e no PDF).
              </p>
            )}
            <div className="acoes" style={{ marginTop: 12 }}>
              <Botao onClick={() => setPrevia(true)}>Emitir prestação (ver prévia)</Botao>
              {podeFinanceiro && (
                <Botao variante="secundario" onClick={aoIrFinanceiro}>
                  💰 Lançar entrada/saída no Financeiro
                </Botao>
              )}
            </div>
          </>
        )}
      </Cartao>

      {previa && (
        <Modal titulo={`Prévia da prestação ${analitica ? 'analítica' : 'simples'}`} aoFechar={() => setPrevia(false)}>
          <div style={{ textAlign: 'center' }}>
            <img src="/logo-amarbn.jpg" alt="Logomarca da AMARBN" style={{ maxWidth: 220, width: '100%' }} />
            <h3 style={{ margin: '8px 0 2px' }}>
              Prestação de Contas {analitica ? 'Analítica' : 'Simples — Valores Globais'}
            </h3>
            <p style={{ margin: 0 }}>AMARBN • {periodoRotulo}</p>
          </div>
          {analitica ? tabelaAnalitica : tabelaMeses}
          <h4 style={{ margin: '16px 0 2px' }}>Associados — adimplentes e inadimplentes</h4>
          {erroLista ? (
            <Aviso tipo="erro" texto={`A lista de associados não pôde ser montada (${erroLista}). O PDF sai sem o anexo.`} />
          ) : listaAdimplencia ? (
            <>
              <p style={{ fontSize: '0.85rem', color: 'var(--muted)', margin: '2px 0 0' }}>
                Emitida em {listaAdimplencia.emitidoEm} • {listaAdimplencia.adimplentes.length} adimplentes •{' '}
                {listaAdimplencia.inadimplentes.length} inadimplentes. A lista sai em folha
                A4 anexa à prestação e também como segundo PDF separado, no botão abaixo.
              </p>
              <SecoesListaAdimplencia dados={listaAdimplencia} />
            </>
          ) : <p>Montando a lista de associados…</p>}
          <p style={{ fontSize: '0.85rem', color: 'var(--muted)' }}>
            O PDF sai no timbre da AMARBN, assinado digitalmente pelo presidente
            José Maurício Evaristo da Silva, com QR Code para verificar a autenticidade.
          </p>
          <div className="acoes">
            <Botao disabled={gerando} onClick={() => baixar('prestacao')}>{gerando ? 'Gerando…' : 'Baixar prestação (PDF)'}</Botao>
            <Botao variante="secundario" disabled={gerando || !listaAdimplencia} onClick={() => baixar('lista')}>
              Baixar lista de adimplentes/inadimplentes (PDF)
            </Botao>
            <Botao variante="secundario" disabled={gerando} onClick={() => compartilharWhatsApp('ambos')}>
              Compartilhar os dois no WhatsApp
            </Botao>
            <Botao variante="secundario" disabled={gerando} onClick={() => compartilharWhatsApp('prestacao')}>WhatsApp: só a prestação</Botao>
            <Botao variante="secundario" disabled={gerando || !listaAdimplencia} onClick={() => compartilharWhatsApp('lista')}>WhatsApp: só a lista</Botao>
            <Botao variante="secundario" onClick={() => setPrevia(false)}>Fechar</Botao>
          </div>
        </Modal>
      )}
    </div>
  );
}

function baixarArquivo(nome: string, conteudo: string, tipo: string) {
  const blob = new Blob([conteudo], { type: tipo });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nome;
  a.click();
  URL.revokeObjectURL(url);
}

function paraCsv(linhas: (string | number)[][]): string {
  return linhas
    .map((l) => l.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(';'))
    .join('\n');
}

const ROTULOS_RELATORIO: Record<string, string> = {
  associados: 'Associados',
  mensalidades: 'Mensalidades',
  inadimplencia: 'Inadimplência',
  pagamentos: 'Pagamentos',
  arrecadacao: 'Arrecadação mensal/anual',
  pix: 'Pagamentos por Pix',
  dinheiro: 'Pagamentos em dinheiro',
};

function Relatorios({ completo }: { completo: boolean }) {
  const [tipo, setTipo] = useState(completo ? 'pagamentos' : 'associados');
  const [competencia, setCompetencia] = useState(competenciaAtual());
  const [forma, setForma] = useState('');
  const [erro, setErro] = useState('');
  const [colunas, setColunas] = useState<string[]>([]);
  const [pesos, setPesos] = useState<number[]>([]);
  const [linhas, setLinhas] = useState<string[][]>([]);
  const [totalValor, setTotalValor] = useState<number | null>(null);
  const [carregando, setCarregando] = useState(false);

  /** Mesmas consultas da exportação em CSV, mas com os valores formatados
   * para exibição na tela e no PDF. */
  async function carregarDados(): Promise<{ colunas: string[]; pesos: number[]; linhas: string[][]; totalValor: number | null }> {
    if (tipo === 'associados') {
      const lista = await listAssociados();
      return {
        colunas: ['Matrícula', 'Nome', 'CPF', 'Situação', 'Mensalidade', 'Vencimento', 'Filiação'],
        pesos: [12, 34, 22, 12, 14, 12, 14],
        linhas: lista.map((a) => [a.matricula, a.nome, a.cpf ?? '', a.situacao, brl(a.valor_mensalidade), `dia ${a.dia_vencimento}`, a.data_filiacao ? formatarData(a.data_filiacao) : '']),
        totalValor: null,
      };
    }
    if (tipo === 'mensalidades' || tipo === 'inadimplencia') {
      const lista = await listMensalidades({ competencia });
      const filtrada = tipo === 'inadimplencia' ? lista.filter((m) => m.situacao !== 'pago') : lista;
      return {
        colunas: ['Matrícula', 'Associado', 'Competência', 'Vencimento', 'Valor', 'Situação'],
        pesos: [12, 38, 22, 18, 14, 16],
        linhas: filtrada.map((m) => [m.associado?.matricula ?? '', m.associado?.nome ?? '', competenciaLabel(m.competencia), formatarData(m.vencimento), brl(m.valor), m.situacao]),
        totalValor: filtrada.reduce((s, m) => s + m.valor, 0),
      };
    }
    const lista = await listPagamentos({ forma: forma || undefined, competencia });
    return {
      colunas: ['Data', 'Associado', 'Matrícula', 'Referência', 'Valor', 'Forma', 'Transação'],
      pesos: [16, 34, 12, 18, 14, 12, 14],
      linhas: lista.map((p) => [formatarData(p.data_pagamento), p.associado?.nome ?? '', p.associado?.matricula ?? '', p.mensalidade?.competencia ? competenciaLabel(p.mensalidade.competencia) : '', brl(p.valor), p.forma, p.txid ?? '']),
      totalValor: lista.reduce((s, p) => s + p.valor, 0),
    };
  }

  async function carregar() {
    setCarregando(true);
    setErro('');
    try {
      const dados = await carregarDados();
      setColunas(dados.colunas);
      setPesos(dados.pesos);
      setLinhas(dados.linhas);
      setTotalValor(dados.totalValor);
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não foi possível carregar o relatório.');
    } finally {
      setCarregando(false);
    }
  }
  useEffect(() => { carregar(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [tipo, competencia, forma]);

  async function exportar() {
    setErro('');
    try {
      if (tipo === 'associados') {
        const lista = await listAssociados();
        baixarArquivo(
          'relatorio-associados.csv',
          paraCsv([
            ['Matrícula', 'Nome', 'CPF', 'Situação', 'Mensalidade', 'Vencimento', 'Filiação'],
            ...lista.map((a) => [a.matricula, a.nome, a.cpf ?? '', a.situacao, a.valor_mensalidade, a.dia_vencimento, a.data_filiacao ?? '']),
          ]),
          'text/csv',
        );
      } else if (tipo === 'mensalidades' || tipo === 'inadimplencia') {
        const lista = await listMensalidades({ competencia });
        const filtrada = tipo === 'inadimplencia' ? lista.filter((m) => m.situacao !== 'pago') : lista;
        baixarArquivo(
          `relatorio-${tipo}-${competencia}.csv`,
          paraCsv([
            ['Matrícula', 'Associado', 'Competência', 'Vencimento', 'Valor', 'Situação'],
            ...filtrada.map((m) => [m.associado?.matricula ?? '', m.associado?.nome ?? '', m.competencia, m.vencimento, m.valor, m.situacao]),
          ]),
          'text/csv',
        );
      } else {
        const lista = await listPagamentos({ forma: forma || undefined, competencia });
        baixarArquivo(
          `relatorio-pagamentos-${competencia}.csv`,
          paraCsv([
            ['Data', 'Associado', 'Matrícula', 'Referência', 'Valor', 'Forma', 'Transação'],
            ...lista.map((p) => [p.data_pagamento, p.associado?.nome ?? '', p.associado?.matricula ?? '', p.mensalidade?.competencia ?? '', p.valor, p.forma, p.txid ?? '']),
          ]),
          'text/csv',
        );
      }
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não foi possível exportar.');
    }
  }

  async function gerarPdf() {
    setErro('');
    try {
      const dados = await carregarDados();
      const subtitulo = `Competência: ${competenciaLabel(competencia)}${forma ? ` • Forma: ${forma}` : ''}`;
      const rodape = [`Total de registros: ${dados.linhas.length}`];
      if (dados.totalValor !== null) rodape.push(`Valor total: ${brl(dados.totalValor)}`);
      await gerarRelatorioPdf(
        `Relatório de ${ROTULOS_RELATORIO[tipo] ?? tipo}`,
        subtitulo,
        dados.colunas.map((rotulo, i) => ({ rotulo, peso: dados.pesos[i] ?? 10 })),
        dados.linhas,
        rodape,
        `relatorio-${tipo}-${competencia}.pdf`,
      );
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não foi possível gerar o PDF.');
    }
  }

  return (
    <>
      <Cartao titulo="Relatórios financeiros">
        {erro && <Aviso tipo="erro" texto={erro} />}
        <div className="form-linha">
          <SelectCampo rotulo="Relatório" value={tipo} onChange={(e) => setTipo(e.target.value)}>
            <option value="associados">Associados</option>
            <option value="mensalidades">Mensalidades</option>
            <option value="inadimplencia">Inadimplência</option>
            {completo && (
              <>
                <option value="pagamentos">Pagamentos</option>
                <option value="arrecadacao">Arrecadação mensal/anual</option>
                <option value="pix">Pagamentos por Pix</option>
                <option value="dinheiro">Pagamentos em dinheiro</option>
              </>
            )}
          </SelectCampo>
          <Campo type="month" rotulo="Competência" value={competencia} onChange={(e) => setCompetencia(e.target.value)} />
          {(tipo === 'pagamentos' || tipo === 'pix' || tipo === 'dinheiro') && (
            <SelectCampo rotulo="Forma de pagamento" value={forma} onChange={(e) => setForma(e.target.value)}>
              <option value="">Todas</option>
              <option value="pix">Pix</option>
              <option value="dinheiro">Dinheiro</option>
              <option value="transferencia">Transferência</option>
            </SelectCampo>
          )}
        </div>
        {carregando ? (
          <p>Carregando relatório…</p>
        ) : linhas.length === 0 ? (
          <p>Nenhum registro neste relatório para a competência selecionada.</p>
        ) : (
          <div className="tabela-wrap">
            <table className="tabela">
              <thead>
                <tr>{colunas.map((c) => <th key={c}>{c}</th>)}</tr>
              </thead>
              <tbody>
                {linhas.map((l, i) => (
                  <tr key={i}>{l.map((cel, j) => <td key={j}>{cel}</td>)}</tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {linhas.length > 0 && (
          <p>
            <b>Total de registros:</b> {linhas.length}
            {totalValor !== null && (<> • <b>Valor total:</b> {brl(totalValor)}</>)}
          </p>
        )}
        <p style={{ fontSize: '0.9rem', color: 'var(--muted)' }}>
          O histórico financeiro individual pode ser consultado na ficha de cada associado.
        </p>
        <div className="acoes">
          <Botao onClick={exportar}>Exportar CSV (Excel)</Botao>
          <Botao variante="secundario" onClick={gerarPdf}>Gerar PDF</Botao>
        </div>
      </Cartao>
    </>
  );
}

/* ----------------------- Declaração de adimplência ----------------------- */

function DeclaracaoAdimplencia() {
  const [associados, setAssociados] = useState<Associado[]>([]);
  const [config, setConfig] = useState<Record<string, string>>({});
  const [selecionado, setSelecionado] = useState('');
  // Regra de Alex (17/12/2026): basta não ter parcela mensal ANTERIOR
  // pendente. A declaração sai como adimplente até o mês da última
  // contribuição paga registrada; parcelas de meses posteriores (a
  // vencer, ex.: as 12 de 2027, ou ainda não pagas) não impedem.
  const [situacao, setSituacao] = useState<{
    ultimaPaga: string; // competência "AAAA-MM" da última paga registrada
    pendentesAnteriores: Mensalidade[];
  } | null>(null);
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState('');

  useEffect(() => {
    Promise.all([listAssociados(), getTodasConfigs()])
      .then(([a, c]) => { setAssociados(a); setConfig(c); })
      .catch((e) => setErro(e instanceof Error ? e.message : 'Erro ao carregar associados.'));
  }, []);

  async function verificar(id: string) {
    setSelecionado(id);
    setSituacao(null);
    if (!id) return;
    setCarregando(true);
    setErro('');
    try {
      const lista = await listMensalidades({ associadoId: id });
      // Só mensalidade normal conta (avulsa é doação extra, não barra).
      const mensais = lista.filter((m) => !ehCompetenciaAvulsa(m.competencia));
      const pagas = mensais
        .filter((m) => m.situacao === 'pago')
        .map((m) => m.competencia.slice(0, 7))
        .sort();
      const ultimaPaga = pagas[pagas.length - 1] ?? '';
      const pendentesAnteriores = ultimaPaga
        ? mensais
            .filter((m) => m.situacao !== 'pago' && m.competencia.slice(0, 7) <= ultimaPaga)
            .sort((a, b) => a.competencia.localeCompare(b.competencia))
        : [];
      setSituacao({ ultimaPaga, pendentesAnteriores });
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não foi possível verificar a situação.');
    } finally {
      setCarregando(false);
    }
  }

  const associado = associados.find((a) => a.id === selecionado);
  const emDia = situacao !== null && situacao.ultimaPaga !== '' && situacao.pendentesAnteriores.length === 0;

  async function gerar() {
    if (!associado || !situacao?.ultimaPaga) return;
    try {
      await gerarDeclaracaoAdimplenciaPdf(associado, {
        nome: config.nome_associacao || 'AMARBN — Associação dos Moradores e Agricultores Rurais do Bairro do Nordeste I',
        cnpj: config.cnpj || '08.582.678/0001-31',
        endereco: config.endereco || 'Rua Celina Pinto, 637 — Bairro Nordeste I, Guarabira/PB — CEP 58203-490',
        telefone: config.telefone || undefined,
        email: config.email || undefined,
        ateCompetencia: situacao.ultimaPaga,
      }, { pessoaId: associado.id, geradoPor: 'Diretoria da AMARBN' });
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não foi possível gerar a declaração.');
    }
  }

  return (
    <Cartao titulo="Declaração de adimplência">
      <p>
        Declara o associado adimplente até o mês da última contribuição paga
        registrada no sistema. Basta não haver parcela mensal anterior
        pendente até esse mês — parcelas de meses posteriores, a vencer ou
        ainda não pagas, não impedem a declaração.
      </p>
      {erro && <Aviso tipo="erro" texto={erro} />}
      <SelectCampo rotulo="Associado" value={selecionado} onChange={(e) => verificar(e.target.value)}>
        <option value="">Selecione…</option>
        {associados.map((a) => (
          <option key={a.id} value={a.id}>{a.nome} — matrícula {a.matricula} ({a.situacao})</option>
        ))}
      </SelectCampo>
      {carregando && <p>Verificando a situação…</p>}
      {associado && situacao !== null && (
        !situacao.ultimaPaga ? (
          <Aviso tipo="erro" texto={`${associado.nome} ainda não tem contribuição mensal paga registrada no sistema. A declaração só pode ser emitida depois da primeira baixa registrada.`} />
        ) : emDia ? (
          <Aviso tipo="sucesso" texto={`${associado.nome} está adimplente até ${competenciaLabel(situacao.ultimaPaga)}, mês da última contribuição paga registrada. Nenhuma parcela mensal anterior pendente até esse mês.`} />
        ) : (
          <Aviso tipo="erro" texto={`${associado.nome} possui ${situacao.pendentesAnteriores.length} parcela(s) mensal(is) anterior(es) pendente(s) até ${competenciaLabel(situacao.ultimaPaga)}: ${situacao.pendentesAnteriores.map((m) => competenciaLabel(m.competencia)).join(', ')}. A declaração só pode ser emitida quando não houver parcela anterior pendente.`} />
        )
      )}
      <div className="acoes" style={{ marginTop: 12 }}>
        <Botao disabled={!emDia} onClick={gerar}>Gerar declaração em PDF</Botao>
      </div>
    </Cartao>
  );
}

/* ------------- Lista adimplentes x inadimplentes (assembleia) ------------- */

/** Detecta aviso de assembleia/reunião no título/texto (sem acento/caixa). */
function mencionaAssembleiaOuReuniao(...textos: string[]): boolean {
  const t = textos.join(' ').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  return t.includes('assembleia') || t.includes('reuniao');
}

interface ItemListaAdimplencia {
  nome: string;
  matricula: string;
  vencidas: number;
  /** Parcelas em aberto no total (vencidas + a vencer) — Alex, 17/12/2026. */
  abertas: number;
  desdeCompetencia: string;
}

interface DadosListaAdimplencia {
  emitidoEm: string;
  adimplentes: ItemListaAdimplencia[];
  inadimplentes: ItemListaAdimplencia[];
  foraDaLista: number;
}

/** Monta a lista de associados adimplentes x inadimplentes (critério no
 * comentário de ListaAdimplencia). Usada no botão da assembleia/reunião
 * e junto da prestação de contas da AMARBN. */
async function montarListaAdimplenciaAssociados(): Promise<DadosListaAdimplencia> {
  const [associados, mensalidades] = await Promise.all([listAssociados(), listMensalidades({})]);
  const hoje = new Date().toISOString().slice(0, 10);
  const porAssociado = new Map<string, Mensalidade[]>();
  mensalidades.forEach((m) => {
    const lista = porAssociado.get(m.associado_id) ?? [];
    lista.push(m);
    porAssociado.set(m.associado_id, lista);
  });
  const adimplentes: ItemListaAdimplencia[] = [];
  const inadimplentes: ItemListaAdimplencia[] = [];
  let foraDaLista = 0;
  associados.forEach((a) => {
    if (a.situacao !== 'ativo') { foraDaLista += 1; return; }
    const suas = porAssociado.get(a.id) ?? [];
    const vencidas = contribuicoesVencidasEmAberto(suas);
    const maisAntiga = suas
      .filter((m) => m.situacao !== 'pago' && m.vencimento < hoje)
      .sort((x, y) => x.vencimento.localeCompare(y.vencimento))[0];
    const item: ItemListaAdimplencia = {
      nome: a.nome, matricula: a.matricula, vencidas,
      abertas: suas.filter((m) => m.situacao !== 'pago').length,
      desdeCompetencia: maisAntiga?.competencia ?? '',
    };
    (vencidas > 0 ? inadimplentes : adimplentes).push(item);
  });
  const porNome = (x: ItemListaAdimplencia, y: ItemListaAdimplencia) => x.nome.localeCompare(y.nome, 'pt-BR');
  adimplentes.sort(porNome);
  inadimplentes.sort(porNome);
  return {
    emitidoEm: formatarDataHora(new Date().toISOString()),
    adimplentes, inadimplentes, foraDaLista,
  };
}

/** As duas seções da lista (prévia na tela), lado a lado. */
function SecoesListaAdimplencia({ dados }: { dados: DadosListaAdimplencia }) {
  const secao = (titulo: string, itens: ItemListaAdimplencia[], inadimplente: boolean) => (
    <div style={{ flex: '1 1 220px', minWidth: 0 }}>
      <h4 style={{ margin: '8px 0 6px', color: inadimplente ? 'var(--erro)' : '#2e7d32' }}>
        {titulo} ({itens.length})
      </h4>
      {itens.length === 0 ? (
        <p style={{ fontSize: '0.88rem', color: 'var(--muted)' }}>Nenhum associado nesta situação.</p>
      ) : (
        <ol style={{ margin: 0, paddingLeft: 22, fontSize: '0.88rem', lineHeight: 1.5 }}>
          {itens.map((a) => (
            <li key={a.matricula}>
              {a.nome} <span style={{ color: 'var(--muted)' }}>({a.matricula})</span>
              {inadimplente ? (
                <> — {a.abertas} parcela{a.abertas > 1 ? 's' : ''} aberta{a.abertas > 1 ? 's' : ''},{' '}
                {a.vencidas} vencida{a.vencidas > 1 ? 's' : ''} desde {competenciaLabel(a.desdeCompetencia)}</>
              ) : a.abertas > 0 ? (
                <> — {a.abertas} parcela{a.abertas > 1 ? 's' : ''} aberta{a.abertas > 1 ? 's' : ''} a vencer</>
              ) : null}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
  return (
    <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
      {secao('✅ Adimplentes', dados.adimplentes, false)}
      {secao('⚠️ Inadimplentes', dados.inadimplentes, true)}
    </div>
  );
}

/** Botão + prévia da lista de associados separando ADIMPLENTES e
 * INADIMPLENTES, em PDF de uma folha A4 (pedido de Alex, 14/12/2026).
 * `abrirSinal` > 0 abre a prévia sozinho (após publicar aviso de
 * assembleia/reunião); falha aqui nunca trava a publicação.
 * Critério: cadastro ativo sem contribuição vencida em aberto =
 * adimplente; ativo com 1+ vencida = inadimplente. Cadastro
 * inativo/suspenso fica fora das duas listas, contado à parte. */
function ListaAdimplencia({ aoErro, abrirSinal = 0 }: { aoErro: (t: string) => void; abrirSinal?: number }) {
  const [aberto, setAberto] = useState(false);
  const [carregando, setCarregando] = useState(false);
  const [gerando, setGerando] = useState(false);
  const [erroLista, setErroLista] = useState('');
  const [dados, setDados] = useState<DadosListaAdimplencia | null>(null);

  async function abrir() {
    setAberto(true);
    setCarregando(true);
    setErroLista('');
    try {
      setDados(await montarListaAdimplenciaAssociados());
    } catch (e) {
      setErroLista(e instanceof Error ? e.message : 'Não foi possível montar a lista de associados.');
    } finally {
      setCarregando(false);
    }
  }

  useEffect(() => {
    if (abrirSinal > 0) { abrir().catch(() => undefined); }
    /* eslint-disable-next-line react-hooks/exhaustive-deps */
  }, [abrirSinal]);

  async function gerarPdf(): Promise<{ blob: Blob; nome: string }> {
    if (!dados) throw new Error('A lista ainda não foi carregada.');
    const blob = await gerarListaAdimplenciaAmarbnPdf(dados);
    return { blob, nome: `lista-adimplentes-inadimplentes-amarbn-${new Date().toISOString().slice(0, 10)}.pdf` };
  }

  async function baixar() {
    setGerando(true);
    try {
      const { blob, nome } = await gerarPdf();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = nome; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
    } catch (e) {
      aoErro(e instanceof Error ? e.message : 'Não foi possível gerar o PDF da lista.');
    } finally { setGerando(false); }
  }

  async function compartilharWhatsApp() {
    if (!dados) return;
    setGerando(true);
    try {
      const { blob, nome } = await gerarPdf();
      const arquivo = new File([blob], nome, { type: 'application/pdf' });
      const texto = `AMARBN — Lista de associados (emitida em ${dados.emitidoEm}): ${dados.adimplentes.length} adimplentes e ${dados.inadimplentes.length} inadimplentes. PDF em anexo.`;
      if (navigator.canShare?.({ files: [arquivo] })) {
        await navigator.share({ files: [arquivo], title: 'Lista de associados — AMARBN', text: texto });
      } else {
        window.open(`https://wa.me/?text=${encodeURIComponent(texto)}`, '_blank');
      }
    } catch (e) {
      if ((e as Error)?.name !== 'AbortError') aoErro('Não foi possível compartilhar. Baixe o PDF e envie pelo WhatsApp.');
    } finally { setGerando(false); }
  }

  const total = dados ? dados.adimplentes.length + dados.inadimplentes.length : 0;

  return (
    <>
      <div className="acoes">
        <Botao onClick={() => { abrir().catch(() => undefined); }} style={{ width: '100%' }}>
          📋 Lista de associados — adimplentes e inadimplentes (PDF A4)
        </Botao>
      </div>
      {aberto && (
        <Modal titulo="Lista de associados — adimplentes e inadimplentes" aoFechar={() => setAberto(false)}>
          {carregando ? <p>Montando a lista…</p> : erroLista ? (
            <Aviso tipo="erro" texto={erroLista} />
          ) : dados && (
            <>
              <div style={{ textAlign: 'center' }}>
                <img src="/logo-amarbn.jpg" alt="Logomarca da AMARBN" style={{ maxWidth: 200, width: '100%' }} />
                <p style={{ margin: '6px 0 0', fontSize: '0.88rem', color: 'var(--muted)' }}>
                  Emitida em {dados.emitidoEm} • {dados.adimplentes.length} adimplentes •{' '}
                  {dados.inadimplentes.length} inadimplentes • total {total}
                </p>
              </div>
              <p style={{ fontSize: '0.85rem', color: 'var(--muted)' }}>
                Critério: adimplente = sem contribuição vencida em aberto; inadimplente = com
                1 ou mais vencidas (ao lado do nome: parcelas abertas e vencidas). Associados
                com cadastro inativo/suspenso ficam fora das
                duas listas{dados.foraDaLista > 0 ? ` (${dados.foraDaLista} fora da lista)` : ''}.
                O PDF sai em uma folha A4, com as duas listas lado a lado.
              </p>
              {total > 120 && (
                <Aviso tipo="info" texto="Lista grande (mais de 120 nomes): no PDF a fonte fica no tamanho mínimo para caber em uma folha A4." />
              )}
              <SecoesListaAdimplencia dados={dados} />
              <div className="acoes" style={{ marginTop: 14 }}>
                <Botao disabled={gerando} onClick={baixar}>{gerando ? 'Gerando…' : 'Baixar PDF (1 folha A4)'}</Botao>
                <Botao variante="secundario" disabled={gerando} onClick={compartilharWhatsApp}>Compartilhar no WhatsApp</Botao>
                <Botao variante="secundario" onClick={() => setAberto(false)}>Fechar</Botao>
              </div>
            </>
          )}
        </Modal>
      )}
    </>
  );
}

/* ---------------------------- Comunicados ---------------------------- */

function ComunicadosAdmin({ aoAvisar, aoErro }: { aoAvisar: (t: string) => void; aoErro: (t: string) => void }) {
  const { sessao } = useAuth();
  const [lista, setLista] = useState<Comunicado[]>([]);
  const [editando, setEditando] = useState<Comunicado | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [excluindo, setExcluindo] = useState<Comunicado | null>(null);
  const [apagando, setApagando] = useState(false);
  const [abrirListaSinal, setAbrirListaSinal] = useState(0);
  async function carregar() {
    try { setLista(await listComunicados()); } catch (e) { aoErro(e instanceof Error ? e.message : 'Erro ao listar.'); }
  }
  useEffect(() => { carregar(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);
  return (
    <div className="grade">
      <Cartao titulo="Lista para assembleia ou reunião">
        <p style={{ marginTop: 0, fontSize: '0.9rem', color: 'var(--muted)' }}>
          Ao publicar um comunicado de assembleia ou reunião, a lista de associados
          adimplentes e inadimplentes é gerada automaticamente. Você também pode gerar
          agora, em PDF de uma folha A4:
        </p>
        <ListaAdimplencia aoErro={aoErro} abrirSinal={abrirListaSinal} />
      </Cartao>
      <Cartao titulo={editando ? 'Editar comunicado' : 'Publicar comunicado'}>
        <form
          key={editando ? `editar-${editando.id}` : 'novo'}
          onSubmit={async (e) => {
            e.preventDefault();
            setSalvando(true);
            try {
              const form = e.currentTarget as HTMLFormElement;
              const fd = new FormData(form);
              const titulo = String(fd.get('titulo'));
              const corpo = String(fd.get('corpo'));
              const tipo = String(fd.get('tipo'));
              const eraNovo = !editando;
              await saveComunicado({
                id: editando?.id,
                titulo,
                corpo,
                tipo,
                autor: sessao?.nome ?? 'Administração',
              });
              form.reset();
              setEditando(null);
              await carregar();
              aoAvisar(editando ? 'Comunicado atualizado.' : 'Comunicado publicado.');
              // Aviso de assembleia/reunião: já gera a lista de
              // adimplentes x inadimplentes (sem travar a publicação).
              if (eraNovo && (tipo === 'Assembleia' || tipo === 'Convocação para reunião' || mencionaAssembleiaOuReuniao(titulo, corpo))) {
                setAbrirListaSinal((v) => v + 1);
              }
            } catch (err) {
              aoErro(err instanceof Error ? err.message : 'Não foi possível publicar.');
            } finally {
              setSalvando(false);
            }
          }}
        >
          <div className="form-linha">
            <Campo name="titulo" required rotulo="Título" defaultValue={editando?.titulo ?? ''} />
            <SelectCampo name="tipo" rotulo="Tipo" defaultValue={editando?.tipo ?? 'Comunicado oficial'}>
              <option>Comunicado oficial</option>
              <option>Convocação para reunião</option>
              <option>Aviso de vencimento</option>
              <option>Assembleia</option>
              <option>Evento</option>
              <option>Campanha social</option>
              <option>Projeto para agricultores</option>
            </SelectCampo>
          </div>
          <label className="campo">
            <span>Texto</span>
            <textarea name="corpo" required defaultValue={editando?.corpo ?? ''} />
          </label>
          <div className="botoes">
            {editando && (
              <Botao type="button" variante="secundario" onClick={() => setEditando(null)}>Cancelar edição</Botao>
            )}
            <Botao disabled={salvando}>{salvando ? 'Publicando…' : (editando ? 'Salvar alterações' : 'Publicar')}</Botao>
          </div>
        </form>
      </Cartao>
      {lista.map((c) => (
        <Cartao key={c.id} titulo={c.titulo}>
          <p style={{ fontSize: '0.85rem', color: 'var(--muted)' }}>{c.tipo} • {formatarData(c.data_publicacao)}</p>
          <p style={{ whiteSpace: 'pre-wrap' }}>{c.corpo}</p>
          <div className="acoes">
            <a
              className="btn btn-secundario"
              href={`https://wa.me/?text=${encodeURIComponent(`AMARBN — ${c.titulo}\n\n${c.corpo}`)}`}
              target="_blank"
              rel="noreferrer"
            >
              Compartilhar no WhatsApp
            </a>
            <button className="btn btn-fantasma-escuro" onClick={() => setEditando(c)}>Editar</button>
            <button className="btn btn-perigo" onClick={() => setExcluindo(c)}>Excluir</button>
          </div>
        </Cartao>
      ))}
      {excluindo && (
        <Modal titulo="Excluir comunicado?" aoFechar={() => setExcluindo(null)}>
          <p>
            O comunicado <strong>{excluindo.titulo}</strong> será excluído. Não é possível desfazer.
          </p>
          <div className="botoes">
            <Botao variante="secundario" onClick={() => setExcluindo(null)}>Cancelar</Botao>
            <button
              className="btn btn-perigo"
              disabled={apagando}
              onClick={async () => {
                const alvo = excluindo;
                setApagando(true);
                try {
                  await deleteComunicado(alvo.id);
                  setExcluindo(null);
                  await carregar();
                  aoAvisar('Comunicado excluído com sucesso.');
                } catch (e) {
                  aoErro(e instanceof Error ? e.message : 'Erro ao excluir comunicado.');
                } finally {
                  setApagando(false);
                }
              }}
            >
              {apagando ? 'Excluindo…' : 'Excluir definitivamente'}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}

/* ----------------------------- Notícias ------------------------------ */

function NoticiasAdmin({ aoAvisar, aoErro }: { aoAvisar: (t: string) => void; aoErro: (t: string) => void }) {
  const [lista, setLista] = useState<Noticia[]>([]);
  const [editando, setEditando] = useState<Noticia | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [excluindo, setExcluindo] = useState<Noticia | null>(null);
  const [apagando, setApagando] = useState(false);
  const [abrirListaSinal, setAbrirListaSinal] = useState(0);
  async function carregar() {
    try { setLista(await listNoticias()); } catch (e) { aoErro(e instanceof Error ? e.message : 'Erro ao listar.'); }
  }
  useEffect(() => { carregar(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);
  const hoje = new Date().toISOString().slice(0, 10);
  return (
    <div className="grade">
      <Cartao titulo="Lista para assembleia ou reunião">
        <p style={{ marginTop: 0, fontSize: '0.9rem', color: 'var(--muted)' }}>
          Na publicação de comunicado sobre assembleia ou reunião de associados, a relação de adimplentes e inadimplentes é gerada pelo portal. A relação também pode ser emitida em PDF, em uma página A4:
        </p>
        <ListaAdimplencia aoErro={aoErro} abrirSinal={abrirListaSinal} />
      </Cartao>
      <Cartao titulo={editando ? 'Editar notícia' : 'Publicar notícia'}>
        <p style={{ fontSize: '0.9rem', color: 'var(--muted)' }}>
          As notícias publicadas são apresentadas no espaço de destaques da página inicial, que exibe as dez publicações mais recentes em alternância automática. Para suspender a exibição sem excluir o registro, desmarque a opção “Publicada”.
        </p>
        <form
          key={editando ? `editar-${editando.id}` : 'novo'}
          onSubmit={async (e) => {
            e.preventDefault();
            setSalvando(true);
            try {
              const form = e.currentTarget as HTMLFormElement;
              const fd = new FormData(form);
              const titulo = String(fd.get('titulo'));
              const texto = String(fd.get('texto'));
              const ativo = fd.get('ativo') === 'on';
              const eraNova = !editando;
              await saveNoticia({
                id: editando?.id,
                titulo,
                texto,
                link: String(fd.get('link') || '') || null,
                data_publicacao: String(fd.get('data_publicacao') || hoje),
                ativo,
                ...(editando ? {} : { autor: 'Diretoria', autor_ref: 'diretoria' }),
              });
              form.reset();
              setEditando(null);
              await carregar();
              aoAvisar(editando ? 'Notícia atualizada.' : 'Notícia publicada.');
              // Aviso de assembleia/reunião: já gera a lista de
              // adimplentes x inadimplentes (sem travar a publicação).
              if (eraNova && ativo && mencionaAssembleiaOuReuniao(titulo, texto)) {
                setAbrirListaSinal((v) => v + 1);
              }
            } catch (err) {
              aoErro(err instanceof Error ? err.message : 'Não foi possível publicar.');
            } finally {
              setSalvando(false);
            }
          }}
        >
          <div className="form-linha">
            <Campo name="titulo" required rotulo="Título" defaultValue={editando?.titulo ?? ''} />
            <Campo name="data_publicacao" type="date" rotulo="Data de publicação" defaultValue={editando?.data_publicacao ?? hoje} />
          </div>
          <div className="form-linha">
            <div className="campo">
              <label>Texto da notícia</label>
              <textarea name="texto" required defaultValue={editando?.texto ?? ''} />
            </div>
          </div>
          <div className="form-linha">
            <Campo name="link" rotulo="Link (opcional — abre em “Saiba mais”)" placeholder="https://…" defaultValue={editando?.link ?? ''} />
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.95rem' }}>
              <input type="checkbox" name="ativo" defaultChecked={editando?.ativo ?? true} /> Publicada
            </label>
          </div>
          <div className="botoes">
            {editando && (
              <Botao type="button" variante="secundario" onClick={() => setEditando(null)}>Cancelar edição</Botao>
            )}
            <Botao disabled={salvando}>{salvando ? 'Publicando…' : (editando ? 'Salvar alterações' : 'Publicar notícia')}</Botao>
          </div>
        </form>
      </Cartao>
      <Cartao titulo="Notícias publicadas">
        {lista.length === 0 ? (
          <p>Nenhuma notícia publicada ainda.</p>
        ) : (
          <div className="tabela-wrap">
            <table className="tabela">
              <thead>
                <tr><th>Data</th><th>Título</th><th>Situação</th><th></th></tr>
              </thead>
              <tbody>
                {lista.map((n) => (
                  <tr key={n.id}>
                    <td>{formatarData(n.data_publicacao)}</td>
                    <td>{n.titulo}</td>
                    <td>{n.autor || '—'}</td>
                    <td>{n.ativo ? 'publicada' : (n.autor_ref && n.autor_ref !== 'diretoria' ? 'aguardando aprovação' : 'oculta')}</td>
                    <td>
                      {!n.ativo && n.autor_ref && n.autor_ref !== 'diretoria' && (
                        <><button className="btn btn-primario" onClick={async () => { try { await saveNoticia({ id: n.id, ativo: true }); await carregar(); aoAvisar('Matéria aprovada e publicada no portal.'); } catch (err) { aoErro(err instanceof Error ? err.message : 'Não foi possível aprovar.'); } }}>Aprovar e publicar</button>{' '}</>
                      )}
                      <button className="btn btn-fantasma-escuro" onClick={() => setEditando(n)}>Editar</button>{' '}
                      <button className="btn btn-perigo" onClick={() => setExcluindo(n)}>Excluir</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Cartao>
      {excluindo && (
        <Modal titulo="Excluir notícia?" aoFechar={() => setExcluindo(null)}>
          <p>
            A notícia <strong>{excluindo.titulo}</strong> será excluída do carrossel da
            página inicial. Não é possível desfazer.
          </p>
          <div className="botoes">
            <Botao variante="secundario" onClick={() => setExcluindo(null)}>Cancelar</Botao>
            <button
              className="btn btn-perigo"
              disabled={apagando}
              onClick={async () => {
                const alvo = excluindo;
                setApagando(true);
                try {
                  await deleteNoticia(alvo.id);
                  setExcluindo(null);
                  await carregar();
                  aoAvisar('Notícia excluída com sucesso.');
                } catch (e) {
                  aoErro(e instanceof Error ? e.message : 'Erro ao excluir notícia.');
                } finally {
                  setApagando(false);
                }
              }}
            >
              {apagando ? 'Excluindo…' : 'Excluir definitivamente'}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}

/* ---------------------------- Documentos ----------------------------- */

function DocumentosAdmin({ aoAvisar, aoErro }: { aoAvisar: (t: string) => void; aoErro: (t: string) => void }) {
  const [lista, setLista] = useState<Documento[]>([]);
  const [editando, setEditando] = useState<Documento | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [excluindo, setExcluindo] = useState<Documento | null>(null);
  const [apagando, setApagando] = useState(false);
  async function carregar() {
    try { setLista(await listDocumentos()); } catch (e) { aoErro(e instanceof Error ? e.message : 'Erro ao listar.'); }
  }
  useEffect(() => { carregar(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);
  return (
    <div className="grade">
      <Cartao titulo={editando ? 'Editar documento institucional' : 'Publicar documento institucional'}>
        <form
          key={editando ? `editar-${editando.id}` : 'novo'}
          onSubmit={async (e) => {
            e.preventDefault();
            setSalvando(true);
            try {
              const form = e.currentTarget as HTMLFormElement;
              const fd = new FormData(form);
              await saveDocumento({
                id: editando?.id,
                titulo: String(fd.get('titulo')),
                tipo: String(fd.get('tipo')),
                url: String(fd.get('url')),
                descricao: String(fd.get('descricao') || ''),
              });
              form.reset();
              setEditando(null);
              await carregar();
              aoAvisar(editando ? 'Documento atualizado.' : 'Documento publicado.');
            } catch (err) {
              aoErro(err instanceof Error ? err.message : 'Não foi possível publicar.');
            } finally {
              setSalvando(false);
            }
          }}
        >
          <div className="form-linha">
            <Campo name="titulo" required rotulo="Título" placeholder="Estatuto Social" defaultValue={editando?.titulo ?? ''} />
            <SelectCampo name="tipo" rotulo="Tipo" defaultValue={editando?.tipo ?? 'Estatuto social'}>
              <option>Estatuto social</option>
              <option>Ata de reunião</option>
              <option>Ata de assembleia</option>
              <option>Declaração</option>
              <option>Comunicado oficial</option>
              <option>Regulamento</option>
            </SelectCampo>
            <Campo name="url" required rotulo="Link do documento (URL)" placeholder="https://…" defaultValue={editando?.url ?? ''} />
            <Campo name="descricao" rotulo="Descrição" defaultValue={editando?.descricao ?? ''} />
          </div>
          <div className="botoes">
            {editando && (
              <Botao type="button" variante="secundario" onClick={() => setEditando(null)}>Cancelar edição</Botao>
            )}
            <Botao disabled={salvando}>{salvando ? 'Publicando…' : (editando ? 'Salvar alterações' : 'Publicar documento')}</Botao>
          </div>
        </form>
      </Cartao>
      <Cartao titulo="Documentos publicados">
        {lista.length === 0 ? (
          <p>Nenhum documento publicado ainda.</p>
        ) : (
          <ul>
            {lista.map((d) => (
              <li key={d.id}>
                <a href={d.url} target="_blank" rel="noreferrer">{d.titulo}</a> ({d.tipo}){' '}
                <button className="btn btn-fantasma-escuro" onClick={() => setEditando(d)}>Editar</button>{' '}
                <button className="btn btn-perigo" onClick={() => setExcluindo(d)}>
                  Excluir
                </button>
              </li>
            ))}
          </ul>
        )}
      </Cartao>
      {excluindo && (
        <Modal titulo="Excluir documento?" aoFechar={() => setExcluindo(null)}>
          <p>
            O documento <strong>{excluindo.titulo}</strong> será excluído. Não é possível desfazer.
          </p>
          <div className="botoes">
            <Botao variante="secundario" onClick={() => setExcluindo(null)}>Cancelar</Botao>
            <button
              className="btn btn-perigo"
              disabled={apagando}
              onClick={async () => {
                const alvo = excluindo;
                setApagando(true);
                try {
                  await deleteDocumento(alvo.id);
                  setExcluindo(null);
                  await carregar();
                  aoAvisar('Documento excluído com sucesso.');
                } catch (e) {
                  aoErro(e instanceof Error ? e.message : 'Erro ao excluir documento.');
                } finally {
                  setApagando(false);
                }
              }}
            >
              {apagando ? 'Excluindo…' : 'Excluir definitivamente'}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}

/* -------------------------- Configurações ---------------------------- */

function Configuracoes({ aoAvisar, aoErro }: { aoAvisar: (t: string) => void; aoErro: (t: string) => void }) {
  const { sessao } = useAuth();
  const [config, setConfig] = useState<Record<string, string>>({});
  const [admins, setAdmins] = useState<AdminRow[]>([]);
  const [salvandoConfig, setSalvandoConfig] = useState(false);
  const [salvandoAdmin, setSalvandoAdmin] = useState(false);
  const [excluindoAdmin, setExcluindoAdmin] = useState<AdminRow | null>(null);
  const [apagandoAdmin, setApagandoAdmin] = useState(false);
  const [totalAcessos, setTotalAcessos] = useState<number | null>(null);
  useEffect(() => {
    getTodasConfigs().then(setConfig).catch(() => {});
    listAdmins().then(setAdmins).catch(() => {});
    listRegistroAcessos().then((l) => setTotalAcessos(l.length)).catch(() => setTotalAcessos(null));
  }, []);

  async function salvar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSalvandoConfig(true);
    try {
      const fd = new FormData(e.currentTarget);
      const chaves = [
        'nome_associacao', 'cnpj', 'endereco', 'telefone', 'email', 'pix_chave',
        'pix_banco', 'pix_beneficiario', 'pix_cidade', 'whatsapp_financeiro', 'whatsapp_grupo_associacao',
        'radio_pix_chave', 'radio_pix_banco', 'radio_pix_beneficiario', 'radio_pix_cidade',
        'radio_razao_social', 'radio_cnpj', 'radio_endereco',
        'valor_mensalidade', 'dia_vencimento', 'responsavel',
      ];
      for (const chave of chaves) {
        const valor = fd.get(chave);
        if (valor !== null) await saveConfig(chave, String(valor));
      }
      aoAvisar('Configurações salvas.');
    } catch (err) {
      aoErro(err instanceof Error ? err.message : 'Não foi possível salvar.');
    } finally {
      setSalvandoConfig(false);
    }
  }

  const mastersAtivos = admins.filter((a) => a.nivel === 'master' && a.ativo).length;

  return (
    <div className="grade">
      <Cartao titulo="Dados da associação e cobrança">
        <form onSubmit={salvar}>
          <div className="form-linha">
            <Campo name="nome_associacao" rotulo="Nome da associação" defaultValue={config.nome_associacao} />
            <Campo name="cnpj" rotulo="CNPJ" defaultValue={config.cnpj} />
            <Campo name="endereco" rotulo="Endereço" defaultValue={config.endereco} />
            <Campo name="telefone" rotulo="Telefone" defaultValue={config.telefone} />
            <Campo name="email" type="email" rotulo="E-mail" defaultValue={config.email} />
            <Campo name="responsavel" rotulo="Responsável pela administração" defaultValue={config.responsavel} />
          </div>
          <h4 style={{ color: 'var(--azul)' }}>Pix — cobrança</h4>
          <p style={{ fontSize: '0.88rem', color: 'var(--muted)' }}>
            A chave Pix é configurada aqui pela diretoria. O CNPJ da associação nunca é usado
            como chave automaticamente.
          </p>
          <div className="form-linha">
            <Campo name="pix_chave" rotulo="Chave Pix" defaultValue={config.pix_chave} placeholder="CPF, CNPJ, e-mail, telefone ou aleatória" />
            <Campo name="pix_banco" rotulo="Banco responsável" defaultValue={config.pix_banco} />
            <Campo name="pix_beneficiario" rotulo="Beneficiário do Pix" defaultValue={config.pix_beneficiario} />
            <Campo name="pix_cidade" rotulo="Cidade do beneficiário" defaultValue={config.pix_cidade} />
            <Campo name="whatsapp_financeiro" rotulo="WhatsApp do financeiro" defaultValue={config.whatsapp_financeiro} placeholder="número com DDD, só dígitos, ex.: 83999999999" />
            <Campo name="whatsapp_grupo_associacao" rotulo="Grupo de WhatsApp da associação" defaultValue={config.whatsapp_grupo_associacao} placeholder="link do convite do grupo, ex.: https://chat.whatsapp.com/..." />
          </div>
          <h4 style={{ color: 'var(--azul)' }}>Dados da Rádio Nordeste FM</h4>
          <p style={{ fontSize: '0.88rem', color: 'var(--muted)' }}>
            Usados na declaração de trabalho voluntário dos colaboradores. Se o CNPJ e o
            endereço não forem preenchidos, a declaração identifica a rádio apenas pelo
            nome e pela cidade.
          </p>
          <div className="form-linha">
            <Campo name="radio_razao_social" rotulo="Razão social / nome da emissora" defaultValue={config.radio_razao_social} />
            <Campo name="radio_cnpj" rotulo="CNPJ da rádio" defaultValue={config.radio_cnpj} />
            <Campo name="radio_endereco" rotulo="Endereço da rádio" defaultValue={config.radio_endereco} />
          </div>
          <h4 style={{ color: 'var(--azul)' }}>Pix da Rádio Nordeste FM</h4>
          <p style={{ fontSize: '0.88rem', color: 'var(--muted)' }}>
            Chave Pix da conta da rádio, separada da conta da AMARBN. É usada no pagamento via Pix
            da área do colaborador.
          </p>
          <div className="form-linha">
            <Campo name="radio_pix_chave" rotulo="Chave Pix da rádio" defaultValue={config.radio_pix_chave} placeholder="CPF, CNPJ, e-mail, telefone ou aleatória" />
            <Campo name="radio_pix_banco" rotulo="Banco responsável" defaultValue={config.radio_pix_banco} />
            <Campo name="radio_pix_beneficiario" rotulo="Beneficiário do Pix" defaultValue={config.radio_pix_beneficiario} />
            <Campo name="radio_pix_cidade" rotulo="Cidade do beneficiário" defaultValue={config.radio_pix_cidade} />
          </div>
          <h4 style={{ color: 'var(--azul)' }}>Mensalidade padrão</h4>
          <div className="form-linha">
            <Campo name="valor_mensalidade" type="number" step="0.01" min="0" rotulo="Valor da mensalidade (R$)" defaultValue={config.valor_mensalidade} />
            <Campo name="dia_vencimento" type="number" min="1" max="28" rotulo="Dia de vencimento" defaultValue={config.dia_vencimento} />
          </div>
          <Botao disabled={salvandoConfig}>{salvandoConfig ? 'Salvando…' : 'Salvar configurações'}</Botao>
        </form>
      </Cartao>

      <Cartao titulo="Diretoria">
        {admins.length === 0 ? (
          <p>Nenhum acesso da diretoria cadastrado.</p>
        ) : (
          <div className="tabela-wrap">
            <table className="tabela">
              <thead>
                <tr><th>Nome</th><th>E-mail</th><th>Nível</th><th></th></tr>
              </thead>
              <tbody>
                {admins.map((a) => {
                  const ehEu = a.usuario_id === sessao?.usuarioId;
                  const ultimoMaster = a.nivel === 'master' && mastersAtivos <= 1;
                  return (
                    <tr key={a.id}>
                      <td>{a.nome}</td>
                      <td>{a.email}</td>
                      <td>
                        {a.nivel === 'master' || ehEu ? (
                          rotuloNivel(a.nivel)
                        ) : (
                          <SelectCampo
                            rotulo="Nível de acesso"
                            value={a.nivel}
                            onChange={async (e) => {
                              try {
                                await updateAdminNivel(a.id, e.target.value);
                                setAdmins(await listAdmins());
                                aoAvisar(`Nível de ${a.nome} alterado. Vale no próximo login dele.`);
                              } catch (err) {
                                aoErro(err instanceof Error ? err.message : 'Não foi possível alterar o nível.');
                              }
                            }}
                          >
                            {NIVEIS_ACESSO.map((n) => (
                              <option key={n.valor} value={n.valor}>{n.rotulo}</option>
                            ))}
                          </SelectCampo>
                        )}
                      </td>
                      <td>
                        {sessao?.nivel === 'master' && (
                          <><BotaoAlterarSenha alvo={{ nome: a.nome, login: a.email, papel: 'admin', usuarioId: a.usuario_id, nivel: a.nivel }} aoAvisar={aoAvisar} aoErro={aoErro} />{' '}</>
                        )}
                        {ehEu ? (
                          <span style={{ color: 'var(--muted)', fontSize: '0.85rem' }}>você</span>
                        ) : (
                          <button
                            className="btn btn-perigo"
                            disabled={ultimoMaster}
                            title={ultimoMaster ? 'Não é possível excluir o último diretor master.' : undefined}
                            onClick={() => setExcluindoAdmin(a)}
                          >
                            Excluir
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setSalvandoAdmin(true);
            try {
              const form = e.currentTarget as HTMLFormElement;
              const fd = new FormData(form);
              await criarAdmin(
                String(fd.get('nome')),
                String(fd.get('email')),
                await hashSenha(String(fd.get('senha'))),
                String(fd.get('nivel')),
              );
              form.reset();
              setAdmins(await listAdmins());
              aoAvisar('Acesso da diretoria criado.');
            } catch (err) {
              aoErro(err instanceof Error ? err.message : 'Não foi possível criar.');
            } finally {
              setSalvandoAdmin(false);
            }
          }}
        >
          <div className="form-linha">
            <Campo name="nome" required rotulo="Nome" />
            <Campo name="email" type="email" required rotulo="E-mail" />
            <Campo name="senha" type="password" required minLength={6} rotulo="Senha" />
            <SelectCampo name="nivel" rotulo="Nível de acesso (financeiro e relatórios só se você liberar aqui)" defaultValue="leitura">
              {NIVEIS_ACESSO.map((n) => (
                <option key={n.valor} value={n.valor}>{n.rotulo}</option>
              ))}
            </SelectCampo>
          </div>
          <p style={{ fontSize: '0.85rem', color: 'var(--muted)' }}>
            O nível define o que o diretor vê na Diretoria e se pode editar dados:
            só financeiro, só cadastro, só relatório simples, relatório completo ou
            somente leitura. O acesso total (Diretoria) vê tudo e edita tudo.
          </p>
          <Botao disabled={salvandoAdmin}>{salvandoAdmin ? 'Criando…' : 'Criar acesso da diretoria'}</Botao>
        </form>
        {excluindoAdmin && (
          <Modal titulo={`Excluir ${excluindoAdmin.nome}?`} aoFechar={() => setExcluindoAdmin(null)}>
            <p>
              O acesso da diretoria de <strong>{excluindoAdmin.nome}</strong> ({excluindoAdmin.email})
              será excluído e perderá o acesso ao portal. Não é possível desfazer.
            </p>
            <div className="botoes">
              <Botao variante="secundario" onClick={() => setExcluindoAdmin(null)}>Cancelar</Botao>
              <button
                className="btn btn-perigo"
                disabled={apagandoAdmin}
                onClick={async () => {
                  const alvo = excluindoAdmin;
                  setApagandoAdmin(true);
                  try {
                    await deleteAdmin(alvo.id, sessao?.usuarioId ?? null);
                    setExcluindoAdmin(null);
                    setAdmins(await listAdmins());
                    aoAvisar('Acesso da diretoria excluído com sucesso.');
                  } catch (err) {
                    aoErro(err instanceof Error ? err.message : 'Erro ao excluir acesso da diretoria.');
                  } finally {
                    setApagandoAdmin(false);
                  }
                }}
              >
                {apagandoAdmin ? 'Excluindo…' : 'Excluir definitivamente'}
              </button>
            </div>
          </Modal>
        )}
      </Cartao>

      <Cartao titulo="Cópia de segurança dos dados">
        <p style={{ fontSize: '0.9rem' }}>
          Exporte os dados do portal em arquivo JSON para fins de cópia de segurança e conferência administrativa.
        </p>
        <Botao
          onClick={async () => {
            try {
              const dados = await exportarBackup();
              baixarArquivo(
                `backup-amarbn-${new Date().toISOString().slice(0, 10)}.json`,
                JSON.stringify(dados, null, 2),
                'application/json',
              );
              aoAvisar('Cópia de segurança exportada.');
            } catch (e) {
              aoErro(e instanceof Error ? e.message : 'Não foi possível exportar.');
            }
          }}
        >
          Exportar cópia de segurança (JSON)
        </Botao>
      </Cartao>

      <Cartao titulo="Registro de acessos">
        <p style={{ fontSize: '0.9rem' }}>
          Cada entrada no portal — com senha ou com digital/Face ID — fica registrada
          com data/hora, usuário, sistema AMARBN/Rádio, método e aparelho/navegador,
          sem senha e sem dado biométrico. São guardados os últimos 500 acessos
          {totalAcessos !== null ? ` (${totalAcessos} registrado${totalAcessos === 1 ? '' : 's'} no momento)` : ''}.
        </p>
        <Botao
          onClick={async () => {
            try {
              const acessos = await listRegistroAcessos();
              setTotalAcessos(acessos.length);
              baixarArquivo(
                `backup-acessos-amarbn-radio-${new Date().toISOString().slice(0, 10)}.csv`,
                gerarCsvRegistroAcessos(acessos),
                'text/csv;charset=utf-8',
              );
              aoAvisar('Backup de acessos (CSV) baixado.');
            } catch (e) {
              aoErro(e instanceof Error ? e.message : 'Não foi possível baixar o backup de acessos.');
            }
          }}
        >
          Baixar backup de acessos (CSV)
        </Botao>
      </Cartao>
    </div>
  );
}

/* ------------------------------ Auditoria ---------------------------- */

function LogsAdmin() {
  const [logs, setLogs] = useState<LogAdmin[]>([]);
  useEffect(() => { listLogs().then(setLogs).catch(() => {}); }, []);
  return (
    <Cartao titulo="Registro de operações administrativas">
      {logs.length === 0 ? (
        <p>Nenhuma operação registrada ainda.</p>
      ) : (
        <div className="tabela-wrap">
          <table className="tabela">
            <thead>
              <tr><th>Data/hora</th><th>Ação</th><th>Detalhes</th></tr>
            </thead>
            <tbody>
              {logs.map((l) => (
                <tr key={l.id}>
                  <td>{formatarDataHora(l.created_at)}</td>
                  <td>{l.acao}</td>
                  <td>{l.detalhes ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Cartao>
  );
}


/** Minha área do diretor (Alex, 16/12/2026): quem é da diretoria da
 * associação entra na própria área de associado sem novo login —
 * contribuições, contribuição via Pix, notificações e situação
 * (situação cadastral e financeira), sempre com o termo "contribuição".
 * O cadastro é localizado pelo associadoId da sessão (ligado no
 * login pelo e-mail) ou, nas sessões antigas, pelo e-mail/nome. */
function MinhaAreaDiretor({ sessao }: { sessao: ReturnType<typeof useAuth>['sessao'] }) {
  const [associadoId, setAssociadoId] = useState<string | null>(sessao?.associadoId ?? null);
  const [candidatos, setCandidatos] = useState<Associado[]>([]);
  const [carregando, setCarregando] = useState(!sessao?.associadoId);
  const [erro, setErro] = useState('');

  useEffect(() => {
    if (sessao?.associadoId) { setAssociadoId(sessao.associadoId); setCarregando(false); return; }
    listAssociados()
      .then((lista) => {
        const email = (sessao?.login ?? '').trim().toLowerCase();
        const porEmail = lista.filter((a) => (a.email ?? '').trim().toLowerCase() === email && email);
        if (porEmail.length === 1) { setAssociadoId(porEmail[0].id); return; }
        const nome = normalizarTexto(sessao?.nome ?? '');
        const porNome = lista.filter((a) => normalizarTexto(a.nome) === nome && nome);
        if (porNome.length === 1) { setAssociadoId(porNome[0].id); return; }
        setCandidatos(porEmail.length > 1 ? porEmail : porNome);
      })
      .catch((e) => setErro(e instanceof Error ? e.message : 'Não foi possível localizar seu cadastro de associado.'))
      .finally(() => setCarregando(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (carregando) return <p>Carregando sua área de associado…</p>;
  if (erro) return <Aviso tipo="erro" texto={erro} />;
  if (!associadoId) {
    return (
      <Cartao titulo="💚 Área pessoal de associado">
        {candidatos.length > 1 ? (
          <>
            <p style={{ marginTop: 0 }}>
              Foram localizados mais de um cadastro com o nome ou e-mail informado. Selecione o registro correspondente para acessar contribuições, notificações e situação cadastral, sem nova autenticação:
            </p>
            <div className="acoes">
              {candidatos.map((a) => (
                <Botao key={a.id} variante="secundario" onClick={() => setAssociadoId(a.id)}>
                  {a.nome} — matrícula {a.matricula}
                </Botao>
              ))}
            </div>
          </>
        ) : (
          <p style={{ marginTop: 0 }}>
            Seu cadastro de associado não foi localizado pelo e-mail/nome do acesso da diretoria.
            Verifique, na área de <b>Associados</b>, se o cadastro possui o mesmo e-mail utilizado no acesso. Após a correspondência, a área do associado ficará disponível sem nova autenticação, incluindo contribuições, pagamento via Pix, notificações e situação cadastral.
          </p>
        )}
      </Cartao>
    );
  }
  return (
    <>
      <Aviso tipo="info" texto="Área pessoal de associado: contribuições, pagamento via Pix, notificações e situação cadastral." />
      <MemberArea associadoIdDireto={associadoId} embutido />
    </>
  );
}
