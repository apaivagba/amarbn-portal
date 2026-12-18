import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useAuth } from '../lib/auth';
import {
  deleteRadioColaborador, deleteRadioLancamento, deleteRadioMensalidade, deleteRadioPagamento, deleteRadioPrograma, garantirMensalidadesAnoRadio,
  gerarCarneRadio, getTodasConfigs, listRadioColaboradores, listRadioFinanceiro, listRadioMensalidades,
  listRadioPagamentos, listRadioProgramas, registrarLog, registrarPagamentoRadio,
  resumoRadioFinanceiro, saveConfig, saveNomeArtistico, saveRadioColaborador, saveRadioLancamento, saveRadioPrograma,
  saldoInicialRadio, uploadFotoColaborador, updateRadioMensalidade, listComprovantes, type ComprovanteFinanceiro,
  listSolicitacoesDeclaracao, decidirSolicitacaoDeclaracao, excluirSolicitacaoDeclaracao, editarSolicitacaoDeclaracao,
  listSolicitacoesContrato, decidirSolicitacaoContrato, excluirSolicitacaoContrato, editarSolicitacaoContrato,
  listApoiadores, saveApoiador, deleteApoiador, type ApoiadorCultural,
  listConfirmacoesPagamento, type ConfirmacaoPagamento,
  decidirRemuneracaoOperador, definirValorRemuneracaoOperador, editarRemuneracaoOperador,
  excluirRemuneracaoOperador, lancarRemuneracaoOperador, listRemuneracoesOperadores, marcarRemuneracaoComoPaga, prazoConfirmacaoRemuneracao, remuneracaoBloqueandoOperador, PRAZO_CONFIRMACAO_REMUNERACAO_DIAS,
  listValoresRemuneracaoOperadores, type RemuneracaoOperador,
  contribuicoesVencidasEmAberto, listEnquetes, ROTULOS_PAPEL_PROGRAMA, statusEfetivoEnquete, listNotificacoes, baixarDoacaoManualRadio, competenciaAtual,
  type SolicitacaoDeclaracao, type SolicitacaoContrato,
  type RadioColaborador, type RadioLancamento, type RadioMensalidade,
  type RadioPagamento, type RadioPrograma, type ResumoRadioFinanceiro,
} from '../lib/db';
import { brl, competenciaLabel, formatarData, formatarDataHora } from '../lib/format';
import { gerarContratoVoluntarioPdf, gerarDeclaracaoVoluntarioPdf, gerarListaApresentadoresRadioPdf, gerarPrestacaoContasPdf, gerarReciboDoacaoVoluntariaPdf, gerarReciboRemuneracaoOperadorPdf } from '../lib/pdf';
import { Botao, Campo, Cartao, Aviso, Modal, SelectCampo } from '../components/ui';
import { podeVerFinanceiroRadio, podeVerApoiadores, podeGerenciarEnquetes, podeVerArquivoDocumentos } from '../lib/permissoes';
import { ConfirmacoesPendentesAdmin } from '../components/confirmacoes';
import { EnquetesAdmin } from '../components/enquetes';
import { ArquivoDocumentos } from '../components/arquivo';
import { SecaoComprovante } from '../components/comprovante';
import { CentralNotificacoes, FilaWhatsApp } from '../components/notificacoes';
import { FiltrosFinanceiro, type ItemFinanceiroFiltrado } from '../components/filtros-financeiro';
import { BotaoAlterarSenha } from '../components/alterar-senha';

type SubAba = 'notificacoes' | 'programas' | 'colaboradores' | 'financeiro' | 'pagamentos' | 'remuneracoes' | 'prestacao' | 'declaracoes' | 'contratos' | 'arquivo' | 'apoiadores' | 'enquetes';

const SUBABAS: { id: SubAba; rotulo: string }[] = [
  { id: 'notificacoes', rotulo: '🔔 Notificações' },
  { id: 'programas', rotulo: 'Programas' },
  { id: 'colaboradores', rotulo: 'Colaboradores' },
  { id: 'financeiro', rotulo: 'Financeiro' },
  { id: 'pagamentos', rotulo: 'Pagamentos' },
  { id: 'remuneracoes', rotulo: 'Remunerações (operadores)' },
  { id: 'prestacao', rotulo: 'Prestação de contas' },
  { id: 'declaracoes', rotulo: 'Declarações' },
  { id: 'contratos', rotulo: 'Contratos' },
  { id: 'arquivo', rotulo: '🗂️ Arquivo de documentos' },
  { id: 'apoiadores', rotulo: 'Apoiadores culturais' },
  { id: 'enquetes', rotulo: '🗳️ Enquetes' },
];

export default function RadioAdmin({ aoAvisar, aoErro, nivel, aoMudarIdentidadeFinanceiro }: { aoAvisar: (t: string) => void; aoErro: (t: string) => void; nivel?: string | null; aoMudarIdentidadeFinanceiro?: (identidade: 'amarbn' | 'radio' | null) => void }) {
  const { sessao } = useAuth();
  const [sub, setSub] = useState<SubAba>(nivel === 'financeiro_radio' ? 'financeiro' : nivel === 'apoiadores_radio' ? 'apoiadores' : 'colaboradores');
  // Financeiro e prestação de contas da rádio só existem para quem Alex liberou.
  const subabasVisiveis = SUBABAS.filter((s) => {
    if (nivel === 'master') return true;
    if (s.id === 'apoiadores') return podeVerApoiadores(nivel);
    if (nivel === 'apoiadores_radio') return false;
    if (s.id === 'notificacoes') return true;
    if (s.id === 'enquetes') return podeGerenciarEnquetes(nivel, 'radio');
    if (s.id === 'arquivo') return podeVerArquivoDocumentos(nivel, 'radio');
    if (nivel === 'diretoria_radio') return ['programas', 'colaboradores', 'declaracoes', 'contratos', 'remuneracoes'].includes(s.id);
    if (s.id === 'financeiro' || s.id === 'pagamentos' || s.id === 'prestacao' || s.id === 'remuneracoes') return podeVerFinanceiroRadio(nivel);
    return false;
  });
  const subPermitida = subabasVisiveis.some((s) => s.id === sub);
  useEffect(() => {
    // Financeiro/prestação da rádio: logo Nordeste FM no cabeçalho.
    aoMudarIdentidadeFinanceiro?.('radio');
    return () => aoMudarIdentidadeFinanceiro?.(null);
  }, [sub, aoMudarIdentidadeFinanceiro]);
  const [pendConf, setPendConf] = useState(0);
  const [pendEnq, setPendEnq] = useState(0);
  const [pendRem, setPendRem] = useState(0);
  const [notifNaoLidas, setNotifNaoLidas] = useState(0);
  useEffect(() => {
    listNotificacoes('radio')
      .then((l) => setNotifNaoLidas(l.filter((n) => !n.lida_em && (podeVerFinanceiroRadio(nivel) || !['pagamento_informado', 'baixa_pagamento', 'pagamento_recusado', 'comprovante', 'lancamento_financeiro'].includes(n.tipo))).length))
      .catch(() => undefined);
  }, [sub, nivel]);
  useEffect(() => {
    listConfirmacoesPagamento('radio')
      .then((l) => setPendConf(l.filter((c) => c.status === 'aguardando').length))
      .catch(() => undefined);
    listEnquetes('radio')
      .then((l) => setPendEnq(l.filter((e) => ['aguardando_aprovacao', 'encerrada_aguardando_resultado'].includes(statusEfetivoEnquete(e))).length))
      .catch(() => undefined);
    listRemuneracoesOperadores()
      .then((l) => setPendRem(l.filter((r) => r.status === 'aguardando_diretoria').length))
      .catch(() => undefined);
  }, [sub]);

  return (
    <div className="grade">
      <div className="menu-lateral abas-topo">
        {subabasVisiveis.map((s) => (
          <button
            key={s.id}
            className={`btn ${sub === s.id ? 'btn-primario ativo' : 'btn-fantasma-escuro'}`}
            onClick={() => setSub(s.id)}
          >
            {s.rotulo}
            {s.id === 'notificacoes' && notifNaoLidas > 0 ? ` ${notifNaoLidas}` : ''}
            {s.id === 'pagamentos' && pendConf > 0 ? ` 🔔 ${pendConf}` : ''}
            {s.id === 'remuneracoes' && pendRem > 0 ? ` 🔔 ${pendRem}` : ''}
            {s.id === 'enquetes' && pendEnq > 0 ? ` 🔔 ${pendEnq}` : ''}
          </button>
        ))}
      </div>

      {/* Barra compacta de comprovante DEPOIS do menu (Alex, 15/12/2026
          22:58): uma linha discreta, sem empurrar o menu. Na aba
          Financeiro ela não duplica — lá dentro já tem a mesma barra
          compacta acima do histórico, com recarga da lista ao lançar. */}
      {sub !== 'financeiro' && (
        <SecaoComprovante origem="radio" aoAvisar={aoAvisar} aoErro={aoErro} />
      )}

      {subabasVisiveis.length === 0 && (
        <Aviso tipo="erro" texto="Você não tem acesso liberado nesta área. Fale com a diretoria para liberar o seu acesso." />
      )}
      {subPermitida && sub === 'notificacoes' && (<>
        <CentralNotificacoes
          origem="radio"
          nomeLeitor={sessao?.nome ?? 'Diretoria da Rádio'}
          podeEditar={nivel !== 'apoiadores_radio'}
          ocultarFinanceiro={!podeVerFinanceiroRadio(nivel)}
          aoAbrirAba={(a) => { if (subabasVisiveis.some((x) => x.id === a)) setSub(a as SubAba); }}
          aoAvisar={aoAvisar}
          aoErro={aoErro}
          aoMudarNaoLidas={setNotifNaoLidas}
        />
          {podeVerFinanceiroRadio(nivel) && (<FilaWhatsApp origem="radio" nomeLeitor={sessao?.nome ?? 'Diretoria da Rádio'} podeEditar={nivel !== 'apoiadores_radio'} aoAvisar={aoAvisar} aoErro={aoErro} />)}
        </>
      )}
      {subPermitida && sub === 'programas' && <ProgramasAdmin aoAvisar={aoAvisar} aoErro={aoErro} />}
      {subPermitida && sub === 'colaboradores' && <ColaboradoresAdmin aoAvisar={aoAvisar} aoErro={aoErro} />}
      {subPermitida && sub === 'financeiro' && <FinanceiroRadio aoAvisar={aoAvisar} aoErro={aoErro} />}
      {subPermitida && sub === 'pagamentos' && <PagamentosRadio aoAvisar={aoAvisar} aoErro={aoErro} />}
      {subPermitida && sub === 'remuneracoes' && <RemuneracoesOperadoresAdmin aoAvisar={aoAvisar} aoErro={aoErro} />}
      {subPermitida && sub === 'prestacao' && <PrestacaoContas aoErro={aoErro} />}

      {subPermitida && sub === 'declaracoes' && <DeclaracoesRadio aoAvisar={aoAvisar} aoErro={aoErro} />}
      {subPermitida && sub === 'contratos' && <ContratosVoluntarios aoAvisar={aoAvisar} aoErro={aoErro} />}
      {subPermitida && sub === 'arquivo' && <ArquivoDocumentos origem="radio" aoAvisar={aoAvisar} aoErro={aoErro} />}
      {subPermitida && sub === 'apoiadores' && <ApoiadoresAdmin aoAvisar={aoAvisar} aoErro={aoErro} />}
      {subPermitida && sub === 'enquetes' && <EnquetesAdmin origem="radio" nomeDiretor={sessao?.nome ?? 'Diretoria da Rádio'} aoAvisar={aoAvisar} aoErro={aoErro} />}
    </div>
  );
}

/* ------------------------------ Programas ---------------------------- */

