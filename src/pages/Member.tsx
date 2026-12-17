import { useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { useAuth } from '../lib/auth';
import {
  getAssociado, getOuCriarCarteirinha, getTodasConfigs, listComunicados, listDocumentos,
  listMensalidades, listPagamentos, listRecibos, saveAssociado, uploadFoto,
  contribuicoesVencidasEmAberto, situacaoEfetivaAssociado,
  confirmarPagamentoPeloPagador, listConfirmacoesPagamento, atualizarValorDoacaoMensal,
  type Associado, type Carteirinha, type Comunicado, type ConfirmacaoPagamento, type Documento,
  type Mensalidade, type Pagamento, type Recibo,
} from '../lib/db';
import { requireSupabase } from '../lib/supabase';
import { hashSenha } from '../lib/auth';
import { brl, competenciaLabel, formatarData, formatarDataHora, mascararCpf, numeroWhatsApp } from '../lib/format';
import { gerarPayloadPix, gerarTxid } from '../lib/pix';
import { gerarCarnePdf, gerarCarteirinhaPdf, gerarReciboPdf } from '../lib/pdf';
import { Botao, Campo, Cartao, Aviso, Modal, SelectCampo, PopupContribuicao } from '../components/ui';
import { PreviaCarne, useQrsParcelas } from '../components/carne';
import { EnviarNoticia } from '../components/EnviarNoticia';
import { confirmacaoPorMensalidade, rotuloStatusConfirmacao } from '../components/confirmacoes';
import { VotacoesArea } from '../components/enquetes';
import { AbaNotificacoesPessoa, type AvisoDerivado } from '../components/notificacoes';
import { HistoricoContribuicoesAssociado } from '../components/historico-contribuicoes';

type Aba =
  | 'painel' | 'cadastro' | 'mensalidades' | 'carne' | 'pagar' | 'historico'
  | 'recibos' | 'carteirinha' | 'documentos' | 'comunicados' | 'noticias' | 'votacoes' | 'senha' | 'notificacoes';

const ABAS: { id: Aba; rotulo: string }[] = [
  { id: 'painel', rotulo: 'Painel' },
  { id: 'cadastro', rotulo: 'Meu cadastro' },
  { id: 'mensalidades', rotulo: 'Minhas contribuições' },
  { id: 'historico', rotulo: '📚 Histórico de contribuições' },
  { id: 'notificacoes', rotulo: '🔔 Notificações' },
  { id: 'carne', rotulo: 'Meu carnê' },
  { id: 'pagar', rotulo: 'Contribuição via Pix' },
  { id: 'recibos', rotulo: 'Meus recibos' },
  { id: 'carteirinha', rotulo: 'Carteirinha digital' },
  { id: 'documentos', rotulo: 'Documentos e declaração' },
  { id: 'comunicados', rotulo: 'Comunicados' },
  { id: 'noticias', rotulo: 'Enviar notícia' },
  { id: 'votacoes', rotulo: '🗳️ Enquetes' },
  { id: 'senha', rotulo: 'Alterar senha' },
];

export default function MemberArea({ associadoIdDireto, embutido }: { associadoIdDireto?: string; embutido?: boolean } = {}) {
  const { sessao } = useAuth();
  const [aba, setAba] = useState<Aba>('painel');
  const [associado, setAssociado] = useState<Associado | null>(null);
  const [mensalidades, setMensalidades] = useState<Mensalidade[]>([]);
  const [pagamentos, setPagamentos] = useState<Pagamento[]>([]);
  const [recibos, setRecibos] = useState<Recibo[]>([]);
  const [comunicados, setComunicados] = useState<Comunicado[]>([]);
  const [documentos, setDocumentos] = useState<Documento[]>([]);
  const [carteirinha, setCarteirinha] = useState<Carteirinha | null>(null);
  const [config, setConfig] = useState<Record<string, string>>({});
  const [confirmacoes, setConfirmacoes] = useState<ConfirmacaoPagamento[]>([]);
  const [contribuicaoParaPagar, setContribuicaoParaPagar] = useState('');
  const [modalContribuicoes, setModalContribuicoes] = useState(false);
  const [comunicarMensalidade, setComunicarMensalidade] = useState<Mensalidade | null>(null);
  const [notifNaoLidas, setNotifNaoLidas] = useState(0);
  const [erro, setErro] = useState('');
  const [ok, setOk] = useState('');

  const associadoId = associadoIdDireto ?? sessao?.associadoId ?? '';

  async function carregar() {
    if (!associadoId) return;
    try {
      const [a, m, p, r, c, d, cart, cfg, conf] = await Promise.all([
        getAssociado(associadoId),
        listMensalidades({ associadoId }),
        listPagamentos({ associadoId }),
        listRecibos(associadoId),
        listComunicados(true),
        listDocumentos(),
        getOuCriarCarteirinha(associadoId),
        getTodasConfigs(),
        listConfirmacoesPagamento('amarbn').catch(() => [] as ConfirmacaoPagamento[]),
      ]);
      setAssociado(a);
      setMensalidades(m);
      setPagamentos(p);
      setRecibos(r);
      setComunicados(c);
      setDocumentos(d);
      setCarteirinha(cart);
      setConfig(cfg);
      setConfirmacoes(conf.filter((x) => x.pessoa_id === associadoId));
    } catch (err) {
      setErro(err instanceof Error ? err.message : 'Não foi possível carregar seus dados.');
    }
  }

  useEffect(() => {
    carregar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [associadoId]);

  const pendentes = useMemo(
    () => mensalidades.filter((m) => m.situacao !== 'pago'),
    [mensalidades],
  );
  const proximoVencimento = useMemo(() => {
    const ordenadas = [...pendentes].sort((a, b) => a.vencimento.localeCompare(b.vencimento));
    return ordenadas[0];
  }, [pendentes]);
  const ultimoPagamento = pagamentos[0];
  const vencidasEmAberto = contribuicoesVencidasEmAberto(mensalidades);
  const inativoPorContribuicao = vencidasEmAberto >= 2;
  // Alex (14/12/2026): mais de duas contribuições vencidas em aberto
  // bloqueia carteirinha digital e requerimentos de documento; só o
  // financeiro fica aberto para regularizar. Libera ao cair para <= 2.
  const bloqueadoPorContribuicao = vencidasEmAberto > 2;
  const situacaoEfetiva = associado ? situacaoEfetivaAssociado(associado.situacao, mensalidades) : '';

  if (!associado) {
    const carregando = erro ? <Aviso tipo="erro" texto={erro} /> : <p>Carregando sua área…</p>;
    return embutido ? <div>{carregando}</div> : <main className="pagina">{carregando}</main>;
  }

  const conteudo = (
    <>
      {!embutido && (<PopupContribuicao chave={`popup-contribuicao-associado-${associado.id}`} titulo="💚 Por que contribuir regularmente?">
        <p style={{ marginTop: 0 }}>
          Contribua para melhorar a infraestrutura da <b>Rádio Nordeste FM 104,9</b>,
          nossa rádio comunitária, e para trabalharmos para melhorar a infraestrutura
          da <b>AMARBN</b> — sede, equipamentos e espaço físico —, mantendo a
          associação e a emissora funcionando e prestando serviços à comunidade do
          Bairro do Nordeste I e de Guarabira.
        </p>
        <p>
          Contribua regularmente e mantenha suas credenciais ativas:
          carteirinha digital válida, cadastro em dia e acesso aos documentos e
          benefícios da associação. Assim, a AMARBN e a rádio continuam de portas
          abertas para todos. Obrigado por fazer parte! 💚
        </p>
      </PopupContribuicao>)}
      <div className="menu-lateral abas-topo">
        {ABAS.filter((a) => !embutido || ['painel', 'mensalidades', 'historico', 'notificacoes', 'pagar', 'carne', 'recibos', 'carteirinha'].includes(a.id)).map((a) => (
          <button
            key={a.id}
            className={`btn ${aba === a.id ? 'btn-primario ativo' : 'btn-fantasma-escuro'}`}
            onClick={() => { setAba(a.id); setErro(''); setOk(''); }}
          >
            {a.rotulo}{a.id === 'notificacoes' && notifNaoLidas > 0 ? ` ${notifNaoLidas}` : ''}
          </button>
        ))}
      </div>
      {erro && <Aviso tipo="erro" texto={erro} />}
      {ok && <Aviso tipo="sucesso" texto={ok} />}
      {confirmacoes.some((c) => c.status === 'aguardando') && (
        <Aviso
          tipo="info"
          texto="⏳ Você comunicou contribuição(ões) via Pix aguardando confirmação da diretoria. O recibo é liberado após a diretoria verificar que o valor caiu."
        />
      )}
      {bloqueadoPorContribuicao && (
        <Aviso
          tipo="erro"
          texto={`🔒 BLOQUEADO: você tem ${vencidasEmAberto} contribuições vencidas em aberto. Sua carteirinha digital e as solicitações de documentos/quitação estão bloqueadas. Regularize suas contribuições na aba "Contribuição via Pix" para liberar tudo — após a contribuição e a confirmação da diretoria, o acesso é liberado automaticamente.`}
        />
      )}
      {inativoPorContribuicao && (
        <Aviso
          tipo="erro"
          texto={`⚠️ Seu cadastro e sua carteirinha estão INATIVOS: você tem ${vencidasEmAberto} contribuições vencidas em aberto. Regularize suas contribuições para reativar seu cadastro e sua carteirinha.`}
        />
      )}

      {aba === 'painel' && (
        <div className="grade">
          <Cartao titulo={`Olá, ${associado.nome.split(' ')[0]}!`}>
            <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', alignItems: 'center' }}>
              {associado.foto_url && (
                <img src={associado.foto_url} alt="Foto do associado" style={{ width: 96, height: 120, objectFit: 'cover', borderRadius: 8 }} />
              )}
              <div>
                <p><b>Matrícula:</b> {associado.matricula}</p>
                <p><b>Situação cadastral:</b> <span className={`etiqueta etiqueta-${situacaoEfetiva}`}>{situacaoEfetiva}</span>{inativoPorContribuicao ? ' (2+ contribuições vencidas em aberto)' : ''}</p>
                <p><b>Situação das contribuições:</b> {pendentes.length === 0
                  ? '✅ Em dia — nenhuma contribuição pendente'
                  : `⚠️ Devendo ${pendentes.length} contribuição(ões)${vencidasEmAberto > 0 ? `, sendo ${vencidasEmAberto} vencida(s)` : ''} — total ${brl(pendentes.reduce((soma, m) => soma + m.valor, 0))}`}</p>
                <p><b>Valor da contribuição:</b> {brl(associado.valor_mensalidade)}</p>
                <p><b>Próximo vencimento:</b> {proximoVencimento ? `${competenciaLabel(proximoVencimento.competencia)} — ${formatarData(proximoVencimento.vencimento)}` : 'nenhum pendente'}</p>
                <p><b>Última contribuição:</b> {ultimoPagamento ? `${brl(ultimoPagamento.valor)} em ${formatarDataHora(ultimoPagamento.data_pagamento)}` : 'nenhum registrado'}</p>
                <div className="acoes">
                  <Botao variante="secundario" onClick={() => setModalContribuicoes(true)}>
                    💚 Ver contribuições
                  </Botao>
                  <Botao variante="secundario" onClick={() => setAba('historico')}>
                    📚 Histórico de contribuições
                  </Botao>
                  {pendentes.length > 0 && (
                    <Botao onClick={() => setAba('pagar')}>Contribuição pendente</Botao>
                  )}
                </div>
              </div>
            </div>
          </Cartao>
        </div>
      )}

      {modalContribuicoes && (
        <Modal titulo="💚 Minhas contribuições" aoFechar={() => setModalContribuicoes(false)}>
          <JanelaContribuicoes
            associado={associado}
            mensalidades={mensalidades}
            pagamentos={pagamentos}
            recibos={recibos}
            confirmacoes={confirmacaoPorMensalidade(confirmacoes)}
            aoPagar={(m) => {
              setModalContribuicoes(false);
              setComunicarMensalidade(m);
            }}
            aoVerTodas={() => { setModalContribuicoes(false); setAba('mensalidades'); }}
            aoSalvarValor={async (m, valor) => {
              await atualizarValorDoacaoMensal(m.id, valor);
              await carregar();
              setOk(`Valor de ${competenciaLabel(m.competencia)} atualizado para ${brl(valor)}.`);
            }}
          />
        </Modal>
      )}

      {comunicarMensalidade && (
        <Modal titulo="Contribuição via Pix" aoFechar={() => setComunicarMensalidade(null)}>
          <ComunicarPagamento
            associado={associado}
            mensalidade={comunicarMensalidade}
            config={config}
            aguardando={confirmacaoPorMensalidade(confirmacoes)[comunicarMensalidade.id]?.status === 'aguardando'}
            recusado={confirmacaoPorMensalidade(confirmacoes)[comunicarMensalidade.id]?.status === 'recusado'}
            aoConcluir={async () => { await carregar(); }}
            aoFechar={() => setComunicarMensalidade(null)}
          />
        </Modal>
      )}

      {aba === 'notificacoes' && (
        <AbaNotificacoesPessoa
          origem="amarbn"
          pessoaId={associado.id}
          derivados={avisosDerivadosAssociado(comunicados, mensalidades, recibos, confirmacoes)}
          aoMudarNaoLidas={setNotifNaoLidas}
        />
      )}

      {aba === 'cadastro' && (
        <Cartao titulo="Meu cadastro">
          <DadosAssociado associado={associado} />
          <div className="acoes">
            <Botao variante="secundario" onClick={() => setAba('senha')}>Atualizar meus dados</Botao>
          </div>
        </Cartao>
      )}

      {aba === 'mensalidades' && (
        <Cartao titulo="Minhas contribuições">
          <p style={{ marginTop: 0, color: 'var(--muted)', fontSize: '0.9rem' }}>
            Todos os meses de contribuição. Toque em <b>Contribuição via Pix</b> no mês pendente:
            abre o QR Code Pix e, logo abaixo, o botão <b>Notificar contribuição</b>.
            Sem anexar comprovante: a diretoria confere, dá baixa e libera o recibo.
            Quer doar um valor diferente da mensalidade? Coloque o valor no campo
            <b> ao lado de cada mês</b> e toque em Salvar — vale só para aquele mês.
          </p>
          <TabelaMensalidades
            lista={mensalidades}
            confirmacoes={confirmacaoPorMensalidade(confirmacoes)}
            onPagar={(m) => setComunicarMensalidade(m)}
            rotuloPagar="Contribuição via Pix"
            aoSalvarValor={async (m, valor) => {
              await atualizarValorDoacaoMensal(m.id, valor);
              await carregar();
              setOk(`Valor de ${competenciaLabel(m.competencia)} atualizado para ${brl(valor)}. O Pix e o carnê já usam esse valor.`);
            }}
          />
        </Cartao>
      )}

      {aba === 'carne' && (
        <CarneAssociado associado={associado} mensalidades={mensalidades} config={config} />
      )}

      {aba === 'pagar' && (
        <PagarContribuicao
          pendentes={pendentes}
          associado={associado}
          config={config}
          confirmacoes={confirmacaoPorMensalidade(confirmacoes)}
          aoConfirmar={carregar}
          selecionadaInicial={contribuicaoParaPagar}
        />
      )}

      {aba === 'historico' && (
        <Cartao titulo="📚 Histórico de contribuições">
          <p style={{ marginTop: 0, color: 'var(--muted)', fontSize: '0.9rem' }}>
            Todo o seu histórico em um só lugar: total já contribuído, meses pagos e em aberto,
            progresso na meta do ano e recibo de cada mês para baixar.
          </p>
          <HistoricoContribuicoesAssociado
            associado={associado}
            mensalidades={mensalidades}
            pagamentos={pagamentos}
            recibos={recibos}
            config={config}
          />
        </Cartao>
      )}

      {aba === 'recibos' && (
        <Cartao titulo="Meus recibos">
          {confirmacoes.filter((c) => c.status !== 'confirmado').map((c) => (
            <Aviso
              key={c.id}
              tipo={c.status === 'aguardando' ? 'info' : 'erro'}
              texto={c.status === 'aguardando'
                ? `⏳ ${competenciaLabel(c.competencia)} (${brl(c.valor)}): aguardando confirmação da diretoria — recibo liberado após a confirmação do recebimento.`
                : `⚠️ ${competenciaLabel(c.competencia)} (${brl(c.valor)}): não confirmado pela diretoria (o valor não foi identificado). Verifique o Pix e confirme novamente na aba "Contribuição via Pix".`}
            />
          ))}
          {recibos.length === 0 ? (
            <p>Nenhum recibo emitido ainda. O recibo só é liberado após a diretoria confirmar o recebimento.</p>
          ) : (
            <div className="tabela-wrap">
              <table className="tabela">
                <thead>
                  <tr><th>Nº</th><th>Referência</th><th>Valor</th><th>Data</th><th></th></tr>
                </thead>
                <tbody>
                  {recibos.map((r) => (
                    <tr key={r.id}>
                      <td>{String(r.numero).padStart(4, '0')}</td>
                      <td>{r.referencia}</td>
                      <td>{brl(r.valor)}</td>
                      <td>{formatarData(r.data_pagamento)}</td>
                      <td>
                        <button className="btn btn-fantasma-escuro" onClick={() => gerarReciboPdf(r, associado, { chaveArquivo: `recibo-associado-${r.id}`, pessoaId: associado.id })}>
                          Baixar PDF
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Cartao>
      )}

      {aba === 'carteirinha' && bloqueadoPorContribuicao && (
        <CartaoBloqueioContribuicao vencidas={vencidasEmAberto} item="Sua carteirinha digital" aoPagar={() => setAba('pagar')} />
      )}
      {aba === 'carteirinha' && !bloqueadoPorContribuicao && carteirinha && (
        <CarteirinhaView associado={associado} carteirinha={carteirinha} aoRecarregar={carregar} inativa={inativoPorContribuicao} />
      )}

      {aba === 'documentos' && bloqueadoPorContribuicao && (
        <CartaoBloqueioContribuicao vencidas={vencidasEmAberto} item="As solicitações de documentos e de quitação" aoPagar={() => setAba('pagar')} />
      )}
      {aba === 'documentos' && !bloqueadoPorContribuicao && (
        <Cartao titulo="Documentos da associação">
          {documentos.length === 0 ? (
            <p>Nenhum documento publicado ainda.</p>
          ) : (
            <ul>
              {documentos.map((d) => (
                <li key={d.id}>
                  <a href={d.url} target="_blank" rel="noreferrer">{d.titulo}</a>
                  {d.tipo ? ` (${d.tipo})` : ''}
                  {d.descricao ? ` — ${d.descricao}` : ''}
                </li>
              ))}
            </ul>
          )}
        </Cartao>
      )}

      {aba === 'comunicados' && (
        <div className="grade">
          {comunicados.length === 0 && <p>Nenhum comunicado publicado ainda.</p>}
          {comunicados.map((c) => (
            <Cartao key={c.id} titulo={c.titulo}>
              <p style={{ fontSize: '0.85rem', color: 'var(--muted)' }}>
                {c.tipo} • {formatarData(c.data_publicacao)}
              </p>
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
              </div>
            </Cartao>
          ))}
        </div>
      )}

      {aba === 'noticias' && (
        <EnviarNoticia
          nome={associado?.nome ?? sessao?.nome ?? ''}
          autorRef={`associado:${sessao?.matricula ?? ''}`}
        />
      )}

      {aba === 'votacoes' && (
        <VotacoesArea
          origem="amarbn"
          pessoaId={associado.id}
          nome={associado.nome}
          identificacao={associado.matricula}
          rotuloIdentificacao="Matrícula"
          publico="associados"
        />
      )}

      {aba === 'senha' && (
        <Cartao titulo="Atualizar meus dados e alterar senha">
          <AtualizarDados associado={associado} aoSalvar={async () => { await carregar(); setOk('Dados atualizados.'); }} />
          <hr style={{ border: 0, borderTop: '1px solid var(--borda)', margin: '18px 0' }} />
          <AlterarSenha />
        </Cartao>
      )}
    </>
  );
  return embutido ? <div>{conteudo}</div> : <main className="pagina">{conteudo}</main>;
}

/** Janelinha rápida das contribuições (Alex, 16/12/2026): abre do
 * painel e mostra, sem trocar de aba, o que está pago, o que está
 * pendente/vencido, aguardando confirmação e o recibo quando houver. */
function JanelaContribuicoes({ associado, mensalidades, pagamentos, recibos, confirmacoes, aoPagar, aoVerTodas, aoSalvarValor }: {
  associado: Associado;
  mensalidades: Mensalidade[];
  pagamentos: Pagamento[];
  recibos: Recibo[];
  confirmacoes: Record<string, ConfirmacaoPagamento>;
  aoPagar: (m: Mensalidade) => void;
  aoVerTodas: () => void;
  aoSalvarValor?: (m: Mensalidade, valor: number) => Promise<void>;
}) {
  const hoje = new Date().toISOString().slice(0, 10);
  const ordenadas = [...mensalidades].sort((a, b) => b.competencia.localeCompare(a.competencia));
  const pagas = mensalidades.filter((m) => m.situacao === 'pago');
  const pendentes = mensalidades.filter((m) => m.situacao !== 'pago');
  const vencidas = pendentes.filter((m) => m.vencimento < hoje);
  const pagamentoPorMensalidade = new Map(pagamentos.map((p) => [p.mensalidade_id, p]));
  const reciboPorPagamento = new Map(recibos.filter((r) => r.pagamento_id).map((r) => [r.pagamento_id as string, r]));

  return (
    <div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
        <span className="etiqueta etiqueta-pago">✅ {pagas.length} baixada(s)</span>
        <span className="etiqueta etiqueta-pendente">⏳ {pendentes.length} pendente(s)</span>
        {vencidas.length > 0 && <span className="etiqueta etiqueta-atrasado">⚠️ {vencidas.length} vencida(s)</span>}
      </div>
      {ordenadas.length === 0 ? (
        <p>Nenhuma contribuição gerada ainda.</p>
      ) : (
        <div style={{ display: 'grid', gap: 8, maxHeight: '55vh', overflowY: 'auto', paddingRight: 2 }}>
          {ordenadas.map((m) => {
            const pagamento = pagamentoPorMensalidade.get(m.id);
            const recibo = pagamento ? reciboPorPagamento.get(pagamento.id) : undefined;
            const aguardando = m.situacao !== 'pago' && confirmacoes[m.id]?.status === 'aguardando';
            const vencida = m.situacao !== 'pago' && m.vencimento < hoje;
            const rotulo = m.situacao === 'pago' ? '✅ Baixada' : aguardando ? '⏳ Aguardando confirmação' : vencida ? '⚠️ Vencida' : '⏳ Pendente';
            const classe = m.situacao === 'pago' ? 'etiqueta-pago' : vencida ? 'etiqueta-atrasado' : 'etiqueta-pendente';
            return (
              <div key={m.id} style={{ border: '1px solid var(--borda)', borderRadius: 10, padding: '10px 12px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
                  <b>{competenciaLabel(m.competencia)} — {brl(m.valor)}</b>
                  <span className={`etiqueta ${classe}`}>{rotulo}</span>
                </div>
                <p style={{ margin: '5px 0 0', fontSize: '0.88rem', color: 'var(--muted)' }}>
                  {m.situacao === 'pago' && pagamento
                    ? `Baixa em ${formatarData(pagamento.data_pagamento)} via ${pagamento.forma}${recibo ? ` • Recibo nº ${String(recibo.numero).padStart(4, '0')}` : ''}`
                    : aguardando
                      ? 'Você informou o Pix; a diretoria ainda vai confirmar o recebimento e liberar o recibo.'
                      : `Vencimento: ${formatarData(m.vencimento)}`}
                </p>
                {aoSalvarValor && m.situacao !== 'pago' && !aguardando && (
                  <CampoValorDoacao mensalidade={m} aoSalvarValor={aoSalvarValor} />
                )}
                <div className="acoes" style={{ marginTop: 8 }}>
                  {m.situacao !== 'pago' && !aguardando && <Botao onClick={() => aoPagar(m)}>Pagar</Botao>}
                  {recibo && (
                    <Botao
                      variante="secundario"
                      onClick={() => gerarReciboPdf(recibo, associado, { chaveArquivo: `recibo-associado-${recibo.id}`, pessoaId: associado.id })}
                    >
                      🧾 Baixar recibo
                    </Botao>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
      <div className="acoes">
        <button className="btn btn-fantasma-escuro" onClick={aoVerTodas}>Ver todas na aba de contribuições</button>
      </div>
    </div>
  );
}

/** Cartão de bloqueio do associado com mais de duas contribuições
 * vencidas em aberto (Alex, 14/12/2026): carteirinha e documentos
 * travados; só o financeiro aberto para regularizar. */
function CartaoBloqueioContribuicao({ vencidas, item, aoPagar }: {
  vencidas: number;
  item: string;
  aoPagar: () => void;
}) {
  return (
    <Cartao titulo="🔒 Bloqueado por contribuições em aberto">
      <p>
        {item}: acesso bloqueado porque você tem <b>{vencidas} contribuições
        vencidas em aberto</b> (mais de duas). Seu cadastro e sua carteirinha
        também estão inativos.
      </p>
      <p>
        Para liberar, regularize suas contribuições: pague via Pix, confirme
        a contribuição e aguarde a diretoria confirmar o recebimento. Assim que
        restarem no máximo duas contribuições vencidas em aberto, o acesso é
        liberado automaticamente.
      </p>
      <div className="acoes">
        <Botao onClick={aoPagar}>Contribuição via Pix e liberar</Botao>
      </div>
    </Cartao>
  );
}

export function DadosAssociado({ associado }: { associado: Associado }) {
  const linhas: [string, string][] = [
    ['Nome completo', associado.nome],
    ['Matrícula', associado.matricula],
    ['CPF', mascararCpf(associado.cpf)],
    ['RG', associado.rg ?? '—'],
    ['Data de nascimento', formatarData(associado.nascimento)],
    ['Telefone', associado.telefone ?? '—'],
    ['WhatsApp', associado.whatsapp ?? '—'],
    ['E-mail', associado.email ?? '—'],
    ['Endereço', associado.endereco ?? '—'],
    ['Bairro', associado.bairro ?? '—'],
    ['Cidade/UF', `${associado.cidade ?? ''}/${associado.estado ?? ''}`],
    ['CEP', associado.cep ?? '—'],
    ['Data de filiação', formatarData(associado.data_filiacao)],
    ['Categoria', associado.categoria ?? '—'],
    ['Valor da contribuição', brl(associado.valor_mensalidade)],
    ['Dia de vencimento', String(associado.dia_vencimento)],
    ['Situação', associado.situacao],
  ];
  return (
    <div className="grade grade-2">
      {linhas.map(([rotulo, valor]) => (
        <p key={rotulo} style={{ margin: '4px 0' }}>
          <b>{rotulo}:</b> {valor}
        </p>
      ))}
      {associado.agricultor && (
        <>
          <p style={{ margin: '4px 0' }}><b>Tipo de produção:</b> {associado.tipo_producao ?? '—'}</p>
          <p style={{ margin: '4px 0' }}><b>Comunidade/propriedade:</b> {associado.comunidade ?? '—'}</p>
          <p style={{ margin: '4px 0' }}><b>Área de atuação:</b> {associado.area_atuacao ?? '—'}</p>
          <p style={{ margin: '4px 0' }}><b>Programas agrícolas:</b> {associado.programas ?? '—'}</p>
        </>
      )}
    </div>
  );
}

/** Lê o valor digitado no campo de doação ("10", "10,50", "1.000,00"). */
function parseValorDoacao(texto: string, padrao: number): number {
  const v = Number(texto.replace(/\./g, '').replace(',', '.'));
  return Number.isFinite(v) && v > 0 ? Math.round(v * 100) / 100 : padrao;
}

/** Campo ao lado de cada contribuição mensal (Alex, 17/12/2026) para
 * doar um valor diferente do da mensalidade naquele mês. Salva na
 * parcela pendente; paga/aguardando fica travada. */
export function CampoValorDoacao({ mensalidade, aoSalvarValor }: {
  mensalidade: Mensalidade;
  aoSalvarValor: (m: Mensalidade, valor: number) => Promise<void>;
}) {
  const [texto, setTexto] = useState(String(mensalidade.valor).replace('.', ','));
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState('');
  useEffect(() => { setTexto(String(mensalidade.valor).replace('.', ',')); }, [mensalidade.id, mensalidade.valor]);
  const valor = parseValorDoacao(texto, 0);
  const mudou = Number.isFinite(valor) && Math.abs(valor - mensalidade.valor) > 0.004;
  return (
    <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', marginTop: 6 }}>
      <label style={{ fontSize: '0.85rem', color: 'var(--muted)' }}>
        Doar outro valor (R$){' '}
        <input
          type="text"
          inputMode="decimal"
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          aria-label={`Valor da contribuição de ${competenciaLabel(mensalidade.competencia)}`}
          style={{ width: 84, padding: '6px 8px', borderRadius: 8, border: '1px solid var(--borda)' }}
        />
      </label>
      <button
        type="button"
        className="btn btn-secundario"
        disabled={!mudou || salvando || !(valor > 0)}
        onClick={async () => {
          setSalvando(true); setErro('');
          try { await aoSalvarValor(mensalidade, valor); }
          catch (e) { setErro(e instanceof Error ? e.message : 'Não foi possível salvar o valor.'); }
          finally { setSalvando(false); }
        }}
      >
        {salvando ? 'Salvando…' : 'Salvar valor'}
      </button>
      {erro && <span style={{ fontSize: '0.82rem', color: 'var(--perigo, #b91c1c)' }}>{erro}</span>}
    </div>
  );
}

export function TabelaMensalidades({ lista, onExcluir, onEditar, mostrarAssociado, confirmacoes, onPagar, rotuloPagar, aoSalvarValor }: { lista: Mensalidade[]; onExcluir?: (m: Mensalidade) => void; onEditar?: (m: Mensalidade) => void; mostrarAssociado?: boolean; confirmacoes?: Record<string, ConfirmacaoPagamento>; onPagar?: (m: Mensalidade) => void; rotuloPagar?: string; aoSalvarValor?: (m: Mensalidade, valor: number) => Promise<void> }) {
  if (lista.length === 0) return <p>Nenhuma contribuição gerada ainda.</p>;
  return (
    <div className="tabela-wrap">
      <table className="tabela">
        <thead>
          <tr>{mostrarAssociado && <th>Associado</th>}<th>Referência</th><th>Vencimento</th><th>Valor</th>{aoSalvarValor && <th>Doar outro valor</th>}<th>Situação</th>{(onExcluir || onEditar || onPagar) && <th></th>}</tr>
        </thead>
        <tbody>
          {lista.map((m) => (
            <tr key={m.id}>
              {mostrarAssociado && <td>{m.associado?.nome ?? '—'}{m.associado?.matricula ? ` (${m.associado.matricula})` : ''}</td>}
              <td>{competenciaLabel(m.competencia)}</td>
              <td>{formatarData(m.vencimento)}</td>
              <td>{brl(m.valor)}</td>
              {aoSalvarValor && (
                <td>
                  {m.situacao !== 'pago' && confirmacoes?.[m.id]?.status !== 'aguardando'
                    ? <CampoValorDoacao mensalidade={m} aoSalvarValor={aoSalvarValor} />
                    : <span style={{ fontSize: '0.85rem', color: 'var(--muted)' }}>—</span>}
                </td>
              )}
              <td>
                <span className={`etiqueta etiqueta-${m.situacao}`}>{m.situacao}</span>
                {confirmacoes && (
                  <div style={{ fontSize: '0.8rem', color: 'var(--muted)', marginTop: 2 }}>
                    {rotuloStatusConfirmacao(confirmacoes[m.id], m.situacao === 'pago')}
                  </div>
                )}
              </td>
              {(onExcluir || onEditar || onPagar) && (
                <td>
                  {onPagar && m.situacao !== 'pago' && confirmacoes?.[m.id]?.status !== 'aguardando' && (
                    <button className="btn btn-primario" onClick={() => onPagar(m)}>{rotuloPagar ?? 'Pagar'}</button>
                  )}
                  {onPagar && m.situacao !== 'pago' && confirmacoes?.[m.id]?.status === 'aguardando' && (
                    <span className="etiqueta etiqueta-pendente">aguardando confirmação da diretoria</span>
                  )}
                  {onEditar && <button className="btn btn-fantasma-escuro" onClick={() => onEditar(m)}>Editar</button>}{' '}
                  {onExcluir && <button className="btn btn-perigo" onClick={() => onExcluir(m)}>Excluir</button>}
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Avisos derivados p/ aba Notificações do associado: notícias da
 * diretoria (comunicados), pendente/vencido atual e recibos liberados.
 * Movimentações (comunicou/baixa/recusado) vêm das notificações gravadas. */
function avisosDerivadosAssociado(
  comunicados: Comunicado[], mensalidades: Mensalidade[],
  recibos: Recibo[], confirmacoes: ConfirmacaoPagamento[],
): AvisoDerivado[] {
  const hoje = new Date().toISOString().slice(0, 10);
  const avisos: AvisoDerivado[] = [];
  mensalidades
    .filter((m) => m.situacao !== 'pago')
    .sort((a, b) => a.vencimento.localeCompare(b.vencimento))
    .slice(0, 6)
    .forEach((m) => {
      const conf = confirmacoes.find((c) => c.mensalidade_id === m.id && c.status === 'aguardando');
      if (conf) {
        avisos.push({
          id: `pendente-baixa-${m.id}`, icone: '⏳',
          titulo: `Pendente de baixa — ${competenciaLabel(m.competencia)}`,
          detalhe: `${brl(m.valor)} notificado; aguardando a diretoria conferir e liberar o recibo.`,
        });
      } else if (m.vencimento < hoje) {
        avisos.push({
          id: `vencida-${m.id}`, icone: '⚠️',
          titulo: `Contribuição vencida — ${competenciaLabel(m.competencia)}`,
          detalhe: `${brl(m.valor)} • venceu em ${formatarData(m.vencimento)}. Toque em "Contribuição via Pix" nas suas contribuições, faça o Pix e notifique a contribuição.`,
        });
      } else if (m.vencimento === hoje) {
        avisos.push({
          id: `vence-hoje-${m.id}`, icone: '📅',
          titulo: `Contribuição vence hoje — ${competenciaLabel(m.competencia)}`,
          detalhe: `${brl(m.valor)} • vencimento ${formatarData(m.vencimento)}.`,
        });
      }
    });
  recibos.slice(0, 3).forEach((r) => avisos.push({
    id: `recibo-${r.id}`, icone: '🧾',
    titulo: `Recibo nº ${String(r.numero).padStart(4, '0')} liberado`,
    detalhe: `${r.referencia} • ${brl(r.valor)} • baixe em "Meus recibos".`,
    data: formatarData(r.data_pagamento),
  }));
  comunicados.slice(0, 8).forEach((c) => avisos.push({
    id: `comunicado-${c.id}`, icone: '📰',
    titulo: c.titulo,
    detalhe: c.corpo.length > 240 ? `${c.corpo.slice(0, 240)}…` : c.corpo,
    data: `${c.tipo} • ${formatarData(c.data_publicacao)}`,
  }));
  return avisos;
}

/** Notificar contribuição (Alex, 16/12/2026): nas mensalidades, o botão
 * abre o QR Pix do mês e, logo abaixo, o botão Notificar contribuição
 * (sem anexar comprovante — Alex, 16/12/2026). Ao notificar, a
 * diretoria é avisada, fica pendente de baixa e libera o
 * recibo. Aviso interno + fila WhatsApp (sem API: envio manual). */
function ComunicarPagamento({ associado, mensalidade, config, aguardando, recusado, aoConcluir, aoFechar }: {
  associado: Associado;
  mensalidade: Mensalidade;
  config: Record<string, string>;
  aguardando: boolean;
  recusado?: boolean;
  aoConcluir: () => Promise<void>;
  aoFechar: () => void;
}) {
  const [qr, setQr] = useState('');
  const [copiado, setCopiado] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [msg, setMsg] = useState('');
  const [erroLocal, setErroLocal] = useState('');
  const [titularConta, setTitularConta] = useState('');
  const [textoValor, setTextoValor] = useState(String(mensalidade.valor).replace('.', ','));
  const valorEfetivo = parseValorDoacao(textoValor, mensalidade.valor);
  const chave = config.pix_chave ?? '';
  const payload = chave ? gerarPayloadPix({
    chave,
    beneficiario: config.pix_beneficiario || 'AMARBN',
    cidade: config.pix_cidade || 'Guarabira',
    valor: valorEfetivo,
    txid: gerarTxid(associado.matricula, mensalidade.competencia),
  }) : '';
  useEffect(() => {
    if (payload) QRCode.toDataURL(payload, { width: 260, margin: 1 }).then(setQr).catch(() => setQr(''));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [payload]);

  return (
    <div>
      <p style={{ marginTop: 0 }}>
        <b>{competenciaLabel(mensalidade.competencia)}</b> — {brl(valorEfetivo)} •
        vencimento {formatarData(mensalidade.vencimento)}
      </p>
      {!chave ? (
        <Aviso tipo="info" texto="A chave Pix da associação ainda não foi configurada pela administração. Procure a diretoria ou pague diretamente na sede — depois comunique aqui com o comprovante." />
      ) : (
        <>
          <p style={{ margin: '8px 0 4px' }}><b>Chave Pix:</b> <code style={{ wordBreak: 'break-all' }}>{chave}</code></p>
          <p style={{ margin: '4px 0' }}><b>Beneficiário:</b> {config.pix_beneficiario || 'AMARBN'}{config.cnpj ? ` • CNPJ ${config.cnpj}` : ''}</p>
          <div className="qr">
            {qr && <img src={qr} alt="QR Code Pix" />}
            <code>{payload}</code>
          </div>
          <div className="acoes">
            <Botao onClick={async () => {
              await navigator.clipboard.writeText(payload);
              setCopiado(true);
              setTimeout(() => setCopiado(false), 2500);
            }}>{copiado ? 'Copiado!' : 'Copiar código Pix'}</Botao>
            <Botao variante="secundario" onClick={async () => {
              await navigator.clipboard.writeText(chave);
              setCopiado(true);
              setTimeout(() => setCopiado(false), 2500);
            }}>Copiar só a chave</Botao>
          </div>
        </>
      )}
      {aguardando && (
        <Aviso tipo="info" texto="⏳ Você já notificou esta contribuição e ela está pendente de baixa. Aguarde a diretoria conferir e dar baixa — o recibo só é liberado após a confirmação." />
      )}
      {recusado && !aguardando && (
        <Aviso tipo="erro" texto="⚠️ A diretoria não confirmou o recebimento anterior (o valor não foi identificado). Verifique o Pix, informe o titular da conta se foi de terceiro e notifique novamente abaixo." />
      )}
      {!aguardando && (
        <Campo
          rotulo="Valor que você vai doar neste mês (R$) — pode ser diferente da mensalidade"
          type="text"
          inputMode="decimal"
          value={textoValor}
          onChange={(e) => setTextoValor(e.target.value)}
          placeholder="Ex.: 5,00 ou 10,00"
        />
      )}
      {!aguardando && (
        <Campo
          rotulo="Nome do titular da conta (se o Pix foi feito de conta de outra pessoa)"
          value={titularConta}
          onChange={(e) => setTitularConta(e.target.value)}
          placeholder="Preencha só se saiu da conta de outra pessoa"
        />
      )}
      {msg && <Aviso tipo="sucesso" texto={msg} />}
      {erroLocal && <Aviso tipo="erro" texto={erroLocal} />}
      <div className="acoes">
        <Botao
          style={{ width: '100%', padding: '14px 16px', fontSize: '1.05rem' }}
          disabled={enviando}
          onClick={async () => {
            if (!window.confirm(`Você já fez o Pix de ${brl(valorEfetivo)} referente a ${competenciaLabel(mensalidade.competencia)}? Vai ficar pendente de baixa até a diretoria conferir.`)) return;
            setEnviando(true); setErroLocal(''); setMsg('');
            try {
              if (Math.abs(valorEfetivo - mensalidade.valor) > 0.004) {
                await atualizarValorDoacaoMensal(mensalidade.id, valorEfetivo);
              }
              const { jaExistia } = await confirmarPagamentoPeloPagador('amarbn', {
                mensalidade_id: mensalidade.id, pessoa_id: associado.id,
                nome: associado.nome, identificacao: associado.matricula,
                competencia: mensalidade.competencia, valor: valorEfetivo,
                telefone: associado.whatsapp || associado.telefone || undefined,
                titular_conta: titularConta.trim() || undefined,
              });
              setMsg(jaExistia
                ? 'Sua notificação já estava registrada. Continua pendente de baixa — acompanhe em 🔔 Notificações.'
                : 'Contribuição notificada! A diretoria foi avisada e está pendente de baixa: após conferir, dá baixa e libera o recibo. Acompanhe em 🔔 Notificações.');
              await aoConcluir();
            } catch (e) {
              setErroLocal(e instanceof Error ? e.message : 'Não foi possível notificar a contribuição.');
            } finally { setEnviando(false); }
          }}
        >
          {enviando ? 'Notificando…' : '🔔 Notificar contribuição'}
        </Botao>
        <Botao variante="secundario" onClick={aoFechar}>Fechar</Botao>
      </div>
      <p style={{ fontSize: '0.85rem', color: 'var(--muted)' }}>
        O recibo só é liberado após a diretoria confirmar que o valor caiu.
        {associado.whatsapp || associado.telefone
          ? ' Com seu telefone cadastrado, a diretoria também te avisa no WhatsApp quando der baixa.'
          : ' Cadastre seu telefone/WhatsApp em "Meu cadastro" para receber os avisos também no WhatsApp.'}
      </p>
    </div>
  );
}

function PagarContribuicao({
  pendentes, associado, config, confirmacoes, aoConfirmar, selecionadaInicial,
}: {
  pendentes: Mensalidade[];
  associado: Associado;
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
  const [textoValor, setTextoValor] = useState('');

  const mensalidade = pendentes.find((m) => m.id === selecionada) ?? pendentes[0];
  useEffect(() => {
    if (mensalidade) setTextoValor(String(mensalidade.valor).replace('.', ','));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mensalidade?.id]);
  const valorEfetivo = mensalidade ? parseValorDoacao(textoValor, mensalidade.valor) : 0;
  const numeroWhatsFinanceiro =
    numeroWhatsApp(config.whatsapp_financeiro) || numeroWhatsApp(config.telefone);
  const grupoWhatsAssociacao = (config.whatsapp_grupo_associacao ?? '').trim();

  useEffect(() => {
    if (!mensalidade) { setPayload(''); setQr(''); return; }
    const chave = config.pix_chave ?? '';
    if (!chave) { setPayload(''); setQr(''); return; }
    const txid = gerarTxid(associado.matricula, mensalidade.competencia);
    const p = gerarPayloadPix({
      chave,
      beneficiario: config.pix_beneficiario || 'AMARBN',
      cidade: config.pix_cidade || 'Guarabira',
      valor: mensalidade.valor,
      txid,
    });
    setPayload(p);
    QRCode.toDataURL(p, { width: 300, margin: 1 }).then(setQr).catch(() => setQr(''));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mensalidade?.id, config.pix_chave, valorEfetivo]);

  if (pendentes.length === 0) {
    return (
      <Cartao titulo="Contribuição via Pix">
        <p>Você está em dia. Nenhuma contribuição pendente no momento.</p>
      </Cartao>
    );
  }
  if (!config.pix_chave) {
    return (
      <Cartao titulo="Contribuição via Pix">
        <Aviso tipo="info" texto="A chave Pix da associação ainda não foi configurada pela administração. Procure a diretoria ou pague diretamente na sede." />
        <TabelaMensalidades lista={pendentes} />
      </Cartao>
    );
  }

  return (
    <Cartao titulo="Contribuição via Pix">
      <SelectCampo
        rotulo="Escolha a contribuição"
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
          <p><b>Associado:</b> {associado.nome} — matrícula {associado.matricula}</p>
          <p><b>Referência:</b> {competenciaLabel(mensalidade.competencia)}</p>
          <p><b>Valor da contribuição:</b> {brl(valorEfetivo)}</p>
          {confirmacoes[mensalidade.id]?.status !== 'aguardando' && (
            <Campo
              rotulo="Valor que você vai doar neste mês (R$) — pode ser diferente da mensalidade"
              type="text"
              inputMode="decimal"
              value={textoValor}
              onChange={(e) => setTextoValor(e.target.value)}
              placeholder="Ex.: 5,00 ou 10,00"
            />
          )}
          <p><b>Vencimento:</b> {formatarData(mensalidade.vencimento)}</p>
          <p><b>Beneficiário:</b> {config.pix_beneficiario}</p>
          <p><b>Chave Pix:</b> <code style={{ wordBreak: 'break-all' }}>{config.pix_chave}</code></p>
          <p><b>CNPJ do beneficiário:</b> {config.cnpj}</p>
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
              {copiado ? 'Copiado!' : 'Copiar código Pix'}
            </Botao>
          </div>
          {msgConf && <Aviso tipo="sucesso" texto={msgConf} />}
          {erroConf && <Aviso tipo="erro" texto={erroConf} />}
          {confirmacoes[mensalidade.id]?.status === 'aguardando' ? (
            <>
              <Aviso
                tipo="info"
                texto={`⏳ Contribuição comunicada por você em ${formatarDataHora(confirmacoes[mensalidade.id].confirmado_pagador_em)} — aguardando confirmação da diretoria. O recibo será liberado após a diretoria verificar que o valor caiu.${confirmacoes[mensalidade.id].titular_conta ? ` Pix de conta de terceiro: ${confirmacoes[mensalidade.id].titular_conta}.` : ''}`}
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
                          await confirmarPagamentoPeloPagador('amarbn', {
                            mensalidade_id: mensalidade.id, pessoa_id: associado.id,
                            nome: associado.nome, identificacao: associado.matricula,
                            competencia: mensalidade.competencia, valor: mensalidade.valor,
                            titular_conta: titularConta.trim(),
                          });
                          setMsgConf('Titular da conta informado. A diretoria já pode identificar o comprovante.');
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
                  texto="⚠️ A diretoria não confirmou o recebimento anterior (o valor não foi identificado). Verifique o Pix e, depois de fazer a contribuição, comunique novamente abaixo."
                />
              )}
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
                    if (!window.confirm(`Você já fez o Pix de ${brl(valorEfetivo)} referente a ${competenciaLabel(mensalidade.competencia)}? A diretoria vai verificar se o valor caiu e só então liberar o recibo.`)) return;
                    setConfirmando(true);
                    setErroConf('');
                    setMsgConf('');
                    try {
                      if (Math.abs(valorEfetivo - mensalidade.valor) > 0.004) {
                        await atualizarValorDoacaoMensal(mensalidade.id, valorEfetivo);
                      }
                      const { jaExistia } = await confirmarPagamentoPeloPagador('amarbn', {
                        mensalidade_id: mensalidade.id,
                        pessoa_id: associado.id,
                        nome: associado.nome,
                        identificacao: associado.matricula,
                        competencia: mensalidade.competencia,
                        valor: valorEfetivo,
                        titular_conta: titularConta.trim() || undefined,
                        telefone: associado.whatsapp || associado.telefone || undefined,
                      });
                      setMsgConf(jaExistia
                        ? 'Sua confirmação já estava registrada e aguarda a diretoria.'
                        : 'Contribuição comunicada! Agora aguarde a diretoria verificar o recebimento — o recibo será liberado após a confirmação.');
                      await aoConfirmar();
                    } catch (e) {
                      setErroConf(e instanceof Error ? e.message : 'Não foi possível comunicar a contribuição.');
                    } finally {
                      setConfirmando(false);
                    }
                  }}
                >
                  {confirmando ? 'Notificando…' : '🔔 Notificar contribuição — já fiz o Pix'}
                </Botao>
              </div>
            </>
          )}
          <Aviso tipo="info" texto={grupoWhatsAssociacao ? 'Depois de fazer a contribuição no QR Pix, toque em "Notificar contribuição" logo abaixo — sem anexar comprovante. Fica pendente de baixa até a diretoria conferir e liberar o recibo; acompanhe em 🔔 Notificações.' : 'Depois de fazer a contribuição no QR Pix, toque em "Notificar contribuição" logo abaixo — sem anexar comprovante. Fica pendente de baixa até a diretoria conferir e liberar o recibo; acompanhe em 🔔 Notificações.'} />
          {(grupoWhatsAssociacao || numeroWhatsFinanceiro) && (
            <div className="acoes">
              <a
                className="btn btn-secundario"
                href={grupoWhatsAssociacao || `https://wa.me/${numeroWhatsFinanceiro}?text=${encodeURIComponent(
                  `Olá! Sou ${associado.nome}, matrícula ${associado.matricula}. Fiz a contribuição ${competenciaLabel(mensalidade.competencia)} no valor de ${brl(valorEfetivo)} via Pix. Segue o comprovante para confirmação da baixa.`,
                )}`}
                target="_blank"
                rel="noreferrer"
              >
                Enviar comprovante no WhatsApp
              </a>
            </div>
          )}
          <p style={{ fontSize: '0.85rem', color: 'var(--muted)' }}>
            O recibo só é liberado após a diretoria confirmar que o valor caiu. O Pix é
            processado pelo seu banco, com o valor e a identificação da transação acima.
          </p>
        </>
      )}
    </Cartao>
  );
}

/** Carnê do associado: visualização das mensalidades já geradas, por ano,
 * com bloco imprimível em fichas de pagamento com QR Code Pix por parcela.
 * Espelha o carnê do colaborador da rádio. */
function CarneAssociado({ associado, mensalidades, config }: { associado: Associado; mensalidades: Mensalidade[]; config: Record<string, string> }) {
  const anoAtual = new Date().getFullYear();
  const anos = useMemo(() => {
    const conjunto = new Set<number>([anoAtual]);
    mensalidades.forEach((m) => conjunto.add(Number(m.competencia.slice(0, 4))));
    return [...conjunto].sort((a, b) => b - a);
  }, [mensalidades, anoAtual]);
  const [ano, setAno] = useState<number>(anoAtual);
  const [previaAberta, setPreviaAberta] = useState(false);
  const hoje = new Date().toISOString().slice(0, 10);
  const doAno = mensalidades.filter((m) => Number(m.competencia.slice(0, 4)) === ano);
  /** O carnê só traz as parcelas pendentes: as já pagas não entram na
   * tabela, nas fichas nem no PDF. */
  const pendentes = doAno.filter((m) => m.situacao !== 'pago');
  const totalPendente = pendentes.reduce((s, m) => s + m.valor, 0);
  const qrs = useQrsParcelas(
    pendentes.map((m) => ({ competencia: m.competencia, valor: m.valor, txid: gerarTxid(associado.matricula, m.competencia) })),
    config.pix_chave ?? '',
    config.pix_beneficiario || 'AMARBN',
    config.pix_cidade || 'Guarabira',
  );

  async function baixarPdf() {
    if (pendentes.length === 0) return;
    const total = pendentes.reduce((s, m) => s + m.valor, 0);
    await gerarCarnePdf({
      titulo: 'Carnê do Associado — AMARBN',
      logoUrl: '/logo-amarbn.jpg',
      logoFormato: 'JPEG',
      instituicaoNome: config.pix_beneficiario || 'AMARBN',
      instituicaoLinhas: [
        config.cnpj ? `CNPJ: ${config.cnpj}` : '',
        config.endereco || '',
      ].filter(Boolean),
      pessoaTitulo: 'Dados do associado',
      pessoaLinhas: [
        { rotulo: 'Nome:', valor: associado.nome },
        { rotulo: 'Matrícula:', valor: associado.matricula },
        { rotulo: 'CPF:', valor: mascararCpf(associado.cpf) },
        { rotulo: 'Filiação:', valor: formatarData(associado.data_filiacao) },
        { rotulo: 'Valor da contribuição mensal:', valor: brl(associado.valor_mensalidade) },
        { rotulo: 'Vencimento:', valor: `dia ${associado.dia_vencimento}` },
      ],
      periodo: `${competenciaLabel(pendentes[0].competencia)} a ${competenciaLabel(pendentes[pendentes.length - 1].competencia)}`,
      quantidade: pendentes.length,
      total,
      totalPendente,
      parcelas: pendentes.map((m) => {
        const item = qrs[m.competencia];
        return {
          competencia: m.competencia,
          vencimento: m.vencimento,
          valor: m.valor,
          situacao: m.situacao === 'pago' ? 'pago' : m.vencimento < hoje ? 'atrasado' : 'pendente',
          qr: item?.qr ?? '',
          payload: item?.payload ?? '',
        };
      }),
      beneficiarioNome: config.pix_beneficiario || 'AMARBN',
      beneficiarioDoc: config.cnpj ? `CNPJ ${config.cnpj}` : undefined,
      sacadoNome: associado.nome,
      sacadoId: `Matrícula ${associado.matricula}`,
      sacadoCpf: mascararCpf(associado.cpf),
      chaveConfigurada: Boolean(config.pix_chave),
      arquivo: `carne-amarbn-${associado.matricula}-${ano}.pdf`,
    });
  }

  return (
    <div className="grade">
      <Cartao titulo="Meu carnê — AMARBN">
        <p>
          <b>Associado:</b> {associado.nome} • <b>Matrícula:</b> {associado.matricula} •{' '}
          <b>Valor da contribuição mensal:</b> {brl(associado.valor_mensalidade)} •{' '}
          <b>Vencimento:</b> dia {associado.dia_vencimento}
        </p>
        <SelectCampo rotulo="Ano" value={String(ano)} onChange={(e) => setAno(Number(e.target.value))}>
          {anos.map((a) => (
            <option key={a} value={a}>{a}</option>
          ))}
        </SelectCampo>
        {doAno.length === 0 ? (
          <p>Nenhuma contribuição gerada ainda. A administração gera as contribuições.</p>
        ) : pendentes.length === 0 ? (
          <p>Todas as contribuições deste ano já foram pagas.</p>
        ) : (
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
                    <td>
                      {m.situacao === 'pago' ? (
                        <span className="etiqueta etiqueta-pago">baixada</span>
                      ) : m.vencimento < hoje ? (
                        <span className="etiqueta etiqueta-atrasado">atrasado</span>
                      ) : (
                        <span className="etiqueta etiqueta-pendente">pendente</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Cartao>

      {pendentes.length > 0 && (
        <div>
          <Botao
            style={{ width: '100%', padding: '16px', fontSize: '1.1rem' }}
            onClick={() => setPreviaAberta(true)}
          >
            🖨️ Prévia do carnê — baixar / imprimir
          </Botao>
          <p style={{ fontSize: '0.85rem', color: 'var(--muted)', margin: '6px 0 0', textAlign: 'center' }}>
            Veja como o carnê vai ficar antes de baixar o PDF ou imprimir.
          </p>
          {previaAberta && (
            <PreviaCarne
              titulo="Prévia do carnê — AMARBN"
              totalPendente={totalPendente}
              aoBaixarPdf={baixarPdf}
              aoFechar={() => setPreviaAberta(false)}
              capa={{
                logoSrc: '/logo-amarbn.jpg',
                logoAlt: 'Logomarca AMARBN',
                titulo: `Carnê do Associado ${ano} — AMARBN`,
                linhas: [
                  `${associado.nome} — Matrícula ${associado.matricula}`,
                  `Contribuição mensal: ${brl(associado.valor_mensalidade)} • Vencimento: dia ${associado.dia_vencimento}`,
                ],
              }}
              fichas={pendentes.map((m) => {
                const item = qrs[m.competencia];
                return {
                  logoSrc: '/logo-amarbn.jpg',
                  logoAlt: 'Logomarca AMARBN',
                  titulo: 'Carnê de Contribuição — AMARBN',
                  beneficiarioNome: config.pix_beneficiario || 'AMARBN',
                  beneficiarioDoc: config.cnpj ? `CNPJ ${config.cnpj}` : undefined,
                  sacadoNome: associado.nome,
                  sacadoId: `Matrícula ${associado.matricula}`,
                  sacadoCpf: mascararCpf(associado.cpf),
                  competencia: m.competencia,
                  vencimento: m.vencimento,
                  valor: m.valor,
                  situacao: m.situacao === 'pago' ? 'pago' : m.vencimento < hoje ? 'atrasado' : 'pendente',
                  qr: item?.qr ?? '',
                  payload: item?.payload ?? '',
                  chaveConfigurada: Boolean(config.pix_chave),
                };
              })}
            />
          )}
        </div>
      )}
    </div>
  );
}

function CarteirinhaView({
  associado, carteirinha, aoRecarregar, inativa,
}: {
  associado: Associado;
  carteirinha: Carteirinha;
  aoRecarregar: () => Promise<void>;
  inativa?: boolean;
}) {
  const [qrValidacao, setQrValidacao] = useState('');
  const [enviandoFoto, setEnviandoFoto] = useState(false);
  const [msgFoto, setMsgFoto] = useState('');
  const [erroFoto, setErroFoto] = useState('');
  const inputFotoRef = useRef<HTMLInputElement>(null);
  const urlValidacao = `${window.location.origin}/?validar=${carteirinha.codigo}`;

  useEffect(() => {
    QRCode.toDataURL(urlValidacao, { width: 300, margin: 1 }).then(setQrValidacao).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [carteirinha.codigo]);

  const [imprimindo, setImprimindo] = useState(false);
  useEffect(() => {
    const aoDepois = () => setImprimindo(false);
    window.addEventListener('afterprint', aoDepois);
    return () => window.removeEventListener('afterprint', aoDepois);
  }, []);

  function imprimir() {
    setImprimindo(true);
    setTimeout(() => window.print(), 120);
  }

  async function enviarFoto(arquivo: File) {
    setEnviandoFoto(true);
    setErroFoto('');
    setMsgFoto('');
    try {
      const url = await uploadFoto(associado.id, arquivo);
      await saveAssociado({ id: associado.id, foto_url: url });
      await aoRecarregar();
      setMsgFoto('Foto enviada.');
    } catch (err) {
      setErroFoto(err instanceof Error ? err.message : 'Não foi possível enviar a foto.');
    } finally {
      setEnviandoFoto(false);
    }
  }

  return (
    <div className="grade">
      <div className={imprimindo ? 'impressao' : ''}>
      <div className="carteirinha">
        <div className="cab">
          <span className="logo-caixa">
            <img src="/logo-amarbn.jpg" alt="Logomarca AMARBN" />
          </span>
          <div>
            <b>AMARBN</b>
            <div className="sub">CNPJ 08.582.678/0001-31</div>
          </div>
        </div>
        <div className="corpo">
          {associado.foto_url ? (
            <img className="foto" src={associado.foto_url} alt="Foto do associado" />
          ) : (
            <div className="foto" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--muted)', padding: 6, textAlign: 'center' }}>
              <span style={{ fontSize: '0.85rem', fontWeight: 700 }}>{associado.nome}</span>
            </div>
          )}
          <p className="nome">{associado.nome}</p>
          <div className="linha">
            <div className="dados">
              <p>Matrícula: {associado.matricula}</p>
              <p>Filiação: {formatarData(associado.data_filiacao)}</p>
              <p>Situação: {inativa ? 'INATIVO' : associado.situacao}</p>
              <p>Emissão: {formatarData(carteirinha.data_emissao)}</p>
            </div>
            <div className="qr">
              {qrValidacao && <img src={qrValidacao} alt="QR Code de validação" />}
              <div className="legenda">Validar</div>
            </div>
          </div>
        </div>
        <div className="rodape-card" style={inativa ? { background: '#c0392b' } : undefined}>
          {inativa ? '⚠️ CARTEIRINHA INATIVA — regularize suas contribuições' : 'Carteirinha digital — AMARBN • Guarabira/PB'}
        </div>
      </div>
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
      {msgFoto && <Aviso tipo="sucesso" texto={msgFoto} />}
      {erroFoto && <Aviso tipo="erro" texto={erroFoto} />}
      <Cartao titulo="Ações da carteirinha">
        <div className="acoes">
          <Botao
            onClick={() =>
              gerarCarteirinhaPdf(associado, carteirinha.codigo, qrValidacao)
            }
          >
            Baixar em PDF
          </Botao>
          <a
            className="btn btn-secundario"
            href={`https://wa.me/?text=${encodeURIComponent(`Minha carteirinha digital AMARBN — ${associado.nome}, matrícula ${associado.matricula}. Valide em: ${urlValidacao}`)}`}
            target="_blank"
            rel="noreferrer"
          >
            Compartilhar no WhatsApp
          </a>
          <Botao variante="secundario" disabled={enviandoFoto} onClick={() => inputFotoRef.current?.click()}>
            {associado.foto_url ? 'Trocar foto' : 'Enviar foto'}
          </Botao>
          <Botao variante="secundario" onClick={imprimir}>
            Imprimir
          </Botao>
        </div>
        <p style={{ fontSize: '0.85rem', color: 'var(--muted)' }}>
          Com 2 ou mais contribuições vencidas em aberto, o cadastro e a carteirinha
          ficam inativos até a regularização. A página de validação exibe apenas nome,
          matrícula e situações.
        </p>
      </Cartao>
    </div>
  );
}

function AtualizarDados({ associado, aoSalvar }: { associado: Associado; aoSalvar: () => Promise<void> }) {
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);
  const [foto, setFoto] = useState<File | null>(null);
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        setErro('');
        setSalvando(true);
        try {
          const fd = new FormData(e.currentTarget);
          await saveAssociado({
            id: associado.id,
            telefone: String(fd.get('telefone')),
            whatsapp: String(fd.get('whatsapp')),
            email: String(fd.get('email')),
            endereco: String(fd.get('endereco')),
            bairro: String(fd.get('bairro')),
            cidade: String(fd.get('cidade')),
            estado: String(fd.get('estado')),
            cep: String(fd.get('cep')),
          });
          if (foto) {
            const url = await uploadFoto(associado.id, foto);
            await saveAssociado({ id: associado.id, foto_url: url });
          }
          await aoSalvar();
        } catch (err) {
          setErro(err instanceof Error ? err.message : 'Não foi possível atualizar.');
        } finally {
          setSalvando(false);
        }
      }}
    >
      {erro && <Aviso tipo="erro" texto={erro} />}
      <div className="form-linha">
        <Campo name="telefone" rotulo="Telefone" defaultValue={associado.telefone ?? ''} />
        <Campo name="whatsapp" rotulo="WhatsApp" defaultValue={associado.whatsapp ?? ''} />
        <Campo name="email" type="email" rotulo="E-mail" defaultValue={associado.email ?? ''} />
        <Campo name="cep" rotulo="CEP" defaultValue={associado.cep ?? ''} />
        <Campo name="endereco" rotulo="Endereço completo" defaultValue={associado.endereco ?? ''} />
        <Campo name="bairro" rotulo="Bairro" defaultValue={associado.bairro ?? ''} />
        <Campo name="cidade" rotulo="Cidade" defaultValue={associado.cidade ?? ''} />
        <Campo name="estado" rotulo="Estado" defaultValue={associado.estado ?? ''} />
        <label className="campo">
          <span>Fotografia</span>
          <input type="file" accept="image/*" onChange={(e) => setFoto(e.target.files?.[0] ?? null)} />
        </label>
      </div>
      <Botao disabled={salvando}>{salvando ? 'Salvando…' : 'Salvar meus dados'}</Botao>
    </form>
  );
}

function AlterarSenha() {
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
          if (nova.length < 6) throw new Error('A nova senha precisa ter ao menos 6 caracteres.');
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
