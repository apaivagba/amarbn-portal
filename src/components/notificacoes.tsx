import { useEffect, useMemo, useState } from 'react';
import {
  editarNotificacao, excluirNotificacao, listNotificacoes,
  marcarNotificacaoLida, marcarTodasNotificacoesLidas,
  ROTULOS_NOTIFICACAO, type NotificacaoDiretoria, type OrigemNotificacao,
  type TipoNotificacao,
} from '../lib/db';
import { formatarDataHora } from '../lib/format';
import { Aviso, Botao, Campo, Cartao, Modal, SelectCampo } from './ui';

/* Central de notificações da diretoria (Alex, 16/12/2026): tudo que
 * ocorre num só lugar — novo cadastro, pagamento informado, baixa,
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
          Tudo que ocorre no app {origem === 'amarbn' ? 'da AMARBN' : 'da Rádio'} num só lugar:
          novo cadastro, pagamento informado, baixa, solicitação de documento,
          alteração de cadastro e demais eventos.
        </p>
        <div className="form-linha">
          <SelectCampo rotulo="Mostrar" value={filtro} onChange={(e) => setFiltro(e.target.value as typeof filtro)}>
            <option value="todas">Todas</option>
            <option value="nao_lidas">Só não lidas ({naoLidas})</option>
            {(Object.keys(ROTULOS_NOTIFICACAO) as TipoNotificacao[]).map((t) => (
              <option key={t} value={t}>{ROTULOS_NOTIFICACAO[t]}</option>
            ))}
          </SelectCampo>
          <Campo rotulo="Buscar" placeholder="Nome, matrícula, assunto…" value={busca} onChange={(e) => setBusca(e.target.value)} />
        </div>
        {carregando ? <p>Carregando…</p> : visiveis.length === 0 ? (
          <p>Nenhuma notificação aqui ainda. Quando algo ocorrer no app, aparece neste lugar.</p>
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
          <p>A notificação <strong>{excluindo.titulo}</strong> será excluída da central. O fato registrado (cadastro, pagamento etc.) não é apagado.</p>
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
