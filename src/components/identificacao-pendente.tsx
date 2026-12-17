import { useState } from 'react';
import type { AssociadoPendenteIdentificado } from '../lib/db';
import { brl, competenciaLabel, formatarData } from '../lib/format';
import { Botao, Modal, SelectCampo } from './ui';

/** Identificação antes de confirmar (Alex, 17/12/2026): um lançamento
 * manual/comprovante em nome de associado com parcela pendente NÃO vira
 * entrada genérica no caixa (duplicaria a contribuição na prestação).
 * A diretoria confirma aqui: baixa a parcela pendente, o associado é
 * notificado (app + fila WhatsApp) e o recibo é liberado — ou lança
 * como outra entrada/saída mesmo assim, se não for contribuição. */
export function ModalIdentificacaoPendente({
  candidatos,
  tipoLancamento,
  valor,
  data,
  processando,
  aoBaixar,
  aoLancarMesmoAssim,
  aoCancelar,
}: {
  candidatos: AssociadoPendenteIdentificado[];
  tipoLancamento: 'entrada' | 'saida';
  valor: number;
  data: string;
  processando: boolean;
  aoBaixar: (candidato: AssociadoPendenteIdentificado, forma: 'dinheiro' | 'pix' | 'transferencia') => void;
  aoLancarMesmoAssim: () => void;
  aoCancelar: () => void;
}) {
  const [forma, setForma] = useState<'dinheiro' | 'pix' | 'transferencia'>('pix');
  const [escolhidoId, setEscolhidoId] = useState(candidatos[0]?.associado.id ?? '');
  const escolhido = candidatos.find((c) => c.associado.id === escolhidoId) ?? candidatos[0];
  if (!escolhido) return null;
  const parcela = escolhido.parcelaSugerida;
  const valorDifere = Number(parcela.valor).toFixed(2) !== Number(valor).toFixed(2);

  return (
    <Modal titulo="🔎 Associado com parcela pendente identificado" aoFechar={aoCancelar}>
      <p style={{ marginTop: 0 }}>
        {tipoLancamento === 'entrada' ? (
          <>
            Este lançamento de <b>{brl(valor)}</b> parece ser a contribuição de{' '}
            <b>{escolhido.associado.nome}</b> (matrícula {escolhido.associado.matricula}), que tem{' '}
            <b>{escolhido.pendentes.length} parcela(s) em aberto</b>. Para não duplicar na
            prestação de contas, o certo é <b>dar baixa na parcela pendente</b>: o associado é
            notificado e o recibo é liberado na área dele.
          </>
        ) : (
          <>
            Atenção: o destinatário desta <b>saída</b> de <b>{brl(valor)}</b> parece ser{' '}
            <b>{escolhido.associado.nome}</b> (matrícula {escolhido.associado.matricula}), que tem{' '}
            <b>{escolhido.pendentes.length} parcela(s) em aberto</b>. Saída não dá baixa em
            contribuição — confira se não é uma <b>entrada/contribuição</b> dele. Se for
            contribuição, baixe a parcela pendente aqui e ele é notificado, com recibo liberado.
          </>
        )}
      </p>
      {candidatos.length > 1 && (
        <SelectCampo
          rotulo="Qual associado é?"
          value={escolhidoId}
          onChange={(e) => setEscolhidoId(e.target.value)}
        >
          {candidatos.map((c) => (
            <option key={c.associado.id} value={c.associado.id}>
              {c.associado.matricula} — {c.associado.nome} ({c.pendentes.length} em aberto)
            </option>
          ))}
        </SelectCampo>
      )}
      <div style={{
        border: '1px solid var(--borda)', borderRadius: 10, padding: '10px 12px',
        background: '#fff7ed', margin: '10px 0',
      }}>
        <p style={{ margin: 0 }}>
          <b>Parcela sugerida para a baixa:</b> {competenciaLabel(parcela.competencia)} —{' '}
          {brl(parcela.valor)} • vencimento {formatarData(parcela.vencimento)}
        </p>
        <p style={{ margin: '6px 0 0', fontSize: '0.88rem', color: 'var(--muted)' }}>
          Parcelas em aberto: {escolhido.pendentes
            .map((m) => `${competenciaLabel(m.competencia)} (${brl(m.valor)})`)
            .join(' • ')}
        </p>
        {valorDifere && (
          <p style={{ margin: '6px 0 0', fontSize: '0.88rem', color: 'var(--erro)' }}>
            ⚠️ O valor do lançamento ({brl(valor)}) é diferente do valor da parcela
            ({brl(parcela.valor)}). A baixa quita a parcela pelo valor lançado — confira antes.
          </p>
        )}
        <p style={{ margin: '6px 0 0', fontSize: '0.88rem', color: 'var(--muted)' }}>
          Data da baixa: {formatarData(data)} (a data do lançamento).
        </p>
      </div>
      <SelectCampo
        rotulo="Forma de pagamento da contribuição"
        value={forma}
        onChange={(e) => setForma(e.target.value as typeof forma)}
      >
        <option value="pix">Pix</option>
        <option value="dinheiro">Dinheiro</option>
        <option value="transferencia">Transferência</option>
      </SelectCampo>
      <div className="acoes">
        <Botao disabled={processando} onClick={() => aoBaixar(escolhido, forma)}>
          {processando ? 'Baixando…' : '⬇️ Baixar parcela e notificar associado'}
        </Botao>
        <Botao variante="secundario" disabled={processando} onClick={aoLancarMesmoAssim}>
          {tipoLancamento === 'entrada'
            ? 'Não é contribuição — lançar como outra entrada'
            : 'É saída mesmo — lançar a saída'}
        </Botao>
        <Botao variante="secundario" disabled={processando} onClick={aoCancelar}>
          Cancelar
        </Botao>
      </div>
    </Modal>
  );
}
