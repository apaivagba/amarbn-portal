import { useEffect, useState, type FormEvent } from 'react';
import {
  decidirConfirmacaoPagamento, editarConfirmacaoPagamento, excluirConfirmacaoPagamento,
  listConfirmacoesPagamento,
  type ConfirmacaoPagamento, type OrigemConfirmacao,
} from '../lib/db';
import { brl, competenciaLabel, formatarDataHora } from '../lib/format';
import { Botao, Campo, Cartao, Aviso, Modal } from './ui';

/** Rótulo do status da confirmação para quem pagou (Alex, 14/12/2026). */
export function rotuloStatusConfirmacao(c: ConfirmacaoPagamento | undefined, pago: boolean): string {
  if (pago || c?.status === 'confirmado') return 'confirmado — recibo liberado';
  if (c?.status === 'aguardando') return 'aguardando confirmação da diretoria — recibo liberado após a confirmação';
  if (c?.status === 'recusado') return 'não confirmado pela diretoria';
  return 'pendente de pagamento';
}

/** Confirmação mais recente de cada mensalidade (a lista vem da mais nova
 * para a mais antiga). */
export function confirmacaoPorMensalidade(
  lista: ConfirmacaoPagamento[],
): Record<string, ConfirmacaoPagamento> {
  const mapa: Record<string, ConfirmacaoPagamento> = {};
  lista.forEach((c) => {
    if (!mapa[c.mensalidade_id]) mapa[c.mensalidade_id] = c;
  });
  return mapa;
}

/** Lista/notificação para a diretoria: confirmações de Pix aguardando
 * verificação. "Confirmar recebimento" chama aoConfirmarRecebimento (que dá
 * a baixa e registra o pagamento) e só então marca a confirmação como
 * confirmada — é isso que libera o recibo para o pagador. "Não caiu /
 * recusar" devolve a mensalidade/doação para pendente com aviso ao pagador.
 * Quem vê esta lista é controlado pela tela que a inclui (níveis de acesso
 * financeiro da AMARBN ou da rádio, separados). */
