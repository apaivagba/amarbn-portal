import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useAuth, hashSenha } from '../lib/auth';
import {
  competenciaAtual, criarAdmin, deleteAdmin, deleteAssociado, deleteComunicado,
  deleteDocumento, deleteMensalidade, deleteNoticia, deletePagamento, deleteRecibo, exportarBackup,
  gerarMensalidadesPeriodo, getTodasConfigs, listAdmins, listAssociados, listComunicados,
  listDocumentos, listLogs, listMensalidades, listNoticias, listPagamentos, listRecibos, registrarLog,
  registrarPagamento, saveAssociado, saveComunicado, saveConfig, saveDocumento, saveNoticia, uploadFoto,
  listConfirmacoesPagamento, type ConfirmacaoPagamento, contribuicoesVencidasEmAberto, normalizarTexto,
  baixarContribuicaoManual, listNotificacoes,
  listLancamentosAmarbn, saveLancamentoAmarbn, deleteLancamentoAmarbn, type LancamentoAmarbn,
  listComprovantes, type ComprovanteFinanceiro,
  listEnquetes, statusEfetivoEnquete,
  updateAdminNivel, updateMensalidade,
  type AdminRow, type Associado, type Comunicado, type Documento, type LogAdmin,
  type Mensalidade, type Noticia, type Pagamento, type Recibo,
} from '../lib/db';
import { brl, competenciaLabel, formatarData, formatarDataHora } from '../lib/format';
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
import { BotaoAlterarSenha } from '../components/alterar-senha';

type AbaAdmin =
  | 'painel' | 'minha-area' | 'notificacoes' | 'associados' | 'mensalidades' | 'pagamentos' | 'recibos' | 'prestacao'
  | 'relatorios' | 'comunicados' | 'noticias' | 'enquetes' | 'arquivo' | 'documentos' | 'configuracoes' | 'logs' | 'radio';

