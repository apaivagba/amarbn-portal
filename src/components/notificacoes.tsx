import { useEffect, useMemo, useState } from 'react';
import {
  editarNotificacao, excluirNotificacao, listNotificacoes,
  marcarNotificacaoLida, marcarTodasNotificacoesLidas,
  editarItemFilaWhatsApp, excluirItemFilaWhatsApp, gerarAvisosVencimento,
  linkWhatsAppFila, listFilaWhatsApp, listNotificacoesPessoa,
  marcarNotificacaoPessoaLida, marcarTodasNotificacoesPessoaLidas,
  marcarWhatsAppEnviado, ROTULOS_NOTIFICACAO, ROTULOS_NOTIFICACAO_PESSOA,
  type ItemFilaWhatsApp, type NotificacaoDiretoria, type NotificacaoPessoa,
  type OrigemNotificacao, type TipoNotificacao,
} from '../lib/db';
import { formatarDataHora } from '../lib/format';
import { Aviso, Botao, Campo, Cartao, Modal, SelectCampo } from './ui';

/* Central de notificações da diretoria (Alex, 16/12/2026): tudo que
 * ocorre num só lugar — novo cadastro, contribuição comunicada, baixa,
 * solicitação de documento, alteração de cadastro etc. Origens
 * separadas: AMARBN só vê eventos da AMARBN, rádio só da rádio. */
