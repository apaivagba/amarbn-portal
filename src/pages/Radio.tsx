import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import QRCode from 'qrcode';
import { useAuth, hashSenha } from '../lib/auth';
import {
  garantirMensalidadesAnoRadio, getRadioColaborador, getTodasConfigs, listRadioColaboradores, listRadioMensalidades, listRadioPagamentos, listRadioProgramas,
  listSolicitacoesDeclaracao, solicitarDeclaracao, type SolicitacaoDeclaracao,
  listSolicitacoesContrato, solicitarContrato, type SolicitacaoContrato,
  confirmarPagamentoPeloPagador, listConfirmacoesPagamento, uploadComprovantePagamento, type ConfirmacaoPagamento,
  confirmarRecebimentoRemuneracao, listRemuneracoesOperadores, prazoConfirmacaoRemuneracao, remuneracaoBloqueandoOperador, PRAZO_CONFIRMACAO_REMUNERACAO_DIAS, type RemuneracaoOperador,
  saveRadioColaborador, saveRadioPrograma, saveConfig, uploadFotoColaborador,
  type RadioColaborador, type RadioMensalidade, type RadioPagamento, type RadioPrograma,
} from '../lib/db';
import { requireSupabase } from '../lib/supabase';
import { brl, competenciaLabel, formatarData, formatarDataHora, mascararCpf, numeroWhatsApp } from '../lib/format';
import { gerarPayloadPix, gerarTxid } from '../lib/pix';
import { gerarCarnePdf, gerarContratoVoluntarioPdf, gerarCrachaPdf, gerarDeclaracaoColaboradorPdf, gerarReciboDoacaoVoluntariaPdf, gerarReciboRemuneracaoOperadorPdf } from '../lib/pdf';
import { Botao, Campo, Cartao, Aviso, SelectCampo, PopupContribuicao } from '../components/ui';
import { PreviaCarne, useQrsParcelas } from '../components/carne';
import { EnviarNoticia } from '../components/EnviarNoticia';
import { confirmacaoPorMensalidade, rotuloStatusConfirmacao } from '../components/confirmacoes';
import { VotacoesArea } from '../components/enquetes';
import { AbaNotificacoesPessoa, type AvisoDerivado } from '../components/notificacoes';
import { BotaoMinhaSenha } from '../components/alterar-senha';

type AbaRadio = 'painel' | 'programa' | 'cracha' | 'contribuicoes' | 'remuneracoes' | 'notificacoes' | 'enquetes' | 'noticias' | 'declaracao' | 'contrato' | 'senha';