const ABAS: { id: AbaAdmin; rotulo: string }[] = [
  { id: 'painel', rotulo: 'Painel' },
  { id: 'minha-area', rotulo: '💚 Minha área' },
  { id: 'notificacoes', rotulo: '🔔 Notificações' },
  { id: 'associados', rotulo: 'Associados' },
  { id: 'mensalidades', rotulo: 'Mensalidades' },
  { id: 'pagamentos', rotulo: '⬇️ Baixa manual / Pagamentos' },
  { id: 'recibos', rotulo: 'Recibos' },
  { id: 'prestacao', rotulo: 'Prestação de contas' },
  { id: 'relatorios', rotulo: 'Relatórios' },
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
      <div className="menu-lateral">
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
          Na Prestação de contas ela não duplica — lá dentro já tem a
          mesma barra compacta, com recarga da lista ao lançar. */}
      {aba !== 'prestacao' && (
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
            ⬇️ Baixa manual do associado
          </button>
          <span style={{ fontSize: '0.88rem', color: 'var(--muted)' }}>
            Pagou fora do app ou não soube informar? Dê a baixa e libere o recibo.
          </span>
        </div>
      )}
      {!abaPermitida ? (
        <Aviso tipo="erro" texto="Você não tem acesso a esta área. Fale com a administração para liberar o acesso." />
      ) : (
        <>
          {aba === 'painel' && <Painel irPara={irParaSeguro} nivel={nivel} />}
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
          {aba === 'recibos' && <RecibosAdmin somenteLeitura={somenteLeitura} aoAvisar={(t) => setOk(t)} aoErro={(t) => setErro(t)} />}
          {aba === 'prestacao' && <PrestacaoSemestralAmarbn somenteLeitura={somenteLeitura} podeFinanceiro={podeVerFinanceiro(nivel)} aoAvisar={(t) => setOk(t)} aoErro={(t) => setErro(t)} />}
          {aba === 'relatorios' && <Relatorios completo={relatoriosCompletos(nivel)} />}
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

function Painel({ irPara, nivel }: { irPara: (aba: AbaAdmin) => void; nivel: string | null }) {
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
      <div className="grade grade-4">
        <div className="cartao indicador"><div className="valor">{ind.total}</div><div className="rotulo">Associados</div></div>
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
          <Botao onClick={() => irPara('associados')}>Cadastrar associado</Botao>
          {veFinanceiro && (<Botao onClick={() => irPara('pagamentos')}>⬇️ Baixa manual do associado</Botao>)}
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

  async function carregar() {
    try {
      setLista(await listAssociados(busca));
    } catch (e) {
      aoErro(e instanceof Error ? e.message : 'Erro ao listar associados.');
    }
  }
  useEffect(() => { carregar(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [busca]);

  return (
    <div className="grade">
      <Cartao titulo="Associados" acao={somenteLeitura ? undefined : <Botao onClick={() => { setEditando(null); setNovo(true); }}>+ Cadastrar associado</Botao>}>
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
                  <td>{a.nome}</td>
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
                        <button className="btn btn-perigo" onClick={() => setExcluindo(a)}>Excluir</button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {lista.length === 0 && <p>Nenhum associado encontrado.</p>}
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
        <Modal titulo={`Excluir ${excluindo.nome}?`} aoFechar={() => setExcluindo(null)}>
          <p>
            Esta ação apaga o associado <strong>{excluindo.nome}</strong> (matrícula{' '}
            {excluindo.matricula}) e todo o seu histórico: mensalidades, pagamentos, recibos e
            carteirinha. Não é possível desfazer.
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
                  await deleteAssociado(alvo.id);
                  setExcluindo(null);
                  await carregar();
                  aoAvisar('Associado excluído com sucesso.');
                  await registrarLog(sessao?.usuarioId ?? null, 'exclusao_associado', `Exclusão de ${alvo.nome} (matrícula ${alvo.matricula})`);
                } catch (e) {
                  aoErro(e instanceof Error ? e.message : 'Erro ao excluir associado.');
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
          </>
        )}
      </Cartao>
      <Cartao titulo="Mensalidades">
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

  const associado = associados.find((a) => a.id === associadoId) ?? null;
  const doMes = mensalidades.find((m) => m.competencia === competencia) ?? null;
  const pendentes = mensalidades.filter((m) => m.situacao !== 'pago');
  const filtrados = associados.filter((a) =>
    !busca.trim() || `${a.nome} ${a.matricula}`.toLowerCase().includes(busca.trim().toLowerCase()));

  async function carregarMensalidades(id: string) {
    try { setMensalidades(await listMensalidades({ associadoId: id })); }
    catch { /* mantém a lista atual */ }
  }
  async function carregarUltimos() {
    setUltimos(await listPagamentos({}).then((p) => p.slice(0, 15)).catch(() => [] as Pagamento[]));
  }

  useEffect(() => { listAssociados().then(setAssociados).catch(() => {}); }, []);
  useEffect(() => {
    if (!associadoId) { setMensalidades([]); return; }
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
      <Cartao titulo="⬇️ Baixa manual de contribuição (pagou fora do app)">
        <p style={{ marginTop: 0, color: 'var(--muted)', fontSize: '0.9rem' }}>
          Para qualquer associado que pagou e não informou no app: escolha o associado,
          o mês, o valor, a data e a forma. A baixa gera o recibo, que aparece na área
          do associado em “Meus recibos”. Se o mês ainda não tiver mensalidade lançada,
          ela é criada na hora.
        </p>
        <div className="form-linha">
          <Campo rotulo="Buscar associado" placeholder="Nome ou matrícula…" value={busca} onChange={(e) => setBusca(e.target.value)} />
          <SelectCampo rotulo="Associado" value={associadoId} onChange={(e) => setAssociadoId(e.target.value)}>
            <option value="">Selecione…</option>
            {filtrados.map((a) => (
              <option key={a.id} value={a.id}>{a.matricula} — {a.nome}</option>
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
        </div>
        {associado && (
          <Aviso
            tipo={doMes?.situacao === 'pago' ? 'erro' : 'info'}
            texto={doMes?.situacao === 'pago'
              ? `⚠️ ${competenciaLabel(competencia)} já está PAGO para ${associado.nome}. Para corrigir, exclua o pagamento anterior na lista abaixo.`
              : doMes
                ? `${competenciaLabel(competencia)} está ${doMes.situacao} (${brl(doMes.valor)}, vence ${formatarData(doMes.vencimento)}). A baixa manual quita este mês e libera o recibo.`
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
                onClick={() => { setCompetencia(m.competencia); setValor(Number(m.valor).toFixed(2)); }}
              >
                {competenciaLabel(m.competencia)} — {brl(m.valor)}
              </button>
            ))}
          </p>
        )}
        <Botao
          disabled={!associado || !competencia || !(Number(valor) > 0) || !dataPagamento || doMes?.situacao === 'pago' || registrando}
          onClick={async () => {
            if (!associado) return;
            setRegistrando(true);
            try {
              const config = await getTodasConfigs();
              const { recibo } = await baixarContribuicaoManual({
                associado, competencia, valor: Number(valor), dataPagamento, forma,
                txid: txid || null, observacao: observacao.trim() || undefined,
                registradoPor: usuarioId ?? 'admin',
                responsavel: config.responsavel || 'Administração AMARBN',
              });
              aoAvisar(`Baixa manual registrada para ${associado.nome} (${competenciaLabel(competencia)}). Recibo nº ${String(recibo.numero).padStart(4, '0')} já aparece para o associado.`);
              await registrarLog(usuarioId, 'baixa_manual', `Baixa manual de ${associado.nome} (${associado.matricula}) — ${competenciaLabel(competencia)}, ${brl(Number(valor))} (${forma}), pago em ${formatarData(dataPagamento)}; recibo nº ${String(recibo.numero).padStart(4, '0')}`);
              await carregarUltimos();
              await carregarMensalidades(associado.id);
              setTxid(''); setObservacao('');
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
          Editar um pagamento: exclua a baixa (a mensalidade volta para pendente e o recibo
          é apagado) e faça a baixa manual de novo com os dados certos.
        </p>
      </Cartao>

      {editando && (
        <Modal titulo="Editar pagamento" aoFechar={() => setEditando(null)}>
          <p>
            Pagamento de <strong>{brl(editando.valor)}</strong> de {editando.associado?.nome ?? 'associado'}
            {editando.mensalidade ? ` (${competenciaLabel(editando.mensalidade.competencia)})` : ''},
            em {formatarData(editando.data_pagamento)} via {editando.forma}.
          </p>
          <p>Para corrigir valor, data ou forma: exclua esta baixa e registre a baixa manual
          novamente com os dados certos — o recibo é regerado para o associado.</p>
          <div className="botoes">
            <Botao variante="secundario" onClick={() => setEditando(null)}>Fechar</Botao>
            <button className="btn btn-perigo" onClick={() => { setExcluindo(editando); setEditando(null); }}>
              Excluir para refazer
            </button>
          </div>
        </Modal>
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

/* -------- Prestação de contas semestral/anual da AMARBN -------- */
/* Pedidos de Alex (14/12/2026): a prestação da AMARBN é de 6 em 6 meses
 * (ou anual, ano todo), global (só valores cheios): mês a mês com
 * entradas, saídas e saldo, e o total do período. Junto vai a lista de
 * associados adimplentes x inadimplentes, na prévia e em folha A4 anexa
 * ao PDF. Entradas = contribuições dos associados pagas no mês (data do
 * pagamento) + outras entradas lançadas no caixa da AMARBN; saídas =
 * lançamentos de saída do caixa. */

const MESES_PRESTACAO = [
  'janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
  'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro',
];

function PrestacaoSemestralAmarbn({ somenteLeitura, podeFinanceiro, aoAvisar, aoErro }: { somenteLeitura: boolean; podeFinanceiro: boolean; aoAvisar: (t: string) => void; aoErro: (t: string) => void }) {
  const hoje = new Date();
  const [ano, setAno] = useState(hoje.getFullYear());
  const [periodo, setPeriodo] = useState<'sem1' | 'sem2' | 'ano'>(hoje.getMonth() < 6 ? 'sem1' : 'sem2');
  const [pagamentos, setPagamentos] = useState<Pagamento[]>([]);
  const [lancamentos, setLancamentos] = useState<LancamentoAmarbn[]>([]);
  const [listaAdimplencia, setListaAdimplencia] = useState<DadosListaAdimplencia | null>(null);
  const [erroLista, setErroLista] = useState('');
  const [carregando, setCarregando] = useState(true);
  const [previa, setPrevia] = useState(false);
  const [gerando, setGerando] = useState(false);
  // Formulário do caixa da AMARBN
  const [editando, setEditando] = useState<LancamentoAmarbn | null>(null);
  const [tipo, setTipo] = useState<'entrada' | 'saida'>('saida');
  const [descricao, setDescricao] = useState('');
  const [categoria, setCategoria] = useState('');
  const [valor, setValor] = useState('');
  const [data, setData] = useState(new Date().toISOString().slice(0, 10));
  const [salvando, setSalvando] = useState(false);
  const [excluindo, setExcluindo] = useState<LancamentoAmarbn | null>(null);
  const [comprovantes, setComprovantes] = useState<ComprovanteFinanceiro[]>([]);

  async function carregar() {
    setCarregando(true);
    try {
      const [pags, lancs] = await Promise.all([listPagamentos({}), listLancamentosAmarbn()]);
      listComprovantes('amarbn').then(setComprovantes).catch(() => undefined);
      setPagamentos(pags);
      setLancamentos(lancs);
      // Lista de adimplentes x inadimplentes que acompanha a prestação;
      // se ela falhar, a prestação continua e o erro aparece na prévia.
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
  useEffect(() => { carregar(); /* eslint-disable-next-line */ }, []);

  const anual = periodo === 'ano';
  const meses = useMemo(() => {
    const primeiro = periodo === 'sem2' ? 7 : 1;
    return Array.from({ length: anual ? 12 : 6 }, (_, i) => {
      const mesNum = primeiro + i;
      const chave = `${ano}-${String(mesNum).padStart(2, '0')}`;
      const contribuicoes = pagamentos
        .filter((p) => String(p.data_pagamento).slice(0, 7) === chave)
        .reduce((s, p) => s + Number(p.valor), 0);
      const doMes = lancamentos.filter((l) => l.data.slice(0, 7) === chave);
      const outrasEntradas = doMes.filter((l) => l.tipo === 'entrada').reduce((s, l) => s + Number(l.valor), 0);
      const saidas = doMes.filter((l) => l.tipo === 'saida').reduce((s, l) => s + Number(l.valor), 0);
      const entradas = contribuicoes + outrasEntradas;
      return {
        chave,
        rotulo: `${MESES_PRESTACAO[mesNum - 1]}/${ano}`,
        entradas, saidas, saldo: entradas - saidas,
      };
    });
  }, [ano, periodo, anual, pagamentos, lancamentos]);

  const totalEntradas = meses.reduce((s, m) => s + m.entradas, 0);
  const totalSaidas = meses.reduce((s, m) => s + m.saidas, 0);
  const saldoPeriodo = totalEntradas - totalSaidas;
  const periodoRotulo = anual
    ? `ano de ${ano} (janeiro a dezembro)`
    : `${periodo === 'sem1' ? 1 : 2}º semestre de ${ano} (${MESES_PRESTACAO[periodo === 'sem1' ? 0 : 6]} a ${MESES_PRESTACAO[periodo === 'sem1' ? 5 : 11]})`;
  const lancamentosPeriodo = lancamentos
    .filter((l) => meses.some((m) => m.chave === l.data.slice(0, 7)))
    .sort((a, b) => b.data.localeCompare(a.data));

  async function gerarPdf(): Promise<{ blob: Blob; nome: string }> {
    const blob = await gerarPrestacaoSemestralAmarbnPdf({
      periodoRotulo,
      tipoPeriodo: anual ? 'anual' : 'semestral',
      meses, totalEntradas, totalSaidas, saldo: saldoPeriodo,
      listaAssociados: listaAdimplencia ? {
        emitidoEm: listaAdimplencia.emitidoEm,
        adimplentes: listaAdimplencia.adimplentes.map((a) => ({ nome: a.nome, identificacao: a.matricula })),
        inadimplentes: listaAdimplencia.inadimplentes.map((a) => ({
          nome: a.nome, identificacao: a.matricula,
          vencidas: a.vencidas, desdeCompetencia: a.desdeCompetencia,
        })),
        foraDaLista: listaAdimplencia.foraDaLista,
      } : undefined,
    });
    return {
      blob,
      nome: anual
        ? `prestacao-anual-amarbn-${ano}.pdf`
        : `prestacao-semestral-amarbn-${ano}-${periodo === 'sem1' ? 1 : 2}semestre.pdf`,
    };
  }

  function baixarBlob(blob: Blob, nome: string) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = nome; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  /** Segundo documento (Alex, 14/12/2026 01:08): PDF separado só com a
   * lista de associados adimplentes e inadimplentes, além do anexo que
   * já vai na prestação. */
  async function gerarPdfLista(): Promise<{ blob: Blob; nome: string }> {
    if (!listaAdimplencia) throw new Error('A lista de associados ainda não foi montada.');
    const blob = await gerarListaAdimplenciaAmarbnPdf(listaAdimplencia);
    return {
      blob,
      nome: `lista-adimplentes-inadimplentes-amarbn-${anual ? `anual-${ano}` : `${ano}-${periodo === 'sem1' ? '1' : '2'}semestre`}.pdf`,
    };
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
      const texto = `Prestação de contas ${anual ? 'anual' : 'semestral'} (valores globais) da AMARBN — ${periodoRotulo}: entradas ${brl(totalEntradas)}, saídas ${brl(totalSaidas)}, saldo ${brl(saldoPeriodo)}.${listaAdimplencia ? ` Acompanha a lista de associados: ${listaAdimplencia.adimplentes.length} adimplentes e ${listaAdimplencia.inadimplentes.length} inadimplentes.` : ''}`;
      if (arquivos.length > 0 && navigator.canShare?.({ files: arquivos })) {
        await navigator.share({ files: arquivos, title: `Prestação de contas ${anual ? 'anual' : 'semestral'} — AMARBN`, text: texto });
      } else {
        // Sem compartilhamento de arquivos: baixa os PDFs e abre o WhatsApp.
        for (const arquivo of arquivos) baixarBlob(arquivo, arquivo.name);
        window.open(`https://wa.me/?text=${encodeURIComponent(texto + ' (PDFs baixados neste aparelho, anexe na conversa.)')}`, '_blank');
      }
    } catch (e) {
      if ((e as Error)?.name !== 'AbortError') aoErro('Não foi possível compartilhar. Baixe os PDFs e envie pelo WhatsApp.');
    } finally { setGerando(false); }
  }

  function limparForm() {
    setEditando(null); setTipo('saida'); setDescricao(''); setCategoria(''); setValor('');
    setData(new Date().toISOString().slice(0, 10));
  }

  async function salvarLancamento() {
    const v = Number(valor.replace(/\./g, '').replace(',', '.'));
    if (!descricao.trim() || !data || !(v > 0)) {
      aoErro('Preencha descrição, data e um valor maior que zero.');
      return;
    }
    setSalvando(true);
    try {
      await saveLancamentoAmarbn({
        id: editando?.id, tipo, descricao: descricao.trim(),
        categoria: categoria.trim() || undefined, valor: v, data,
      });
      aoAvisar(editando ? 'Lançamento do caixa atualizado.' : 'Lançamento registrado no caixa da AMARBN.');
      limparForm();
      await carregar();
    } catch (e) {
      aoErro(e instanceof Error ? e.message : 'Não foi possível salvar o lançamento.');
    } finally { setSalvando(false); }
  }

  const tabela = (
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
            <td><b>{anual ? 'TOTAL DO ANO' : 'TOTAL DO SEMESTRE'}</b></td>
            <td><b>{brl(totalEntradas)}</b></td>
            <td><b>{brl(totalSaidas)}</b></td>
            <td><b>{brl(saldoPeriodo)}</b></td>
          </tr>
        </tbody>
      </table>
    </div>
  );

  return (
    <div className="grade">
      <Cartao titulo="Prestação de contas — AMARBN">
        <p style={{ marginTop: 0, fontSize: '0.9rem', color: 'var(--muted)' }}>
          Prestação global semestral ou anual, só valores cheios: entradas, saídas e saldo de
          cada mês e o total do período, com a lista de associados adimplentes e
          inadimplentes na prévia e em folha anexa ao PDF. As contribuições dos associados entram
          automaticamente pela data do pagamento; outras entradas e as saídas são lançadas
          no caixa da AMARBN abaixo (não lance contribuição de associado de novo, para não duplicar).
        </p>
        <div className="form-linha">
          <Campo rotulo="Ano" type="number" min={2020} max={2100} value={ano}
            onChange={(e) => setAno(Number(e.target.value) || hoje.getFullYear())} />
          <SelectCampo rotulo="Período" value={periodo} onChange={(e) => setPeriodo(e.target.value as 'sem1' | 'sem2' | 'ano')}>
            <option value="sem1">1º semestre (janeiro a junho)</option>
            <option value="sem2">2º semestre (julho a dezembro)</option>
            <option value="ano">Ano todo (janeiro a dezembro)</option>
          </SelectCampo>
        </div>
        {carregando ? <p>Carregando…</p> : (
          <>
            {tabela}
            {listaAdimplencia && (
              <p style={{ fontSize: '0.9rem', margin: '10px 0 0' }}>
                Associados: ✅ <b>{listaAdimplencia.adimplentes.length} adimplentes</b> • ⚠️{' '}
                <b>{listaAdimplencia.inadimplentes.length} inadimplentes</b> (lista completa na
                prévia e no PDF).
              </p>
            )}
            <div className="acoes" style={{ marginTop: 12 }}>
              <Botao onClick={() => setPrevia(true)}>Emitir prestação (ver prévia)</Botao>
            </div>
          </>
        )}
      </Cartao>

      {podeFinanceiro && !somenteLeitura && (
        <SecaoComprovante origem="amarbn" aoAvisar={aoAvisar} aoErro={aoErro} aoLancar={carregar} mostrarAcesso={false} />
      )}

      <FiltrosFinanceiro
        origem="amarbn"
        somenteLeitura={somenteLeitura}
        aoErro={aoErro}
        itens={[
          ...lancamentos.map((l): ItemFinanceiroFiltrado => ({
            id: `caixa-${l.id}`, data: l.data, descricao: l.descricao,
            categoria: l.categoria || 'Sem categoria', tipo: l.tipo, valor: Number(l.valor),
            editavel: true,
            comprovanteUrl: comprovantes.find((c) => c.lancamento_id === l.id)?.url,
          })),
          ...pagamentos.map((pg): ItemFinanceiroFiltrado => ({
            id: `contribuicao-${pg.id}`, data: String(pg.data_pagamento).slice(0, 10),
            descricao: `Contribuição de associado${pg.mensalidade?.competencia ? ` (${competenciaLabel(pg.mensalidade.competencia)})` : ''} — ${pg.forma}`,
            pessoa: pg.associado?.nome ?? 'Associado',
            categoria: 'Contribuições de associados', tipo: 'entrada', valor: Number(pg.valor),
            referencia: pg.txid ? `Pix ${pg.txid}` : undefined,
          })),
        ]}
        aoEditar={(id) => {
          const l = lancamentos.find((x) => `caixa-${x.id}` === id);
          if (!l) return;
          setEditando(l); setTipo(l.tipo); setDescricao(l.descricao);
          setCategoria(l.categoria ?? ''); setValor(String(l.valor).replace('.', ','));
          setData(l.data.slice(0, 10));
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        aoExcluir={(id) => {
          const l = lancamentos.find((x) => `caixa-${x.id}` === id);
          if (l) setExcluindo(l);
        }}
      />

      <Cartao titulo="Caixa da AMARBN — outras entradas e saídas">
        {!somenteLeitura && (
          <>
            <div className="form-linha">
              <SelectCampo rotulo="Tipo" value={tipo} onChange={(e) => setTipo(e.target.value as 'entrada' | 'saida')}>
                <option value="entrada">Entrada (outra receita/doação)</option>
                <option value="saida">Saída (despesa)</option>
              </SelectCampo>
              <Campo rotulo="Descrição" value={descricao} onChange={(e) => setDescricao(e.target.value)}
                placeholder="Ex.: energia elétrica da sede" />
              <Campo rotulo="Categoria (opcional)" value={categoria} onChange={(e) => setCategoria(e.target.value)}
                placeholder="Ex.: manutenção" />
              <Campo rotulo="Valor (R$)" inputMode="decimal" value={valor} onChange={(e) => setValor(e.target.value)}
                placeholder="Ex.: 150,00" />
              <Campo rotulo="Data" type="date" value={data} onChange={(e) => setData(e.target.value)} />
            </div>
            <div className="acoes">
              <Botao disabled={salvando} onClick={salvarLancamento}>
                {salvando ? 'Salvando…' : editando ? 'Salvar alteração' : 'Lançar no caixa'}
              </Botao>
              {editando && <Botao variante="secundario" onClick={limparForm}>Cancelar edição</Botao>}
            </div>
          </>
        )}
        {lancamentosPeriodo.length === 0 ? (
          <p style={{ fontSize: '0.9rem', color: 'var(--muted)' }}>
            Nenhum lançamento do caixa neste período. Sem lançamentos, as saídas saem R$ 0,00
            e as entradas são só as contribuições dos associados.
          </p>
        ) : (
          <div className="tabela-wrap" style={{ marginTop: 12 }}>
            <table className="tabela">
              <thead><tr><th>Data</th><th>Descrição</th><th>Tipo</th><th>Valor</th>{!somenteLeitura && <th></th>}</tr></thead>
              <tbody>
                {lancamentosPeriodo.map((l) => (
                  <tr key={l.id}>
                    <td>{formatarData(l.data)}</td>
                    <td>{l.descricao}{l.categoria ? ` (${l.categoria})` : ''}{comprovantes.filter((c) => c.lancamento_id === l.id).map((c) => (<> <a key={c.id} href={c.url} target="_blank" rel="noreferrer">🧾 comprovante</a></>))}</td>
                    <td>{l.tipo === 'entrada' ? 'Entrada' : 'Saída'}</td>
                    <td>{brl(l.valor)}</td>
                    {!somenteLeitura && (
                      <td>
                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                          <Botao variante="secundario" onClick={() => {
                            setEditando(l); setTipo(l.tipo); setDescricao(l.descricao);
                            setCategoria(l.categoria ?? ''); setValor(String(l.valor).replace('.', ','));
                            setData(l.data.slice(0, 10));
                            window.scrollTo({ top: 0, behavior: 'smooth' });
                          }}>Editar</Botao>
                          <Botao variante="perigo" onClick={() => setExcluindo(l)}>Excluir</Botao>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Cartao>

      {excluindo && (
        <Modal titulo="Excluir lançamento" aoFechar={() => setExcluindo(null)}>
          <p>Excluir “{excluindo.descricao}” ({brl(excluindo.valor)}, {formatarData(excluindo.data)}) do caixa da AMARBN?</p>
          <div className="acoes">
            <Botao variante="perigo" onClick={async () => {
              try {
                await deleteLancamentoAmarbn(excluindo.id);
                setExcluindo(null);
                aoAvisar('Lançamento excluído.');
                await carregar();
              } catch (e) {
                aoErro(e instanceof Error ? e.message : 'Não foi possível excluir.');
              }
            }}>Excluir</Botao>
            <Botao variante="secundario" onClick={() => setExcluindo(null)}>Cancelar</Botao>
          </div>
        </Modal>
      )}

      {previa && (
        <Modal titulo={`Prévia da prestação ${anual ? 'anual' : 'semestral'}`} aoFechar={() => setPrevia(false)}>
          <div style={{ textAlign: 'center' }}>
            <img src="/logo-amarbn.jpg" alt="Logomarca da AMARBN" style={{ maxWidth: 220, width: '100%' }} />
            <h3 style={{ margin: '8px 0 2px' }}>Prestação de Contas {anual ? 'Anual' : 'Semestral'} — Valores Globais</h3>
            <p style={{ margin: 0 }}>AMARBN • {periodoRotulo}</p>
          </div>
          {tabela}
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
      {completo && <DeclaracaoAdimplencia />}
    </>
  );
}

/* ----------------------- Declaração de adimplência ----------------------- */

function DeclaracaoAdimplencia() {
  const [associados, setAssociados] = useState<Associado[]>([]);
  const [config, setConfig] = useState<Record<string, string>>({});
  const [selecionado, setSelecionado] = useState('');
  const [pendencias, setPendencias] = useState<Mensalidade[] | null>(null);
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState('');

  useEffect(() => {
    Promise.all([listAssociados(), getTodasConfigs()])
      .then(([a, c]) => { setAssociados(a); setConfig(c); })
      .catch((e) => setErro(e instanceof Error ? e.message : 'Erro ao carregar associados.'));
  }, []);

  async function verificar(id: string) {
    setSelecionado(id);
    setPendencias(null);
    if (!id) return;
    setCarregando(true);
    setErro('');
    try {
      const lista = await listMensalidades({ associadoId: id });
      setPendencias(lista.filter((m) => m.situacao !== 'pago'));
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não foi possível verificar a situação.');
    } finally {
      setCarregando(false);
    }
  }

  const associado = associados.find((a) => a.id === selecionado);
  const emDia = pendencias !== null && pendencias.length === 0;

  async function gerar() {
    if (!associado) return;
    try {
      await gerarDeclaracaoAdimplenciaPdf(associado, {
        nome: config.nome_associacao || 'AMARBN — Associação dos Moradores e Agricultores Rurais do Bairro do Nordeste I',
        cnpj: config.cnpj || '08.582.678/0001-31',
        endereco: config.endereco || 'Rua Celina Pinto, 637 — Bairro Nordeste I, Guarabira/PB — CEP 58203-490',
        telefone: config.telefone || undefined,
        email: config.email || undefined,
      }, { pessoaId: associado.id, geradoPor: 'Diretoria da AMARBN' });
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não foi possível gerar a declaração.');
    }
  }

  return (
    <Cartao titulo="Declaração de adimplência">
      <p>
        Declara que o associado está em dia com a associação. A declaração só é
        emitida quando não há mensalidade pendente ou atrasada.
      </p>
      {erro && <Aviso tipo="erro" texto={erro} />}
      <SelectCampo rotulo="Associado" value={selecionado} onChange={(e) => verificar(e.target.value)}>
        <option value="">Selecione…</option>
        {associados.map((a) => (
          <option key={a.id} value={a.id}>{a.nome} — matrícula {a.matricula} ({a.situacao})</option>
        ))}
      </SelectCampo>
      {carregando && <p>Verificando a situação…</p>}
      {associado && pendencias !== null && (
        emDia ? (
          <Aviso tipo="sucesso" texto={`${associado.nome} está em dia com a associação. Nenhuma mensalidade pendente ou atrasada.`} />
        ) : (
          <Aviso tipo="erro" texto={`${associado.nome} possui ${pendencias.length} mensalidade(s) pendente(s) ou atrasada(s): ${pendencias.map((m) => competenciaLabel(m.competencia)).join(', ')}. A declaração só pode ser emitida quando estiver em dia.`} />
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
              {inadimplente && (
                <> — {a.vencidas} vencida{a.vencidas > 1 ? 's' : ''} desde {competenciaLabel(a.desdeCompetencia)}</>
              )}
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
                1 ou mais vencidas. Associados com cadastro inativo/suspenso ficam fora das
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
          Ao publicar uma notícia avisando assembleia ou reunião dos associados, a lista
          de adimplentes e inadimplentes é gerada automaticamente. Você também pode gerar
          agora, em PDF de uma folha A4:
        </p>
        <ListaAdimplencia aoErro={aoErro} abrirSinal={abrirListaSinal} />
      </Cartao>
      <Cartao titulo={editando ? 'Editar notícia' : 'Publicar notícia'}>
        <p style={{ fontSize: '0.9rem', color: 'var(--muted)' }}>
          As notícias publicadas aparecem no carrossel da página inicial, ao lado
          da logomarca da AMARBN. O carrossel mostra as 10 últimas e vai alternando
          sozinho. Desmarque "Publicada" para tirar uma notícia do ar sem apagar.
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
  useEffect(() => {
    getTodasConfigs().then(setConfig).catch(() => {});
    listAdmins().then(setAdmins).catch(() => {});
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

      <Cartao titulo="Backup e ambiente de testes">
        <p style={{ fontSize: '0.9rem' }}>
          Exporte todos os dados do portal em JSON para backup. Os dados fictícios de demonstração
          são carregados apenas pelo script <code>supabase/seed.sql</code> e nunca entram sozinhos.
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
              aoAvisar('Backup exportado.');
            } catch (e) {
              aoErro(e instanceof Error ? e.message : 'Não foi possível exportar.');
            }
          }}
        >
          Exportar backup (JSON)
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
 * (devendo ou em dia), sempre com o termo "contribuição".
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
      <Cartao titulo="💚 Minha área de associado">
        {candidatos.length > 1 ? (
          <>
            <p style={{ marginTop: 0 }}>
              Encontramos mais de um cadastro com seu nome/e-mail. Toque no seu para abrir
              suas contribuições, notificações e situação (devendo ou em dia), sem novo login:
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
            Confira em <b>Associados</b> se seu cadastro existe com o mesmo e-mail do login —
            assim que bater, sua área de associado abre aqui, sem novo login, com contribuições,
            contribuição via Pix, notificações e situação (devendo ou em dia).
          </p>
        )}
      </Cartao>
    );
  }
  return (
    <>
      <Aviso tipo="info" texto="💚 Sua área de associado, sem novo login: contribuições, contribuição via Pix, notificações e situação (devendo ou em dia)." />
      <MemberArea associadoIdDireto={associadoId} embutido />
    </>
  );
}