export function ConfirmacoesPendentesAdmin({
  origem, titulo, nomeDecisor, somenteLeitura, aoConfirmarRecebimento, aoAvisar, aoErro, aoMudar,
}: {
  origem: OrigemConfirmacao;
  titulo: string;
  nomeDecisor: string;
  somenteLeitura?: boolean;
  aoConfirmarRecebimento: (c: ConfirmacaoPagamento) => Promise<void>;
  aoAvisar: (t: string) => void;
  aoErro: (t: string) => void;
  aoMudar?: () => void | Promise<void>;
}) {
  const [lista, setLista] = useState<ConfirmacaoPagamento[]>([]);
  const [processando, setProcessando] = useState('');
  const [editando, setEditando] = useState<ConfirmacaoPagamento | null>(null);
  const [excluindo, setExcluindo] = useState<ConfirmacaoPagamento | null>(null);

  async function carregar() {
    try {
      setLista(await listConfirmacoesPagamento(origem));
    } catch (e) {
      aoErro(e instanceof Error ? e.message : 'Erro ao listar confirmações de pagamento.');
    }
  }

  useEffect(() => {
    carregar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [origem]);

  const aguardando = lista.filter((c) => c.status === 'aguardando');
  const decididas = lista.filter((c) => c.status !== 'aguardando').slice(0, 10);

  async function confirmar(c: ConfirmacaoPagamento) {
    setProcessando(c.id);
    try {
      // Primeiro a baixa/pagamento; só com a baixa registrada a confirmação
      // vira "confirmado" e o recibo é liberado para o pagador.
      await aoConfirmarRecebimento(c);
      await decidirConfirmacaoPagamento(origem, c.id, 'confirmado', nomeDecisor);
      aoAvisar(`Recebimento de ${c.nome} (${competenciaLabel(c.competencia)}) confirmado. Baixa registrada e recibo liberado.`);
      await carregar();
      await aoMudar?.();
    } catch (e) {
      aoErro(e instanceof Error ? e.message : 'Não foi possível confirmar o recebimento.');
    } finally {
      setProcessando('');
    }
  }

  async function recusar(c: ConfirmacaoPagamento) {
    if (!window.confirm(`O Pix de ${c.nome} (${competenciaLabel(c.competencia)}, ${brl(c.valor)}) não caiu? A mensalidade/doação volta para pendente e o pagador verá "não confirmado".`)) return;
    setProcessando(c.id);
    try {
      await decidirConfirmacaoPagamento(origem, c.id, 'recusado', nomeDecisor);
      aoAvisar(`Confirmação de ${c.nome} recusada. O pagador verá que não foi confirmado e poderá confirmar novamente após pagar.`);
      await carregar();
      await aoMudar?.();
    } catch (e) {
      aoErro(e instanceof Error ? e.message : 'Não foi possível recusar.');
    } finally {
      setProcessando('');
    }
  }

  async function salvarEdicao(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!editando) return;
    const fd = new FormData(e.currentTarget);
    try {
      await editarConfirmacaoPagamento(origem, editando.id, {
        nome: String(fd.get('nome') || '').trim(),
        identificacao: String(fd.get('identificacao') || '').trim(),
        competencia: String(fd.get('competencia') || '').trim(),
        valor: Number(String(fd.get('valor') || '0').replace(',', '.')),
        observacao: String(fd.get('observacao') || '').trim() || undefined,
        titular_conta: String(fd.get('titular_conta') || '').trim() || undefined,
      });
      setEditando(null);
      aoAvisar('Confirmação atualizada.');
      await carregar();
    } catch (err) {
      aoErro(err instanceof Error ? err.message : 'Não foi possível editar.');
    }
  }

  return (
    <Cartao titulo={`${titulo}${aguardando.length ? ` (${aguardando.length} aguardando)` : ''}`}>
      {aguardando.length > 0 && (
        <Aviso
          tipo="info"
          texto={`🔔 ${aguardando.length} confirmação(ões) de Pix aguardando verificação. Verifique o recebimento do valor na conta e confirme o recebimento para dar baixa e liberar o recibo.`}
        />
      )}
      {aguardando.length === 0 ? (
        <p>Nenhuma confirmação de Pix aguardando verificação no momento.</p>
      ) : (
        <div className="tabela-wrap">
          <table className="tabela">
            <thead>
              <tr><th>Quem confirmou</th><th>Referência</th><th>Valor</th><th>Confirmou em</th><th></th></tr>
            </thead>
            <tbody>
              {aguardando.map((c) => (
                <tr key={c.id}>
                  <td>{c.nome} ({c.identificacao}){c.titular_conta ? <div style={{ fontSize: '0.85rem', fontWeight: 700 }}>Pix de conta de terceiro: {c.titular_conta}</div> : null}{c.observacao ? <div style={{ fontSize: '0.82rem', color: 'var(--muted)' }}>{c.observacao}</div> : null}{c.comprovante_url ? <div><a href={c.comprovante_url} target="_blank" rel="noreferrer">🧾 Ver comprovante anexado</a></div> : null}</td>
                  <td>{competenciaLabel(c.competencia)}</td>
                  <td>{brl(c.valor)}</td>
                  <td>{formatarDataHora(c.confirmado_pagador_em)}</td>
                  <td>
                    {!somenteLeitura && (
                      <>
                        <button className="btn btn-secundario" disabled={processando === c.id} onClick={() => confirmar(c)}>
                          {processando === c.id ? 'Confirmando…' : 'Confirmar recebimento'}
                        </button>{' '}
                        <button className="btn btn-perigo" disabled={processando === c.id} onClick={() => recusar(c)}>
                          Não caiu / recusar
                        </button>{' '}
                        <button className="btn btn-fantasma-escuro" onClick={() => setEditando(c)}>Editar</button>{' '}
                        <button className="btn btn-perigo" onClick={() => setExcluindo(c)}>Excluir</button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {decididas.length > 0 && (
        <>
          <h4 style={{ margin: '16px 0 8px', color: 'var(--azul)' }}>Últimas confirmações decididas</h4>
          <div className="tabela-wrap">
            <table className="tabela">
              <thead>
                <tr><th>Quem confirmou</th><th>Referência</th><th>Valor</th><th>Situação</th><th>Decidido</th><th></th></tr>
              </thead>
              <tbody>
                {decididas.map((c) => (
                  <tr key={c.id}>
                    <td>{c.nome} ({c.identificacao}){c.titular_conta ? <div style={{ fontSize: '0.82rem', color: 'var(--muted)' }}>Pix de conta de terceiro: {c.titular_conta}</div> : null}{c.comprovante_url ? <div><a href={c.comprovante_url} target="_blank" rel="noreferrer">🧾 Comprovante</a></div> : null}</td>
                    <td>{competenciaLabel(c.competencia)}</td>
                    <td>{brl(c.valor)}</td>
                    <td>
                      <span className={`etiqueta ${c.status === 'confirmado' ? 'etiqueta-pago' : 'etiqueta-atrasado'}`}>
                        {c.status === 'confirmado' ? 'confirmado' : 'não confirmado'}
                      </span>
                    </td>
                    <td>{c.decidido_em ? formatarDataHora(c.decidido_em) : '—'}{c.decidido_por ? ` por ${c.decidido_por}` : ''}</td>
                    <td>
                      {!somenteLeitura && (
                        <>
                          <button className="btn btn-fantasma-escuro" onClick={() => setEditando(c)}>Editar</button>{' '}
                          <button className="btn btn-perigo" onClick={() => setExcluindo(c)}>Excluir</button>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {editando && (
        <Modal titulo="Editar confirmação de pagamento" aoFechar={() => setEditando(null)}>
          <form onSubmit={salvarEdicao}>
            <div className="form-linha">
              <Campo name="nome" required rotulo="Nome" defaultValue={editando.nome} />
              <Campo name="identificacao" required rotulo="Matrícula / código" defaultValue={editando.identificacao} />
              <Campo name="competencia" required rotulo="Competência (AAAA-MM)" defaultValue={editando.competencia} />
              <Campo name="valor" required rotulo="Valor (R$)" defaultValue={String(editando.valor)} />
            </div>
            <Campo name="titular_conta" rotulo="Nome do titular da conta (Pix de terceiro)" defaultValue={editando.titular_conta ?? ''} />
            <Campo name="observacao" rotulo="Observação" defaultValue={editando.observacao ?? ''} />
            <div className="botoes">
              <Botao variante="secundario" type="button" onClick={() => setEditando(null)}>Cancelar</Botao>
              <Botao>Salvar</Botao>
            </div>
          </form>
        </Modal>
      )}

      {excluindo && (
        <Modal titulo="Excluir confirmação?" aoFechar={() => setExcluindo(null)}>
          <p>
            A confirmação de <strong>{excluindo.nome}</strong> ({competenciaLabel(excluindo.competencia)},{' '}
            {brl(excluindo.valor)}) será excluída. Isso não altera mensalidade nem pagamento já
            registrado. Não é possível desfazer.
          </p>
          <div className="botoes">
            <Botao variante="secundario" onClick={() => setExcluindo(null)}>Cancelar</Botao>
            <button
              className="btn btn-perigo"
              onClick={async () => {
                try {
                  await excluirConfirmacaoPagamento(origem, excluindo.id);
                  setExcluindo(null);
                  aoAvisar('Confirmação excluída.');
                  await carregar();
                } catch (e) {
                  aoErro(e instanceof Error ? e.message : 'Erro ao excluir confirmação.');
                }
              }}
            >
              Excluir definitivamente
            </button>
          </div>
        </Modal>
      )}
    </Cartao>
  );
}