export default function RadioArea({ colaboradorIdDireto, embutido }: { colaboradorIdDireto?: string; embutido?: boolean } = {}) {
  const { sessao, sair } = useAuth();
  const [colaborador, setColaborador] = useState<RadioColaborador | null>(null);
  const [mensalidades, setMensalidades] = useState<RadioMensalidade[]>([]);
  const [pagamentos, setPagamentos] = useState<RadioPagamento[]>([]);
  const [erro, setErro] = useState('');
  const [mostrarCarne, setMostrarCarne] = useState(false);
  const [config, setConfig] = useState<Record<string, string>>({});
  const [programas, setProgramas] = useState<RadioPrograma[]>([]);
  const [okMsg, setOkMsg] = useState('');
  const [confirmacoes, setConfirmacoes] = useState<ConfirmacaoPagamento[]>([]);
  const [remuneracoes, setRemuneracoes] = useState<RemuneracaoOperador[]>([]);
  const [contribuicaoParaPagar, setContribuicaoParaPagar] = useState('');
  const [aba, setAba] = useState<AbaRadio>('painel');
  const [notifNaoLidas, setNotifNaoLidas] = useState(0);
  const [anoContribuicoes, setAnoContribuicoes] = useState(new Date().getFullYear());
  const [souResponsavel, setSouResponsavel] = useState(false);
  const [programaSel, setProgramaSel] = useState('');
  const [diasPrograma, setDiasPrograma] = useState<string[]>([]);
  const [programasMultiplos, setProgramasMultiplos] = useState<string[]>([]);
  const [valorOperador, setValorOperador] = useState('');
  const [horaInicio, setHoraInicio] = useState('');
  const [horaFim, setHoraFim] = useState('');
  const [responsaveis, setResponsaveis] = useState<Record<string, RadioColaborador>>({});

  const colaboradorId = colaboradorIdDireto ?? sessao?.colaboradorId ?? '';

  /** A "página inicial" do colaborador: fecha o carnê e volta ao topo. */
  function voltarInicio() {
    setAba('painel');
    setMostrarCarne(false);
    window.scrollTo({ top: 0 });
  }

  async function carregar() {
    if (!colaboradorId) return;
    try {
      await garantirMensalidadesAnoRadio().catch(() => undefined);
      const [c, m, cfg, progs, pags, conf, rems] = await Promise.all([
        getRadioColaborador(colaboradorId),
        listRadioMensalidades({ colaboradorId }),
        getTodasConfigs(),
        listRadioProgramas(true),
        listRadioPagamentos({ colaboradorId }).catch(() => [] as RadioPagamento[]),
        listConfirmacoesPagamento('radio').catch(() => [] as ConfirmacaoPagamento[]),
        listRemuneracoesOperadores().catch(() => [] as RemuneracaoOperador[]),
      ]);
      setColaborador(c);
      setSouResponsavel(c?.papel_programa === 'responsavel');
      listRadioColaboradores().then((todos) => {
        const mapa: Record<string, RadioColaborador> = {};
        todos.forEach((x) => {
          if (x.programa_id && x.papel_programa === 'responsavel') mapa[x.programa_id] = x;
        });
        setResponsaveis(mapa);
      }).catch(() => undefined);
      setProgramaSel(c?.programa_id ?? '');
      try {
        const horarios = JSON.parse(cfg.programas_horarios_radio || '{}') as Record<string, { inicio?: string; fim?: string; dias?: string[] }>;
        const h = c?.programa_id ? horarios[c.programa_id] : undefined;
        setHoraInicio(h?.inicio ?? '');
        setHoraFim(h?.fim ?? '');
        setDiasPrograma(h?.dias ?? []);
      } catch { /* sem horário guardado ainda */ }
      try {
        const extras = JSON.parse(cfg.colaborador_programas_valores || '{}') as Record<string, { programas?: string[]; valor_operador?: number }>;
        const meu = c ? extras[c.id] : undefined;
        setProgramasMultiplos(meu?.programas ?? (c?.programa_id ? [c.programa_id] : []));
        setValorOperador(meu?.valor_operador ? String(meu.valor_operador) : '');
      } catch { /* sem programas múltiplos guardados ainda */ }
      setMensalidades(m);
      setPagamentos(pags);
      setConfig(cfg);
      setProgramas(progs);
      setConfirmacoes(conf.filter((x) => x.pessoa_id === colaboradorId));
      setRemuneracoes(rems.filter((x) => x.colaborador_id === colaboradorId));
    } catch (err) {
      setErro(err instanceof Error ? err.message : 'Não foi possível carregar seus dados.');
    }
  }

  useEffect(() => {
    carregar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [colaboradorId]);

  const hoje = new Date().toISOString().slice(0, 10);

  const situacao = useMemo(() => {
    const abertas = mensalidades.filter((m) => m.situacao !== 'pago');
    if (abertas.some((m) => m.vencimento < hoje)) return 'Atrasado';
    if (abertas.length > 0) return 'Pendente';
    return 'Em dia';
  }, [mensalidades, hoje]);

  const totalPendente = mensalidades
    .filter((m) => m.situacao !== 'pago')
    .reduce((s, m) => s + m.valor, 0);

  /** O carnê só traz as parcelas pendentes: as já pagas não entram na
   * tabela, nas fichas nem no PDF. */
  const pendentesCarne = mensalidades.filter((m) => m.situacao !== 'pago');

  /** QR Codes Pix das parcelas do carnê, com a chave própria da rádio. */
  const qrsCarne = useQrsParcelas(
    pendentesCarne.map((m) => ({ competencia: m.competencia, valor: m.valor, txid: gerarTxid(colaborador?.codigo ?? '', m.competencia) })),
    config.radio_pix_chave ?? '',
    config.radio_pix_beneficiario || 'Rádio Nordeste FM 104,9',
    config.radio_pix_cidade || 'Guarabira',
  );
  /** Valor mensal do carnê exibido: o da primeira mensalidade gerada,
   * caindo para o valor guardado no cadastro se ainda não houver mensalidade. */
  const valorMensalCarne = mensalidades[0]?.valor ?? colaborador?.valor_mensalidade ?? 0;

  async function baixarCarnePdf() {
    if (!colaborador || pendentesCarne.length === 0) return;
    const total = pendentesCarne.reduce((s, m) => s + m.valor, 0);
    const ano = pendentesCarne[0].competencia.slice(0, 4);
    await gerarCarnePdf({
      titulo: 'Carnê do Colaborador — Rádio Nordeste FM 104,9',
      logoUrl: '/logo-nordeste.png',
      logoFormato: 'PNG',
      instituicaoNome: 'Rádio Nordeste FM 104,9',
      instituicaoLinhas: [
        'Rádio comunitária — Guarabira/PB • RADCOM • 104,9 FM',
        'Mantenedora e detentora da concessão: AMARBN — Associação dos Moradores e Agricultores Rurais do Bairro do Nordeste I',
        config.cnpj ? `CNPJ: ${config.cnpj}` : '',
        config.endereco || '',
      ].filter(Boolean),
      pessoaTitulo: 'Dados do colaborador',
      pessoaLinhas: [
        { rotulo: 'Nome:', valor: colaborador.nome },
        { rotulo: 'Código:', valor: colaborador.codigo },
        { rotulo: 'CPF:', valor: mascararCpf(colaborador.cpf) },
        { rotulo: 'Cargo:', valor: colaborador.cargo ?? 'Apresentador / Repórter / Comentarista' },
        { rotulo: 'Programa:', valor: colaborador.programa?.nome ?? '—' },
        { rotulo: 'Contribuição mensal:', valor: brl(valorMensalCarne) },
        { rotulo: 'Vencimento:', valor: `dia ${colaborador.dia_vencimento}` },
      ],
      periodo: `${competenciaLabel(pendentesCarne[0].competencia)} a ${competenciaLabel(pendentesCarne[pendentesCarne.length - 1].competencia)}`,
      quantidade: pendentesCarne.length,
      total,
      totalPendente,
      parcelas: pendentesCarne.map((m) => {
        const item = qrsCarne[m.competencia];
        return {
          competencia: m.competencia,
          vencimento: m.vencimento,
          valor: m.valor,
          situacao: m.situacao === 'pago' ? 'pago' : m.vencimento < hoje ? 'atrasado' : 'pendente',
          qr: item?.qr ?? '',
          payload: item?.payload ?? '',
        };
      }),
      beneficiarioNome: config.radio_pix_beneficiario || 'Rádio Nordeste FM 104,9',
      sacadoNome: colaborador.nome,
      sacadoId: `Código ${colaborador.codigo}`,
      sacadoCpf: mascararCpf(colaborador.cpf),
      chaveConfigurada: Boolean(config.radio_pix_chave),
      arquivo: `carne-radio-${colaborador.codigo}-${ano}.pdf`,
    });
  }

  if (!colaborador) {
    const carregando = erro ? <Aviso tipo="erro" texto={erro} /> : <p>Carregando seus dados…</p>;
    if (embutido) return <div>{carregando}</div>;
    return (
      <div>
        <CabecalhoRadio nome={sessao?.nome} aoSair={sair} aoClicarLogo={voltarInicio} />
        <main className="pagina">{carregando}</main>
      </div>
    );
  }

  const ehOperador = /operador/i.test(colaborador.cargo ?? '');
  const ehResponsavel = colaborador.papel_programa === 'responsavel';
  const ehAgregado = !ehOperador && colaborador.papel_programa === 'agregado';
  const responsavelSelecionado = programaSel ? responsaveis[programaSel] : undefined;
  const conflitoResponsavel = Boolean(souResponsavel && responsavelSelecionado && responsavelSelecionado.id !== colaborador.id);
  /** Bloqueio (Alex, 14/12/2026): remuneração liberada pela diretoria e não
   * confirmada pelo operador em 5 dias bloqueia carteira digital/crachá,
   * contrato e requerimentos de documentação até ele confirmar. */
  const bloqueantes = ehOperador ? remuneracoes.filter((r) => remuneracaoBloqueandoOperador(r)) : [];
  const bloqueado = bloqueantes.length > 0;

  const conteudoRadio = (
    <>
      <main className={embutido ? undefined : 'pagina'}>
        {ehResponsavel && (
          <PopupContribuicao chave={`popup-contribuicao-colaborador-${colaborador.id}`} titulo="💚 Por que doar regularmente?">
            <p style={{ marginTop: 0 }}>
              Contribua para melhorar a infraestrutura da <b>Rádio Nordeste FM 104,9</b>,
              nossa rádio comunitária, e para trabalharmos para melhorar a infraestrutura
              da <b>AMARBN</b> — sede, equipamentos e espaço físico —, mantendo a
              associação e a emissora no ar e prestando serviços à comunidade.
            </p>
            <p>
              Contribua regularmente e mantenha suas credenciais ativas:
              crachá digital válido e acesso aos documentos da rádio.
              Obrigado pelo apoio! 💚
            </p>
          </PopupContribuicao>
        )}
        {erro && <Aviso tipo="erro" texto={erro} />}
        {bloqueado && (
          <Aviso
            tipo="erro"
            texto={`🔒 Acesso restrito: não foi confirmada a remuneração de ${bloqueantes.map((r) => `${brl(r.valor)} (${competenciaLabel(r.competencia)})`).join(', ')} no prazo de ${PRAZO_CONFIRMACAO_REMUNERACAO_DIAS} dias após a liberação pela diretoria. A carteira digital/crachá, o contrato voluntário e os requerimentos de documentação encontram-se temporariamente indisponíveis. Confirme o recebimento na área de Remunerações para restabelecer os acessos correspondentes.`}
          />
        )}
        {ehResponsavel && confirmacoes.some((c) => c.status === 'aguardando') && (
          <Aviso
            tipo="info"
            texto="⏳ Você comunicou contribuição(ões) via Pix aguardando confirmação da diretoria. O recibo da contribuição é liberado após a diretoria verificar o recebimento do valor."
          />
        )}

        {/* Abas no topo (Alex, 17/12/2026): declaração, contrato, criar
            enquete e todo o resto em aba própria — página curta, sem
            empilhar todas as seções no painel. */}
        <div className="menu-lateral abas-topo">
          {([
            { id: 'painel', rotulo: 'Painel' },
            { id: 'programa', rotulo: 'Meu programa' },
            { id: 'cracha', rotulo: ehOperador ? 'Carteirinha' : 'Crachá digital' },
            ...((ehResponsavel || pagamentos.length > 0)
              ? [{ id: 'contribuicoes' as const, rotulo: 'Minhas contribuições' }] : []),
            ...(ehOperador ? [{ id: 'remuneracoes' as const, rotulo: 'Remunerações' }] : []),
            { id: 'notificacoes', rotulo: `🔔 Notificações${notifNaoLidas > 0 ? ` ${notifNaoLidas}` : ''}` },
            { id: 'enquetes', rotulo: '🗳️ Enquetes' },
            { id: 'noticias', rotulo: 'Enviar notícia' },
            { id: 'declaracao', rotulo: 'Declaração' },
            { id: 'contrato', rotulo: 'Contrato' },
            { id: 'senha', rotulo: 'Alterar senha' },
          ] as { id: AbaRadio; rotulo: string }[]).map((a) => (
            <button
              key={a.id}
              className={`btn ${aba === a.id ? 'btn-primario ativo' : 'btn-fantasma-escuro'}`}
              onClick={() => { setAba(a.id); window.scrollTo({ top: 0 }); }}
            >
              {a.rotulo}
            </button>
          ))}
        </div>

        {aba === 'painel' && (<>
        <div className="grade grade-4">
          <div className="cartao indicador">
            <div className="valor">{colaborador.codigo}</div>
            <div className="rotulo">Código do colaborador</div>
          </div>
          <div className="cartao indicador">
            <div className="valor">{colaborador.programa?.nome ?? '—'}</div>
            <div className="rotulo">Programa</div>
          </div>
          <div className="cartao indicador">
            <div className="valor">{ehResponsavel ? brl(colaborador.valor_mensalidade) : 'Sem contribuição'}</div>
            <div className="rotulo">{ehOperador ? 'Operador de Áudio' : ehResponsavel ? 'Contribuição mensal — responsável' : 'Agregado do programa'}</div>
          </div>
          <div className={`cartao indicador ${!ehResponsavel || situacao === 'Em dia' ? 'destaque' : 'erro'}`}>
            <div className="valor">{ehResponsavel ? situacao : 'Ativo'}</div>
            <div className="rotulo">
              {!ehResponsavel ? 'Situação' : situacao === 'Em dia' ? 'Situação' : `Contribuição pendente: ${brl(totalPendente)}`}
            </div>
          </div>
        </div>


        {ehAgregado && (
          <div style={{ marginTop: 14 }}>
            <Aviso tipo="info" texto={`👥 Cadastro vinculado ao programa ${colaborador.programa?.nome ?? ''} na condição de agregado, sem contribuição. A contribuição do programa é única e de responsabilidade exclusiva do responsável${colaborador.responsavel_programa_nome ? ` (${colaborador.responsavel_programa_nome})` : ''}, na condição de doação voluntária à AMARBN. Não são emitidas cobranças nem notificações de contribuição ao agregado.`} />
          </div>
        )}

        {(!colaborador.cpf || !colaborador.telefone || !colaborador.email) && (
          <div style={{ marginTop: 14 }}>
            <Cartao titulo="✏️ Conclusão do cadastro">
              <p style={{ marginTop: 0 }}>
                Seu cadastro foi registrado pela direção e a senha de acesso já foi definida.
                Complete as informações cadastrais — nome completo, CPF e contatos — para
                concluir o cadastro.
              </p>
              {okMsg && <Aviso tipo="sucesso" texto={okMsg} />}
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const fd = new FormData(e.currentTarget);
                  const cpf = String(fd.get('cpf') || '').trim();
                  if (cpf.replace(/\D/g, '').length !== 11) {
                    setErro('Informe um CPF válido, com 11 dígitos.');
                    return;
                  }
                  try {
                    await saveRadioColaborador({
                      id: colaborador.id,
                      nome: String(fd.get('nome') || '').trim() || colaborador.nome,
                      cpf,
                      email: String(fd.get('email') || '').trim() || null,
                      telefone: String(fd.get('telefone') || '').trim(),
                      whatsapp: String(fd.get('telefone') || '').trim(),
                      situacao: 'ativo',
                    });
                    setOkMsg('Cadastro concluído com sucesso. Agradecemos a colaboração.');
                    await carregar();
                  } catch (err) {
                    setErro(err instanceof Error ? err.message : 'Não foi possível concluir o cadastro.');
                  }
                }}
              >
                <Campo name="nome" required rotulo="Nome completo" defaultValue={colaborador.nome} />
                <Campo name="cpf" required rotulo="CPF" placeholder="000.000.000-00" defaultValue={colaborador.cpf ?? ''} />
                <Campo name="email" type="email" rotulo="E-mail (recomendado para o acesso)" placeholder="seu@email.com" defaultValue={colaborador.email ?? ''} />
                <Campo name="telefone" required rotulo="Telefone / WhatsApp" placeholder="(83) 99999-9999" defaultValue={colaborador.telefone ?? colaborador.whatsapp ?? ''} />
                <Botao>Salvar meus dados</Botao>
              </form>
            </Cartao>
          </div>
        )}

        <div className="grade grade-4" style={{ marginTop: 14 }}>
          {([
            { id: 'programa', rotulo: '📻 Meu programa' },
            { id: 'cracha', rotulo: ehOperador ? '🪪 Carteirinha' : '🪪 Crachá digital' },
            { id: 'enquetes', rotulo: '🗳️ Enquetes' },
            { id: 'declaracao', rotulo: '📄 Declaração' },
            { id: 'contrato', rotulo: '✍️ Contrato' },
            { id: 'noticias', rotulo: '📰 Enviar notícia' },
          ] as { id: AbaRadio; rotulo: string }[]).map((a) => (
            <button key={a.id} className="btn btn-fantasma-escuro" style={{ padding: '14px 10px' }}
              onClick={() => { setAba(a.id); window.scrollTo({ top: 0 }); }}>
              {a.rotulo}
            </button>
          ))}
        </div>
        </>)}

        {aba === 'programa' && (
        <div style={{ marginTop: 14 }}>
          <Cartao titulo="Vinculação ao programa para conclusão do cadastro">
            {!ehOperador && (
              <p style={{ marginTop: 0 }}>
                Selecione o programa do qual participa e indique se é o <b>responsável</b> pela contribuição correspondente. Caso não seja, o cadastro será vinculado na condição de <b>agregado, sem contribuição</b> e sem notificações de contribuição.
              </p>
            )}
            {okMsg && <Aviso tipo="sucesso" texto={okMsg} />}
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const fd = new FormData(e.currentTarget);
                let programaId = String(fd.get('programa') || '') || null;
                const nomeNovoPrograma = String(fd.get('novo_programa') || '').trim();
                const responsavel = !ehOperador && souResponsavel;
                const valor = responsavel
                  ? Number(String(fd.get('valor_contribuicao') || '').replace(',', '.'))
                  : 0;
                if (responsavel && !programaId) {
                  setErro('Escolha o programa do qual você é o responsável.');
                  return;
                }
                if (responsavel && !(valor > 0)) {
                  setErro('Informe o valor da sua contribuição mensal.');
                  return;
                }
                if (programaId === '__novo__' && !nomeNovoPrograma) {
                  setErro('Digite o nome do seu programa.');
                  return;
                }
                if ((programaId || nomeNovoPrograma) && (!horaInicio || !horaFim)) {
                  setErro('Informe o horário de início e de término do programa.');
                  return;
                }
                if ((programaId || nomeNovoPrograma) && diasPrograma.length === 0) {
                  setErro('Escolha os dias da semana em que o programa vai ao ar.');
                  return;
                }
                try {
                  if (programaId === '__novo__') {
                    const existente = programas.find(
                      (p) => p.nome.trim().toLowerCase() === nomeNovoPrograma.toLowerCase(),
                    );
                    programaId = existente
                      ? existente.id
                      : (await saveRadioPrograma({ nome: nomeNovoPrograma, ativo: true })).id;
                  }
                  const salvoPrograma = await saveRadioColaborador({
                    id: colaborador.id,
                    programa_id: programaId,
                    valor_mensalidade: ehOperador ? 0 : valor,
                  }, { papelPrograma: ehOperador ? undefined : responsavel ? 'responsavel' : 'agregado' });
                  {
                    let extras: Record<string, unknown> = {};
                    try { extras = JSON.parse(config.colaborador_programas_valores || '{}'); } catch { extras = {}; }
                    const todosProgramas = Array.from(new Set([
                      ...(programaId ? [programaId] : []),
                      ...programasMultiplos,
                    ]));
                    extras[colaborador.id] = {
                      programas: todosProgramas,
                      valor_radio: salvoPrograma.valor_mensalidade,
                      valor_operador: responsavel
                        ? Number(String(fd.get('valor_operador') || '').replace(',', '.')) || 0
                        : 0,
                      atualizado_por: colaborador.nome,
                      atualizado_em: new Date().toISOString(),
                    };
                    await saveConfig('colaborador_programas_valores', JSON.stringify(extras));
                  }
                  if (programaId) {
                    let horarios: Record<string, unknown> = {};
                    try { horarios = JSON.parse(config.programas_horarios_radio || '{}'); } catch { horarios = {}; }
                    horarios[programaId] = {
                      inicio: horaInicio,
                      fim: horaFim,
                      dias: diasPrograma,
                      atualizado_por: colaborador.nome,
                      atualizado_em: new Date().toISOString(),
                    };
                    await saveConfig('programas_horarios_radio', JSON.stringify(horarios));
                  }
                  setOkMsg(salvoPrograma.aviso_papel_programa
                    ?? (salvoPrograma.papel_programa === 'responsavel'
                      ? 'Cadastro concluído com sucesso. Você consta como responsável pela contribuição do programa, na condição de doação voluntária à AMARBN.'
                      : 'Vinculação ao programa registrada. Na condição de agregado, não há cobrança nem emissão de notificações de contribuição.'));
                  await carregar();
                } catch (err) {
                  setErro(err instanceof Error ? err.message : 'Não foi possível salvar.');
                }
              }}
            >
              <SelectCampo
                name="programa"
                rotulo="Programa do qual participa"
                value={programaSel}
                onChange={(e) => {
                  const v = e.target.value;
                  setProgramaSel(v);
                  try {
                    const horarios = JSON.parse(config.programas_horarios_radio || '{}') as Record<string, { inicio?: string; fim?: string; dias?: string[] }>;
                    const h = horarios[v];
                    setHoraInicio(h?.inicio ?? '');
                    setHoraFim(h?.fim ?? '');
                    setDiasPrograma(h?.dias ?? []);
                  } catch { /* sem horário guardado ainda */ }
                }}
              >
                <option value="">Selecione o programa…</option>
                {programas.map((p) => (
                  <option key={p.id} value={p.id}>{p.nome}</option>
                ))}
                <option value="__novo__">Programa não localizado na relação — cadastrar</option>
              </SelectCampo>
              {programaSel === '__novo__' && (
                <Campo
                  name="novo_programa"
                  rotulo="Nome do seu programa"
                  required
                  placeholder="Digite o nome do programa"
                />
              )}
              <fieldset style={{ border: '1px solid var(--borda)', borderRadius: 10, padding: '10px 12px', margin: '0 0 12px' }}>
                <legend style={{ fontWeight: 700, color: 'var(--muted)', padding: '0 6px' }}>
                  {ehOperador
                    ? 'Programas nos quais atua como operador (é possível selecionar vários)'
                    : 'Programas dos quais participa (é possível selecionar vários)'}
                </legend>
                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                  {programas.map((prog) => (
                    <label key={prog.id} style={{ display: 'flex', gap: 6, alignItems: 'center', padding: '6px 0' }}>
                      <input
                        type="checkbox"
                        checked={programasMultiplos.includes(prog.id) || programaSel === prog.id}
                        onChange={(e) => setProgramasMultiplos((atual) => e.target.checked
                          ? Array.from(new Set([...atual, prog.id]))
                          : atual.filter((x) => x !== prog.id))}
                      />
                      {prog.nome}
                    </label>
                  ))}
                </div>
                {ehOperador && (
                  <p style={{ color: 'var(--muted)', fontSize: '0.88rem', margin: '6px 0 0' }}>
                    O operador pode atuar em mais de um programa. Selecione todos os programas nos quais atua.
                  </p>
                )}
              </fieldset>
              {programaSel && (
                <>
                  <div className="form-linha">
                    <Campo
                      rotulo="Horário de início"
                      type="time"
                      required
                      value={horaInicio}
                      onChange={(e) => setHoraInicio(e.target.value)}
                    />
                    <Campo
                      rotulo="Horário de término"
                      type="time"
                      required
                      value={horaFim}
                      onChange={(e) => setHoraFim(e.target.value)}
                    />
                  </div>
                  <fieldset style={{ border: '1px solid var(--borda)', borderRadius: 10, padding: '10px 12px', margin: '0 0 12px' }}>
                    <legend style={{ fontWeight: 700, color: 'var(--muted)', padding: '0 6px' }}>
                      Dias em que o programa vai ao ar
                    </legend>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 8 }}>
                      <button type="button" className="btn btn-fantasma-escuro" onClick={() => setDiasPrograma(['seg', 'ter', 'qua', 'qui', 'sex', 'sab', 'dom'])}>
                        Todos os dias
                      </button>
                      <button type="button" className="btn btn-fantasma-escuro" onClick={() => setDiasPrograma(['seg', 'ter', 'qua', 'qui', 'sex'])}>
                        Segunda a sexta
                      </button>
                      <button type="button" className="btn btn-fantasma-escuro" onClick={() => setDiasPrograma(['sab', 'dom'])}>
                        Sábado e domingo
                      </button>
                    </div>
                    <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                      {([['seg', 'Segunda'], ['ter', 'Terça'], ['qua', 'Quarta'], ['qui', 'Quinta'], ['sex', 'Sexta'], ['sab', 'Sábado'], ['dom', 'Domingo']] as const).map(([valorDia, rotuloDia]) => (
                        <label key={valorDia} style={{ display: 'flex', gap: 6, alignItems: 'center', padding: '6px 0' }}>
                          <input
                            type="checkbox"
                            checked={diasPrograma.includes(valorDia)}
                            onChange={(e) => setDiasPrograma((atual) => e.target.checked ? [...atual, valorDia] : atual.filter((d) => d !== valorDia))}
                          />
                          {rotuloDia}
                        </label>
                      ))}
                    </div>
                  </fieldset>
                </>
              )}
              {!ehOperador && (
                <>
                  <fieldset style={{ border: '1px solid var(--borda)', borderRadius: 10, padding: '10px 12px', margin: '0 0 12px' }}>
                    <legend style={{ fontWeight: 700, color: 'var(--muted)', padding: '0 6px' }}>
                      Você é o responsável pela contribuição do programa?
                    </legend>
                    <label style={{ display: 'flex', gap: 8, alignItems: 'center', padding: '6px 0' }}>
                      <input
                        type="radio"
                        name="responsavel"
                        checked={souResponsavel}
                        onChange={() => setSouResponsavel(true)}
                      />
                      Sim, sou o responsável pelo programa
                    </label>
                    <label style={{ display: 'flex', gap: 8, alignItems: 'center', padding: '6px 0' }}>
                      <input
                        type="radio"
                        name="responsavel"
                        checked={!souResponsavel}
                        onChange={() => setSouResponsavel(false)}
                      />
                      Não, sou agregado do programa (sem contribuição)
                    </label>
                  </fieldset>
                  {conflitoResponsavel && (
                    <Aviso tipo="erro" texto={`⚠️ Este programa já possui responsável pela contribuição (${responsavelSelecionado?.nome}). Ao salvar, o cadastro será vinculado na condição de agregado, sem contribuição. A transferência de responsabilidade é atribuição exclusiva da diretoria.`} />
                  )}
                  {souResponsavel && (
                    <>
                      <Campo
                        name="valor_contribuicao"
                        rotulo="Valor mensal da doação voluntária à AMARBN (R$)"
                        type="number"
                        min="0.01"
                        step="0.01"
                        inputMode="decimal"
                        required
                        defaultValue={colaborador.valor_mensalidade > 0 ? colaborador.valor_mensalidade : ''}
                        placeholder="Ex.: 100,00"
                      />
                      <Campo
                        name="valor_operador"
                        rotulo="Valor da contribuição mensal para o Operador (R$)"
                        type="number"
                        min="0"
                        step="0.01"
                        inputMode="decimal"
                        value={valorOperador}
                        onChange={(e) => setValorOperador(e.target.value)}
                        placeholder="Ex.: 50,00"
                      />
                      <p style={{ color: 'var(--muted)', fontSize: '0.92rem' }}>
                        Os valores são registrados separadamente: a <b>doação voluntária destinada
                        à AMARBN</b> e a remuneração do <b>operador</b> do programa.
                      </p>
                      <p style={{ color: 'var(--muted)', fontSize: '0.92rem' }}>
                        <b>Vencimento:</b> dia {colaborador.dia_vencimento}. Ao salvar, o cadastro será concluído
                        e as contribuições do ano serão geradas com base neste valor.
                      </p>
                    </>
                  )}
                </>
              )}
              <Botao>Salvar</Botao>
            </form>
          </Cartao>
        </div>

        )}

        {aba === 'cracha' && (
        <div style={{ marginTop: 14 }}>
          <Cartao titulo={ehOperador ? "Minha carteirinha de operador" : "Meu crachá digital"}>
            {bloqueado ? (
              <BloqueioOperador titulo="Carteira digital bloqueada" bloqueantes={bloqueantes} aoConfirmar={carregar} />
            ) : (
            <CrachaColaborador
              colaborador={colaborador}
              aoRecarregar={carregar}
              aoAntesDeImprimir={() => setMostrarCarne(false)}
            />
            )}
          </Cartao>
        </div>

        )}

        {ehOperador && aba === 'remuneracoes' && (
          <div style={{ marginTop: 14 }}>
            <RemuneracoesOperador colaborador={colaborador} lista={remuneracoes} aoRecarregar={carregar} />
          </div>
        )}

        {aba === 'notificacoes' && (
          <div style={{ marginTop: 14 }}>
            <AbaNotificacoesPessoa
              origem="radio"
              pessoaId={colaborador.id}
              derivados={ehResponsavel ? avisosDerivadosColaborador(mensalidades, pagamentos, confirmacoes) : []}
              ocultarContribuicao={!ehResponsavel}
              aoMudarNaoLidas={setNotifNaoLidas}
            />
          </div>
        )}

        <div className="grade" style={{ marginTop: 14 }}>
          {ehResponsavel && aba === 'contribuicoes' && (
          <>
          <Cartao titulo="Minhas contribuições">
            <p>
              <b>Colaborador:</b> {colaborador.nome} • <b>Código:</b> {colaborador.codigo} •{' '}
              <b>Programa:</b> {colaborador.programa?.nome ?? '—'} •{' '}
              <b>Vencimento:</b> dia {colaborador.dia_vencimento}
            </p>
            <SelectCampo rotulo="Ano" value={String(anoContribuicoes)} onChange={(e) => setAnoContribuicoes(Number(e.target.value))}>
              {Array.from(new Set([new Date().getFullYear(), ...mensalidades.map((m) => Number(m.competencia.slice(0, 4)))]))
                .sort((a, b) => b - a)
                .map((ano) => <option key={ano} value={ano}>{ano}</option>)}
            </SelectCampo>
            {mensalidades.length === 0 && !(colaborador.valor_mensalidade > 0) ? (
              <p>Não há contribuições registradas no momento.</p>
            ) : (
              <div className="tabela-wrap">
                <table className="tabela">
                  <thead>
                    <tr><th>Competência</th><th>Vencimento</th><th>Valor</th><th>Situação</th><th></th></tr>
                  </thead>
                  <tbody>
                    {Array.from({ length: 12 }, (_, i) => {
                      const competencia = `${anoContribuicoes}-${String(i + 1).padStart(2, '0')}`;
                      const m = mensalidades.find((x) => x.competencia === competencia);
                      const dia = Math.min(colaborador.dia_vencimento || 10, 28);
                      return (
                      <tr key={competencia}>
                        <td>{competenciaLabel(competencia)}</td>
                        <td>{formatarData(m?.vencimento ?? `${competencia}-${String(dia).padStart(2, '0')}`)}</td>
                        <td>{brl(m?.valor ?? colaborador.valor_mensalidade)}</td>
                        <td>
                          {!m ? (
                            <span className="etiqueta etiqueta-pendente">não gerada</span>
                          ) : m.situacao === 'pago' ? (
                            <span className="etiqueta etiqueta-pago">baixada</span>
                          ) : m.vencimento < hoje ? (
                            <span className="etiqueta etiqueta-atrasado">atrasado</span>
                          ) : (
                            <span className="etiqueta etiqueta-pendente">pendente</span>
                          )}
                          {m && (
                            <div style={{ fontSize: '0.8rem', color: 'var(--muted)', marginTop: 2 }}>
                              {rotuloStatusConfirmacao(confirmacaoPorMensalidade(confirmacoes)[m.id], m.situacao === 'pago')}
                            </div>
                          )}
                        </td>
                        <td>
                          {m && m.situacao !== 'pago' && confirmacaoPorMensalidade(confirmacoes)[m.id]?.status !== 'aguardando' && (
                            <button
                              className="btn btn-primario"
                              onClick={() => {
                                setContribuicaoParaPagar(m.id);
                                document.getElementById('contribuicao-pix-radio')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                              }}
                            >
                              💬 Notificar contribuição
                            </button>
                          )}
                          {m && m.situacao !== 'pago' && confirmacaoPorMensalidade(confirmacoes)[m.id]?.status === 'aguardando' && (
                            <span className="etiqueta etiqueta-pendente">aguardando confirmação da diretoria</span>
                          )}
                        </td>
                      </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Cartao>

          {pendentesCarne.length > 0 && (
            <div>
              <Botao
                style={{ width: '100%', padding: '16px', fontSize: '1.1rem' }}
                onClick={() => setMostrarCarne(true)}
              >
                🖨️ Prévia do carnê — baixar / imprimir
              </Botao>
              {mostrarCarne && (
                <PreviaCarne
                  titulo="Prévia do carnê — Rádio Nordeste FM 104,9"
                  totalPendente={totalPendente}
                  aoBaixarPdf={baixarCarnePdf}
                  aoFechar={() => setMostrarCarne(false)}
                  capa={{
                    logoSrc: '/logo-nordeste.png',
                    logoAlt: 'Logomarca da Rádio Nordeste FM 104,9',
                    titulo: 'Carnê do Colaborador — Rádio Nordeste FM 104,9',
                    linhas: [
                      `${colaborador.nome} — Código ${colaborador.codigo} • Programa: ${colaborador.programa?.nome ?? '—'}`,
                      `Contribuição mensal: ${brl(valorMensalCarne)} • Vencimento: dia ${colaborador.dia_vencimento}`,
                    ],
                  }}
                  fichas={pendentesCarne.map((m) => {
                    const item = qrsCarne[m.competencia];
                    return {
                      logoSrc: '/logo-nordeste.png',
                      logoAlt: 'Logomarca da Rádio Nordeste FM 104,9',
                      titulo: 'Carnê de Contribuição — Rádio Nordeste FM 104,9',
                      beneficiarioNome: config.radio_pix_beneficiario || 'Rádio Nordeste FM 104,9',
                      sacadoNome: colaborador.nome,
                      sacadoId: `Código ${colaborador.codigo}`,
                      sacadoCpf: mascararCpf(colaborador.cpf),
                      competencia: m.competencia,
                      vencimento: m.vencimento,
                      valor: m.valor,
                      situacao: m.situacao === 'pago' ? 'pago' : m.vencimento < hoje ? 'atrasado' : 'pendente',
                      qr: item?.qr ?? '',
                      payload: item?.payload ?? '',
                      chaveConfigurada: Boolean(config.radio_pix_chave),
                    };
                  })}
                />
              )}
            </div>
          )}
          </>
          )}
          {ehResponsavel && aba === 'contribuicoes' && (
            <div id="contribuicao-pix-radio" style={{ scrollMarginTop: 12 }}>
              <PagarRadioPix
                pendentes={mensalidades.filter((m) => m.situacao !== 'pago')}
                colaborador={colaborador}
                config={config}
                confirmacoes={confirmacaoPorMensalidade(confirmacoes)}
                aoConfirmar={carregar}
                selecionadaInicial={contribuicaoParaPagar}
              />
            </div>
          )}

          {aba === 'contribuicoes' && (mensalidades.some((m) => m.situacao === 'pago') || confirmacoes.some((c) => c.status !== 'confirmado')) && (
            <Cartao titulo="Minhas contribuições — recibos">
              {confirmacoes.filter((c) => c.status !== 'confirmado').map((c) => (
                <Aviso
                  key={c.id}
                  tipo={c.status === 'aguardando' ? 'info' : 'erro'}
                  texto={c.status === 'aguardando'
                    ? `⏳ ${competenciaLabel(c.competencia)} (${brl(c.valor)}): aguardando confirmação da diretoria — recibo liberado após a confirmação do recebimento.`
                    : `⚠️ ${competenciaLabel(c.competencia)} (${brl(c.valor)}): recebimento não confirmado pela diretoria, por não ter sido identificado o valor. Verifique a contribuição realizada e comunique-a novamente na área de contribuição via Pix.`}
                />
              ))}
              {mensalidades.some((m) => m.situacao === 'pago') && (
              <div className="tabela-wrap">
                <table className="tabela">
                  <thead>
                    <tr><th>Referência</th><th>Valor</th><th>Data</th><th>Recibo</th></tr>
                  </thead>
                  <tbody>
                    {mensalidades.filter((m) => m.situacao === 'pago').map((m) => {
                      const pagamento = pagamentos.find((pg) => pg.mensalidade_id === m.id);
                      const dadosRecibo = {
                        nome: colaborador.nome,
                        cpf: colaborador.cpf,
                        codigo: colaborador.codigo,
                        cargo: colaborador.cargo,
                        programa: colaborador.programa?.nome,
                        valor: pagamento?.valor ?? m.valor,
                        competencia: m.competencia,
                        dataPagamento: pagamento?.data_pagamento ?? m.vencimento,
                        forma: pagamento?.forma,
                      };
                      return (
                        <tr key={m.id}>
                          <td>{competenciaLabel(m.competencia)}</td>
                          <td>{brl(dadosRecibo.valor)}</td>
                          <td>{formatarData(dadosRecibo.dataPagamento)}</td>
                          <td>
                            <button className="btn btn-fantasma-escuro" onClick={() => gerarReciboDoacaoVoluntariaPdf(dadosRecibo)}>
                              Recibo da contribuição
                            </button>{' '}
                            <button className="btn btn-fantasma-escuro" onClick={() => gerarReciboDoacaoVoluntariaPdf(dadosRecibo, true)}>
                              Compartilhar
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              )}
            </Cartao>
          )}

          {aba === 'enquetes' && (
          <div id="votacoes-radio" style={{ marginTop: 14, scrollMarginTop: 12 }}>
            <VotacoesArea
              origem="radio"
              pessoaId={colaborador.id}
              nome={colaborador.nome}
              identificacao={colaborador.codigo}
              rotuloIdentificacao="Código"
              publico="colaboradores"
            />
          </div>
          )}

          {aba === 'noticias' && (
          <div style={{ marginTop: 14 }}>
            <EnviarNoticia nome={colaborador.nome} autorRef={`colaborador:${colaborador.codigo}`} />
          </div>
          )}

          {aba === 'declaracao' && (bloqueado ? (
            <Cartao titulo="Solicitar declaração">
              <BloqueioOperador titulo="Requerimentos bloqueados" bloqueantes={bloqueantes} aoConfirmar={carregar} />
            </Cartao>
          ) : (
            <SolicitarDeclaracao colaborador={colaborador} />
          ))}

          {aba === 'contrato' && (bloqueado ? (
            <Cartao titulo="Meu contrato de trabalho voluntário">
              <BloqueioOperador titulo="Contrato bloqueado" bloqueantes={bloqueantes} aoConfirmar={carregar} />
            </Cartao>
          ) : (
            <MeuContrato colaborador={colaborador} />
          ))}

          {aba === 'senha' && (
          <Cartao titulo="Alterar senha">
            <AlterarSenhaColaborador />
          </Cartao>
          )}
        </div>
      </main>
    </>
  );
  if (embutido) return conteudoRadio;
  return (
    <div>
      <CabecalhoRadio nome={sessao?.nome} aoSair={sair} aoClicarLogo={voltarInicio} />
      {conteudoRadio}
      <footer className="rodape">
        Rádio Nordeste FM 104,9 — Área do Colaborador
        <br />
        <strong>Desenvolvido por Alex Paiva ® 2026</strong>
      </footer>
    </div>
  );
}

/** Crachá digital do colaborador: foto, logomarca da rádio, QR Code de
 * verificação e cargo. A impressão usa o bloco `.impressao` só na hora de
 * imprimir, para não misturar com a impressão do carnê. */
function CrachaColaborador({
  colaborador, aoRecarregar, aoAntesDeImprimir,
}: {
  colaborador: RadioColaborador;
  aoRecarregar: () => Promise<void>;
  aoAntesDeImprimir: () => void;
}) {
  const [qrValidacao, setQrValidacao] = useState('');
  const [enviandoFoto, setEnviandoFoto] = useState(false);
  const [msgFoto, setMsgFoto] = useState('');
  const [erroFoto, setErroFoto] = useState('');
  const [imprimindo, setImprimindo] = useState(false);
  const inputFotoRef = useRef<HTMLInputElement>(null);
  const urlValidacao = `${window.location.origin}/?validar-colaborador=${colaborador.codigo}`;
  const cargo = colaborador.cargo ?? 'Apresentador / Repórter / Comentarista';

  useEffect(() => {
    QRCode.toDataURL(urlValidacao, { width: 300, margin: 1 }).then(setQrValidacao).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [colaborador.codigo]);

  useEffect(() => {
    const aoDepois = () => setImprimindo(false);
    window.addEventListener('afterprint', aoDepois);
    return () => window.removeEventListener('afterprint', aoDepois);
  }, []);

  async function enviarFoto(arquivo: File) {
    setEnviandoFoto(true);
    setErroFoto('');
    setMsgFoto('');
    try {
      const url = await uploadFotoColaborador(colaborador.id, arquivo);
      await saveRadioColaborador({ id: colaborador.id, foto_url: url });
      await aoRecarregar();
      setMsgFoto('Fotografia enviada com sucesso.');
    } catch (err) {
      setErroFoto(err instanceof Error ? err.message : 'Não foi possível enviar a fotografia.');
    } finally {
      setEnviandoFoto(false);
    }
  }

  function imprimir() {
    aoAntesDeImprimir();
    setImprimindo(true);
    setTimeout(() => window.print(), 120);
  }

  return (
    <div className="grade">
      <div className={imprimindo ? 'impressao' : ''}>
        <div className="cracha">
          <div className="cab">
            <span className="logo-caixa">
              <img src="/logo-nordeste.png" alt="Logomarca da Rádio Nordeste FM 104,9" />
            </span>
            <div>
              <b>Rádio Nordeste FM</b>
              <div className="sub">104,9 FM • Guarabira/PB</div>
            </div>
          </div>
          <div className="corpo">
            {colaborador.foto_url ? (
              <img className="foto" src={colaborador.foto_url} alt="Foto do colaborador" />
            ) : (
              <div className="foto" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--muted)', padding: 6, textAlign: 'center' }}>
                <span style={{ fontSize: '0.85rem', fontWeight: 700 }}>{colaborador.nome}</span>
              </div>
            )}
            <p className="nome">{colaborador.nome}</p>
            <div className="linha">
              <div className="dados">
                <p>Cargo: {cargo}</p>
                <p>Programa: {colaborador.programa?.nome ?? '—'}</p>
                <p>Código: {colaborador.codigo}</p>
                <p>Situação: {colaborador.situacao}</p>
                <p>Desde: {colaborador.data_inicio ? formatarData(colaborador.data_inicio) : '—'}</p>
              </div>
              <div className="qr">
                {qrValidacao && <img src={qrValidacao} alt="QR Code de validação" />}
                <div className="legenda">Validar</div>
              </div>
            </div>
          </div>
          <div className="rodape-card">Crachá digital — Rádio Nordeste FM 104,9 • Guarabira/PB</div>
        </div>
      </div>
      {msgFoto && <Aviso tipo="sucesso" texto={msgFoto} />}
      {erroFoto && <Aviso tipo="erro" texto={erroFoto} />}
      <div className="acoes">
        <Botao onClick={() => gerarCrachaPdf({
          nome: colaborador.nome, cargo, programa: colaborador.programa?.nome ?? '',
          codigo: colaborador.codigo, situacao: colaborador.situacao,
          desde: colaborador.data_inicio ? formatarData(colaborador.data_inicio) : '',
          fotoUrl: colaborador.foto_url, qrDataUrl: qrValidacao,
        })}>Baixar crachá em PDF</Botao>
        <Botao variante="secundario" onClick={() => gerarCrachaPdf({
          nome: colaborador.nome, cargo, programa: colaborador.programa?.nome ?? '',
          codigo: colaborador.codigo, situacao: colaborador.situacao,
          desde: colaborador.data_inicio ? formatarData(colaborador.data_inicio) : '',
          fotoUrl: colaborador.foto_url, qrDataUrl: qrValidacao,
        }, true)}>Compartilhar PDF no WhatsApp</Botao>
        <Botao variante="secundario" onClick={imprimir}>Imprimir crachá</Botao>
        <Botao variante="secundario" disabled={enviandoFoto} onClick={() => inputFotoRef.current?.click()}>
          {colaborador.foto_url ? 'Trocar foto' : 'Enviar foto'}
        </Botao>
        <a
          className="btn btn-secundario"
          href={`https://wa.me/?text=${encodeURIComponent(`Meu crachá digital — Rádio Nordeste FM 104,9: ${colaborador.nome}, ${cargo}, código ${colaborador.codigo}. Valide em: ${urlValidacao}`)}`}
          target="_blank"
          rel="noreferrer"
        >
          Compartilhar no WhatsApp
        </a>
      </div>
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
  );
}

/** Contribuição via Pix do apresentador, com a chave Pix própria da
 * rádio (radio_pix_*). Espelha o pagamento do associado. */

/** Avisos derivados p/ aba Notificações do colaborador: pendente de
 * baixa, vencido/vence hoje e recibos liberados. Movimentações
 * gravadas vêm das notificações da pessoa. */
function avisosDerivadosColaborador(
  mensalidades: RadioMensalidade[], pagamentos: RadioPagamento[],
  confirmacoes: ConfirmacaoPagamento[],
): AvisoDerivado[] {
  const hoje = new Date().toISOString().slice(0, 10);
  const avisos: AvisoDerivado[] = [];
  mensalidades.filter((m) => m.situacao !== 'pago' && m.valor > 0)
    .sort((a, b) => a.vencimento.localeCompare(b.vencimento)).slice(0, 6)
    .forEach((m) => {
      const conf = confirmacoes.find((c) => c.mensalidade_id === m.id && c.status === 'aguardando');
      if (conf) avisos.push({
        id: `pendente-baixa-${m.id}`, icone: '⏳',
        titulo: `Pendente de baixa — ${competenciaLabel(m.competencia)}`,
        detalhe: `${brl(m.valor)} comunicado${conf.comprovante_url ? ' com comprovante' : ''}; aguardando conferência da diretoria e liberação do recibo.`,
      });
      else if (m.vencimento < hoje) avisos.push({
        id: `vencida-${m.id}`, icone: '⚠️',
        titulo: `Contribuição vencida — ${competenciaLabel(m.competencia)}`,
        detalhe: `${brl(m.valor)} • vencimento em ${formatarData(m.vencimento)}. Acesse a área de contribuições para realizar a contribuição via Pix, anexar o comprovante e selecionar “Notificar contribuição”.`,
      });
      else if (m.vencimento === hoje) avisos.push({
        id: `vence-hoje-${m.id}`, icone: '📅',
        titulo: `Contribuição vence hoje — ${competenciaLabel(m.competencia)}`,
        detalhe: `${brl(m.valor)} • vencimento ${formatarData(m.vencimento)}.`,
      });
    });
  pagamentos.slice(0, 3).forEach((pg) => avisos.push({
    id: `recibo-radio-${pg.id}`, icone: '🧾',
    titulo: 'Recibo da contribuição liberado',
    detalhe: `${pg.mensalidade ? competenciaLabel(pg.mensalidade.competencia) : ''} • ${brl(pg.valor)} • disponível em "Minhas contribuições".`,
    data: formatarData(pg.data_pagamento),
  }));
  return avisos;
}

function PagarRadioPix({
  pendentes, colaborador, config, confirmacoes, aoConfirmar, selecionadaInicial,
}: {
  pendentes: RadioMensalidade[];
  colaborador: RadioColaborador;
  config: Record<string, string>;
  confirmacoes: Record<string, ConfirmacaoPagamento>;
  aoConfirmar: () => Promise<void>;
  selecionadaInicial?: string;
}) {
  const [selecionada, setSelecionada] = useState<string>(selecionadaInicial || pendentes[0]?.id || '');
  useEffect(() => {
    if (selecionadaInicial) setSelecionada(selecionadaInicial);
  }, [selecionadaInicial]);
  const [payload, setPayload] = useState('');
  const [qr, setQr] = useState('');
  const [copiado, setCopiado] = useState(false);
  const [confirmando, setConfirmando] = useState(false);
  const [msgConf, setMsgConf] = useState('');
  const [erroConf, setErroConf] = useState('');
  const [titularConta, setTitularConta] = useState('');
  const [arquivoComprovante, setArquivoComprovante] = useState<File | null>(null);

  const mensalidade = pendentes.find((m) => m.id === selecionada) ?? pendentes[0];
  const hoje = new Date().toISOString().slice(0, 10);
  const numeroWhatsFinanceiro =
    numeroWhatsApp(config.whatsapp_financeiro) || numeroWhatsApp(config.telefone);

  useEffect(() => {
    if (!mensalidade) { setPayload(''); setQr(''); return; }
    const chave = config.radio_pix_chave ?? '';
    if (!chave) { setPayload(''); setQr(''); return; }
    const txid = gerarTxid(colaborador.codigo, mensalidade.competencia);
    const p = gerarPayloadPix({
      chave,
      beneficiario: config.radio_pix_beneficiario || 'Rádio Nordeste FM 104,9',
      cidade: config.radio_pix_cidade || 'Guarabira',
      valor: mensalidade.valor,
      txid,
    });
    setPayload(p);
    QRCode.toDataURL(p, { width: 300, margin: 1 }).then(setQr).catch(() => setQr(''));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mensalidade?.id, config.radio_pix_chave]);

  if (pendentes.length === 0) {
    return (
      <Cartao titulo="Contribuição via Pix">
        <p>Situação regular. Não há contribuições pendentes no momento.</p>
      </Cartao>
    );
  }
  if (!config.radio_pix_chave) {
    return (
      <Cartao titulo="Contribuição via Pix">
        <Aviso tipo="info" texto="A contribuição via Pix está temporariamente indisponível. Entre em contato com a diretoria ou realize a contribuição diretamente na sede." />
        <div className="tabela-wrap">
          <table className="tabela">
            <thead>
              <tr><th>Competência</th><th>Vencimento</th><th>Valor</th><th>Situação</th></tr>
            </thead>
            <tbody>
              {pendentes.map((m) => (
                <tr key={m.id}>
                  <td>{competenciaLabel(m.competencia)}</td>
                  <td>{formatarData(m.vencimento)}</td>
                  <td>{brl(m.valor)}</td>
                  <td>{m.situacao === 'pago' ? 'pago' : m.vencimento < hoje ? 'atrasado' : 'pendente'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Cartao>
    );
  }

  return (
    <Cartao titulo="Contribuição via Pix">
      <SelectCampo
        rotulo="Escolha a contribuição (competência da contribuição)"
        value={selecionada}
        onChange={(e) => setSelecionada(e.target.value)}
      >
        {pendentes.map((m) => (
          <option key={m.id} value={m.id}>
            {competenciaLabel(m.competencia)} — {brl(m.valor)} — vence {formatarData(m.vencimento)}
          </option>
        ))}
      </SelectCampo>
      {mensalidade && (
        <>
          <p><b>Colaborador:</b> {colaborador.nome} — código {colaborador.codigo}</p>
          <p><b>Referência:</b> {competenciaLabel(mensalidade.competencia)}</p>
          <p><b>Valor da contribuição:</b> {brl(mensalidade.valor)}</p>
          <p><b>Vencimento:</b> {formatarData(mensalidade.vencimento)}</p>
          <p><b>Beneficiário:</b> {config.radio_pix_beneficiario}</p>
          <p><b>Chave Pix:</b> <code style={{ wordBreak: 'break-all' }}>{config.radio_pix_chave}</code></p>
          {config.radio_pix_banco && <p><b>Banco:</b> {config.radio_pix_banco}</p>}
          <div className="qr">
            {qr && <img src={qr} alt="QR Code Pix" />}
            <code>{payload}</code>
          </div>
          <div className="acoes">
            <Botao
              onClick={async () => {
                await navigator.clipboard.writeText(payload);
                setCopiado(true);
                setTimeout(() => setCopiado(false), 2500);
              }}
            >
              {copiado ? 'Código Pix copiado' : 'Copiar código Pix'}
            </Botao>
          </div>
          {msgConf && <Aviso tipo="sucesso" texto={msgConf} />}
          {erroConf && <Aviso tipo="erro" texto={erroConf} />}
          {confirmacoes[mensalidade.id]?.status === 'aguardando' ? (
            <>
              <Aviso
                tipo="info"
                texto={`⏳ Contribuição comunicada por você em ${formatarDataHora(confirmacoes[mensalidade.id].confirmado_pagador_em)} — aguardando confirmação da diretoria. O recibo da contribuição será liberado após a diretoria verificar o recebimento do valor.${confirmacoes[mensalidade.id].titular_conta ? ` Pix de conta de terceiro: ${confirmacoes[mensalidade.id].titular_conta}.` : ''}`}
              />
              {!confirmacoes[mensalidade.id].titular_conta && (
                <>
                  <Campo
                    name="titularContaPendente"
                    rotulo="Nome do titular da conta (se o Pix foi feito de conta de outra pessoa)"
                    placeholder="Ex.: Maria da Silva (mãe, esposa, filho…)"
                    value={titularConta}
                    onChange={(e) => setTitularConta(e.target.value)}
                  />
                  <p style={{ fontSize: '0.85rem', color: 'var(--muted)', marginTop: -4 }}>
                    Preencha se a contribuição saiu a conta de outra pessoa, para identificarmos o comprovante.
                  </p>
                  <div className="acoes">
                    <Botao
                      variante="secundario"
                      disabled={confirmando || !titularConta.trim()}
                      onClick={async () => {
                        setConfirmando(true); setErroConf(''); setMsgConf('');
                        try {
                          await confirmarPagamentoPeloPagador('radio', {
                            mensalidade_id: mensalidade.id, pessoa_id: colaborador.id,
                            nome: colaborador.nome, identificacao: colaborador.codigo,
                            competencia: mensalidade.competencia, valor: mensalidade.valor,
                            titular_conta: titularConta.trim(),
                          });
                          setMsgConf('Titular da conta informado. A informação auxiliará a diretoria na identificação da contribuição.');
                          await aoConfirmar();
                        } catch (e) {
                          setErroConf(e instanceof Error ? e.message : 'Não foi possível informar o titular.');
                        } finally { setConfirmando(false); }
                      }}
                    >
                      {confirmando ? 'Enviando…' : 'Informar titular da conta'}
                    </Botao>
                  </div>
                </>
              )}
            </>
          ) : (
            <>
              {confirmacoes[mensalidade.id]?.status === 'recusado' && (
                <Aviso
                  tipo="erro"
                  texto="⚠️ A diretoria não confirmou o recebimento anterior (o valor não foi identificado). Verifique o Pix e, depois de doar, confirme novamente abaixo."
                />
              )}
              <label className="campo">
                <span>📎 Anexar comprovante (foto ou PDF do Pix)</span>
                <input type="file" accept="image/*,application/pdf" onChange={(e) => setArquivoComprovante(e.target.files?.[0] ?? null)} />
              </label>
              <Campo
                name="titularConta"
                rotulo="Nome do titular da conta (se o Pix foi feito de conta de outra pessoa)"
                placeholder="Ex.: Maria da Silva (mãe, esposa, filho…)"
                value={titularConta}
                onChange={(e) => setTitularConta(e.target.value)}
              />
              <p style={{ fontSize: '0.85rem', color: 'var(--muted)', marginTop: -4 }}>
                Preencha se a contribuição saiu a conta de outra pessoa, para identificarmos o comprovante.
              </p>
              <div className="acoes">
                <Botao
                  variante="secundario"
                  style={{ width: '100%', padding: '14px 16px', fontSize: '1.05rem' }}
                  disabled={confirmando}
                  onClick={async () => {
                    if (!window.confirm(`Confirma a realização da contribuição via Pix, no valor de ${brl(mensalidade.valor)}, referente a ${competenciaLabel(mensalidade.competencia)}? A diretoria verificará o recebimento e, após a confirmação, liberará o recibo.`)) return;
                    setConfirmando(true);
                    setErroConf('');
                    setMsgConf('');
                    try {
                      const comprovanteUrl = arquivoComprovante
                        ? await uploadComprovantePagamento('radio', arquivoComprovante) : undefined;
                      const { jaExistia } = await confirmarPagamentoPeloPagador('radio', {
                        mensalidade_id: mensalidade.id,
                        pessoa_id: colaborador.id,
                        nome: colaborador.nome,
                        identificacao: colaborador.codigo,
                        competencia: mensalidade.competencia,
                        valor: mensalidade.valor,
                        titular_conta: titularConta.trim() || undefined,
                        comprovante_url: comprovanteUrl,
                        telefone: colaborador.whatsapp || colaborador.telefone || undefined,
                      });
                      setMsgConf(jaExistia
                        ? 'A comunicação desta contribuição já se encontra registrada e aguarda a conferência da diretoria.'
                        : 'Contribuição comunicada com sucesso. Aguarde a verificação do recebimento pela diretoria; o recibo será liberado após a confirmação.');
                      await aoConfirmar();
                    } catch (e) {
                      setErroConf(e instanceof Error ? e.message : 'Não foi possível comunicar a contribuição.');
                    } finally {
                      setConfirmando(false);
                    }
                  }}
                >
                  {confirmando ? 'Comunicando…' : '💬 Notificar contribuição realizada via Pix'}
                </Botao>
              </div>
            </>
          )}
          <Aviso tipo="info" texto='Após realizar a contribuição, anexe o comprovante e selecione “Notificar contribuição”. O registro permanecerá pendente até a conferência e a baixa pela diretoria, com posterior emissão do recibo. O acompanhamento pode ser realizado na área de Notificações.' />
          {numeroWhatsFinanceiro && (
            <div className="acoes">
              <a
                className="btn btn-secundario"
                href={`https://wa.me/${numeroWhatsFinanceiro}?text=${encodeURIComponent(
                  `Prezados, sou ${colaborador.nome}, código ${colaborador.codigo}. Realizei a contribuição referente a ${competenciaLabel(mensalidade.competencia)}, no valor de ${brl(mensalidade.valor)}, via Pix. Encaminho o comprovante para confirmação e emissão do recibo correspondente.`,
                )}`}
                target="_blank"
                rel="noreferrer"
              >
                Enviar comprovante no WhatsApp
              </a>
            </div>
          )}
          <p style={{ fontSize: '0.85rem', color: 'var(--muted)' }}>
            O recibo da contribuição só é liberado após a diretoria confirmar que o
            valor foi recebido. O Pix é processado pelo seu banco,
            com o valor e a identificação da transação acima.
          </p>
        </>
      )}
    </Cartao>
  );
}

function CabecalhoRadio({ nome, aoSair, aoClicarLogo }: { nome?: string; aoSair: () => void; aoClicarLogo?: () => void }) {
  return (
    <header className="topo topo-colaborador">
      {aoClicarLogo ? (
        <button type="button" className="logo-caixa logo-nordeste" onClick={aoClicarLogo} title="Ir para a página inicial" style={{ cursor: 'pointer', border: 'none' }}>
          <img src="/logo-nordeste.png" alt="Logomarca da Rádio Nordeste FM 104,9" />
        </button>
      ) : (
        <span className="logo-caixa logo-nordeste">
          <img src="/logo-nordeste.png" alt="Logomarca da Rádio Nordeste FM 104,9" />
        </span>
      )}
      <div className="topo-titulo-colab">
        <h1>Rádio Nordeste FM 104,9 — Área do Colaborador</h1>
        <p>Carnê, contribuições e situação do colaborador</p>
      </div>
      <span className="spacer" />
      {nome && (
        <nav>
          <span style={{ alignSelf: 'center' }}>Olá, {nome}</span>
          <BotaoMinhaSenha />
          <button className="btn btn-fantasma" onClick={aoSair}>
            Sair
          </button>
        </nav>
      )}
    </header>
  );
}

function AlterarSenhaColaborador() {
  const { sessao } = useAuth();
  const [erro, setErro] = useState('');
  const [ok, setOk] = useState('');
  const [salvando, setSalvando] = useState(false);
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        setErro('');
        setOk('');
        setSalvando(true);
        try {
          const fd = new FormData(e.currentTarget);
          const nova = String(fd.get('novaSenha'));
          if (nova.length < 6) throw new Error('A nova senha deve conter, no mínimo, 6 caracteres.');
          const sb = requireSupabase();
          const { error } = await sb
            .from('usuarios')
            .update({ senha_hash: await hashSenha(nova) })
            .eq('id', sessao?.usuarioId);
          if (error) throw error;
          setOk('Senha alterada com sucesso.');
        } catch (err) {
          setErro(err instanceof Error ? err.message : 'Não foi possível alterar a senha.');
        } finally {
          setSalvando(false);
        }
      }}
    >
      {erro && <Aviso tipo="erro" texto={erro} />}
      {ok && <Aviso tipo="sucesso" texto={ok} />}
      <Campo name="novaSenha" type="password" required rotulo="Nova senha (mín. 6 caracteres)" />
      <Botao disabled={salvando}>{salvando ? 'Alterando…' : 'Alterar senha'}</Botao>
    </form>
  );
}


/** Solicitar declaração: o colaborador descreve a atividade, aguarda a
 * aprovação do Diretor Geral e, aprovada, baixa o PDF timbrado aqui. */
function SolicitarDeclaracao({ colaborador }: { colaborador: RadioColaborador }) {
  const [descricao, setDescricao] = useState('');
  const [rg, setRg] = useState('');
  const [endereco, setEndereco] = useState('');
  const [cargaHoraria, setCargaHoraria] = useState('');
  const [dataInicio, setDataInicio] = useState(colaborador.data_inicio ?? '');
  const [solicitacoes, setSolicitacoes] = useState<SolicitacaoDeclaracao[]>([]);
  const [msg, setMsg] = useState('');
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);

  async function carregar() {
    try {
      const todas = await listSolicitacoesDeclaracao();
      setSolicitacoes(todas.filter((s) => s.colaborador_id === colaborador.id));
    } catch { /* lista vazia */ }
  }
  useEffect(() => { carregar(); /* eslint-disable-next-line */ }, [colaborador.id]);

  async function solicitar() {
    if (!descricao.trim()) { setErro('Descreva a atividade para solicitar a declaração.'); return; }
    if (!rg.trim() || !endereco.trim()) { setErro('Informe o RG e o endereço completo, informações essenciais para a validade da declaração.'); return; }
    if (!cargaHoraria.trim() || !dataInicio) { setErro('Informe a carga horária semanal e a data de início, informações que devem constar na declaração.'); return; }
    setEnviando(true); setErro(''); setMsg('');
    try {
      await solicitarDeclaracao({
        colaborador_id: colaborador.id,
        nome: colaborador.nome,
        codigo: colaborador.codigo,
        programa: colaborador.programa?.nome ?? '',
        descricao: descricao.trim(),
        rg: rg.trim(),
        endereco: endereco.trim(),
        telefone: colaborador.telefone ?? colaborador.whatsapp ?? '',
        carga_horaria: cargaHoraria.trim(),
        data_inicio: dataInicio,
      });
      setDescricao('');
      setMsg('Solicitação de declaração registrada e aguardando aprovação do Diretor Geral. Após a aprovação, o documento em PDF estará disponível nesta área.');
      await carregar();
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não foi possível solicitar a declaração.');
    } finally { setEnviando(false); }
  }

  return (
    <Cartao titulo="Solicitar declaração">
      <p style={{ fontSize: '0.9rem', color: 'var(--muted)' }}>
        Descreva a atividade que você exerce na rádio. A declaração sai em papel
        timbrado da Rádio Nordeste FM, assinada pelo Diretor Geral, depois da aprovação.
      </p>
      {msg && <Aviso tipo="sucesso" texto={msg} />}
      {erro && <Aviso tipo="erro" texto={erro} />}
      <div className="form-linha">
        <Campo name="rg" required rotulo="RG (com órgão expedidor)" value={rg} onChange={(e) => setRg(e.target.value)} placeholder="Ex.: 1234567 SSP/PB" />
        <Campo name="endereco" required rotulo="Endereço completo (rua, nº, bairro, cidade/UF, CEP)" value={endereco} onChange={(e) => setEndereco(e.target.value)} placeholder="Ex.: Rua X, 100, Centro, Guarabira/PB, CEP 58200-000" />
      </div>
      <div className="form-linha">
        <Campo name="cargaHoraria" required rotulo="Carga horária semanal (horas)" value={cargaHoraria} onChange={(e) => setCargaHoraria(e.target.value)} placeholder="Ex.: 4" />
        <Campo name="dataInicio" type="date" required rotulo="Data de início na rádio" value={dataInicio} onChange={(e) => setDataInicio(e.target.value)} />
      </div>
      <p style={{ fontSize: '0.85rem', color: 'var(--muted)' }}>
        Na declaração constam: nome, CPF, RG, endereço, telefone, código, cargo, programa,
        atividade, carga horária e data de início — os dados essenciais para ela ser válida.
      </p>
      <label className="campo">
        <span>Descrição da atividade</span>
        <textarea
          value={descricao}
          onChange={(e) => setDescricao(e.target.value)}
          placeholder="Ex.: apresentação do programa, entrevistas com convidados e divulgação de comunicados da comunidade"
        />
      </label>
      <Botao disabled={enviando} onClick={solicitar}>
        {enviando ? 'Solicitando…' : 'Solicitar declaração'}
      </Botao>
      {solicitacoes.length > 0 && (
        <div style={{ marginTop: 14 }}>
          <b>Minhas solicitações</b>
          {solicitacoes.map((s) => (
            <div key={s.id} style={{ borderTop: '1px solid var(--borda)', padding: '8px 0' }}>
              <p style={{ margin: '0 0 4px' }}>
                {s.descricao}<br />
                <span style={{ color: 'var(--muted)', fontSize: '0.85rem' }}>
                  Solicitada em {formatarData(s.solicitado_em.slice(0, 10))} —{' '}
                  {s.status === 'aguardando' && '⏳ aguardando aprovação do Diretor Geral'}
                  {s.status === 'aprovada' && '✅ aprovada'}
                  {s.status === 'recusada' && '❌ não aprovada — entre em contato com a direção da rádio'}
                </span>
              </p>
              {s.status === 'aprovada' && (
                <Botao
                  variante="secundario"
                  onClick={() => gerarDeclaracaoColaboradorPdf({
                    nome: colaborador.nome,
                    cpf: colaborador.cpf ?? null,
                    codigo: colaborador.codigo,
                    cargo: colaborador.cargo ?? 'Apresentador / Repórter / Comentarista',
                    programa: s.programa,
                    descricao: s.descricao,
                    rg: s.rg,
                    endereco: s.endereco,
                    telefone: s.telefone,
                    dataInicio: s.data_inicio ?? colaborador.data_inicio,
                    cargaHoraria: s.carga_horaria,
                    dataEmissao: (s.decidido_em ?? s.solicitado_em).slice(0, 10),
                  }, { chaveArquivo: `declaracao-colaborador-${s.id}`, pessoaId: colaborador.id, geradoPor: colaborador.nome, aprovadoPor: 'Diretoria da Rádio' })}
                >
                  Baixar declaração em PDF
                </Botao>
              )}
            </div>
          ))}
        </div>
      )}
    </Cartao>
  );
}

/** Contrato de trabalho voluntário: o colaborador gera a solicitação com os
 * dados do cadastro (categoria exatamente como cadastrada); a diretoria
 * verifica e valida, e só então o PDF timbrado fica disponível. */
function MeuContrato({ colaborador }: { colaborador: RadioColaborador }) {
  const cargo = colaborador.cargo ?? 'Apresentador / Repórter / Comentarista';
  const [descricao, setDescricao] = useState('');
  const [rg, setRg] = useState('');
  const [endereco, setEndereco] = useState('');
  const [cargaHoraria, setCargaHoraria] = useState('');
  const [dataInicio, setDataInicio] = useState(colaborador.data_inicio ?? '');
  const [contratos, setContratos] = useState<SolicitacaoContrato[]>([]);
  const [msg, setMsg] = useState('');
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [assinou, setAssinou] = useState(false);
  const [selfie, setSelfie] = useState('');
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const desenhandoRef = useRef(false);
  const inputSelfieRef = useRef<HTMLInputElement>(null);

  function posicao(e: ReactPointerEvent<HTMLCanvasElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) * (e.currentTarget.width / rect.width),
      y: (e.clientY - rect.top) * (e.currentTarget.height / rect.height),
    };
  }
  function comecarTraco(e: ReactPointerEvent<HTMLCanvasElement>) {
    desenhandoRef.current = true;
    const ctx = e.currentTarget.getContext('2d');
    if (!ctx) return;
    const p = posicao(e);
    ctx.beginPath(); ctx.moveTo(p.x, p.y);
  }
  function tracar(e: ReactPointerEvent<HTMLCanvasElement>) {
    if (!desenhandoRef.current) return;
    const ctx = e.currentTarget.getContext('2d');
    if (!ctx) return;
    const p = posicao(e);
    ctx.lineWidth = 2.4; ctx.lineCap = 'round'; ctx.strokeStyle = '#14335f';
    ctx.lineTo(p.x, p.y); ctx.stroke();
    setAssinou(true);
  }
  function limparAssinatura() {
    const canvas = canvasRef.current;
    canvas?.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height);
    setAssinou(false);
  }
  async function enviarSelfie(arquivo: File) {
    try {
      const url = await reduzirImagem(arquivo, 480);
      setSelfie(url);
    } catch { setErro('Não foi possível processar a fotografia enviada. Tente outra imagem.'); }
  }

  async function carregar() {
    try {
      const todos = await listSolicitacoesContrato();
      setContratos(todos.filter((c) => c.colaborador_id === colaborador.id));
    } catch { /* lista vazia */ }
  }
  useEffect(() => { carregar(); /* eslint-disable-next-line */ }, [colaborador.id]);

  async function gerar() {
    if (!descricao.trim()) { setErro('Descreva as atividades que você exerce na rádio.'); return; }
    if (!rg.trim() || !endereco.trim()) { setErro('Informe o RG e o endereço completo, informações essenciais para a validade do contrato.'); return; }
    if (!cargaHoraria.trim() || !dataInicio) { setErro('Informe a carga horária semanal e a data de início, informações que devem constar no contrato.'); return; }
    if (!assinou && !selfie) { setErro('Registre a assinatura na tela ou envie uma fotografia para a formalização do contrato.'); return; }
    setEnviando(true); setErro(''); setMsg('');
    try {
      await solicitarContrato({
        colaborador_id: colaborador.id,
        nome: colaborador.nome,
        cpf: colaborador.cpf ?? '',
        codigo: colaborador.codigo,
        cargo,
        programa: colaborador.programa?.nome ?? '',
        descricao: descricao.trim(),
        rg: rg.trim(),
        endereco: endereco.trim(),
        telefone: colaborador.telefone ?? colaborador.whatsapp ?? '',
        carga_horaria: cargaHoraria.trim(),

        data_inicio: dataInicio,
        assinatura_url: assinou ? canvasRef.current?.toDataURL('image/png') : undefined,
        selfie_url: selfie || undefined,
      });
      setDescricao(''); limparAssinatura(); setSelfie('');
      setMsg('Contrato gerado com sucesso e encaminhado à direção da rádio para verificação e validação. Após a validação, o documento em PDF estará disponível nesta área para download.');
      await carregar();
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não foi possível gerar o contrato.');
    } finally { setEnviando(false); }
  }

  function baixar(c: SolicitacaoContrato, compartilhar = false) {
    gerarContratoVoluntarioPdf({
      nome: c.nome,
      cpf: c.cpf ?? colaborador.cpf ?? null,
      codigo: c.codigo,
      cargo: c.cargo,
      programa: c.programa,
      descricao: c.descricao,
      rg: c.rg,
      endereco: c.endereco,
      telefone: c.telefone,
      dataInicio: c.data_inicio ?? colaborador.data_inicio,
      cargaHoraria: c.carga_horaria,

      dataEmissao: (c.decidido_em ?? c.solicitado_em).slice(0, 10),
      assinaturaDataUrl: c.assinatura_url,
      selfieDataUrl: c.selfie_url,
    }, compartilhar, { chaveArquivo: `contrato-voluntario-${c.id}`, pessoaId: colaborador.id, geradoPor: c.nome, aprovadoPor: 'Diretoria da Rádio' });
  }

  return (
    <Cartao titulo="Meu contrato de trabalho voluntário">
      <p style={{ fontSize: '0.9rem', color: 'var(--muted)' }}>
        Contrato de trabalho voluntário na Rádio Nordeste FM 104,9, nos termos da
        Lei nº 9.608/1998 e da Lei nº 9.612/1998 (radiodifusão comunitária): sem
        remuneração e sem vínculo empregatício. Os dados vêm do seu cadastro —
        nome, CPF, código, categoria (<b>{cargo}</b>)
        {colaborador.programa?.nome ? <>, programa (<b>{colaborador.programa.nome}</b>)</> : null} e
        telefone. Complete o que falta, gere o contrato e aguarde a validação da
        direção para baixar o PDF em papel timbrado, assinado digitalmente.
      </p>
      {msg && <Aviso tipo="sucesso" texto={msg} />}
      {erro && <Aviso tipo="erro" texto={erro} />}
      <div className="form-linha">
        <Campo name="rgContrato" required rotulo="RG (com órgão expedidor)" value={rg} onChange={(e) => setRg(e.target.value)} placeholder="Ex.: 1234567 SSP/PB" />
        <Campo name="enderecoContrato" required rotulo="Endereço completo (rua, nº, bairro, cidade/UF, CEP)" value={endereco} onChange={(e) => setEndereco(e.target.value)} placeholder="Ex.: Rua X, 100, Centro, Guarabira/PB, CEP 58200-000" />
      </div>
      <div className="form-linha">
        <Campo name="cargaHorariaContrato" required rotulo="Carga horária semanal (horas)" value={cargaHoraria} onChange={(e) => setCargaHoraria(e.target.value)} placeholder="Ex.: 4" />
        <Campo name="dataInicioContrato" type="date" required rotulo="Data de início na rádio" value={dataInicio} onChange={(e) => setDataInicio(e.target.value)} />
      </div>
      <label className="campo">
        <span>Descrição das atividades</span>
        <textarea
          value={descricao}
          onChange={(e) => setDescricao(e.target.value)}
          placeholder="Ex.: apresentação do programa, entrevistas com convidados e divulgação de comunicados da comunidade"
        />
      </label>
      <p style={{ fontSize: '0.9rem', margin: '10px 0 4px' }}>
        <b>Assine o contrato</b> registrando a assinatura na tela <b>ou</b> enviando uma fotografia:
      </p>
      <canvas
        ref={canvasRef}
        width={640}
        height={180}
        style={{ width: '100%', height: 120, border: '1px solid var(--borda)', borderRadius: 8, background: '#fff', touchAction: 'none' }}
        onPointerDown={comecarTraco}
        onPointerMove={tracar}
        onPointerUp={() => { desenhandoRef.current = false; }}
        onPointerLeave={() => { desenhandoRef.current = false; }}
      />
      <div className="acoes" style={{ margin: '8px 0' }}>
        <Botao variante="secundario" onClick={limparAssinatura}>Limpar assinatura</Botao>
        <Botao variante="secundario" onClick={() => inputSelfieRef.current?.click()}>
          {selfie ? 'Substituir fotografia' : 'Enviar fotografia'}
        </Botao>
        {selfie && <img src={selfie} alt="Selfie de identificação" style={{ height: 56, borderRadius: 8 }} />}
      </div>
      <input
        ref={inputSelfieRef}
        type="file"
        accept="image/*"
        capture="user"
        style={{ display: 'none' }}
        onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) enviarSelfie(f); }}
      />
      <Botao disabled={enviando} onClick={gerar}>
        {enviando ? 'Gerando…' : 'Gerar contrato'}
      </Botao>
      {contratos.length > 0 && (
        <div style={{ marginTop: 14 }}>
          <b>Meus contratos</b>
          {contratos.map((c) => (
            <div key={c.id} style={{ borderTop: '1px solid var(--borda)', padding: '8px 0' }}>
              <p style={{ margin: '0 0 4px' }}>
                {c.cargo}{c.programa ? ` — ${c.programa}` : ''}<br />
                <span style={{ color: 'var(--muted)', fontSize: '0.85rem' }}>
                  Gerado em {formatarData(c.solicitado_em.slice(0, 10))} —{' '}
                  {c.status === 'aguardando' && '⏳ aguardando validação da direção da rádio'}
                  {c.status === 'validado' && '✅ validado'}
                  {c.status === 'recusado' && '❌ não validado — entre em contato com a direção da rádio'}
                </span>
              </p>
              {c.status === 'validado' && (
                <div className="acoes">
                  <Botao variante="secundario" onClick={() => baixar(c)}>
                    Baixar contrato em PDF
                  </Botao>
                  <Botao variante="secundario" onClick={() => baixar(c, true)}>
                    Compartilhar PDF no WhatsApp
                  </Botao>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </Cartao>
  );
}

/** Reduz uma imagem enviada (selfie) para data URL JPEG leve, para guardar
 * junto à solicitação sem pesar no JSON de configurações. */
function reduzirImagem(arquivo: File, larguraMax: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const leitor = new FileReader();
    leitor.onerror = () => reject(new Error('leitura'));
    leitor.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('imagem'));
      img.onload = () => {
        const escala = Math.min(1, larguraMax / img.naturalWidth);
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.naturalWidth * escala);
        canvas.height = Math.round(img.naturalHeight * escala);
        canvas.getContext('2d')?.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.src = String(leitor.result);
    };
    leitor.readAsDataURL(arquivo);
  });
}


/** Aviso de bloqueio do operador que não confirmou o recebimento em
 * 5 dias: explica o motivo e traz o botão de confirmar (Alex, 14/12/2026). */
function BloqueioOperador({ titulo, bloqueantes, aoConfirmar }: {
  titulo: string;
  bloqueantes: RemuneracaoOperador[];
  aoConfirmar: () => Promise<void>;
}) {
  const [confirmando, setConfirmando] = useState('');
  return (
    <div>
      <Aviso
        tipo="erro"
        texto={`🔒 ${titulo}: remuneração liberada pela diretoria e não confirmada no prazo de ${PRAZO_CONFIRMACAO_REMUNERACAO_DIAS} dias — ${bloqueantes.map((r) => `${brl(r.valor)} (${competenciaLabel(r.competencia)}${r.pago_em ? `, liberada em ${formatarDataHora(r.pago_em)}` : ''})`).join('; ')}. O acesso será restabelecido após a confirmação do recebimento.`}
      />
      {bloqueantes.map((r) => (
        <p key={r.id} style={{ margin: '8px 0 0' }}>
          <button
            className="btn btn-secundario"
            disabled={confirmando === r.id}
            onClick={async () => {
              if (!window.confirm(`Confirma o recebimento do valor de ${brl(r.valor)}, referente a ${competenciaLabel(r.competencia)}?`)) return;
              setConfirmando(r.id);
              try {
                await confirmarRecebimentoRemuneracao(r.id);
                await aoConfirmar();
              } finally {
                setConfirmando('');
              }
            }}
          >
            {confirmando === r.id ? 'Confirmando…' : `Confirmar recebimento de ${brl(r.valor)} (${competenciaLabel(r.competencia)}) e liberar`}
          </button>
        </p>
      ))}
    </div>
  );
}

/** Remunerações do operador de áudio (fluxo inverso, Alex 14/12/2026):
 * a diretoria lança; quando o valor cai, o operador confirma o recebimento;
 * a diretoria confirma do outro lado e só então o recibo é liberado. */
function RemuneracoesOperador({ colaborador, lista, aoRecarregar }: { colaborador: RadioColaborador; lista: RemuneracaoOperador[]; aoRecarregar: () => Promise<void> }) {
  const [msg, setMsg] = useState('');
  const [erro, setErro] = useState('');
  const [confirmando, setConfirmando] = useState('');

  const carregar = aoRecarregar;

  const rotulo = (r: RemuneracaoOperador) =>
    r.status === 'confirmada'
      ? 'confirmada — recibo liberado'
      : r.status === 'aguardando_diretoria'
        ? 'aguardando confirmação da diretoria'
        : 'pendente';

  return (
    <Cartao titulo="Remunerações">
      <p style={{ marginTop: 0, color: 'var(--muted)', fontSize: '0.9rem' }}>
        Suas remunerações como operador de áudio. Quando a diretoria liberar e o valor cair para
        você, selecione “Confirmar recebimento” em até {PRAZO_CONFIRMACAO_REMUNERACAO_DIAS} dias:
        transcorrido esse prazo sem a confirmação, a carteira digital/crachá, o contrato
        voluntário e os requerimentos de documentação permanecerão temporariamente
        indisponíveis até a regularização. Após a verificação pela diretoria, o recibo
        será liberado.
      </p>
      {msg && <Aviso tipo="sucesso" texto={msg} />}
      {erro && <Aviso tipo="erro" texto={erro} />}
      {lista.length === 0 ? (
        <p>Não há remunerações registradas no momento. Os valores mensais são definidos e registrados pela diretoria.</p>
      ) : (
        <div className="tabela-wrap">
          <table className="tabela">
            <thead>
              <tr><th>Referência</th><th>Valor</th><th>Situação</th><th></th></tr>
            </thead>
            <tbody>
              {lista.map((r) => (
                <tr key={r.id}>
                  <td>{competenciaLabel(r.competencia)}</td>
                  <td>{brl(r.valor)}</td>
                  <td>
                    <span className={`etiqueta ${r.status === 'confirmada' ? 'etiqueta-pago' : 'etiqueta-pendente'}`}>
                      {rotulo(r)}
                    </span>
                    {r.status === 'pendente' && (() => {
                      const prazo = prazoConfirmacaoRemuneracao(r);
                      if (!prazo) return <div style={{ fontSize: '0.8rem', color: 'var(--muted)', marginTop: 2 }}>aguardando o registro da liberação pela diretoria</div>;
                      return (
                        <div style={{ fontSize: '0.8rem', color: prazo.vencida ? 'var(--erro, #b00020)' : 'var(--muted)', marginTop: 2 }}>
                          {prazo.vencida
                            ? `🔒 Prazo de ${PRAZO_CONFIRMACAO_REMUNERACAO_DIAS} dias transcorrido (liberação em ${r.pago_em ? formatarDataHora(r.pago_em) : ''}) — carteira digital, contrato e requerimentos temporariamente indisponíveis até a confirmação do recebimento`
                            : `liberada em ${r.pago_em ? formatarDataHora(r.pago_em) : ''} — confirme o recebimento em até ${prazo.diasRestantes} dia(s) para manter disponíveis a carteira digital e os requerimentos`}
                        </div>
                      );
                    })()}
                    {r.observacao && (
                      <div style={{ fontSize: '0.8rem', color: 'var(--muted)', marginTop: 2 }}>{r.observacao}</div>
                    )}
                  </td>
                  <td>
                    {r.status === 'pendente' && (
                      <button
                        className="btn btn-secundario"
                        disabled={confirmando === r.id}
                        onClick={async () => {
                          if (!window.confirm(`Confirma o recebimento do valor de ${brl(r.valor)}, referente a ${competenciaLabel(r.competencia)}?`)) return;
                          setConfirmando(r.id);
                          setErro('');
                          setMsg('');
                          try {
                            await confirmarRecebimentoRemuneracao(r.id);
                            setMsg('Recebimento confirmado com sucesso. Aguarde a confirmação pela diretoria para a liberação do recibo.');
                            await carregar();
                          } catch (e) {
                            setErro(e instanceof Error ? e.message : 'Não foi possível confirmar.');
                          } finally {
                            setConfirmando('');
                          }
                        }}
                      >
                        {confirmando === r.id ? 'Confirmando…' : 'Confirmar recebimento'}
                      </button>
                    )}
                    {r.status === 'aguardando_diretoria' && (
                      <span style={{ fontSize: '0.85rem', color: 'var(--muted)' }}>
                        ⏳ Aguardando a diretoria{r.confirmado_operador_em ? ` (você confirmou em ${formatarDataHora(r.confirmado_operador_em)})` : ''}
                      </span>
                    )}
                    {r.status === 'confirmada' && (
                      <>
                        <button
                          className="btn btn-fantasma-escuro"
                          onClick={() => gerarReciboRemuneracaoOperadorPdf({
                            nome: colaborador.nome,
                            cpf: colaborador.cpf,
                            codigo: colaborador.codigo,
                            programa: colaborador.programa?.nome,
                            valor: r.valor,
                            competencia: r.competencia,
                            dataConfirmacao: r.confirmado_diretoria_em ?? r.lancado_em,
                          })}
                        >
                          Recibo da remuneração
                        </button>{' '}
                        <button
                          className="btn btn-fantasma-escuro"
                          onClick={() => gerarReciboRemuneracaoOperadorPdf({
                            nome: colaborador.nome,
                            cpf: colaborador.cpf,
                            codigo: colaborador.codigo,
                            programa: colaborador.programa?.nome,
                            valor: r.valor,
                            competencia: r.competencia,
                            dataConfirmacao: r.confirmado_diretoria_em ?? r.lancado_em,
                          }, true)}
                        >
                          Compartilhar
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Cartao>
  );
}