export function CentralNotificacoes({
  origem, nomeLeitor, podeEditar, ocultarFinanceiro, aoAbrirAba, aoAvisar, aoErro, aoMudarNaoLidas,
}: {
  origem: OrigemNotificacao;
  nomeLeitor: string;
  podeEditar: boolean;
  /** Sem acesso ao financeiro: eventos de pagamento/comprovante não aparecem. */
  ocultarFinanceiro?: boolean;
  aoAbrirAba?: (aba: string) => void;
  aoAvisar: (t: string) => void;
  aoErro: (t: string) => void;
  aoMudarNaoLidas?: (n: number) => void;
}) {
  const [lista, setLista] = useState<NotificacaoDiretoria[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [filtro, setFiltro] = useState<'todas' | 'nao_lidas' | TipoNotificacao>('todas');
  const [busca, setBusca] = useState('');
  const [editando, setEditando] = useState<NotificacaoDiretoria | null>(null);
  const [excluindo, setExcluindo] = useState<NotificacaoDiretoria | null>(null);
  const [salvando, setSalvando] = useState(false);

  async function carregar() {
    setCarregando(true);
    try {
      const todas = await listNotificacoes(origem);
      const l = ocultarFinanceiro
        ? todas.filter((n) => !['pagamento_informado', 'baixa_pagamento', 'pagamento_recusado', 'comprovante', 'lancamento_financeiro'].includes(n.tipo))
        : todas;
      setLista(l);
      aoMudarNaoLidas?.(l.filter((n) => !n.lida_em).length);
    } catch (e) {
      aoErro(e instanceof Error ? e.message : 'Erro ao carregar notificações.');
    } finally { setCarregando(false); }
  }
  useEffect(() => { carregar(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [origem]);

  const naoLidas = lista.filter((n) => !n.lida_em).length;
  const visiveis = useMemo(() => lista.filter((n) => {
    if (filtro === 'nao_lidas' && n.lida_em) return false;
    if (filtro !== 'todas' && filtro !== 'nao_lidas' && n.tipo !== filtro) return false;
    const q = busca.trim().toLowerCase();
    return !q || `${n.titulo} ${n.detalhe} ${n.identificacao ?? ''}`.toLowerCase().includes(q);
  }), [lista, filtro, busca]);

  async function marcarLida(n: NotificacaoDiretoria) {
    try {
      await marcarNotificacaoLida(origem, n.id, nomeLeitor);
      await carregar();
    } catch (e) { aoErro(e instanceof Error ? e.message : 'Erro ao marcar como lida.'); }
  }

  return (
    <div className="grade">
      <Cartao
        titulo={`🔔 Central de notificações${naoLidas > 0 ? ` — ${naoLidas} não lida(s)` : ''}`}
        acao={naoLidas > 0 ? (
          <Botao variante="secundario" onClick={async () => {
            try {
              await marcarTodasNotificacoesLidas(origem, nomeLeitor);
              await carregar();
              aoAvisar('Todas as notificações marcadas como lidas.');
            } catch (e) { aoErro(e instanceof Error ? e.message : 'Erro ao marcar todas como lidas.'); }
          }}>Marcar todas como lidas</Botao>
        ) : undefined}
      >
        <p style={{ marginTop: 0, color: 'var(--muted)', fontSize: '0.9rem' }}>
          Registro centralizado das ocorrências do portal {origem === 'amarbn' ? 'da AMARBN' : 'da Rádio Nordeste FM'}, incluindo novos cadastros, contribuições comunicadas, baixas, solicitações de documentos, alterações cadastrais e demais eventos.
        </p>
        <div className="form-linha">
          <SelectCampo rotulo="Mostrar" value={filtro} onChange={(e) => setFiltro(e.target.value as typeof filtro)}>
            <option value="todas">Todas</option>
            <option value="nao_lidas">Somente não lidas ({naoLidas})</option>
            {(Object.keys(ROTULOS_NOTIFICACAO) as TipoNotificacao[]).map((t) => (
              <option key={t} value={t}>{ROTULOS_NOTIFICACAO[t]}</option>
            ))}
          </SelectCampo>
          <Campo rotulo="Buscar" placeholder="Nome, matrícula, assunto…" value={busca} onChange={(e) => setBusca(e.target.value)} />
        </div>
        {carregando ? <p>Carregando…</p> : visiveis.length === 0 ? (
          <p>Não há notificações registradas. Novas ocorrências serão apresentadas nesta central.</p>
        ) : (
          <div className="grade" style={{ gap: 10 }}>
            {visiveis.map((n) => (
              <article
                key={n.id}
                style={{
                  border: '1px solid var(--borda)', borderRadius: 12, padding: '12px 14px',
                  borderLeft: `5px solid ${n.lida_em ? 'var(--borda)' : 'var(--laranja)'}`,
                  background: n.lida_em ? '#fff' : '#fff8f0',
                }}
              >
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'baseline' }}>
                  <strong style={{ flex: '1 1 220px' }}>{n.titulo}</strong>
                  <span className="etiqueta etiqueta-pendente">{ROTULOS_NOTIFICACAO[n.tipo]}</span>
                  {!n.lida_em && <span className="etiqueta etiqueta-atrasado">NÃO LIDA</span>}
                </div>
                {n.detalhe && <p style={{ margin: '6px 0 0' }}>{n.detalhe}</p>}
                <p style={{ margin: '6px 0 0', color: 'var(--muted)', fontSize: '0.82rem' }}>
                  {formatarDataHora(n.criado_em)}
                  {n.lida_em ? ` • lida por ${n.lida_por ?? 'diretoria'} em ${formatarDataHora(n.lida_em)}` : ''}
                </p>
                <div className="acoes">
                  {n.aba && aoAbrirAba && (
                    <Botao onClick={async () => { if (!n.lida_em) await marcarLida(n); aoAbrirAba(n.aba as string); }}>
                      Abrir
                    </Botao>
                  )}
                  {!n.lida_em && (
                    <Botao variante="secundario" onClick={() => marcarLida(n)}>Marcar como lida</Botao>
                  )}
                  {podeEditar && (
                    <>
                      <button className="btn btn-fantasma-escuro" onClick={() => setEditando(n)}>Editar</button>
                      <button className="btn btn-perigo" onClick={() => setExcluindo(n)}>Excluir</button>
                    </>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}
      </Cartao>

      {editando && (
        <Modal titulo="Editar notificação" aoFechar={() => setEditando(null)}>
          <form onSubmit={async (e) => {
            e.preventDefault();
            setSalvando(true);
            try {
              const fd = new FormData(e.currentTarget);
              await editarNotificacao(origem, editando.id, {
                titulo: String(fd.get('titulo')), detalhe: String(fd.get('detalhe')),
              });
              setEditando(null);
              await carregar();
              aoAvisar('Notificação atualizada.');
            } catch (err) {
              aoErro(err instanceof Error ? err.message : 'Não foi possível salvar.');
            } finally { setSalvando(false); }
          }}>
            <Campo name="titulo" required rotulo="Título" defaultValue={editando.titulo} />
            <label className="campo">
              <span>Detalhe</span>
              <textarea name="detalhe" defaultValue={editando.detalhe} />
            </label>
            <Botao disabled={salvando}>{salvando ? 'Salvando…' : 'Salvar alterações'}</Botao>
          </form>
        </Modal>
      )}

      {excluindo && (
        <Modal titulo="Excluir notificação?" aoFechar={() => setExcluindo(null)}>
          <p>A notificação <strong>{excluindo.titulo}</strong> será excluída da central. O registro correspondente, como cadastro ou contribuição, será mantido.</p>
          <div className="botoes">
            <Botao variante="secundario" onClick={() => setExcluindo(null)}>Cancelar</Botao>
            <button className="btn btn-perigo" disabled={salvando} onClick={async () => {
              setSalvando(true);
              try {
                await excluirNotificacao(origem, excluindo.id);
                setExcluindo(null);
                await carregar();
                aoAvisar('Notificação excluída.');
              } catch (e) {
                aoErro(e instanceof Error ? e.message : 'Erro ao excluir notificação.');
              } finally { setSalvando(false); }
            }}>{salvando ? 'Excluindo…' : 'Excluir definitivamente'}</button>
          </div>
        </Modal>
      )}
    </div>
  );
}

/* ------- Aba Notificações da pessoa (Alex, 16/12/2026) -------
 * Associado/colaborador vê: notícias da diretoria (comunicados),
 * movimentações financeiras dele (comunicou, pendente de baixa, baixa,
 * recibo, recusado, vencido) e pendências atuais derivadas dos dados. */
export interface AvisoDerivado {
  id: string;
  icone: string;
  titulo: string;
  detalhe: string;
  data?: string;
}

export function AbaNotificacoesPessoa({
  origem, pessoaId, derivados, aoMudarNaoLidas, ocultarContribuicao = false,
}: {
  origem: OrigemNotificacao;
  pessoaId: string;
  /** Comunicados da diretoria + pendente/vencido/recibo derivados. */
  derivados: AvisoDerivado[];
  aoMudarNaoLidas?: (n: number) => void;
  /** Agregado do programa: nenhuma notificação de contribuição. */
  ocultarContribuicao?: boolean;
}) {
  const [lista, setLista] = useState<NotificacaoPessoa[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erroLocal, setErroLocal] = useState('');

  async function carregar() {
    setCarregando(true);
    try {
      if (!ocultarContribuicao) await gerarAvisosVencimento(origem, pessoaId);
      const todas = await listNotificacoesPessoa(origem, pessoaId);
      const l = ocultarContribuicao
        ? todas.filter((n) => n.tipo === 'outro')
        : todas;
      setLista(l);
      aoMudarNaoLidas?.(l.filter((n) => !n.lida_em).length);
    } catch (e) {
      setErroLocal(e instanceof Error ? e.message : 'Erro ao carregar notificações.');
    } finally { setCarregando(false); }
  }
  useEffect(() => { carregar(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [origem, pessoaId]);

  const naoLidas = lista.filter((n) => !n.lida_em).length;
  return (
    <div className="grade">
      <Cartao
        titulo={`🔔 Notificações${naoLidas > 0 ? ` — ${naoLidas} não lida(s)` : ''}`}
        acao={naoLidas > 0 ? (
          <Botao variante="secundario" onClick={async () => {
            await marcarTodasNotificacoesPessoaLidas(origem, pessoaId);
            await carregar();
          }}>Marcar todas como lidas</Botao>
        ) : undefined}
      >
        <p style={{ marginTop: 0, color: 'var(--muted)', fontSize: '0.9rem' }}>
{ocultarContribuicao
            ? 'Comunicados e avisos da diretoria. Na condição de agregado do programa, não são emitidas notificações de contribuição, de responsabilidade exclusiva do responsável pelo programa.'
            : 'Comunicados da diretoria e registros relativos às contribuições, incluindo comunicação de pagamento, pendência de baixa, baixa realizada, recibo, vencimento e atraso. Consulte esta área para acompanhar a situação cadastral.'}
        </p>
        {erroLocal && <Aviso tipo="erro" texto={erroLocal} />}
        {carregando ? <p>Carregando…</p> : (
          <div className="grade" style={{ gap: 10 }}>
            {derivados.map((d) => (
              <article key={d.id} style={{ border: '1px solid var(--borda)', borderRadius: 12, padding: '12px 14px' }}>
                <strong>{d.icone} {d.titulo}</strong>
                <p style={{ margin: '6px 0 0' }}>{d.detalhe}</p>
                {d.data && <p style={{ margin: '6px 0 0', color: 'var(--muted)', fontSize: '0.82rem' }}>{d.data}</p>}
              </article>
            ))}
            {lista.map((n) => (
              <article
                key={n.id}
                style={{
                  border: '1px solid var(--borda)', borderRadius: 12, padding: '12px 14px',
                  borderLeft: `5px solid ${n.lida_em ? 'var(--borda)' : 'var(--laranja)'}`,
                  background: n.lida_em ? '#fff' : '#fff8f0',
                }}
              >
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'baseline' }}>
                  <strong style={{ flex: '1 1 220px' }}>{n.titulo}</strong>
                  <span className="etiqueta etiqueta-pendente">{ROTULOS_NOTIFICACAO_PESSOA[n.tipo]}</span>
                  {!n.lida_em && <span className="etiqueta etiqueta-atrasado">NOVA</span>}
                </div>
                {n.detalhe && <p style={{ margin: '6px 0 0' }}>{n.detalhe}</p>}
                <p style={{ margin: '6px 0 0', color: 'var(--muted)', fontSize: '0.82rem' }}>{formatarDataHora(n.criado_em)}</p>
                {!n.lida_em && (
                  <div className="acoes">
                    <Botao variante="secundario" onClick={async () => {
                      await marcarNotificacaoPessoaLida(origem, n.id);
                      await carregar();
                    }}>Marcar como lida</Botao>
                  </div>
                )}
              </article>
            ))}
            {derivados.length === 0 && lista.length === 0 && (
              <p>Não há notificações registradas. Comunicados da diretoria e movimentações cadastrais serão apresentados nesta área.</p>
            )}
          </div>
        )}
      </Cartao>
    </div>
  );
}

/* ------- Fila de avisos WhatsApp (Alex, 16/12/2026) -------
 * Sem API oficial do WhatsApp conectada, o app NÃO envia sozinho:
 * cada aviso (comunicou pagamento, baixa/recibo, vencimento/vencido)
 * entra nesta fila com link wa.me pronto p/ o número cadastrado.
 * A diretoria toca em "Enviar no WhatsApp", confere e marca enviado. */
export function FilaWhatsApp({
  origem, nomeLeitor, podeEditar, aoAvisar, aoErro,
}: {
  origem: OrigemNotificacao;
  nomeLeitor: string;
  podeEditar: boolean;
  aoAvisar: (t: string) => void;
  aoErro: (t: string) => void;
}) {
  const [lista, setLista] = useState<ItemFilaWhatsApp[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [mostrarEnviados, setMostrarEnviados] = useState(false);
  const [editando, setEditando] = useState<ItemFilaWhatsApp | null>(null);
  const [excluindo, setExcluindo] = useState<ItemFilaWhatsApp | null>(null);
  const [salvando, setSalvando] = useState(false);

  async function carregar() {
    setCarregando(true);
    try {
      await gerarAvisosVencimento(origem);
      setLista(await listFilaWhatsApp(origem));
    } catch (e) {
      aoErro(e instanceof Error ? e.message : 'Não foi possível carregar os avisos de WhatsApp.');
    } finally { setCarregando(false); }
  }
  useEffect(() => { carregar(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [origem]);

  const pendentes = lista.filter((i) => !i.enviado_em);
  const visiveis = mostrarEnviados ? lista : pendentes;
  return (
    <Cartao titulo={`📲 Avisos no WhatsApp — fila de envio${pendentes.length > 0 ? ` (${pendentes.length} pendente(s))` : ''}`}>
      <Aviso
        tipo="info"
        texto="Os avisos aguardam envio manual pela diretoria. Selecione “Enviar no WhatsApp”, confirme o envio no aplicativo de mensagens e, posteriormente, registre o aviso como enviado."
      />
      <div className="acoes">
        <Botao variante="secundario" onClick={() => setMostrarEnviados(!mostrarEnviados)}>
          {mostrarEnviados ? 'Mostrar somente pendentes' : 'Mostrar também enviados'}
        </Botao>
      </div>
      {carregando ? <p>Carregando…</p> : visiveis.length === 0 ? (
        <p>Não há avisos aguardando envio. Comunicações de contribuição, baixas, recibos e vencimentos de usuários com telefone cadastrado serão registrados nesta área.</p>
      ) : (
        <div className="grade" style={{ gap: 10, marginTop: 10 }}>
          {visiveis.map((i) => (
            <article
              key={i.id}
              style={{
                border: '1px solid var(--borda)', borderRadius: 12, padding: '12px 14px',
                borderLeft: `5px solid ${i.enviado_em ? 'var(--borda)' : '#25d366'}`,
                opacity: i.enviado_em ? 0.75 : 1,
              }}
            >
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'baseline' }}>
                <strong style={{ flex: '1 1 200px' }}>{i.nome}</strong>
                <span className="etiqueta etiqueta-pendente">{ROTULOS_NOTIFICACAO_PESSOA[i.tipo]}</span>
                {i.enviado_em
                  ? <span className="etiqueta etiqueta-pago">ENVIADO</span>
                  : <span className="etiqueta etiqueta-atrasado">AGUARDANDO ENVIO</span>}
              </div>
              <p style={{ margin: '6px 0 0', whiteSpace: 'pre-wrap' }}>{i.mensagem}</p>
              <p style={{ margin: '6px 0 0', color: 'var(--muted)', fontSize: '0.82rem' }}>
                {formatarDataHora(i.criado_em)}
                {i.enviado_em ? ` • enviado por ${i.enviado_por ?? 'diretoria'} em ${formatarDataHora(i.enviado_em)}` : ''}
              </p>
              <div className="acoes">
                {!i.enviado_em && (
                  <>
                    <a className="btn btn-primario" href={linkWhatsAppFila(i)} target="_blank" rel="noreferrer">
                      📲 Enviar no WhatsApp
                    </a>
                    <Botao variante="secundario" onClick={async () => {
                      try {
                        await marcarWhatsAppEnviado(origem, i.id, nomeLeitor);
                        await carregar();
                        aoAvisar('Aviso marcado como enviado.');
                      } catch (e) { aoErro(e instanceof Error ? e.message : 'Erro ao marcar como enviado.'); }
                    }}>Marcar como enviado</Botao>
                  </>
                )}
                {podeEditar && (
                  <>
                    <button className="btn btn-fantasma-escuro" onClick={() => setEditando(i)}>Editar</button>
                    <button className="btn btn-perigo" onClick={() => setExcluindo(i)}>Excluir</button>
                  </>
                )}
              </div>
            </article>
          ))}
        </div>
      )}

      {editando && (
        <Modal titulo="Editar mensagem do WhatsApp" aoFechar={() => setEditando(null)}>
          <form onSubmit={async (e) => {
            e.preventDefault();
            setSalvando(true);
            try {
              const fd = new FormData(e.currentTarget);
              await editarItemFilaWhatsApp(origem, editando.id, String(fd.get('mensagem')));
              setEditando(null);
              await carregar();
              aoAvisar('Mensagem atualizada.');
            } catch (err) {
              aoErro(err instanceof Error ? err.message : 'Não foi possível salvar.');
            } finally { setSalvando(false); }
          }}>
            <label className="campo">
              <span>Mensagem para {editando.nome}</span>
              <textarea name="mensagem" required defaultValue={editando.mensagem} rows={5} />
            </label>
            <Botao disabled={salvando}>{salvando ? 'Salvando…' : 'Salvar alterações'}</Botao>
          </form>
        </Modal>
      )}

      {excluindo && (
        <Modal titulo="Excluir aviso pendente?" aoFechar={() => setExcluindo(null)}>
          <p>O aviso destinado a <strong>{excluindo.nome}</strong> será removido sem envio. O registro financeiro correspondente será mantido.</p>
          <div className="botoes">
            <Botao variante="secundario" onClick={() => setExcluindo(null)}>Cancelar</Botao>
            <button className="btn btn-perigo" disabled={salvando} onClick={async () => {
              setSalvando(true);
              try {
                await excluirItemFilaWhatsApp(origem, excluindo.id);
                setExcluindo(null);
                await carregar();
                aoAvisar('Aviso pendente excluído.');
              } catch (e) {
                aoErro(e instanceof Error ? e.message : 'Erro ao excluir aviso.');
              } finally { setSalvando(false); }
            }}>{salvando ? 'Excluindo…' : 'Excluir definitivamente'}</button>
          </div>
        </Modal>
      )}
    </Cartao>
  );
}