function ProgramasAdmin({ aoAvisar, aoErro }: { aoAvisar: (t: string) => void; aoErro: (t: string) => void }) {
  const { sessao } = useAuth();
  const [lista, setLista] = useState<RadioPrograma[]>([]);
  const [editando, setEditando] = useState<RadioPrograma | null>(null);
  const [novo, setNovo] = useState(false);
  const [excluindo, setExcluindo] = useState<RadioPrograma | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [apagando, setApagando] = useState(false);
  const [horarios, setHorarios] = useState<Record<string, { inicio?: string; fim?: string; dias?: string[] }>>({});
  const [diasEditando, setDiasEditando] = useState<string[]>([]);

  async function carregar() {
    try {
      const [progs, cfg] = await Promise.all([listRadioProgramas(), getTodasConfigs().catch(() => ({} as Record<string, string>))]);
      setLista(progs);
      try { setHorarios(JSON.parse(cfg.programas_horarios_radio || '{}')); } catch { setHorarios({}); }
    } catch (e) {
      aoErro(e instanceof Error ? e.message : 'Erro ao listar programas.');
    }
  }
  useEffect(() => { carregar(); }, []);

  return (
    <div className="grade">
      <Cartao titulo="Programas da rádio" acao={<Botao onClick={() => { setEditando(null); setNovo(true); setDiasEditando([]); }}>+ Cadastrar programa</Botao>}>
        {lista.length === 0 ? (
          <p>Nenhum programa cadastrado. Cadastre o primeiro programa da rádio.</p>
        ) : (
          <div className="tabela-wrap">
            <table className="tabela">
              <thead>
                <tr><th>Nome</th><th>Horário</th><th>Dias</th><th>Descrição</th><th>Ativo</th><th></th></tr>
              </thead>
              <tbody>
                {lista.map((p) => (
                  <tr key={p.id}>
                    <td>{p.nome}</td>
                    <td>{horarios[p.id]?.inicio && horarios[p.id]?.fim ? `${horarios[p.id].inicio} às ${horarios[p.id].fim}` : '—'}</td>
                    <td>{(horarios[p.id]?.dias ?? []).map((d) => ({ seg: 'Seg', ter: 'Ter', qua: 'Qua', qui: 'Qui', sex: 'Sex', sab: 'Sáb', dom: 'Dom' } as Record<string, string>)[d] ?? d).join(', ') || '—'}</td>
                    <td>{p.descricao || '—'}</td>
                    <td>{p.ativo ? 'Sim' : 'Não'}</td>
                    <td>
                      <button className="btn btn-fantasma-escuro" onClick={() => { setEditando(p); setNovo(false); setDiasEditando(horarios[p.id]?.dias ?? []); }}>Editar</button>{' '}
                      <button className="btn btn-perigo" onClick={() => setExcluindo(p)}>Excluir</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Cartao>

      {(novo || editando) && (
        <Modal titulo={novo ? 'Cadastrar programa' : `Editar ${editando?.nome}`} aoFechar={() => { setNovo(false); setEditando(null); }}>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setSalvando(true);
              try {
                const fd = new FormData(e.currentTarget);
                const salvo = await saveRadioPrograma({
                  id: editando?.id,
                  nome: String(fd.get('nome')),
                  descricao: String(fd.get('descricao') || ''),
                  ativo: fd.get('ativo') === 'sim',
                });
                const novosHorarios = { ...horarios };
                const inicio = String(fd.get('hora_inicio') || '');
                const fim = String(fd.get('hora_fim') || '');
                if (inicio || fim || diasEditando.length > 0) {
                  novosHorarios[salvo.id] = { inicio, fim, dias: diasEditando, atualizado_por: 'Diretoria', atualizado_em: new Date().toISOString() } as { inicio?: string; fim?: string; dias?: string[] };
                } else {
                  delete novosHorarios[salvo.id];
                }
                await saveConfig('programas_horarios_radio', JSON.stringify(novosHorarios));
                setNovo(false);
                setEditando(null);
                await carregar();
                aoAvisar('Programa salvo com sucesso.');
              } catch (err) {
                const msg = err instanceof Error ? err.message : 'Não foi possível salvar.';
      aoErro(msg);
              } finally {
                setSalvando(false);
              }
            }}
          >
            <Campo name="nome" required rotulo="Nome do programa" defaultValue={editando?.nome ?? ''} />
            <Campo name="descricao" rotulo="Descrição" defaultValue={editando?.descricao ?? ''} />
            <div className="form-linha">
              <Campo name="hora_inicio" type="time" rotulo="Horário de início" defaultValue={editando ? (horarios[editando.id]?.inicio ?? '') : ''} />
              <Campo name="hora_fim" type="time" rotulo="Horário de término" defaultValue={editando ? (horarios[editando.id]?.fim ?? '') : ''} />
            </div>
            <fieldset style={{ border: '1px solid var(--borda)', borderRadius: 10, padding: '10px 12px', margin: '0 0 12px' }}>
              <legend style={{ fontWeight: 700, color: 'var(--muted)', padding: '0 6px' }}>Dias em que o programa vai ao ar</legend>
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                {([['seg', 'Segunda'], ['ter', 'Terça'], ['qua', 'Quarta'], ['qui', 'Quinta'], ['sex', 'Sexta'], ['sab', 'Sábado'], ['dom', 'Domingo']] as const).map(([valorDia, rotuloDia]) => (
                  <label key={valorDia} style={{ display: 'flex', gap: 6, alignItems: 'center', padding: '6px 0' }}>
                    <input
                      type="checkbox"
                      checked={diasEditando.includes(valorDia)}
                      onChange={(e) => setDiasEditando((atual) => e.target.checked ? [...atual, valorDia] : atual.filter((d) => d !== valorDia))}
                    />
                    {rotuloDia}
                  </label>
                ))}
              </div>
            </fieldset>
            <SelectCampo name="ativo" rotulo="Ativo?" defaultValue={editando?.ativo === false ? 'nao' : 'sim'}>
              <option value="sim">Sim</option>
              <option value="nao">Não</option>
            </SelectCampo>
            <Botao disabled={salvando}>{salvando ? 'Salvando…' : 'Salvar programa'}</Botao>
          </form>
        </Modal>
      )}

      {excluindo && (
        <Modal titulo={`Excluir ${excluindo.nome}?`} aoFechar={() => setExcluindo(null)}>
          <p>
            O programa <strong>{excluindo.nome}</strong> será excluído. Os colaboradores ligados a
            ele ficarão sem programa (os colaboradores não são apagados).
          </p>
          <div className="botoes">
            <Botao variante="secundario" onClick={() => setExcluindo(null)}>Cancelar</Botao>
            <button
              className="btn btn-perigo"
              disabled={apagando}
              onClick={async () => {
                setApagando(true);
                try {
                  await deleteRadioPrograma(excluindo.id);
                  const restantes = { ...horarios };
                  delete restantes[excluindo.id];
                  await saveConfig('programas_horarios_radio', JSON.stringify(restantes)).catch(() => undefined);
                  setExcluindo(null);
                  await carregar();
                  aoAvisar('Programa excluído com sucesso.');
                  await registrarLog(sessao?.usuarioId ?? null, 'exclusao_programa_radio', `Exclusão do programa ${excluindo.nome}`);
                } catch (e) {
                  aoErro(e instanceof Error ? e.message : 'Erro ao excluir programa.');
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

/* ---------------------------- Colaboradores -------------------------- */

function ColaboradoresAdmin({ aoAvisar, aoErro }: { aoAvisar: (t: string) => void; aoErro: (t: string) => void }) {
  const { sessao } = useAuth();
  const [lista, setLista] = useState<RadioColaborador[]>([]);
  const [programas, setProgramas] = useState<RadioPrograma[]>([]);
  const [busca, setBusca] = useState('');
  const [editando, setEditando] = useState<RadioColaborador | null>(null);
  const [novo, setNovo] = useState(false);
  const [ver, setVer] = useState<RadioColaborador | null>(null);
  const [excluindo, setExcluindo] = useState<RadioColaborador | null>(null);
  const [carneDe, setCarneDe] = useState<RadioColaborador | null>(null);
  const [anoCarne, setAnoCarne] = useState(String(new Date().getFullYear()));
  const [valorCarne, setValorCarne] = useState('');
  const [quantidadeCarne, setQuantidadeCarne] = useState('12');
  const [carneGerado, setCarneGerado] = useState<RadioMensalidade[] | null>(null);
  const [gerando, setGerando] = useState(false);
  const [editandoMensalidade, setEditandoMensalidade] = useState<RadioMensalidade | null>(null);
  const [salvandoEdicao, setSalvandoEdicao] = useState(false);
  const [confirmandoExcluir, setConfirmandoExcluir] = useState<string | null>(null);
  const [apagandoMensalidade, setApagandoMensalidade] = useState(false);

  async function carregarCarne(colaboradorId: string, ano: number) {
    try {
      setCarneGerado(await listRadioMensalidades({ colaboradorId, ano }));
    } catch {
      setCarneGerado([]);
    }
  }
  useEffect(() => {
    if (!carneDe) return;
    carregarCarne(carneDe.id, Number(anoCarne));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [carneDe, anoCarne]);
  const [apagando, setApagando] = useState(false);
  const [confirmouExcluir, setConfirmouExcluir] = useState(false);
  const [extrasColab, setExtrasColab] = useState<Record<string, { programas?: string[]; valor_operador?: number }>>({});

  async function carregar() {
    try {
      await garantirMensalidadesAnoRadio().catch(() => undefined);
      const [c, p, cfg] = await Promise.all([listRadioColaboradores(busca), listRadioProgramas(), getTodasConfigs().catch(() => ({} as Record<string, string>))]);
      setLista(c);
      setProgramas(p);
      try { setExtrasColab(JSON.parse(cfg.colaborador_programas_valores || '{}')); } catch { setExtrasColab({}); }
    } catch (e) {
      aoErro(e instanceof Error ? e.message : 'Erro ao listar colaboradores.');
    }
  }
  useEffect(() => { carregar(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [busca]);

  return (
    <div className="grade">
      <Cartao titulo="Colaboradores Rádio Nordeste" acao={<Botao onClick={() => { setEditando(null); setNovo(true); }}>+ Cadastrar Colaborador Rádio Nordeste</Botao>}>
        <input
          placeholder="Pesquisar por nome, código ou CPF…"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          style={{ width: '100%', padding: 9, border: '1px solid var(--borda)', borderRadius: 8, marginBottom: 12 }}
        />
        {lista.length === 0 ? (
          <p>Nenhum Colaborador Rádio Nordeste cadastrado.</p>
        ) : (
          <div className="colaboradores-grade">
            {lista.map((c)=>(<div key={c.id} style={{border:'1px solid var(--borda)',borderRadius:12,padding:12}}>
              <b>{c.nome}</b> <span>{c.codigo}</span> <span className="etiqueta etiqueta-ativo">Colaborador Rádio Nordeste</span> <span className={`etiqueta etiqueta-${c.situacao}`}>{c.situacao}</span>
              <div style={{fontSize:'.9rem',margin:'6px 0'}}>{c.programa?.nome??'Sem programa'} • {ROTULOS_PAPEL_PROGRAMA[c.papel_programa??'sem_custo']} • {c.papel_programa==='responsavel'?brl(c.valor_mensalidade):'Sem custo'}</div>
              {(!c.cpf||!c.telefone)&&<div style={{color:'#b45309',fontSize:'.88rem'}}>⚠️ Cadastro pendente: completar CPF/telefone</div>}
              <div style={{display:'flex',gap:8,flexWrap:'wrap',marginTop:10}}>
                <button className="btn btn-primario" onClick={()=>{setEditando(c);setNovo(false)}}>✏️ Editar informações</button>
                <button className="btn btn-fantasma-escuro" onClick={()=>setVer(c)}>Ver</button>
                {sessao?.nivel === 'master' && (
                  <BotaoAlterarSenha alvo={{ nome: c.nome, login: c.codigo, papel: 'colaborador_radio', colaboradorId: c.id }} aoAvisar={aoAvisar} aoErro={aoErro} />
                )}
                <button className="btn btn-perigo" onClick={()=>{ setConfirmouExcluir(false); setExcluindo(c); }}>Excluir</button>
              </div></div>))}
          </div>
        )}
      </Cartao>

      {ver && (
        <Modal titulo={`${ver.nome} — ${ver.codigo}`} aoFechar={() => setVer(null)}>
          <p><b>Programas:</b> {(extrasColab[ver.id]?.programas?.length
            ? extrasColab[ver.id].programas!.map((id) => programas.find((p) => p.id === id)?.nome).filter(Boolean).join(', ')
            : ver.programa?.nome) ?? '—'}</p>
          <p><b>CPF:</b> {ver.cpf || '—'}</p>
          <p><b>Telefone:</b> {ver.telefone || '—'} • <b>WhatsApp:</b> {ver.whatsapp || '—'}</p>
          <p><b>E-mail:</b> {ver.email || '—'}</p>
          <p><b>Papel no programa:</b> {ROTULOS_PAPEL_PROGRAMA[ver.papel_programa ?? 'sem_custo']}{ver.papel_programa === 'agregado' && ver.responsavel_programa_nome ? ` — responsável: ${ver.responsavel_programa_nome}` : ''}</p>
          <p><b>Contribuição mensal p/ Rádio:</b> {ver.papel_programa === 'responsavel' ? brl(ver.valor_mensalidade) : 'Sem custo'} • <b>Valor mensal p/ Operador:</b> {brl(extrasColab[ver.id]?.valor_operador ?? 0)} • <b>Vencimento:</b> dia {ver.dia_vencimento}</p>
          <p><b>Início:</b> {formatarData(ver.data_inicio)} • <b>Situação:</b> {ver.situacao}</p>
          <p><b>Observações:</b> {ver.observacoes || '—'}</p>
          <p style={{ fontSize: '0.85rem', color: 'var(--muted)' }}>
            O colaborador entra com o código {ver.codigo} e a senha criada no primeiro acesso
            (validado com o CPF cadastrado).
          </p>
        </Modal>
      )}

      {(novo || editando) && (
        <Modal titulo={novo ? 'Cadastrar colaborador' : `Editar ${editando?.nome}`} aoFechar={() => { setNovo(false); setEditando(null); }}>
          <FormularioColaborador
            colaborador={editando ?? undefined}
            programas={programas}
            aoSalvar={async () => {
              setNovo(false);
              setEditando(null);
              await carregar();
              aoAvisar('Colaborador salvo com sucesso.');
              await registrarLog(sessao?.usuarioId ?? null, 'cadastro_colaborador_radio', editando ? `Edição de ${editando.nome}` : 'Novo colaborador da rádio');
            }}
            aoErro={aoErro}
          />
        </Modal>
      )}

      {excluindo && (
        <Modal titulo="⚠️ Confirmar exclusão — Colaborador Rádio Nordeste" aoFechar={() => { setExcluindo(null); setConfirmouExcluir(false); }}>
          <p><span className="etiqueta etiqueta-ativo">Colaborador Rádio Nordeste</span></p>
          <p>
            Você confirma a exclusão deste <strong>Colaborador Rádio Nordeste</strong>? Esta ação apaga <strong>{excluindo.nome}</strong> (código{' '}
            {excluindo.codigo}), seu acesso e todo o seu histórico: mensalidades e pagamentos.
            Não é possível desfazer.
          </p>
          <label style={{ display: 'flex', gap: 8, alignItems: 'flex-start', margin: '12px 0' }}>
            <input type="checkbox" checked={confirmouExcluir} onChange={(e) => setConfirmouExcluir(e.target.checked)} />
            <span>Confirmo que quero excluir este Colaborador Rádio Nordeste e todo o seu histórico.</span>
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
                  await deleteRadioColaborador(alvo.id);
                  setExcluindo(null);
                  await carregar();
                  aoAvisar('Colaborador Rádio Nordeste excluído com sucesso.');
                  await registrarLog(sessao?.usuarioId ?? null, 'exclusao_colaborador_radio', `Exclusão de ${alvo.nome} (${alvo.codigo})`);
                } catch (e) {
                  aoErro(e instanceof Error ? e.message : 'Erro ao excluir Colaborador Rádio Nordeste.');
                } finally {
                  setApagando(false);
                }
              }}
            >
              {apagando ? 'Excluindo…' : 'Sim, excluir Colaborador Rádio Nordeste'}
            </button>
          </div>
        </Modal>
      )}

      {carneDe && (
        <Modal titulo={`Carnê de ${carneDe.nome} (${carneDe.codigo})`} aoFechar={() => { setCarneDe(null); setCarneGerado(null); setEditandoMensalidade(null); setConfirmandoExcluir(null); }}>
          <p>
            Gera as mensalidades do ano, na quantidade informada (6 para o semestre,
            12 para o ano), a partir de janeiro, com vencimento no dia {carneDe.dia_vencimento}.
            Na rádio não há valor fixo: digite abaixo o valor mensal das parcelas —
            o valor do cadastro ({brl(carneDe.valor_mensalidade)}) vem só como sugestão.
            Meses já gerados não são duplicados — nem os já pagos. O carnê do colaborador
            só traz as parcelas pendentes.
          </p>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setGerando(true);
              try {
                const valorDigitado = Number(String(valorCarne).replace(',', '.'));
                if (!valorDigitado || valorDigitado <= 0) throw new Error('Informe o valor mensal do carnê (R$).');
                const qtd = Math.max(1, Math.min(12, Number(quantidadeCarne) || 12));
                await gerarCarneRadio(carneDe.id, Number(anoCarne), valorDigitado, qtd);
                await carregarCarne(carneDe.id, Number(anoCarne));
                aoAvisar(`Carnê de ${anoCarne} gerado para ${carneDe.nome} (${qtd} parcela(s)).`);
                await registrarLog(sessao?.usuarioId ?? null, 'geracao_carne_radio', `Carnê ${anoCarne} de ${carneDe.nome} (${carneDe.codigo}) — ${qtd} parcela(s) de ${brl(valorDigitado)}/mês`);
              } catch (err) {
                aoErro(err instanceof Error ? err.message : 'Não foi possível gerar o carnê.');
              } finally {
                setGerando(false);
              }
            }}
          >
            <Campo name="ano" type="number" min="2020" max="2100" required rotulo="Ano do carnê" defaultValue={anoCarne} onChange={(e) => setAnoCarne(e.target.value)} />
            <Campo name="quantidade" type="number" min="1" max="12" required rotulo="Quantidade de parcelas" value={quantidadeCarne} onChange={(e) => setQuantidadeCarne(e.target.value)} />
            <Campo name="valor" type="number" min="0" step="0.01" required rotulo="Valor mensal (R$)" value={valorCarne} onChange={(e) => setValorCarne(e.target.value)} />
            <Botao disabled={gerando}>{gerando ? 'Gerando…' : `Gerar carnê do ano ${anoCarne}`}</Botao>
          </form>
          {carneGerado && carneGerado.length > 0 && (
            <div className="tabela-wrap" style={{ marginTop: 14 }}>
              <table className="tabela">
                <thead>
                  <tr><th>Competência</th><th>Vencimento</th><th>Valor</th><th>Situação</th><th></th></tr>
                </thead>
                <tbody>
                  {carneGerado.map((m) => (
                    <tr key={m.id}>
                      <td>{competenciaLabel(m.competencia)}</td>
                      <td>{formatarData(m.vencimento)}</td>
                      <td>{brl(m.valor)}</td>
                      <td>{m.situacao}</td>
                      <td>
                        {m.situacao === 'pago' ? (
                          <span style={{ color: 'var(--muted)', fontSize: '0.85rem' }}>pago</span>
                        ) : confirmandoExcluir === m.id ? (
                          <>
                            <button
                              className="btn btn-perigo"
                              disabled={apagandoMensalidade}
                              onClick={async () => {
                                setApagandoMensalidade(true);
                                try {
                                  await deleteRadioMensalidade(m.id);
                                  setConfirmandoExcluir(null);
                                  await carregarCarne(carneDe.id, Number(anoCarne));
                                  aoAvisar('Mensalidade excluída.');
                                } catch (err) {
                                  aoErro(err instanceof Error ? err.message : 'Não foi possível excluir.');
                                } finally {
                                  setApagandoMensalidade(false);
                                }
                              }}
                            >
                              Confirmar exclusão
                            </button>{' '}
                            <button className="btn btn-fantasma-escuro" onClick={() => setConfirmandoExcluir(null)}>Cancelar</button>
                          </>
                        ) : (
                          <>
                            <button className="btn btn-fantasma-escuro" onClick={() => { setEditandoMensalidade(m); setConfirmandoExcluir(null); }}>Editar</button>{' '}
                            <button className="btn btn-perigo" onClick={() => setConfirmandoExcluir(m.id)}>Excluir</button>
                          </>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {editandoMensalidade && (
            <form
              style={{ marginTop: 14 }}
              onSubmit={async (e) => {
                e.preventDefault();
                setSalvandoEdicao(true);
                try {
                  const fd = new FormData(e.currentTarget);
                  await updateRadioMensalidade(editandoMensalidade.id, {
                    valor: Number(String(fd.get('valor')).replace(',', '.')),
                    vencimento: String(fd.get('vencimento')),
                  });
                  setEditandoMensalidade(null);
                  await carregarCarne(carneDe.id, Number(anoCarne));
                  aoAvisar('Mensalidade atualizada.');
                } catch (err) {
                  const msg = err instanceof Error ? err.message : 'Não foi possível salvar.';
      aoErro(msg);
                } finally {
                  setSalvandoEdicao(false);
                }
              }}
            >
              <p>
                <b>Editar {competenciaLabel(editandoMensalidade.competencia)}</b> — só é possível
                editar mensalidades pendentes; as pagas ficam travadas.
              </p>
              <div className="form-linha">
                <Campo name="valor" type="number" min="0" step="0.01" required rotulo="Valor (R$)" defaultValue={String(editandoMensalidade.valor)} />
                <Campo name="vencimento" type="date" required rotulo="Vencimento" defaultValue={editandoMensalidade.vencimento} />
              </div>
              <div className="botoes">
                <Botao variante="secundario" onClick={() => setEditandoMensalidade(null)}>Cancelar</Botao>
                <Botao disabled={salvandoEdicao}>{salvandoEdicao ? 'Salvando…' : 'Salvar alterações'}</Botao>
              </div>
            </form>
          )}
        </Modal>
      )}
    </div>
  );
}

function FormularioColaborador({
  colaborador, programas, aoSalvar, aoErro,
}: {
  colaborador?: RadioColaborador;
  programas: RadioPrograma[];
  aoSalvar: () => Promise<void>;
  aoErro: (t: string) => void;
}) {
  const [salvando, setSalvando] = useState(false);
  const [erroForm, setErroForm] = useState('');
  const [programasMultiplos, setProgramasMultiplos] = useState<string[]>([]);
  const [nomeArtistico, setNomeArtistico] = useState(colaborador?.codigo === 'R004' ? 'Claudiana Antunes' : '');
  const [valorOperador, setValorOperador] = useState('');
  useEffect(() => {
    getTodasConfigs().then((cfg) => {
      try {
        const extras = JSON.parse(cfg.colaborador_programas_valores || '{}') as Record<string, { programas?: string[]; valor_operador?: number }>;
        const meu = colaborador ? extras[colaborador.id] : undefined;
        setProgramasMultiplos(meu?.programas ?? (colaborador?.programa_id ? [colaborador.programa_id] : []));
        try {
          const nomes = JSON.parse(cfg.nomes_artisticos_colaboradores || '{}') as Record<string, string>;
          const atual = (colaborador && (nomes[colaborador.codigo] || nomes[colaborador.id])) || '';
          if (atual) setNomeArtistico(atual);
        } catch { /* sem nome artístico ainda */ }
        setValorOperador(meu?.valor_operador ? String(meu.valor_operador) : '');
      } catch { /* sem extras ainda */ }
    }).catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [colaborador?.id]);
  const [fotoUrl, setFotoUrl] = useState(colaborador?.foto_url ?? '');
  const [programaSel, setProgramaSel] = useState(colaborador?.programa_id ?? '');
  const [papelSel, setPapelSel] = useState<'responsavel' | 'agregado'>(
    colaborador?.papel_programa === 'responsavel' ? 'responsavel' : 'agregado',
  );
  const [transferir, setTransferir] = useState(false);
  const [responsaveis, setResponsaveis] = useState<Record<string, RadioColaborador>>({});
  useEffect(() => {
    listRadioColaboradores().then((todos) => {
      const mapa: Record<string, RadioColaborador> = {};
      todos.forEach((x) => {
        if (x.programa_id && x.papel_programa === 'responsavel') mapa[x.programa_id] = x;
      });
      setResponsaveis(mapa);
    }).catch(() => undefined);
  }, []);
  const responsavelAtual = programaSel ? responsaveis[programaSel] : undefined;
  const conflitoPapel = papelSel === 'responsavel' && responsavelAtual && responsavelAtual.id !== colaborador?.id;
  const [enviandoFoto, setEnviandoFoto] = useState(false);
  const inputFotoRef = useRef<HTMLInputElement>(null);
  const c = colaborador;
  const hoje = new Date().toISOString().slice(0, 10);

  async function enviarFoto(arquivo: File) {
    setEnviandoFoto(true);
    try {
      const url = await uploadFotoColaborador(c?.id ?? 'novo', arquivo);
      setFotoUrl(url);
    } catch (err) {
      aoErro(err instanceof Error ? err.message : 'Não foi possível enviar a foto.');
    } finally {
      setEnviandoFoto(false);
    }
  }

  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErroForm('');
    setSalvando(true);
    try {
      const fd = new FormData(e.currentTarget);
      const salvoColab = await saveRadioColaborador({
        id: c?.id,
        codigo: c?.codigo,
        nome: String(fd.get('nome')),
        cargo: String(fd.get('cargo') || 'Apresentador / Repórter / Comentarista'),
        foto_url: fotoUrl || null,
        cpf: String(fd.get('cpf') || '') || null,
        telefone: String(fd.get('telefone') || ''),
        whatsapp: String(fd.get('whatsapp') || ''),
        email: String(fd.get('email') || ''),
        programa_id: String(fd.get('programa_id') || '') || null,
        valor_mensalidade: Number(fd.get('valor_mensalidade') || 0),
        dia_vencimento: Number(fd.get('dia_vencimento') || 10),
        situacao: String(fd.get('situacao') || 'ativo') as RadioColaborador['situacao'],
        data_inicio: String(fd.get('data_inicio') || hoje),
        observacoes: String(fd.get('observacoes') || ''),
      }, {
        papelPrograma: programaSel ? papelSel : undefined,
        transferirResponsabilidade: Boolean(conflitoPapel && transferir),
      });
      if (salvoColab.aviso_papel_programa) setErroForm(salvoColab.aviso_papel_programa);
      await saveNomeArtistico(salvoColab.codigo, salvoColab.id, String(fd.get('nome_artistico') || ''));
      {
        const cfg = await getTodasConfigs().catch(() => ({} as Record<string, string>));
        let extras: Record<string, unknown> = {};
        try { extras = JSON.parse(cfg.colaborador_programas_valores || '{}'); } catch { extras = {}; }
        const programaPrincipal = String(fd.get('programa_id') || '');
        extras[salvoColab.id] = {
          programas: Array.from(new Set([...(programaPrincipal ? [programaPrincipal] : []), ...programasMultiplos])),
          valor_radio: salvoColab.valor_mensalidade,
          valor_operador: Number(String(fd.get('valor_operador') || '').replace(',', '.')) || 0,
          atualizado_em: new Date().toISOString(),
        };
        await saveConfig('colaborador_programas_valores', JSON.stringify(extras));
      }
      await aoSalvar();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Não foi possível salvar.';
      setErroForm(msg);
      aoErro(msg);
    } finally {
      setSalvando(false);
    }
  }

  return (
    <form onSubmit={enviar}>
      {erroForm && <Aviso tipo="erro" texto={erroForm} />}
      <div className="form-linha">
        <Campo name="nome" required rotulo="Nome completo" defaultValue={c?.nome ?? ''} />
        <Campo name="nome_artistico" rotulo="Nome artístico (assina as matérias)" value={nomeArtistico} onChange={(e) => setNomeArtistico(e.target.value)} placeholder="Ex.: Claudiana Antunes" />
        <SelectCampo name="cargo" rotulo="Categoria / cargo (aparece no crachá)" defaultValue={c?.cargo ?? 'Apresentador / Repórter / Comentarista'}>
          <option value="Apresentador / Repórter / Comentarista">Apresentador / Repórter / Comentarista</option>
          <option value="Operador de Áudio">Operador de Áudio</option>
          <option value="Diretor">Diretor</option>
        </SelectCampo>
        <Campo name="cpf" rotulo="CPF (necessário para o primeiro acesso)" defaultValue={c?.cpf ?? ''} />
        <Campo name="telefone" rotulo="Telefone" defaultValue={c?.telefone ?? ''} />
        <Campo name="whatsapp" rotulo="WhatsApp" defaultValue={c?.whatsapp ?? ''} />
        <Campo name="email" type="email" rotulo="E-mail" defaultValue={c?.email ?? ''} />
        <SelectCampo name="programa_id" rotulo="Programa" value={programaSel} onChange={(e) => { setProgramaSel(e.target.value); setTransferir(false); }}>
          <option value="">Sem programa</option>
          {programas.map((p) => (
            <option key={p.id} value={p.id}>{p.nome}</option>
          ))}
        </SelectCampo>
        <SelectCampo rotulo="Papel no programa" value={papelSel} onChange={(e) => setPapelSel(e.target.value as 'responsavel' | 'agregado')}>
          <option value="agregado">👥 Agregado (sem custo, sem cobrança/notificação)</option>
          <option value="responsavel">⭐ Responsável pela contribuição do programa</option>
        </SelectCampo>
        <Campo name="valor_mensalidade" type="number" step="0.01" min={papelSel === 'responsavel' ? '0.01' : '0'} required={papelSel === 'responsavel'} disabled={papelSel !== 'responsavel'} rotulo="Valor da contribuição mensal para a Rádio (R$) — só o responsável" defaultValue={c?.valor_mensalidade ?? 0} />
        <Campo name="valor_operador" type="number" step="0.01" min="0" rotulo="Valor da contribuição mensal para o Operador (R$)" value={valorOperador} onChange={(e) => setValorOperador(e.target.value)} placeholder="Ex.: 50,00" />
        <Campo name="dia_vencimento" type="number" min="1" max="28" rotulo="Dia de vencimento" defaultValue={c?.dia_vencimento ?? 10} />
        <Campo name="data_inicio" type="date" rotulo="Data de início" defaultValue={c?.data_inicio ?? hoje} />
        <SelectCampo name="situacao" rotulo="Situação" defaultValue={c?.situacao ?? 'ativo'}>
          <option value="ativo">Ativo</option>
          <option value="inativo">Inativo</option>
          <option value="suspenso">Suspenso</option>
        </SelectCampo>
        <Campo name="observacoes" rotulo="Observações" defaultValue={c?.observacoes ?? ''} />
      </div>
      {conflitoPapel && (
        <div style={{ margin: '0 0 12px' }}>
          <Aviso tipo="erro" texto={`⚠️ Este programa já tem um responsável pela contribuição (${responsavelAtual?.nome}). Sem transferir, este colaborador entra como agregado, sem custo.`} />
          <label style={{ display: 'flex', gap: 8, alignItems: 'flex-start', marginTop: 8, cursor: 'pointer' }}>
            <input type="checkbox" checked={transferir} onChange={(e) => setTransferir(e.target.checked)} style={{ width: 20, height: 20 }} />
            <span><b>Diretoria:</b> transferir a responsabilidade para este colaborador ({responsavelAtual?.nome} vira agregado, sem custo, e as cobranças em aberto dele são canceladas).</span>
          </label>
        </div>
      )}
      {papelSel === 'agregado' && programaSel && (
        <p style={{ fontSize: '0.88rem', color: 'var(--muted)' }}>
          Agregado: sem custo, sem carnê e sem notificação de contribuição.
          {responsavelAtual && responsavelAtual.id !== c?.id ? ` Responsável atual: ${responsavelAtual.nome}.` : ''}
        </p>
      )}
      <fieldset style={{ border: '1px solid var(--borda)', borderRadius: 10, padding: '10px 12px', margin: '0 0 12px' }}>
        <legend style={{ fontWeight: 700, color: 'var(--muted)', padding: '0 6px' }}>
          Programas dos quais participa (operador pode ter vários)
        </legend>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          {programas.map((prog) => (
            <label key={prog.id} style={{ display: 'flex', gap: 6, alignItems: 'center', padding: '6px 0' }}>
              <input
                type="checkbox"
                checked={programasMultiplos.includes(prog.id)}
                onChange={(e) => setProgramasMultiplos((atual) => e.target.checked
                  ? Array.from(new Set([...atual, prog.id]))
                  : atual.filter((x) => x !== prog.id))}
              />
              {prog.nome}
            </label>
          ))}
        </div>
      </fieldset>
      <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap', margin: '4px 0 12px' }}>
        {fotoUrl ? (
          <img src={fotoUrl} alt="Foto do colaborador" style={{ width: 72, height: 90, objectFit: 'cover', borderRadius: 8, border: '1px solid var(--borda)' }} />
        ) : (
          <span style={{ fontSize: '0.88rem', color: 'var(--muted)' }}>Sem foto no crachá.</span>
        )}
        <button type="button" className="btn btn-secundario" disabled={enviandoFoto} onClick={() => inputFotoRef.current?.click()}>
          {enviandoFoto ? 'Enviando…' : fotoUrl ? 'Trocar foto' : 'Enviar foto'}
        </button>
        <input
          ref={inputFotoRef}
          type="file"
          accept="image/*"
          style={{ display: 'none' }}
          onChange={async (e) => {
            const arquivo = e.target.files?.[0];
            e.target.value = '';
            if (arquivo) await enviarFoto(arquivo);
          }}
        />
      </div>
      <p style={{ fontSize: '0.85rem', color: 'var(--muted)' }}>
        O código do colaborador (ex.: R001) é gerado automaticamente no cadastro. Ele usa o código
        e o CPF para criar a senha no primeiro acesso.
      </p>
      <div className="salvar-fixo"><Botao disabled={salvando}>{salvando ? 'Salvando…' : 'Salvar colaborador'}</Botao></div>
    </form>
  );
}

/* ------------------------- Financeiro da Rádio ----------------------- */

function FinanceiroRadio({ aoAvisar, aoErro }: { aoAvisar: (t: string) => void; aoErro: (t: string) => void }) {
  const { sessao } = useAuth();
  const [todosLancamentos, setTodosLancamentos] = useState<RadioLancamento[]>([]);
  const [pagamentosRadio, setPagamentosRadio] = useState<RadioPagamento[]>([]);
  const [mes, setMes] = useState(new Date().toISOString().slice(0, 7));
  const [excluindo, setExcluindo] = useState<RadioLancamento | null>(null);
  const [editando, setEditando] = useState<RadioLancamento | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [apagando, setApagando] = useState(false);
  const [saldoInicial, setSaldoInicial] = useState(0);
  const [comprovantes, setComprovantes] = useState<ComprovanteFinanceiro[]>([]);
  const [modoExtrato, setModoExtrato] = useState<'detalhado' | 'simplificado'>('detalhado');
  const [filtroTipo, setFiltroTipo] = useState<'todas' | 'entrada' | 'saida'>('todas');
  const formRef = useRef<HTMLDivElement>(null);

  async function carregar() {
    try {
      const [l, s, pags] = await Promise.all([
        listRadioFinanceiro({}),
        saldoInicialRadio(`${mes}-01`),
        listRadioPagamentos({}).catch(() => [] as RadioPagamento[]),
      ]);
      setTodosLancamentos(l);
      setPagamentosRadio(pags);
      setSaldoInicial(s);
      listComprovantes('radio').then(setComprovantes).catch(() => undefined);
    } catch (e) {
      aoErro(e instanceof Error ? e.message : 'Erro ao listar o financeiro da rádio.');
    }
  }
  useEffect(() => { carregar(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [mes]);

  /** Ao clicar em Editar, rola a página até o formulário (que fica acima da
   * lista); sem isso parecia que o botão não fazia nada. */
  useEffect(() => {
    if (editando) formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [editando]);

  const lista = useMemo(() => todosLancamentos.filter((l) => l.data.slice(0, 7) === mes), [todosLancamentos, mes]);
  const totais = useMemo(() => {
    const entradas = lista.filter((l) => l.tipo === 'entrada').reduce((s, l) => s + l.valor, 0);
    const saidas = lista.filter((l) => l.tipo === 'saida').reduce((s, l) => s + l.valor, 0);
    return { entradas, saidas, saldo: entradas - saidas };
  }, [lista]);

  const saldoFinal = saldoInicial + totais.entradas - totais.saidas;

  /** Filtro da lista de lançamentos (só a exibição; totais e extrato usam o
   * mês inteiro para o saldo fechar). */
  const listaFiltrada = useMemo(() => {
    if (filtroTipo === 'todas') return lista;
    return lista.filter((l) => l.tipo === filtroTipo);
  }, [lista, filtroTipo]);

  /** Lançamentos em ordem cronológica, para o extrato com saldo corrido. */
  const extratoOrdenado = useMemo(() => {
    return [...lista].sort((a, b) =>
      a.data === b.data
        ? String(a.created_at ?? '').localeCompare(String(b.created_at ?? ''))
        : a.data.localeCompare(b.data),
    );
  }, [lista]);

  const saldosCorridos = useMemo(() => {
    let acumulado = saldoInicial;
    const mapa = new Map<string, number>();
    for (const l of extratoOrdenado) {
      acumulado += l.tipo === 'entrada' ? l.valor : -l.valor;
      mapa.set(l.id, acumulado);
    }
    return mapa;
  }, [extratoOrdenado, saldoInicial]);

  return (
    <div className="grade">
      <SecaoComprovante origem="radio" aoAvisar={aoAvisar} aoErro={aoErro} aoLancar={carregar} mostrarAcesso={false} />
      <div className="grade grade-3">
        <div className="cartao indicador destaque"><div className="valor">{brl(totais.entradas)}</div><div className="rotulo">Entradas no mês</div></div>
        <div className="cartao indicador erro"><div className="valor">{brl(totais.saidas)}</div><div className="rotulo">Saídas no mês</div></div>
        <div className="cartao indicador"><div className="valor">{brl(totais.saldo)}</div><div className="rotulo">Saldo no mês</div></div>
      </div>

      <FiltrosFinanceiro
        origem="radio"
        aoErro={aoErro}
        itens={[
          ...todosLancamentos.map((l): ItemFinanceiroFiltrado => ({
            id: `radio-${l.id}`, data: l.data, descricao: l.descricao,
            categoria: l.categoria || 'Sem categoria', tipo: l.tipo, valor: Number(l.valor),
            referencia: l.referencia, editavel: true,
            comprovanteUrl: comprovantes.find((c) => c.lancamento_id === l.id)?.url,
          })),
          ...pagamentosRadio.map((pg): ItemFinanceiroFiltrado => ({
            id: `doacao-${pg.id}`, data: String(pg.data_pagamento).slice(0, 10),
            descricao: `Doação voluntária de apresentador${pg.mensalidade?.competencia ? ` (${competenciaLabel(pg.mensalidade.competencia)})` : ''} — ${pg.forma}`,
            pessoa: pg.colaborador?.nome ?? 'Apresentador',
            categoria: 'Doações voluntárias de apresentadores', tipo: 'entrada', valor: Number(pg.valor),
          })),
        ]}
        aoEditar={(id) => {
          const l = todosLancamentos.find((x) => `radio-${x.id}` === id);
          if (l) { setEditando(l); setMes(l.data.slice(0, 7)); }
        }}
        aoExcluir={(id) => {
          const l = todosLancamentos.find((x) => `radio-${x.id}` === id);
          if (l) setExcluindo(l);
        }}
      />

      <div ref={formRef}>
      <Cartao titulo={editando ? 'Editar lançamento' : 'Novo lançamento'}>
        <form
          key={editando ? `editar-${editando.id}` : 'novo'}
          onSubmit={async (e) => {
            e.preventDefault();
            setSalvando(true);
            try {
              const form = e.currentTarget as HTMLFormElement;
              const fd = new FormData(form);
              const salvo = await saveRadioLancamento({
                id: editando?.id,
                tipo: String(fd.get('tipo')) as 'entrada' | 'saida',
                descricao: String(fd.get('descricao')),
                categoria: String(fd.get('categoria') || ''),
                valor: Number(fd.get('valor') || 0),
                data: String(fd.get('data')),
                referencia: String(fd.get('referencia') || ''),
                registrado_por: sessao?.nome ?? 'admin',
              });
              form.reset();
              setEditando(null);
              // Se a data do lançamento mudou de mês, mostra o mês dele para
              // o lançamento editado continuar visível na lista.
              const mesSalvo = salvo.data.slice(0, 7);
              if (mesSalvo !== mes) {
                setMes(mesSalvo);
              } else {
                await carregar();
              }
              aoAvisar(editando ? 'Lançamento atualizado com sucesso.' : 'Lançamento registrado com sucesso.');
            } catch (err) {
              aoErro(err instanceof Error ? err.message : 'Não foi possível registrar.');
            } finally {
              setSalvando(false);
            }
          }}
        >
          <div className="form-linha">
            <SelectCampo name="tipo" rotulo="Tipo" defaultValue={editando?.tipo ?? 'entrada'}>
              <option value="entrada">Entrada</option>
              <option value="saida">Saída</option>
            </SelectCampo>
            <Campo name="descricao" required rotulo="Descrição" placeholder="Ex.: Patrocínio, energia, manutenção" defaultValue={editando?.descricao ?? ''} />
            <Campo name="categoria" rotulo="Categoria" placeholder="Ex.: Patrocínio, Contas, Equipamento" defaultValue={editando?.categoria ?? ''} />
            <Campo name="valor" type="number" step="0.01" min="0.01" required rotulo="Valor (R$)" defaultValue={editando?.valor ?? ''} />
            <Campo name="data" type="date" required rotulo="Data" defaultValue={editando?.data ?? new Date().toISOString().slice(0, 10)} />
            <Campo name="referencia" rotulo="Referência" placeholder="Ex.: Nota fiscal, comprovante" defaultValue={editando?.referencia ?? ''} />
          </div>
          <div className="botoes">
            {editando && (
              <Botao type="button" variante="secundario" onClick={() => setEditando(null)}>Cancelar edição</Botao>
            )}
            <Botao disabled={salvando}>{salvando ? 'Registrando…' : (editando ? 'Salvar alterações' : 'Registrar lançamento')}</Botao>
          </div>
        </form>
      </Cartao>
      </div>

      <Cartao titulo="Lançamentos">
        <div className="form-linha">
          <Campo
            name="mes"
            type="month"
            rotulo="Mês"
            value={mes}
            onChange={(e) => setMes(e.target.value)}
          />
          <SelectCampo
            name="filtroTipo"
            rotulo="Tipo"
            value={filtroTipo}
            onChange={(e) => setFiltroTipo(e.target.value as 'todas' | 'entrada' | 'saida')}
          >
            <option value="todas">Todas</option>
            <option value="entrada">Entradas</option>
            <option value="saida">Saídas</option>
          </SelectCampo>
        </div>
        {listaFiltrada.length === 0 ? (
          <p>
            {filtroTipo === 'todas'
              ? 'Nenhum lançamento neste mês.'
              : filtroTipo === 'entrada'
                ? 'Nenhuma entrada neste mês.'
                : 'Nenhuma saída neste mês.'}
          </p>
        ) : (
          <div className="tabela-wrap">
            <table className="tabela">
              <thead>
                <tr><th>Data</th><th>Descrição</th><th>Categoria</th><th>Tipo</th><th>Valor</th><th></th></tr>
              </thead>
              <tbody>
                {listaFiltrada.map((l) => (
                  <tr key={l.id}>
                    <td>{formatarData(l.data)}</td>
                    <td>{l.descricao}{comprovantes.filter((c) => c.lancamento_id === l.id).map((c) => (<> <a key={c.id} href={c.url} target="_blank" rel="noreferrer">🧾 comprovante</a></>))}</td>
                    <td>{l.categoria || '—'}</td>
                    <td>
                      <span className={`etiqueta ${l.tipo === 'entrada' ? 'etiqueta-ativo' : 'etiqueta-atrasado'}`}>
                        {l.tipo === 'entrada' ? 'Entrada' : 'Saída'}
                      </span>
                    </td>
                    <td>{brl(l.valor)}</td>
                    <td>
                      <button className="btn btn-fantasma-escuro" onClick={() => setEditando(l)}>Editar</button>{' '}
                      <button className="btn btn-perigo" onClick={() => setExcluindo(l)}>Excluir</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Cartao>

      <Cartao titulo={`Extrato do mês — ${competenciaLabel(mes)}`}>
        <div className="impressao">
          <div style={{ textAlign: 'center' }}>
            <img src="/logo-nordeste.png" alt="Logomarca da Rádio Nordeste FM 104,9" style={{ maxWidth: 240, width: '100%' }} />
            <h2 style={{ margin: '8px 0 2px' }}>
              {modoExtrato === 'simplificado'
                ? 'Relatório simplificado — Rádio Nordeste FM 104,9'
                : 'Extrato — Rádio Nordeste FM 104,9'}
            </h2>
            <p style={{ margin: 0 }}>{competenciaLabel(mes)}</p>
          </div>
          {modoExtrato === 'simplificado' ? (
            /* Relatório simplificado: só os totais do mês, sem detalhar
               nenhuma entrada ou saída. */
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
              {lista.length === 0 ? (
                <p>Sem lançamentos neste mês.</p>
              ) : (
                <div className="tabela-wrap">
                  <table className="tabela">
                    <thead>
                      <tr><th>Data</th><th>Descrição</th><th>Categoria</th><th>Referência</th><th>Tipo</th><th>Valor</th><th>Saldo</th></tr>
                    </thead>
                    <tbody>
                      {extratoOrdenado.map((l) => (
                        <tr key={l.id}>
                          <td>{formatarData(l.data)}</td>
                          <td>{l.descricao}</td>
                          <td>{l.categoria || '—'}</td>
                          <td>{l.referencia || '—'}</td>
                          <td>{l.tipo === 'entrada' ? 'Entrada' : 'Saída'}</td>
                          <td>{brl(l.valor)}</td>
                          <td>{brl(saldosCorridos.get(l.id) ?? 0)}</td>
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
          <p style={{ fontSize: '0.85rem' }}>Emitido em {formatarData(new Date().toISOString().slice(0, 10))}. Relatório financeiro assinado digitalmente por José Maurício Evaristo da Silva, presidente da AMARBN — baixe o PDF assinado com QR Code nos filtros acima ou na prestação de contas.</p>
        </div>
        <div className="acoes" style={{ marginTop: 12 }}>
          <Botao
            onClick={() => {
              setModoExtrato('detalhado');
              setTimeout(() => window.print(), 120);
            }}
          >
            Imprimir extrato detalhado
          </Botao>
          <Botao
            variante="secundario"
            onClick={() => {
              setModoExtrato('simplificado');
              setTimeout(() => window.print(), 120);
            }}
          >
            Imprimir relatório simplificado
          </Botao>
        </div>
      </Cartao>

      {excluindo && (
        <Modal titulo="Excluir lançamento?" aoFechar={() => setExcluindo(null)}>
          <p>
            O lançamento <strong>{excluindo.descricao}</strong> ({brl(excluindo.valor)}) será
            excluído do financeiro da rádio. Não é possível desfazer.
          </p>
          <div className="botoes">
            <Botao variante="secundario" onClick={() => setExcluindo(null)}>Cancelar</Botao>
            <button
              className="btn btn-perigo"
              disabled={apagando}
              onClick={async () => {
                setApagando(true);
                try {
                  await deleteRadioLancamento(excluindo.id);
                  setExcluindo(null);
                  await carregar();
                  aoAvisar('Lançamento excluído com sucesso.');
                } catch (e) {
                  aoErro(e instanceof Error ? e.message : 'Erro ao excluir lançamento.');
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

/* --------------------- Pagamentos de colaboradores ------------------- */

function PagamentosRadio({ aoAvisar, aoErro }: { aoAvisar: (t: string) => void; aoErro: (t: string) => void }) {
  const { sessao } = useAuth();
  const [colaboradores, setColaboradores] = useState<RadioColaborador[]>([]);
  const [pagamentos, setPagamentos] = useState<RadioPagamento[]>([]);
  const [busca, setBusca] = useState('');
  const [colaboradorId, setColaboradorId] = useState('');
  const [mensalidades, setMensalidades] = useState<RadioMensalidade[]>([]);
  const [competencia, setCompetencia] = useState(competenciaAtual());
  const [valor, setValor] = useState('');
  const [dataPagamento, setDataPagamento] = useState(new Date().toISOString().slice(0, 10));
  const [forma, setForma] = useState<'dinheiro' | 'pix' | 'transferencia'>('pix');
  const [observacao, setObservacao] = useState('');
  const [registrando, setRegistrando] = useState(false);
  const [excluindo, setExcluindo] = useState<RadioPagamento | null>(null);
  const [editando, setEditando] = useState<RadioPagamento | null>(null);
  const [apagando, setApagando] = useState(false);

  const colaborador = colaboradores.find((c) => c.id === colaboradorId) ?? null;
  const doMes = mensalidades.find((m) => m.competencia === competencia) ?? null;
  const pendentes = mensalidades.filter((m) => m.situacao !== 'pago');
  const filtrados = colaboradores.filter((c) =>
    !busca.trim() || `${c.nome} ${c.codigo}`.toLowerCase().includes(busca.trim().toLowerCase()));
  const ehOperador = Boolean(colaborador?.cargo && /operador/i.test(colaborador.cargo));
  const ehAgregado = Boolean(colaborador && colaborador.papel_programa !== 'responsavel');

  async function carregarPagamentos() {
    try { setPagamentos(await listRadioPagamentos({})); }
    catch (e) { aoErro(e instanceof Error ? e.message : 'Erro ao listar doações.'); }
  }
  async function carregarMensalidades(id: string) {
    try { setMensalidades(await listRadioMensalidades({ colaboradorId: id })); }
    catch { /* mantém a lista atual */ }
  }

  useEffect(() => {
    listRadioColaboradores().then(setColaboradores).catch(() => undefined);
    carregarPagamentos();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (!colaboradorId) { setMensalidades([]); return; }
    carregarMensalidades(colaboradorId);
    const c = colaboradores.find((x) => x.id === colaboradorId);
    if (c?.valor_mensalidade) setValor(Number(c.valor_mensalidade).toFixed(2));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [colaboradorId]);
  useEffect(() => {
    if (doMes && doMes.situacao !== 'pago') setValor(Number(doMes.valor).toFixed(2));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [competencia, mensalidades.length]);

  /** Diretoria confirmou que o Pix da doação caiu: dá baixa e registra;
   * o recibo da doação voluntária só então fica liberado ao apresentador. */
  async function confirmarRecebimento(c: ConfirmacaoPagamento) {
    const lista = await listRadioMensalidades({ colaboradorId: c.pessoa_id });
    const m = lista.find((x) => x.id === c.mensalidade_id);
    if (!m) throw new Error('Competência da confirmação não encontrada.');
    if (m.situacao === 'pago') return; // já baixada: só marca a confirmação
    await registrarPagamentoRadio(m, 'pix', sessao?.nome ?? 'admin');
    await registrarLog(sessao?.usuarioId ?? null, 'confirmacao_pagamento_radio', `Recebimento confirmado de ${c.nome} (${c.identificacao}) — doação voluntária de ${competenciaLabel(c.competencia)}, ${brl(c.valor)}; recibo liberado`);
  }

  return (
    <div className="grade">
      <ConfirmacoesPendentesAdmin
        origem="radio"
        titulo="Confirmações de Pix dos apresentadores"
        nomeDecisor={sessao?.nome ?? 'Diretoria da Rádio'}
        aoConfirmarRecebimento={confirmarRecebimento}
        aoAvisar={aoAvisar}
        aoErro={aoErro}
        aoMudar={async () => {
          await carregarPagamentos();
          if (colaboradorId) await carregarMensalidades(colaboradorId);
        }}
      />
      <Cartao titulo="⬇️ Baixa manual de contribuição do colaborador paga fora do portal">
        <p style={{ marginTop: 0, color: 'var(--muted)', fontSize: '0.9rem' }}>
          Para qualquer colaborador cadastrado que pagou a doação mensal do programa e não
          comunicou pelo portal: selecione o colaborador, o mês, o valor, a data e a forma. A baixa permitirá a emissão do recibo da contribuição voluntária na área do colaborador. Se o mês ainda não tiver
          competência lançada, ela será criada no ato do registro.
        </p>
        <div className="form-linha">
          <Campo rotulo="Buscar colaborador" placeholder="Nome ou código…" value={busca} onChange={(e) => setBusca(e.target.value)} />
          <SelectCampo rotulo="Colaborador" value={colaboradorId} onChange={(e) => setColaboradorId(e.target.value)}>
            <option value="">Selecione…</option>
            {filtrados.map((c) => (
              <option key={c.id} value={c.id}>{c.codigo} — {c.nome}{c.programa?.nome ? ` (${c.programa.nome})` : ''} — {ROTULOS_PAPEL_PROGRAMA[c.papel_programa ?? 'sem_custo']}</option>
            ))}
          </SelectCampo>
          <Campo rotulo="Mês da doação" type="month" value={competencia} onChange={(e) => setCompetencia(e.target.value)} />
          <Campo rotulo="Valor pago (R$)" type="number" min="0" step="0.01" value={valor} onChange={(e) => setValor(e.target.value)} />
          <Campo rotulo="Data do pagamento" type="date" value={dataPagamento} onChange={(e) => setDataPagamento(e.target.value)} />
          <SelectCampo rotulo="Forma de pagamento" value={forma} onChange={(e) => setForma(e.target.value as typeof forma)}>
            <option value="pix">Pix</option>
            <option value="dinheiro">Dinheiro</option>
            <option value="transferencia">Transferência</option>
          </SelectCampo>
          <Campo rotulo="Observação" value={observacao} onChange={(e) => setObservacao(e.target.value)} placeholder="Ex.: pagou em espécie na rádio" />
        </div>
        {colaborador && (
          <Aviso
            tipo={ehOperador || ehAgregado || doMes?.situacao === 'pago' ? 'erro' : 'info'}
            texto={ehOperador
              ? `⚠️ ${colaborador.nome} é operador de áudio e não tem contribuição; a remuneração dele fica na aba Remunerações.`
              : ehAgregado
                ? `⚠️ ${colaborador.nome} é agregado do programa, sem custo. A contribuição é só do responsável${colaborador.responsavel_programa_nome ? ` (${colaborador.responsavel_programa_nome})` : ''}; selecione o responsável para dar a baixa.`
              : doMes?.situacao === 'pago'
                ? `⚠️ ${competenciaLabel(competencia)} já está PAGO para ${colaborador.nome}. Para corrigir, exclua o pagamento anterior na lista abaixo.`
                : doMes
                  ? `${competenciaLabel(competencia)} está ${doMes.situacao} (${brl(doMes.valor)}, vence ${formatarData(doMes.vencimento)}). A baixa manual registrará a quitação da competência e permitirá a emissão do recibo ao colaborador.`
                  : `${competenciaLabel(competencia)} ainda não tem competência lançada para ${colaborador.nome}; ela será criada e baixada com o valor informado.`}
          />
        )}
        {colaborador && pendentes.length > 0 && (
          <p style={{ fontSize: '0.88rem', color: 'var(--muted)' }}>
            Meses em aberto de {colaborador.nome}:{' '}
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
          disabled={!colaborador || ehOperador || ehAgregado || !competencia || !(Number(valor) > 0) || !dataPagamento || doMes?.situacao === 'pago' || registrando}
          onClick={async () => {
            if (!colaborador) return;
            setRegistrando(true);
            try {
              await baixarDoacaoManualRadio({
                colaborador, competencia, valor: Number(valor), dataPagamento, forma,
                observacao: observacao.trim() || undefined,
                registradoPor: sessao?.nome ?? 'admin',
              });
              aoAvisar(`Baixa manual registrada para ${colaborador.nome} (${competenciaLabel(competencia)}). O recibo da doação voluntária já aparece para ele.`);
              await registrarLog(sessao?.usuarioId ?? null, 'baixa_manual_radio', `Baixa manual de ${colaborador.nome} (${colaborador.codigo}) — doação voluntária de ${competenciaLabel(competencia)}, ${brl(Number(valor))} (${forma}), pago em ${formatarData(dataPagamento)}`);
              await carregarPagamentos();
              await carregarMensalidades(colaborador.id);
              setObservacao('');
            } catch (e) {
              aoErro(e instanceof Error ? e.message : 'Não foi possível registrar a baixa.');
            } finally { setRegistrando(false); }
          }}
        >
          {registrando ? 'Registrando…' : 'Dar baixa manual e liberar recibo'}
        </Botao>
      </Cartao>

      <Cartao titulo="Doações voluntárias registradas">
        {pagamentos.length === 0 ? (
          <p>Nenhuma doação voluntária registrada ainda.</p>
        ) : (
          <div className="tabela-wrap">
            <table className="tabela">
              <thead>
                <tr><th>Data</th><th>Colaborador</th><th>Competência</th><th>Forma</th><th>Valor</th><th>Registrado por</th><th></th></tr>
              </thead>
              <tbody>
                {pagamentos.map((p) => (
                  <tr key={p.id}>
                    <td>{formatarData(p.data_pagamento)}</td>
                    <td>{p.colaborador?.nome ?? '—'} ({p.colaborador?.codigo ?? ''})</td>
                    <td>{p.mensalidade ? competenciaLabel(p.mensalidade.competencia) : '—'}</td>
                    <td>{p.forma}</td>
                    <td>{brl(p.valor)}</td>
                    <td>{p.registrado_por || '—'}</td>
                    <td>
                      <button
                        className="btn btn-fantasma-escuro"
                        onClick={() => {
                          const colab = colaboradores.find((c) => c.id === p.colaborador_id);
                          gerarReciboDoacaoVoluntariaPdf({
                            nome: p.colaborador?.nome ?? colab?.nome ?? '—',
                            cpf: p.colaborador?.cpf ?? colab?.cpf,
                            codigo: p.colaborador?.codigo ?? colab?.codigo ?? '',
                            cargo: p.colaborador?.cargo ?? colab?.cargo,
                            programa: colab?.programa?.nome,
                            valor: p.valor,
                            competencia: p.mensalidade?.competencia ?? formatarData(p.data_pagamento),
                            dataPagamento: p.data_pagamento,
                            forma: p.forma,
                          });
                        }}
                      >
                        Recibo
                      </button>{' '}
                      <button className="btn btn-fantasma-escuro" onClick={() => setEditando(p)}>Editar</button>{' '}
                      <button className="btn btn-perigo" onClick={() => setExcluindo(p)}>Excluir</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p style={{ fontSize: '0.85rem', color: 'var(--muted)' }}>
          Editar uma doação: exclua a baixa (a competência volta para pendente) e faça a
          nova baixa manual com os dados corretos.
        </p>
      </Cartao>

      {editando && (
        <Modal titulo="Editar doação registrada" aoFechar={() => setEditando(null)}>
          <p>
            Doação de <strong>{brl(editando.valor)}</strong> de {editando.colaborador?.nome ?? 'colaborador'}
            {editando.mensalidade ? ` (${competenciaLabel(editando.mensalidade.competencia)})` : ''},
            em {formatarData(editando.data_pagamento)} via {editando.forma}.
          </p>
          <p>Para corrigir valor, data ou forma: exclua esta baixa e registre a baixa manual
          novamente com os dados certos — o recibo é regerado para o colaborador.</p>
          <div className="botoes">
            <Botao variante="secundario" onClick={() => setEditando(null)}>Fechar</Botao>
            <button className="btn btn-perigo" onClick={() => { setExcluindo(editando); setEditando(null); }}>
              Excluir para refazer
            </button>
          </div>
        </Modal>
      )}

      {excluindo && (
        <Modal titulo="Excluir doação registrada?" aoFechar={() => setExcluindo(null)}>
          <p>
            A doação voluntária de <strong>{brl(excluindo.valor)}</strong> de{' '}
            {excluindo.colaborador?.nome ?? 'colaborador'}
            {excluindo.mensalidade ? ` (${competenciaLabel(excluindo.mensalidade.competencia)})` : ''} será
            excluída e a competência voltará para 'pendente'. Não é possível desfazer.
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
                  await deleteRadioPagamento(alvo.id);
                  setExcluindo(null);
                  await carregarPagamentos();
                  if (colaboradorId) await carregarMensalidades(colaboradorId);
                  aoAvisar('Doação excluída. A competência voltou para pendente.');
                } catch (e) {
                  aoErro(e instanceof Error ? e.message : 'Erro ao excluir doação.');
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

/* ------------------------- Prestação de contas ----------------------- */
/* Igual à da AMARBN (correção de Alex, 14/12/2026): GLOBAL é a que vai
 * para a associação — entradas - saídas = saldo, mês a mês, 1º semestre,
 * 2º semestre ou ano todo, só valores cheios, SEM lista. DETALHADA é só
 * acompanhamento interno — lançamentos (mensal ou anual) + lista de
 * apresentadores adimplentes x inadimplentes em folha A4 anexa. */

interface ItemListaApresentadores {
  nome: string;
  codigo: string;
  vencidas: number;
  /** Parcelas em aberto no total (vencidas + a vencer) — Alex, 17/12/2026. */
  abertas: number;
  desdeCompetencia: string;
}

interface DadosListaApresentadores {
  emitidoEm: string;
  adimplentes: ItemListaApresentadores[];
  inadimplentes: ItemListaApresentadores[];
  foraDaLista: number;
}

/** Apresentadores (operador de áudio fora) com cadastro ativo, separados
 * pela doação voluntária: sem vencida em aberto = adimplente; 1+ vencida
 * = inadimplente, com quantidade e desde quando. */
async function montarListaApresentadores(): Promise<DadosListaApresentadores> {
  const [colaboradores, mensalidades] = await Promise.all([
    listRadioColaboradores(''),
    listRadioMensalidades({}),
  ]);
  const hoje = new Date().toISOString().slice(0, 10);
  const porColaborador = new Map<string, RadioMensalidade[]>();
  mensalidades.forEach((m) => {
    const lista = porColaborador.get(m.colaborador_id) ?? [];
    lista.push(m);
    porColaborador.set(m.colaborador_id, lista);
  });
  const adimplentes: ItemListaApresentadores[] = [];
  const inadimplentes: ItemListaApresentadores[] = [];
  let foraDaLista = 0;
  colaboradores.forEach((c) => {
    if (c.papel_programa !== 'responsavel' || c.situacao !== 'ativo') { foraDaLista += 1; return; }
    const suas = porColaborador.get(c.id) ?? [];
    const vencidas = contribuicoesVencidasEmAberto(suas);
    const maisAntiga = suas
      .filter((m) => m.situacao !== 'pago' && m.vencimento < hoje)
      .sort((x, y) => x.vencimento.localeCompare(y.vencimento))[0];
    const item: ItemListaApresentadores = {
      nome: c.nome, codigo: c.codigo, vencidas,
      abertas: suas.filter((m) => m.situacao !== 'pago').length,
      desdeCompetencia: maisAntiga?.competencia ?? '',
    };
    (vencidas > 0 ? inadimplentes : adimplentes).push(item);
  });
  const porNome = (x: ItemListaApresentadores, y: ItemListaApresentadores) => x.nome.localeCompare(y.nome, 'pt-BR');
  adimplentes.sort(porNome);
  inadimplentes.sort(porNome);
  return {
    emitidoEm: formatarDataHora(new Date().toISOString()),
    adimplentes, inadimplentes, foraDaLista,
  };
}

const MESES_PRESTACAO_RADIO = [
  'janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
  'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro',
];

function PrestacaoContas({ aoErro }: { aoErro: (t: string) => void }) {
  const [periodoGlobal, setPeriodoGlobal] = useState<'sem1' | 'sem2' | 'ano'>('sem1');
  const [periodoDetalhado, setPeriodoDetalhado] = useState<'mes' | 'ano'>('mes');
  const [mes, setMes] = useState(new Date().toISOString().slice(0, 7));
  const [ano, setAno] = useState(new Date().getFullYear());
  const [detalhado, setDetalhado] = useState(false);
  const [lancamentos, setLancamentos] = useState<RadioLancamento[]>([]);
  const [saldoInicial, setSaldoInicial] = useState(0);
    const [listaApresentadores, setListaApresentadores] = useState<DadosListaApresentadores | null>(null);
  const [erroLista, setErroLista] = useState('');
  const [carregando, setCarregando] = useState(false);
  const [previa, setPrevia] = useState(false);
  const [gerando, setGerando] = useState(false);

  const anual = detalhado ? periodoDetalhado === 'ano' : periodoGlobal === 'ano';
  const mesesDoPeriodo = !detalhado && periodoGlobal === 'sem1'
    ? [0, 1, 2, 3, 4, 5]
    : !detalhado && periodoGlobal === 'sem2'
      ? [6, 7, 8, 9, 10, 11]
      : [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
  const periodoRotulo = detalhado
    ? (anual ? `ano de ${ano} (janeiro a dezembro)` : competenciaLabel(mes))
    : periodoGlobal === 'sem1'
      ? `1º semestre de ${ano} (janeiro a junho)`
      : periodoGlobal === 'sem2'
        ? `2º semestre de ${ano} (julho a dezembro)`
        : `ano de ${ano} (janeiro a dezembro)`;
  const rotuloTotal = anual ? 'TOTAL DO ANO' : 'TOTAL DO SEMESTRE';

  async function carregar() {
    setCarregando(true);
    try {
      const chavesPeriodo = new Set(mesesDoPeriodo.map((i) => `${ano}-${String(i + 1).padStart(2, '0')}`));
      const [lista, inicial] = detalhado && !anual
        ? await Promise.all([
          listRadioFinanceiro({ mes }),
          saldoInicialRadio(`${mes}-01`),
        ])
        : await Promise.all([
          listRadioFinanceiro({}).then((todos) =>
            todos.filter((l) => chavesPeriodo.has(String(l.data).slice(0, 7)))),
          saldoInicialRadio(`${ano}-${String(mesesDoPeriodo[0] + 1).padStart(2, '0')}-01`),
        ]);
      setLancamentos([...lista].sort((a, b) => a.data.localeCompare(b.data)));
      setSaldoInicial(inicial);
      // A lista de apresentadores acompanha as duas: na DETALHADA vai em
      // folha anexa; na GLOBAL (para a associação) o PDF da prestação
      // segue só com os valores e a lista sai como SEGUNDO PDF separado
      // (Alex, 14/12/2026 01:08).
      try {
        setListaApresentadores(await montarListaApresentadores());
        setErroLista('');
      } catch (e) {
        setListaApresentadores(null);
        setErroLista(e instanceof Error ? e.message : 'Não foi possível montar a lista de apresentadores.');
      }
    } catch (e) {
      aoErro(e instanceof Error ? e.message : 'Erro ao gerar a prestação de contas.');
    } finally { setCarregando(false); }
  }
  useEffect(() => { carregar(); /* eslint-disable-next-line */ }, [periodoGlobal, periodoDetalhado, mes, ano, detalhado]);

  const entradas = lancamentos.filter((l) => l.tipo === 'entrada').reduce((s, l) => s + Number(l.valor), 0);
  const saidas = lancamentos.filter((l) => l.tipo === 'saida').reduce((s, l) => s + Number(l.valor), 0);
  const saldoFinal = saldoInicial + entradas - saidas;

  /** Global: valores cheios mês a mês do semestre/ano escolhido. */
  const mesesPeriodo = useMemo(() => mesesDoPeriodo.map((i) => {
    const nomeMes = MESES_PRESTACAO_RADIO[i];
    const chave = `${ano}-${String(i + 1).padStart(2, '0')}`;
    const doMes = lancamentos.filter((l) => String(l.data).slice(0, 7) === chave);
    const entradasMes = doMes.filter((l) => l.tipo === 'entrada').reduce((s, l) => s + Number(l.valor), 0);
    const saidasMes = doMes.filter((l) => l.tipo === 'saida').reduce((s, l) => s + Number(l.valor), 0);
    return { chave, rotulo: `${nomeMes}/${ano}`, entradas: entradasMes, saidas: saidasMes, saldo: entradasMes - saidasMes };
  }), [ano, lancamentos, periodoGlobal]);

  async function gerarPdf(): Promise<{ blob: Blob; nome: string }> {
    const blob = await gerarPrestacaoContasPdf({
      mesRotulo: competenciaLabel(mes),
      periodoRotulo,
      tipoPeriodo: detalhado ? (anual ? 'anual' : 'mensal') : (anual ? 'anual' : 'semestral'),
      rotuloTotal,
      detalhado, saldoInicial, entradas, saidas, saldoFinal,
      lancamentos,
      meses: !detalhado ? mesesPeriodo : undefined,
      listaApresentadores: detalhado && listaApresentadores ? {
        emitidoEm: listaApresentadores.emitidoEm,
        adimplentes: listaApresentadores.adimplentes.map((a) => ({ nome: a.nome, identificacao: a.codigo, abertas: a.abertas })),
        inadimplentes: listaApresentadores.inadimplentes.map((a) => ({
          nome: a.nome, identificacao: a.codigo,
          vencidas: a.vencidas, desdeCompetencia: a.desdeCompetencia, abertas: a.abertas,
        })),
        foraDaLista: listaApresentadores.foraDaLista,
      } : undefined,
    });
    return {
      blob,
      nome: detalhado
        ? `prestacao-de-contas-detalhada-${anual ? `anual-${ano}` : mes}.pdf`
        : `prestacao-de-contas-global-${periodoGlobal === 'ano' ? `anual-${ano}` : `${ano}-${periodoGlobal === 'sem1' ? '1' : '2'}semestre`}.pdf`,
    };
  }

  function baixarBlob(blob: Blob, nome: string) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = nome; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  /** Segundo documento (Alex, 14/12/2026 01:08): PDF separado só com a
   * lista de apresentadores adimplentes e inadimplentes. Na global, o
   * PDF da prestação continua só com os valores. */
  async function gerarPdfLista(): Promise<{ blob: Blob; nome: string }> {
    if (!listaApresentadores) throw new Error('A lista de apresentadores ainda não foi montada.');
    const blob = await gerarListaApresentadoresRadioPdf({
      emitidoEm: listaApresentadores.emitidoEm,
      adimplentes: listaApresentadores.adimplentes.map((a) => ({ nome: a.nome, identificacao: a.codigo, abertas: a.abertas })),
      inadimplentes: listaApresentadores.inadimplentes.map((a) => ({
        nome: a.nome, identificacao: a.codigo,
        vencidas: a.vencidas, desdeCompetencia: a.desdeCompetencia, abertas: a.abertas,
      })),
      foraDaLista: listaApresentadores.foraDaLista,
    });
    return {
      blob,
      nome: detalhado
        ? `lista-adimplentes-inadimplentes-apresentadores-${anual ? `anual-${ano}` : mes}.pdf`
        : `lista-adimplentes-inadimplentes-apresentadores-${periodoGlobal === 'ano' ? `anual-${ano}` : `${ano}-${periodoGlobal === 'sem1' ? '1' : '2'}semestre`}.pdf`,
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
      if (qual !== 'prestacao' && listaApresentadores) {
        const { blob, nome } = await gerarPdfLista();
        arquivos.push(new File([blob], nome, { type: 'application/pdf' }));
      }
      const texto = `Prestação de contas ${detalhado ? 'detalhada (acompanhamento interno)' : 'global (valores globais)'} da Rádio Nordeste FM 104,9 — ${periodoRotulo}: entradas ${brl(entradas)}, saídas ${brl(saidas)}, saldo ${brl(detalhado ? saldoFinal : entradas - saidas)}.${listaApresentadores ? ` Acompanha a lista de apresentadores: ${listaApresentadores.adimplentes.length} adimplentes e ${listaApresentadores.inadimplentes.length} inadimplentes.` : ''}`;
      if (arquivos.length > 0 && navigator.canShare?.({ files: arquivos })) {
        await navigator.share({ files: arquivos, title: 'Prestação de contas — Rádio Nordeste FM', text: texto });
      } else {
        // Sem compartilhamento de arquivos: baixa os PDFs e abre o WhatsApp.
        for (const arquivo of arquivos) baixarBlob(arquivo, arquivo.name);
        window.open(`https://wa.me/?text=${encodeURIComponent(texto + ' (PDFs baixados neste aparelho, anexe na conversa.)')}`, '_blank');
      }
    } catch (e) {
      if ((e as Error)?.name !== 'AbortError') aoErro('Não foi possível compartilhar. Baixe os PDFs e envie pelo WhatsApp.');
    } finally { setGerando(false); }
  }

  const secaoLista = (titulo: string, itens: ItemListaApresentadores[], inadimplente: boolean) => (
    <div style={{ flex: '1 1 220px', minWidth: 0 }}>
      <h4 style={{ margin: '8px 0 6px', color: inadimplente ? 'var(--erro)' : '#2e7d32' }}>
        {titulo} ({itens.length})
      </h4>
      {itens.length === 0 ? (
        <p style={{ fontSize: '0.88rem', color: 'var(--muted)' }}>Nenhum apresentador nesta situação.</p>
      ) : (
        <ol style={{ margin: 0, paddingLeft: 22, fontSize: '0.88rem', lineHeight: 1.5 }}>
          {itens.map((a) => (
            <li key={a.codigo}>
              {a.nome} <span style={{ color: 'var(--muted)' }}>({a.codigo})</span>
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

  const tabelaMeses = (
    <div className="tabela-wrap" style={{ marginTop: 12 }}>
      <table className="tabela">
        <thead><tr><th>Mês</th><th>Entradas</th><th>Saídas</th><th>Saldo</th></tr></thead>
        <tbody>
          {mesesPeriodo.map((m) => (
            <tr key={m.chave}>
              <td>{m.rotulo}</td><td>{brl(m.entradas)}</td><td>{brl(m.saidas)}</td><td>{brl(m.saldo)}</td>
            </tr>
          ))}
          <tr>
            <td><b>{rotuloTotal}</b></td>
            <td><b>{brl(entradas)}</b></td>
            <td><b>{brl(saidas)}</b></td>
            <td><b>{brl(entradas - saidas)}</b></td>
          </tr>
        </tbody>
      </table>
    </div>
  );

  return (
    <div className="grade">
      <Cartao titulo="Emitir prestação de contas — Rádio Nordeste FM 104,9">
        <p style={{ marginTop: 0, fontSize: '0.9rem', color: 'var(--muted)' }}>
          A <b>global</b> é a prestação para levar à associação: entradas - saídas = saldo,
          mês a mês, no 1º semestre, 2º semestre ou ano todo, só valores cheios no PDF da
          prestação, acompanhada de um segundo PDF separado com a lista de apresentadores
          adimplentes e inadimplentes. A{' '}
          <b>detalhada</b> é só para acompanhamento interno: lançamentos do mês ou do ano e,
          junto, a lista de apresentadores adimplentes e inadimplentes da doação voluntária.
        </p>
        <div className="form-linha">
          <SelectCampo rotulo="Tipo de relatório" value={detalhado ? 'detalhado' : 'global'} onChange={(e) => setDetalhado(e.target.value === 'detalhado')}>
            <option value="global">Global — para levar à associação</option>
            <option value="detalhado">Detalhada — acompanhamento interno</option>
          </SelectCampo>
          {detalhado ? (
            <SelectCampo rotulo="Período" value={periodoDetalhado} onChange={(e) => setPeriodoDetalhado(e.target.value as 'mes' | 'ano')}>
              <option value="mes">Mês</option>
              <option value="ano">Ano todo</option>
            </SelectCampo>
          ) : (
            <SelectCampo rotulo="Período" value={periodoGlobal} onChange={(e) => setPeriodoGlobal(e.target.value as 'sem1' | 'sem2' | 'ano')}>
              <option value="sem1">1º semestre (janeiro a junho)</option>
              <option value="sem2">2º semestre (julho a dezembro)</option>
              <option value="ano">Ano todo (janeiro a dezembro)</option>
            </SelectCampo>
          )}
          {detalhado && !anual ? (
            <Campo name="mes" type="month" rotulo="Mês de referência" value={mes} onChange={(e) => setMes(e.target.value)} />
          ) : (
            <Campo rotulo="Ano" type="number" min={2020} max={2100} value={ano}
              onChange={(e) => setAno(Number(e.target.value) || new Date().getFullYear())} />
          )}
        </div>
        {carregando ? <p>Carregando…</p> : (
          <>
            {detalhado ? (
              <div className="grade grade-4">
                <div className="cartao indicador"><div className="valor">{brl(saldoInicial)}</div><div className="rotulo">Saldo inicial</div></div>
                <div className="cartao indicador destaque"><div className="valor">{brl(entradas)}</div><div className="rotulo">{anual ? 'Entradas no ano' : 'Entradas no mês'}</div></div>
                <div className="cartao indicador erro"><div className="valor">{brl(saidas)}</div><div className="rotulo">{anual ? 'Saídas no ano' : 'Saídas no mês'}</div></div>
                <div className="cartao indicador"><div className="valor">{brl(saldoFinal)}</div><div className="rotulo">Saldo final</div></div>
              </div>
            ) : (
              <div className="grade grade-3">
                <div className="cartao indicador destaque"><div className="valor">{brl(entradas)}</div><div className="rotulo">Entradas no período</div></div>
                <div className="cartao indicador erro"><div className="valor">{brl(saidas)}</div><div className="rotulo">Saídas no período</div></div>
                <div className="cartao indicador"><div className="valor">{brl(entradas - saidas)}</div><div className="rotulo">Saldo (entradas - saídas)</div></div>
              </div>
            )}
            {!detalhado && tabelaMeses}
            {listaApresentadores && (
              <p style={{ fontSize: '0.9rem', margin: '10px 0 0' }}>
                Apresentadores: ✅ <b>{listaApresentadores.adimplentes.length} adimplentes</b> • ⚠️{' '}
                <b>{listaApresentadores.inadimplentes.length} inadimplentes</b> (lista completa na
                prévia{detalhado ? ' e em folha anexa ao PDF' : ' e em segundo PDF separado'}).
              </p>
            )}
            <div className="acoes" style={{ marginTop: 12 }}>
              <Botao onClick={() => setPrevia(true)}>Emitir prestação de contas (ver prévia)</Botao>
            </div>
          </>
        )}
      </Cartao>

      {previa && (
        <Modal titulo="Prévia da prestação de contas" aoFechar={() => setPrevia(false)}>
          <div style={{ textAlign: 'center' }}>
            <img src="/logo-nordeste.png" alt="Logomarca da Rádio Nordeste FM 104,9" style={{ maxWidth: 220, width: '100%' }} />
            <h3 style={{ margin: '8px 0 2px' }}>
              {detalhado
                ? `Prestação de Contas ${anual ? 'Anual ' : ''}Detalhada — acompanhamento interno`
                : `Prestação de Contas ${anual ? 'Anual' : 'Semestral'} — Valores Globais`}
            </h3>
            <p style={{ margin: 0 }}>Rádio Nordeste FM 104,9 • {periodoRotulo}</p>
          </div>
          {detalhado && (
            lancamentos.length === 0 ? <p>{anual ? 'Sem lançamentos neste ano.' : 'Sem lançamentos neste mês.'}</p> : (
              <div className="tabela-wrap" style={{ marginTop: 12 }}>
                <table className="tabela">
                  <thead><tr><th>Data</th><th>Descrição</th><th>Tipo</th><th>Valor</th></tr></thead>
                  <tbody>
                    {lancamentos.map((l) => (
                      <tr key={l.id}>
                        <td>{formatarData(l.data)}</td>
                        <td>{l.descricao}{l.categoria ? ` (${l.categoria})` : ''}</td>
                        <td>{l.tipo === 'entrada' ? 'Entrada' : 'Saída'}</td>
                        <td>{brl(l.valor)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          )}
          {!detalhado ? tabelaMeses : (
            <div className="tabela-wrap" style={{ marginTop: 12 }}>
              <table className="tabela">
                <tbody>
                  <tr><td>{anual ? 'Saldo inicial do ano' : 'Saldo inicial do mês'}</td><td>{brl(saldoInicial)}</td></tr>
                  <tr><td>Total de entradas</td><td>{brl(entradas)}</td></tr>
                  <tr><td>Total de saídas</td><td>{brl(saidas)}</td></tr>
                  <tr><td><b>{anual ? 'Saldo final do ano' : 'Saldo final do mês'}</b></td><td><b>{brl(saldoFinal)}</b></td></tr>
                </tbody>
              </table>
            </div>
          )}
          {(
            <>
              <h4 style={{ margin: '16px 0 2px' }}>Apresentadores — adimplentes e inadimplentes</h4>
              {erroLista ? (
                <Aviso tipo="erro" texto={`A lista de apresentadores não pôde ser montada (${erroLista}). ${detalhado ? 'O PDF sai sem o anexo.' : 'O segundo PDF da lista não sai.'}`} />
              ) : listaApresentadores ? (
                <>
                  <p style={{ fontSize: '0.85rem', color: 'var(--muted)', margin: '2px 0 0' }}>
                    Emitida em {listaApresentadores.emitidoEm} • {listaApresentadores.adimplentes.length} adimplentes •{' '}
                    {listaApresentadores.inadimplentes.length} inadimplentes. {detalhado
                      ? 'No PDF, a lista sai em folha A4 anexa, logo após a prestação, e também como segundo PDF separado.'
                      : 'O PDF da prestação global sai só com os valores; a lista vai como segundo PDF separado, no botão abaixo.'}
                  </p>
                  <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
                    {secaoLista('✅ Adimplentes', listaApresentadores.adimplentes, false)}
                    {secaoLista('⚠️ Inadimplentes', listaApresentadores.inadimplentes, true)}
                  </div>
                </>
              ) : <p>Montando a lista de apresentadores…</p>}
            </>
          )}
          <p style={{ fontSize: '0.85rem', color: 'var(--muted)' }}>
            O PDF sai assinado digitalmente por José Maurício Evaristo da Silva,
            presidente da AMARBN, com QR Code para verificar a autenticidade.
          </p>
          <div className="botoes">
            <Botao disabled={gerando} onClick={() => baixar('prestacao')}>{gerando ? 'Gerando…' : 'Baixar prestação (PDF)'}</Botao>
            <Botao variante="secundario" disabled={gerando || !listaApresentadores} onClick={() => baixar('lista')}>
              Baixar lista de adimplentes/inadimplentes (PDF)
            </Botao>
            <Botao variante="secundario" disabled={gerando} onClick={() => compartilharWhatsApp('ambos')}>
              Compartilhar os dois no WhatsApp
            </Botao>
            <Botao variante="secundario" disabled={gerando} onClick={() => compartilharWhatsApp('prestacao')}>WhatsApp: só a prestação</Botao>
            <Botao variante="secundario" disabled={gerando || !listaApresentadores} onClick={() => compartilharWhatsApp('lista')}>WhatsApp: só a lista</Botao>
            <Botao variante="secundario" onClick={() => setPrevia(false)}>Fechar</Botao>
          </div>
        </Modal>
      )}
    </div>
  );
}

/* --------------------- Declaração de trabalho voluntário ------------------- */

function DeclaracoesRadio({ aoAvisar, aoErro }: { aoAvisar: (t: string) => void; aoErro: (t: string) => void }) {
  const [colaboradores, setColaboradores] = useState<RadioColaborador[]>([]);
  const [config, setConfig] = useState<Record<string, string>>({});
  const [selecionado, setSelecionado] = useState('');
  const [programa, setPrograma] = useState('');
  const [atividades, setAtividades] = useState('');
  const [dataInicio, setDataInicio] = useState('');
  const [cargaHoraria, setCargaHoraria] = useState('');
  const [funcao, setFuncao] = useState('Apresentador / Repórter / Comentarista');
  const [dataEmissao, setDataEmissao] = useState(new Date().toISOString().slice(0, 10));

  useEffect(() => {
    Promise.all([listRadioColaboradores(''), getTodasConfigs()])
      .then(([c, cfg]) => { setColaboradores(c); setConfig(cfg); })
      .catch((e) => aoErro(e instanceof Error ? e.message : 'Erro ao carregar colaboradores.'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function selecionar(id: string) {
    setSelecionado(id);
    const c = colaboradores.find((x) => x.id === id);
    if (c) {
      setPrograma(c.programa?.nome ?? '');
      setDataInicio(c.data_inicio ?? new Date().toISOString().slice(0, 10));
      setAtividades('');
      setCargaHoraria('');
      setFuncao(/operador/i.test(c.cargo ?? '') ? 'Operador de Áudio' : 'Apresentador / Repórter / Comentarista');
    }
  }

  const colaborador = colaboradores.find((c) => c.id === selecionado);
  const ativo = colaborador?.situacao === 'ativo';
  const podeGerar = !!colaborador && ativo && programa.trim() !== '' && atividades.trim() !== '' && dataInicio !== '' && cargaHoraria.trim() !== '';

  async function gerar() {
    if (!colaborador || !podeGerar) return;
    try {
      await gerarDeclaracaoVoluntarioPdf({
        nome: colaborador.nome,
        cpf: colaborador.cpf ?? null,
        codigo: colaborador.codigo,
        cargo: funcao,
        programa: programa.trim(),
        atividades: atividades.trim(),
        dataInicio,
        cargaHoraria: cargaHoraria.trim(),
        dataEmissao,
        radio: {
          nome: config.radio_razao_social || 'Rádio Nordeste FM 104,9',
          cnpj: config.radio_cnpj || '',
          endereco: config.radio_endereco || '',
        },
        amarbn: {
          nome: config.nome_associacao || 'AMARBN — Associação dos Moradores e Agricultores Rurais do Bairro do Nordeste I',
          cnpj: config.cnpj || '08.582.678/0001-31',
          endereco: config.endereco || 'Rua Celina Pinto, 637 — Bairro Nordeste I, Guarabira/PB — CEP 58203-490',
        },
      }, { pessoaId: colaborador.id, geradoPor: 'Diretoria da Rádio' });
      aoAvisar('Declaração de trabalho voluntário gerada em PDF e arquivada.');
    } catch (e) {
      aoErro(e instanceof Error ? e.message : 'Não foi possível gerar a declaração.');
    }
  }

  return (
    <div className="grade">
      <SolicitacoesDeclaracao aoAvisar={aoAvisar} aoErro={aoErro} />
      <Cartao titulo="Declaração de trabalho voluntário">
        <p>
          Declara que o colaborador — apresentador ou operador de áudio — presta
          trabalho voluntário na Rádio Nordeste FM 104,9, nos termos da Lei nº
          9.608/1998 (sem remuneração e sem vínculo empregatício). Escolha a função
          dele abaixo; os dados vêm do cadastro.
        </p>
        <SelectCampo rotulo="Colaborador" value={selecionado} onChange={(e) => selecionar(e.target.value)}>
          <option value="">Selecione…</option>
          {colaboradores.map((c) => (
            <option key={c.id} value={c.id}>{c.nome} — {c.codigo} ({c.situacao})</option>
          ))}
        </SelectCampo>
        {colaborador && (
          <>
            <p>
              <b>Nome:</b> {colaborador.nome} • <b>Código:</b> {colaborador.codigo} •{' '}
              <b>CPF:</b> {colaborador.cpf || 'não informado'} • <b>Cargo:</b> {colaborador.cargo ?? 'Radialista'} •{' '}
              <b>Programa cadastrado:</b> {colaborador.programa?.nome ?? '—'} •{' '}
              <b>Situação:</b> {colaborador.situacao}
            </p>
            {!ativo && (
              <Aviso tipo="erro" texto="Este colaborador não está ativo. A declaração só pode ser gerada para colaboradores ativos." />
            )}
            <SelectCampo rotulo="Função na declaração" value={funcao} onChange={(e) => setFuncao(e.target.value)}>
              <option value="Apresentador / Repórter / Comentarista">Apresentador / Repórter / Comentarista</option>
              <option value="Operador de Áudio">Operador de Áudio</option>
            </SelectCampo>
            <div className="form-linha">
              <Campo name="programa" required rotulo="Programa" value={programa} onChange={(e) => setPrograma(e.target.value)} placeholder="Ex.: Programa Tapete Rosa" />
              <Campo name="dataInicio" type="date" required rotulo="Data de início (voluntário desde)" value={dataInicio} onChange={(e) => setDataInicio(e.target.value)} />
            </div>
            <label className="campo">
              <span>Atividades exercidas</span>
              <textarea
                name="atividades"
                required
                value={atividades}
                onChange={(e) => setAtividades(e.target.value)}
                placeholder="Ex.: apresentação do programa, entrevistas com convidados e divulgação de comunicados da comunidade"
              />
            </label>
            <div className="form-linha">
              <Campo name="cargaHoraria" required rotulo="Carga horária semanal (horas)" value={cargaHoraria} onChange={(e) => setCargaHoraria(e.target.value)} placeholder="Ex.: 4" />
              <Campo name="dataEmissao" type="date" required rotulo="Data de emissão" value={dataEmissao} onChange={(e) => setDataEmissao(e.target.value)} />
            </div>
            <div className="acoes" style={{ marginTop: 12 }}>
              <Botao disabled={!podeGerar} onClick={gerar}>Gerar declaração em PDF</Botao>
            </div>
          </>
        )}
      </Cartao>
    </div>
  );
}


/** Declarações solicitadas pelos Colaboradores Rádio Nordeste: aprovar libera o PDF no
 * painel do Colaborador Rádio Nordeste. */
function SolicitacoesDeclaracao({ aoAvisar, aoErro }: { aoAvisar: (t: string) => void; aoErro: (t: string) => void }) {
  const [lista, setLista] = useState<SolicitacaoDeclaracao[]>([]);
  const [editando, setEditando] = useState<SolicitacaoDeclaracao | null>(null);
  const [excluindo, setExcluindo] = useState<SolicitacaoDeclaracao | null>(null);
  const [confirmouExcluir, setConfirmouExcluir] = useState(false);
  async function carregar() {
    try { setLista(await listSolicitacoesDeclaracao()); } catch { setLista([]); }
  }
  useEffect(() => { carregar(); }, []);
  const aguardando = lista.filter((s) => s.status === 'aguardando');
  const decididas = lista.filter((s) => s.status !== 'aguardando');
  async function decidir(id: string, status: 'aprovada' | 'recusada') {
    try {
      await decidirSolicitacaoDeclaracao(id, status);
      aoAvisar(status === 'aprovada' ? 'Declaração aprovada. O documento em PDF está disponível no painel do colaborador.' : 'Solicitação recusada.');
      await carregar();
    } catch (e) { aoErro(e instanceof Error ? e.message : 'Erro ao decidir a solicitação.'); }
  }
  async function excluir() {
    if (!excluindo || !confirmouExcluir) return;
    try { await excluirSolicitacaoDeclaracao(excluindo.id); setExcluindo(null); setConfirmouExcluir(false); await carregar(); aoAvisar('Solicitação de declaração do Colaborador Rádio Nordeste excluída.'); }
    catch (e) { aoErro(e instanceof Error ? e.message : 'Erro ao excluir.'); }
  }
  async function salvarEdicao(e: FormEvent<HTMLFormElement>, aprovarDepois: boolean) {
    e.preventDefault();
    if (!editando) return;
    const fd = new FormData(e.currentTarget);
    try {
      await editarSolicitacaoDeclaracao(editando.id, {
        nome: String(fd.get('nome') || '').trim(),
        programa: String(fd.get('programa') || '').trim(),
        descricao: String(fd.get('descricao') || '').trim(),
        rg: String(fd.get('rg') || '').trim(),
        endereco: String(fd.get('endereco') || '').trim(),
        telefone: String(fd.get('telefone') || '').trim(),
        carga_horaria: String(fd.get('carga_horaria') || '').trim(),
        data_inicio: String(fd.get('data_inicio') || ''),
      });
      if (aprovarDepois) {
        await decidirSolicitacaoDeclaracao(editando.id, 'aprovada');
        aoAvisar('Declaração editada e aprovada. O documento em PDF está disponível no painel do colaborador.');
      } else {
        aoAvisar('Declaração editada. Você pode aprovar quando estiver pronta.');
      }
      setEditando(null);
      await carregar();
    } catch (err) { aoErro(err instanceof Error ? err.message : 'Erro ao editar a declaração.'); }
  }
  return (
    <Cartao titulo={`Declarações solicitadas pelos colaboradores${aguardando.length ? ` (${aguardando.length} aguardando)` : ''}`}>
      {lista.length === 0 && <p>Nenhuma declaração solicitada ainda.</p>}
      {[...aguardando, ...decididas].map((s) => (
        <div key={s.id} style={{ borderTop: '1px solid var(--borda)', padding: '10px 0' }}>
          <p style={{ margin: '0 0 4px' }}>
            <b>{s.nome}</b> ({s.codigo}){s.programa ? ` — ${s.programa}` : ''}<br />
            {s.descricao}<br />
            <span style={{ color: 'var(--muted)', fontSize: '0.85rem' }}>
              {s.rg ? `RG ${s.rg} • ` : ''}{s.endereco ? `${s.endereco} • ` : ''}
              {s.carga_horaria ? `Carga horária: ${s.carga_horaria}h semanais • ` : ''}
              {s.data_inicio ? `Início: ${formatarData(s.data_inicio)} • ` : ''}
              Solicitada em {formatarData(s.solicitado_em.slice(0, 10))} —{' '}
              {s.status === 'aguardando' ? '⏳ aguardando aprovação' : s.status === 'aprovada' ? '✅ aprovada' : '❌ recusada'}
            </span>
          </p>
          <div className="acoes">
            <Botao variante="secundario" onClick={() => setEditando(s)}>Editar</Botao>
            {s.status === 'aguardando' && (
              <>
                <Botao onClick={() => decidir(s.id, 'aprovada')}>Aprovar</Botao>
                <Botao variante="perigo" onClick={() => decidir(s.id, 'recusada')}>Recusar</Botao>
              </>
            )}
            <Botao variante="perigo" onClick={() => { setConfirmouExcluir(false); setExcluindo(s); }}>Excluir</Botao>
          </div>
        </div>
      ))}
      {excluindo && (
        <Modal titulo="⚠️ Confirmar exclusão — Colaborador Rádio Nordeste" aoFechar={() => { setExcluindo(null); setConfirmouExcluir(false); }}>
          <p><span className="etiqueta etiqueta-ativo">Colaborador Rádio Nordeste</span></p>
          <p>Você confirma a exclusão da solicitação de declaração de <strong>{excluindo.nome}</strong> ({excluindo.codigo})? Não é possível desfazer.</p>
          <label style={{ display: 'flex', gap: 8, alignItems: 'flex-start', margin: '12px 0' }}>
            <input type="checkbox" checked={confirmouExcluir} onChange={(e) => setConfirmouExcluir(e.target.checked)} />
            <span>Confirmo que quero excluir esta solicitação do Colaborador Rádio Nordeste.</span>
          </label>
          <div className="botoes">
            <Botao variante="secundario" onClick={() => { setExcluindo(null); setConfirmouExcluir(false); }}>Cancelar</Botao>
            <Botao variante="perigo" disabled={!confirmouExcluir} onClick={excluir}>Sim, excluir</Botao>
          </div>
        </Modal>
      )}
      {editando && (
        <Modal titulo={`Editar declaração — ${editando.nome}`} aoFechar={() => setEditando(null)}>
          <form key={editando.id} onSubmit={(e) => salvarEdicao(e, false)}>
            <Campo name="nome" required rotulo="Nome do colaborador" defaultValue={editando.nome} />
            <Campo name="programa" rotulo="Programa" defaultValue={editando.programa} />
            <label className="campo">
              <span>Descrição da atividade</span>
              <textarea name="descricao" required defaultValue={editando.descricao} />
            </label>
            <div className="form-linha">
              <Campo name="rg" rotulo="RG (com órgão expedidor)" defaultValue={editando.rg ?? ''} />
              <Campo name="telefone" rotulo="Telefone" defaultValue={editando.telefone ?? ''} />
            </div>
            <Campo name="endereco" rotulo="Endereço completo" defaultValue={editando.endereco ?? ''} />
            <div className="form-linha">
              <Campo name="carga_horaria" required rotulo="Carga horária semanal (horas)" defaultValue={editando.carga_horaria ?? ''} />
              <Campo name="data_inicio" type="date" required rotulo="Data de início" defaultValue={editando.data_inicio ?? ''} />
            </div>
            <div className="botoes">
              <Botao type="submit">Salvar edição</Botao>
              <Botao
                type="button"
                variante="secundario"
                onClick={(e) => {
                  const form = (e.currentTarget as HTMLButtonElement).closest('form');
                  if (form) salvarEdicao({ preventDefault: () => {}, currentTarget: form } as unknown as FormEvent<HTMLFormElement>, true);
                }}
              >
                Salvar e aprovar
              </Botao>
              <Botao type="button" variante="secundario" onClick={() => setEditando(null)}>Cancelar</Botao>
            </div>
          </form>
        </Modal>
      )}
    </Cartao>
  );
}


/** Contratos de trabalho voluntário gerados pelos colaboradores: Alex
 * verifica os dados, a assinatura desenhada/selfie, edita se precisar e
 * valida ou recusa. Os validados ficam arquivados aqui, com o PDF
 * disponível para baixar a qualquer tempo. */
function ContratosVoluntarios({ aoAvisar, aoErro }: { aoAvisar: (t: string) => void; aoErro: (t: string) => void }) {
  const [lista, setLista] = useState<SolicitacaoContrato[]>([]);
  const [editando, setEditando] = useState<SolicitacaoContrato | null>(null);
  const [excluindo, setExcluindo] = useState<SolicitacaoContrato | null>(null);
  const [confirmouExcluir, setConfirmouExcluir] = useState(false);
  async function carregar() {
    try { setLista(await listSolicitacoesContrato()); } catch { setLista([]); }
  }
  useEffect(() => { carregar(); }, []);
  const aguardando = lista.filter((c) => c.status === 'aguardando');
  const arquivados = lista.filter((c) => c.status !== 'aguardando');
  async function decidir(id: string, status: 'validado' | 'recusado') {
    try {
      await decidirSolicitacaoContrato(id, status);
      aoAvisar(status === 'validado'
        ? 'Contrato validado e arquivado. O documento em PDF está disponível no painel do colaborador e na área administrativa.'
        : 'Contrato recusado.');
      await carregar();
    } catch (e) { aoErro(e instanceof Error ? e.message : 'Erro ao decidir o contrato.'); }
  }
  async function excluir() {
    if (!excluindo || !confirmouExcluir) return;
    try { await excluirSolicitacaoContrato(excluindo.id); setExcluindo(null); setConfirmouExcluir(false); await carregar(); aoAvisar('Contrato do Colaborador Rádio Nordeste excluído.'); }
    catch (e) { aoErro(e instanceof Error ? e.message : 'Erro ao excluir.'); }
  }
  async function salvarEdicao(e: FormEvent<HTMLFormElement>, validarDepois: boolean) {
    e.preventDefault();
    if (!editando) return;
    const fd = new FormData(e.currentTarget);
    try {
      await editarSolicitacaoContrato(editando.id, {
        nome: String(fd.get('nome') || '').trim(),
        cpf: String(fd.get('cpf') || '').trim(),
        cargo: String(fd.get('cargo') || '').trim(),
        programa: String(fd.get('programa') || '').trim(),
        descricao: String(fd.get('descricao') || '').trim(),
        rg: String(fd.get('rg') || '').trim(),
        endereco: String(fd.get('endereco') || '').trim(),
        telefone: String(fd.get('telefone') || '').trim(),

        carga_horaria: String(fd.get('carga_horaria') || '').trim(),
        data_inicio: String(fd.get('data_inicio') || ''),
      });
      if (validarDepois) {
        await decidirSolicitacaoContrato(editando.id, 'validado');
        aoAvisar('Contrato editado, validado e arquivado. O documento em PDF está disponível para o colaborador.');
      } else {
        aoAvisar('Contrato editado. Você pode validar quando estiver pronto.');
      }
      setEditando(null);
      await carregar();
    } catch (err) { aoErro(err instanceof Error ? err.message : 'Erro ao editar o contrato.'); }
  }
  function baixarPdf(c: SolicitacaoContrato) {
    gerarContratoVoluntarioPdf({
      nome: c.nome, cpf: c.cpf ?? null, codigo: c.codigo, cargo: c.cargo,
      programa: c.programa, descricao: c.descricao, rg: c.rg, endereco: c.endereco,

      dataEmissao: (c.decidido_em ?? c.solicitado_em).slice(0, 10),
      assinaturaDataUrl: c.assinatura_url, selfieDataUrl: c.selfie_url,
    }, false, { chaveArquivo: `contrato-voluntario-${c.id}`, pessoaId: c.colaborador_id, geradoPor: c.nome, aprovadoPor: 'Diretoria da Rádio' });
  }
  function item(c: SolicitacaoContrato) {
    return (
      <div key={c.id} style={{ borderTop: '1px solid var(--borda)', padding: '10px 0' }}>
        <p style={{ margin: '0 0 4px' }}>
          <b>{c.nome}</b> ({c.codigo}) — {c.cargo}{c.programa ? ` • ${c.programa}` : ''}<br />
          {c.descricao}<br />
          <span style={{ color: 'var(--muted)', fontSize: '0.85rem' }}>
            {c.cpf ? `CPF ${c.cpf} • ` : ''}{c.rg ? `RG ${c.rg} • ` : ''}
            {c.endereco ? `${c.endereco} • ` : ''}{c.telefone ? `Tel. ${c.telefone} • ` : ''}

            {c.carga_horaria ? `Carga horária: ${c.carga_horaria}h semanais • ` : ''}{c.data_inicio ? `Início: ${formatarData(c.data_inicio)} • ` : ''}
            Gerado em {formatarData(c.solicitado_em.slice(0, 10))} —{' '}
            {c.status === 'aguardando' ? '⏳ aguardando validação' : c.status === 'validado' ? '✅ validado e arquivado' : '❌ recusado'}
          </span>
        </p>
        {(c.assinatura_url || c.selfie_url) && (
          <div style={{ display: 'flex', gap: 12, alignItems: 'flex-end', margin: '6px 0' }}>
            {c.assinatura_url && (
              <span>
                <img src={c.assinatura_url} alt="Assinatura do colaborador" style={{ height: 56, maxWidth: 220, background: '#fff', border: '1px solid var(--borda)', borderRadius: 8 }} />
                <span style={{ display: 'block', fontSize: '0.75rem', color: 'var(--muted)' }}>Assinatura desenhada</span>
              </span>
            )}
            {c.selfie_url && (
              <span>
                <img src={c.selfie_url} alt="Selfie do colaborador" style={{ height: 72, borderRadius: 8 }} />
                <span style={{ display: 'block', fontSize: '0.75rem', color: 'var(--muted)' }}>Selfie</span>
              </span>
            )}
          </div>
        )}
        <div className="acoes">
          <Botao variante="secundario" onClick={() => setEditando(c)}>Editar</Botao>
          {c.status === 'aguardando' && (
            <>
              <Botao onClick={() => decidir(c.id, 'validado')}>Validar</Botao>
              <Botao variante="perigo" onClick={() => decidir(c.id, 'recusado')}>Recusar</Botao>
            </>
          )}
          {c.status === 'validado' && (
            <Botao variante="secundario" onClick={() => baixarPdf(c)}>Baixar PDF do contrato</Botao>
          )}
          <Botao variante="perigo" onClick={() => { setConfirmouExcluir(false); setExcluindo(c); }}>Excluir</Botao>
        </div>
      </div>
    );
  }
  return (
    <Cartao titulo={`Contratos de trabalho voluntário${aguardando.length ? ` (${aguardando.length} aguardando validação)` : ''}`}>
      <p style={{ marginTop: 0, color: 'var(--muted)', fontSize: '0.9rem' }}>
        Contratos gerados pelos colaboradores com os dados do cadastro e a categoria
        exatamente como cadastrada. Verifique os dados e a assinatura/selfie, edite se
        precisar e valide. Os contratos validados ficam arquivados aqui, com o PDF
        disponível a qualquer tempo.
      </p>
      {lista.length === 0 && <p>Nenhum contrato gerado ainda.</p>}
      {aguardando.map(item)}
      {arquivados.length > 0 && (
        <>
          <p style={{ margin: '14px 0 0' }}><b>Arquivo de contratos</b></p>
          {arquivados.map(item)}
        </>
      )}
            {excluindo && (
        <Modal titulo="⚠️ Confirmar exclusão — Colaborador Rádio Nordeste" aoFechar={() => { setExcluindo(null); setConfirmouExcluir(false); }}>
          <p><span className="etiqueta etiqueta-ativo">Colaborador Rádio Nordeste</span></p>
          <p>Você confirma a exclusão do contrato de <strong>{excluindo.nome}</strong> ({excluindo.codigo})? Não é possível desfazer.</p>
          <label style={{ display: 'flex', gap: 8, alignItems: 'flex-start', margin: '12px 0' }}>
            <input type="checkbox" checked={confirmouExcluir} onChange={(e) => setConfirmouExcluir(e.target.checked)} />
            <span>Confirmo que quero excluir este contrato do Colaborador Rádio Nordeste.</span>
          </label>
          <div className="botoes">
            <Botao variante="secundario" onClick={() => { setExcluindo(null); setConfirmouExcluir(false); }}>Cancelar</Botao>
            <Botao variante="perigo" disabled={!confirmouExcluir} onClick={excluir}>Sim, excluir</Botao>
          </div>
        </Modal>
      )}
{editando && (
        <Modal titulo={`Editar contrato — ${editando.nome}`} aoFechar={() => setEditando(null)}>
          <form key={editando.id} onSubmit={(e) => salvarEdicao(e, false)}>
            <Campo name="nome" required rotulo="Nome do colaborador" defaultValue={editando.nome} />
            <div className="form-linha">
              <Campo name="cpf" rotulo="CPF" defaultValue={editando.cpf ?? ''} />
              <Campo name="cargo" required rotulo="Categoria / cargo" defaultValue={editando.cargo} />
            </div>
            <Campo name="programa" rotulo="Programa" defaultValue={editando.programa} />
            <label className="campo">
              <span>Descrição das atividades</span>
              <textarea name="descricao" required defaultValue={editando.descricao} />
            </label>
            <div className="form-linha">
              <Campo name="rg" rotulo="RG (com órgão expedidor)" defaultValue={editando.rg ?? ''} />
              <Campo name="telefone" rotulo="Telefone" defaultValue={editando.telefone ?? ''} />
            </div>
            <Campo name="endereco" rotulo="Endereço completo" defaultValue={editando.endereco ?? ''} />
            <div className="form-linha">

              <Campo name="carga_horaria" required rotulo="Carga horária semanal (horas)" defaultValue={editando.carga_horaria ?? ''} />
              <Campo name="data_inicio" type="date" required rotulo="Data de início" defaultValue={editando.data_inicio ?? ''} />
            </div>
            <div className="botoes">
              <Botao type="submit">Salvar edição</Botao>
              <Botao
                type="button"
                variante="secundario"
                onClick={(e) => {
                  const form = (e.currentTarget as HTMLButtonElement).closest('form');
                  if (form) salvarEdicao({ preventDefault: () => {}, currentTarget: form } as unknown as FormEvent<HTMLFormElement>, true);
                }}
              >
                Salvar e validar
              </Botao>
              <Botao type="button" variante="secundario" onClick={() => setEditando(null)}>Cancelar</Botao>
            </div>
          </form>
        </Modal>
      )}
    </Cartao>
  );
}


/* --------------------- Apoiadores culturais ------------------- */
/** Só Alex (master) ou quem ele liberar com o nível 'apoiadores_radio'.
 * Cada apoiador é vinculado a um programa da grade ou à grade principal
 * da Rádio Nordeste FM. */
function ApoiadoresAdmin({ aoAvisar, aoErro }: { aoAvisar: (t: string) => void; aoErro: (t: string) => void }) {
  const [lista, setLista] = useState<ApoiadorCultural[]>([]);
  const [programas, setProgramas] = useState<RadioPrograma[]>([]);
  const [editando, setEditando] = useState<ApoiadorCultural | null>(null);
  const [vinculo, setVinculo] = useState<'programa' | 'radio'>('radio');

  async function carregar() {
    try {
      const [a, p] = await Promise.all([listApoiadores(), listRadioProgramas()]);
      setLista(a); setProgramas(p);
    } catch (e) { aoErro(e instanceof Error ? e.message : 'Erro ao carregar apoiadores.'); }
  }
  useEffect(() => { carregar(); }, []);

  const ativos = lista.filter((a) => a.situacao === 'ativo');
  const total = ativos.reduce((s, a) => s + a.valorMensal, 0);
  const totalRadio = ativos.filter((a) => a.vinculo === 'radio').reduce((s, a) => s + a.valorMensal, 0);
  const totalProgramas = ativos.filter((a) => a.vinculo === 'programa').reduce((s, a) => s + a.valorMensal, 0);

  async function salvar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const programaId = String(fd.get('programa') || '');
    const programa = programas.find((p) => p.id === programaId);
    if (vinculo === 'programa' && !programa) { aoErro('Escolha o programa ao qual o apoio está vinculado.'); return; }
    try {
      await saveApoiador({
        id: editando?.id,
        nome: String(fd.get('nome') || '').trim(),
        valorMensal: Number(String(fd.get('valor') || '0').replace(',', '.')) || 0,
        vinculo,
        programaId: vinculo === 'programa' ? programaId : undefined,
        programaNome: vinculo === 'programa' ? programa?.nome : undefined,
        contato: String(fd.get('contato') || '').trim() || undefined,
        situacao: (String(fd.get('situacao') || 'ativo') as 'ativo' | 'inativo'),
        observacoes: String(fd.get('observacoes') || '').trim() || undefined,
      });
      aoAvisar(editando ? 'Apoiador atualizado.' : 'Apoiador cultural cadastrado.');
      setEditando(null); setVinculo('radio');
      (e.target as HTMLFormElement).reset();
      await carregar();
    } catch (err) { const msg = err instanceof Error ? err.message : 'Não foi possível salvar.';
      aoErro(msg); }
  }

  return (
    <div className="grade">
      <div className="grade grade-3">
        <div className="cartao indicador destaque"><div className="valor">{brl(total)}</div><div className="rotulo">Total mensal dos apoiadores ativos</div></div>
        <div className="cartao indicador"><div className="valor">{brl(totalRadio)}</div><div className="rotulo">Apoio à grade principal da rádio</div></div>
        <div className="cartao indicador"><div className="valor">{brl(totalProgramas)}</div><div className="rotulo">Apoio vinculado a programas</div></div>
      </div>
      <Cartao titulo={editando ? 'Editar apoiador cultural' : 'Cadastrar apoiador cultural'}>
        <p style={{ marginTop: 0, color: 'var(--muted)', fontSize: '0.9rem' }}>
          Empresas que apoiam a Rádio Nordeste FM. Escolha se o apoio é vinculado a um
          programa da grade (roda naquele programa, do dono do programa) ou à grade
          principal da rádio (apoio da rádio). Esta aba só aparece para você e para quem
          você liberar.
        </p>
        <form key={editando?.id ?? 'novo'} onSubmit={salvar}>
          <div className="form-linha">
            <Campo name="nome" required rotulo="Nome da empresa / apoiador" defaultValue={editando?.nome ?? ''} />
            <Campo name="valor" required rotulo="Valor mensal (R$)" inputMode="decimal" defaultValue={editando ? String(editando.valorMensal).replace('.', ',') : ''} placeholder="Ex.: 300,00" />
          </div>
          <SelectCampo rotulo="Vínculo do apoio" value={vinculo} onChange={(e) => setVinculo(e.target.value as 'programa' | 'radio')}>
            <option value="radio">Apoio da rádio — grade principal da Rádio Nordeste FM</option>
            <option value="programa">Apoio de um programa — vinculado a um programa da grade</option>
          </SelectCampo>
          {vinculo === 'programa' && (
            <SelectCampo name="programa" rotulo="Programa vinculado" defaultValue={editando?.programaId ?? ''}>
              <option value="">Selecione o programa…</option>
              {programas.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
            </SelectCampo>
          )}
          <div className="form-linha">
            <Campo name="contato" rotulo="Contato (telefone/WhatsApp)" defaultValue={editando?.contato ?? ''} />
            <SelectCampo name="situacao" rotulo="Situação" defaultValue={editando?.situacao ?? 'ativo'}>
              <option value="ativo">Ativo</option>
              <option value="inativo">Inativo</option>
            </SelectCampo>
          </div>
          <Campo name="observacoes" rotulo="Observações" defaultValue={editando?.observacoes ?? ''} placeholder="Ex.: roda na abertura e no intervalo" />
          <div className="acoes">
            <Botao>{editando ? 'Salvar alterações' : 'Cadastrar apoiador'}</Botao>
            {editando && <Botao variante="secundario" type="button" onClick={() => { setEditando(null); setVinculo('radio'); }}>Cancelar</Botao>}
          </div>
        </form>
      </Cartao>
      <Cartao titulo={`Apoiadores cadastrados (${lista.length})`}>
        {lista.length === 0 ? <p>Nenhum apoiador cadastrado ainda.</p> : (
          <div className="tabela-wrap"><table className="tabela">
            <thead><tr><th>Empresa</th><th>Valor mensal</th><th>Vínculo</th><th>Situação</th><th>Ações</th></tr></thead>
            <tbody>
              {lista.map((a) => (
                <tr key={a.id}>
                  <td><b>{a.nome}</b>{a.contato ? <><br /><small>{a.contato}</small></> : null}{a.observacoes ? <><br /><small>{a.observacoes}</small></> : null}</td>
                  <td>{brl(a.valorMensal)}</td>
                  <td>{a.vinculo === 'programa' ? `Programa: ${a.programaNome ?? '—'}` : 'Grade principal da rádio'}</td>
                  <td>{a.situacao === 'ativo' ? 'Ativo' : 'Inativo'}</td>
                  <td><div className="acoes" style={{ marginTop: 0 }}>
                    <Botao variante="secundario" onClick={() => { setEditando(a); setVinculo(a.vinculo); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>Editar</Botao>
                    <Botao variante="perigo" onClick={async () => { if (window.confirm(`Excluir o apoiador ${a.nome}?`)) { await deleteApoiador(a.id); aoAvisar('Apoiador excluído.'); await carregar(); } }}>Excluir</Botao>
                  </div></td>
                </tr>
              ))}
            </tbody>
          </table></div>
        )}
      </Cartao>
    </div>
  );
}

/* -------- Remunerações dos operadores de áudio (Alex, 14/12/2026) -------- */

function RemuneracoesOperadoresAdmin({ aoAvisar, aoErro }: { aoAvisar: (t: string) => void; aoErro: (t: string) => void }) {
  const { sessao } = useAuth();
  const [operadores, setOperadores] = useState<RadioColaborador[]>([]);
  const [valores, setValores] = useState<Record<string, number>>({});
  const [lista, setLista] = useState<RemuneracaoOperador[]>([]);
  const [operadorId, setOperadorId] = useState('');
  const [competencia, setCompetencia] = useState(new Date().toISOString().slice(0, 7));
  const [valorLancamento, setValorLancamento] = useState('');
  const [processando, setProcessando] = useState('');
  const [editando, setEditando] = useState<RemuneracaoOperador | null>(null);
  const [excluindo, setExcluindo] = useState<RemuneracaoOperador | null>(null);

  async function carregar() {
    try {
      const [cols, vals, rems] = await Promise.all([
        listRadioColaboradores(),
        listValoresRemuneracaoOperadores(),
        listRemuneracoesOperadores(),
      ]);
      setOperadores(cols.filter((c) => /operador/i.test(c.cargo ?? '')));
      setValores(vals);
      setLista(rems);
    } catch (e) {
      aoErro(e instanceof Error ? e.message : 'Erro ao carregar remunerações.');
    }
  }

  useEffect(() => {
    carregar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const aguardando = lista.filter((r) => r.status === 'aguardando_diretoria');
  const demais = lista.filter((r) => r.status !== 'aguardando_diretoria');

  async function decidir(r: RemuneracaoOperador, confirmar: boolean) {
    if (!confirmar && !window.confirm(`Recusar/estornar a confirmação de ${r.nome} (${competenciaLabel(r.competencia)}, ${brl(r.valor)})? A remuneração volta para pendente e o operador verá o aviso para verificar e confirmar novamente.`)) return;
    setProcessando(r.id);
    try {
      await decidirRemuneracaoOperador(r.id, confirmar, sessao?.nome ?? 'Diretoria da Rádio');
      aoAvisar(confirmar
        ? `Remuneração de ${r.nome} (${competenciaLabel(r.competencia)}) confirmada. Recibo liberado para o operador.`
        : `Remuneração de ${r.nome} estornada para pendente.`);
      await registrarLog(sessao?.usuarioId ?? null, 'remuneracao_operador', `${confirmar ? 'Confirmada' : 'Estornada'} remuneração de ${r.nome} (${r.codigo}) — ${competenciaLabel(r.competencia)}, ${brl(r.valor)}`);
      await carregar();
    } catch (e) {
      aoErro(e instanceof Error ? e.message : 'Não foi possível decidir.');
    } finally {
      setProcessando('');
    }
  }

  async function marcarPaga(r: RemuneracaoOperador) {
    if (!window.confirm(`Confirma o pagamento de ${brl(r.valor)} a ${r.nome} (${competenciaLabel(r.competencia)})? Ao marcar como paga, o operador tem ${PRAZO_CONFIRMACAO_REMUNERACAO_DIAS} dias para confirmar o recebimento; sem confirmar, a carteira digital, o contrato e os requerimentos dele ficam bloqueados.`)) return;
    setProcessando(r.id);
    try {
      await marcarRemuneracaoComoPaga(r.id, sessao?.nome ?? 'Diretoria da Rádio');
      aoAvisar(`Remuneração de ${r.nome} marcada como paga. O operador tem ${PRAZO_CONFIRMACAO_REMUNERACAO_DIAS} dias para confirmar o recebimento.`);
      await registrarLog(sessao?.usuarioId ?? null, 'remuneracao_operador', `Marcada como paga remuneração de ${r.nome} (${r.codigo}) — ${competenciaLabel(r.competencia)}, ${brl(r.valor)}`);
      await carregar();
    } catch (e) {
      aoErro(e instanceof Error ? e.message : 'Não foi possível marcar como paga.');
    } finally {
      setProcessando('');
    }
  }

  function botoes(r: RemuneracaoOperador) {
    const colab = operadores.find((c) => c.id === r.colaborador_id);
    return (
      <>
        {r.status === 'pendente' && !r.pago_em && (
          <>
            <button className="btn btn-secundario" disabled={processando === r.id} onClick={() => marcarPaga(r)}>
              {processando === r.id ? 'Marcando…' : 'Marcar como paga'}
            </button>{' '}
          </>
        )}
        {r.status === 'aguardando_diretoria' && (
          <>
            <button className="btn btn-secundario" disabled={processando === r.id} onClick={() => decidir(r, true)}>
              {processando === r.id ? 'Confirmando…' : 'Confirmar'}
            </button>{' '}
            <button className="btn btn-perigo" disabled={processando === r.id} onClick={() => decidir(r, false)}>
              Recusar / estornar
            </button>{' '}
          </>
        )}
        {r.status === 'confirmada' && (
          <button
            className="btn btn-fantasma-escuro"
            onClick={() => gerarReciboRemuneracaoOperadorPdf({
              nome: r.nome,
              cpf: colab?.cpf,
              codigo: r.codigo,
              programa: colab?.programa?.nome,
              valor: r.valor,
              competencia: r.competencia,
              dataConfirmacao: r.confirmado_diretoria_em ?? r.lancado_em,
            })}
          >
            Recibo da remuneração
          </button>
        )}{' '}
        <button className="btn btn-fantasma-escuro" onClick={() => setEditando(r)}>Editar</button>{' '}
        <button className="btn btn-perigo" onClick={() => setExcluindo(r)}>Excluir</button>
      </>
    );
  }

  const rotulo = (r: RemuneracaoOperador) =>
    r.status === 'confirmada'
      ? 'confirmada'
      : r.status === 'aguardando_diretoria'
        ? 'aguardando confirmação da diretoria'
        : remuneracaoBloqueandoOperador(r)
          ? '🔒 BLOQUEADO — não confirmou em 5 dias'
          : r.pago_em
            ? 'paga — aguardando operador confirmar'
            : 'pendente — aguardando pagamento';

  return (
    <div className="grade">
      <Cartao titulo="Valor mensal de remuneração de cada operador">
        {operadores.length === 0 ? (
          <p>Nenhum colaborador cadastrado como Operador de Áudio ainda.</p>
        ) : (
          <div className="tabela-wrap">
            <table className="tabela">
              <thead>
                <tr><th>Operador</th><th>Programa</th><th>Valor mensal (R$)</th><th></th></tr>
              </thead>
              <tbody>
                {operadores.map((op) => (
                  <tr key={op.id}>
                    <td>{op.nome} ({op.codigo})</td>
                    <td>{op.programa?.nome ?? '—'}</td>
                    <td>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        defaultValue={valores[op.id] ?? ''}
                        placeholder="A definir"
                        id={`valor-rem-${op.id}`}
                        style={{ width: 130, padding: '7px 9px', border: '1px solid var(--borda)', borderRadius: 8 }}
                      />
                    </td>
                    <td>
                      <button
                        className="btn btn-fantasma-escuro"
                        onClick={async () => {
                          const input = document.getElementById(`valor-rem-${op.id}`) as HTMLInputElement | null;
                          const valor = Number(String(input?.value ?? '').replace(',', '.'));
                          if (!valor || valor <= 0) { aoErro('Informe um valor mensal válido.'); return; }
                          try {
                            await definirValorRemuneracaoOperador(op.id, valor);
                            aoAvisar(`Valor mensal de ${op.nome} definido: ${brl(valor)}.`);
                            await carregar();
                          } catch (e) {
                            aoErro(e instanceof Error ? e.message : 'Não foi possível salvar o valor.');
                          }
                        }}
                      >
                        Salvar valor
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Cartao>

      <Cartao titulo="Lançar remuneração mensal">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const op = operadores.find((o) => o.id === operadorId);
            if (!op) { aoErro('Escolha o operador.'); return; }
            const valor = Number(valorLancamento.replace(',', '.')) || valores[op.id] || 0;
            if (!valor || valor <= 0) { aoErro('Defina o valor mensal do operador ou informe o valor do lançamento.'); return; }
            try {
              const { jaExistia } = await lancarRemuneracaoOperador({
                colaborador_id: op.id,
                nome: op.nome,
                codigo: op.codigo,
                competencia,
                valor,
              });
              aoAvisar(jaExistia
                ? `Já existe remuneração de ${op.nome} para ${competenciaLabel(competencia)} — não foi duplicada.`
                : `Remuneração de ${op.nome} (${competenciaLabel(competencia)}, ${brl(valor)}) lançada como pendente. Após o pagamento, selecione “Marcar como paga”: o operador terá 5 dias para confirmar o recebimento.`);
              await carregar();
            } catch (err) {
              aoErro(err instanceof Error ? err.message : 'Não foi possível lançar.');
            }
          }}
        >
          <div className="form-linha">
            <SelectCampo
              rotulo="Operador de áudio"
              value={operadorId}
              onChange={(e) => {
                setOperadorId(e.target.value);
                const v = valores[e.target.value];
                setValorLancamento(v ? String(v) : '');
              }}
            >
              <option value="">Selecione…</option>
              {operadores.map((op) => (
                <option key={op.id} value={op.id}>{op.nome} ({op.codigo})</option>
              ))}
            </SelectCampo>
            <Campo rotulo="Competência" type="month" required value={competencia} onChange={(e) => setCompetencia(e.target.value)} />
            <Campo rotulo="Valor (R$)" value={valorLancamento} onChange={(e) => setValorLancamento(e.target.value)} placeholder="Valor mensal definido" />
          </div>
          <Botao disabled={!operadorId}>Lançar remuneração pendente</Botao>
        </form>
      </Cartao>

      <Cartao titulo={`Confirmações dos operadores${aguardando.length ? ` (${aguardando.length} aguardando)` : ''}`}>
        {aguardando.length > 0 && (
          <Aviso
            tipo="info"
            texto={`🔔 ${aguardando.length} operador(es) confirmaram o recebimento e aguardam a confirmação da diretoria. Confirmar encerra como concluída e libera o recibo.`}
          />
        )}
        {aguardando.length === 0 ? (
          <p>Nenhuma confirmação de operador aguardando a diretoria no momento.</p>
        ) : (
          <div className="tabela-wrap">
            <table className="tabela">
              <thead>
                <tr><th>Operador</th><th>Referência</th><th>Valor</th><th>Confirmou em</th><th></th></tr>
              </thead>
              <tbody>
                {aguardando.map((r) => (
                  <tr key={r.id}>
                    <td>{r.nome} ({r.codigo})</td>
                    <td>{competenciaLabel(r.competencia)}</td>
                    <td>{brl(r.valor)}</td>
                    <td>{r.confirmado_operador_em ? formatarDataHora(r.confirmado_operador_em) : '—'}</td>
                    <td>{botoes(r)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Cartao>

      <Cartao titulo="Remunerações lançadas">
        {lista.some((r) => remuneracaoBloqueandoOperador(r)) && (
          <Aviso
            tipo="erro"
            texto={`🔒 ${lista.filter((r) => remuneracaoBloqueandoOperador(r)).length} remuneração(ões) paga(s) há mais de ${PRAZO_CONFIRMACAO_REMUNERACAO_DIAS} dias sem confirmação do operador: carteira digital, contrato e requerimentos bloqueados até ele confirmar o recebimento.`}
          />
        )}
        {demais.length === 0 ? (
          <p>Nenhuma remuneração pendente ou confirmada ainda.</p>
        ) : (
          <div className="tabela-wrap">
            <table className="tabela">
              <thead>
                <tr><th>Operador</th><th>Referência</th><th>Valor</th><th>Situação</th><th></th></tr>
              </thead>
              <tbody>
                {demais.map((r) => (
                  <tr key={r.id}>
                    <td>{r.nome} ({r.codigo}){r.observacao ? <div style={{ fontSize: '0.82rem', color: 'var(--muted)' }}>{r.observacao}</div> : null}</td>
                    <td>{competenciaLabel(r.competencia)}</td>
                    <td>{brl(r.valor)}</td>
                    <td>
                      <span className={`etiqueta ${r.status === 'confirmada' ? 'etiqueta-pago' : 'etiqueta-pendente'}`}>
                        {rotulo(r)}
                      </span>
                      {r.status === 'confirmada' && r.confirmado_por ? (
                        <div style={{ fontSize: '0.8rem', color: 'var(--muted)' }}>por {r.confirmado_por}</div>
                      ) : null}
                      {r.status === 'pendente' && r.pago_em ? (() => {
                        const prazo = prazoConfirmacaoRemuneracao(r);
                        return (
                          <div style={{ fontSize: '0.8rem', color: prazo?.vencida ? 'var(--erro, #b00020)' : 'var(--muted)' }}>
                            paga em {formatarDataHora(r.pago_em)}{r.pago_por ? ` por ${r.pago_por}` : ''}
                            {prazo?.vencida
                              ? ' — operador bloqueado (carteira digital, contrato e requerimentos) até confirmar'
                              : ` — operador tem ${prazo?.diasRestantes ?? ''} dia(s) para confirmar`}
                          </div>
                        );
                      })() : null}
                    </td>
                    <td>{botoes(r)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Cartao>

      {editando && (
        <Modal titulo="Editar remuneração" aoFechar={() => setEditando(null)}>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const fd = new FormData(e.currentTarget);
              try {
                await editarRemuneracaoOperador(editando.id, {
                  nome: String(fd.get('nome') || '').trim(),
                  codigo: String(fd.get('codigo') || '').trim(),
                  competencia: String(fd.get('competencia') || '').trim(),
                  valor: Number(String(fd.get('valor') || '0').replace(',', '.')),
                  observacao: String(fd.get('observacao') || '').trim() || undefined,
                });
                setEditando(null);
                aoAvisar('Remuneração atualizada.');
                await carregar();
              } catch (err) {
                aoErro(err instanceof Error ? err.message : 'Não foi possível editar.');
              }
            }}
          >
            <div className="form-linha">
              <Campo name="nome" required rotulo="Operador" defaultValue={editando.nome} />
              <Campo name="codigo" required rotulo="Código" defaultValue={editando.codigo} />
              <Campo name="competencia" required rotulo="Competência (AAAA-MM)" defaultValue={editando.competencia} />
              <Campo name="valor" required rotulo="Valor (R$)" defaultValue={String(editando.valor)} />
            </div>
            <Campo name="observacao" rotulo="Observação" defaultValue={editando.observacao ?? ''} />
            <div className="botoes">
              <Botao variante="secundario" type="button" onClick={() => setEditando(null)}>Cancelar</Botao>
              <Botao>Salvar</Botao>
            </div>
          </form>
        </Modal>
      )}

      {excluindo && (
        <Modal titulo="Excluir remuneração?" aoFechar={() => setExcluindo(null)}>
          <p>
            A remuneração de <strong>{excluindo.nome}</strong> ({competenciaLabel(excluindo.competencia)},{' '}
            {brl(excluindo.valor)}) será excluída. Não é possível desfazer.
          </p>
          <div className="botoes">
            <Botao variante="secundario" onClick={() => setExcluindo(null)}>Cancelar</Botao>
            <button
              className="btn btn-perigo"
              onClick={async () => {
                try {
                  await excluirRemuneracaoOperador(excluindo.id);
                  setExcluindo(null);
                  aoAvisar('Remuneração excluída.');
                  await carregar();
                } catch (e) {
                  aoErro(e instanceof Error ? e.message : 'Erro ao excluir remuneração.');
                }
              }}
            >
              Excluir definitivamente
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
