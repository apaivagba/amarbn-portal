import { useEffect, useState, type ReactNode } from 'react';
import { Aviso, Botao, Modal } from './ui';
import QRCode from 'qrcode';
import { gerarPayloadPix } from '../lib/pix';
import { brl, competenciaLabel, formatarData } from '../lib/format';

export interface ParcelaQr {
  competencia: string;
  valor: number;
  txid: string;
}

/**
 * Gera o payload Pix e o QR Code de cada parcela do carnê.
 * Retorna um mapa competência → { payload, qr }. Se a chave Pix não estiver
 * configurada, o mapa fica vazio e as fichas saem sem QR Code.
 */
export function useQrsParcelas(
  parcelas: ParcelaQr[],
  chave: string,
  beneficiario: string,
  cidade: string,
): Record<string, { payload: string; qr: string }> {
  const [mapa, setMapa] = useState<Record<string, { payload: string; qr: string }>>({});
  const assinatura = parcelas.map((p) => `${p.competencia}:${p.valor}:${p.txid}`).join('|');
  useEffect(() => {
    if (!chave) { setMapa({}); return; }
    let ativo = true;
    (async () => {
      const entradas = await Promise.all(
        parcelas.map(async (p) => {
          const payload = gerarPayloadPix({
            chave,
            beneficiario,
            cidade,
            valor: p.valor,
            txid: p.txid,
          });
          let qr = '';
          try {
            qr = await QRCode.toDataURL(payload, { width: 300, margin: 1 });
          } catch {
            qr = '';
          }
          return [p.competencia, { payload, qr }] as const;
        }),
      );
      if (!ativo) return;
      const novoMapa: Record<string, { payload: string; qr: string }> = {};
      entradas.forEach(([comp, item]) => { novoMapa[comp] = item; });
      setMapa(novoMapa);
    })();
    return () => { ativo = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [assinatura, chave, beneficiario, cidade]);
  return mapa;
}

export interface FichaCarneProps {
  logoSrc: string;
  logoAlt: string;
  titulo: string;
  beneficiarioNome: string;
  beneficiarioDoc?: string;
  sacadoNome: string;
  sacadoId: string;
  sacadoCpf?: string | null;
  competencia: string;
  vencimento: string;
  valor: number;
  situacao: string;
  qr: string;
  payload: string;
  chaveConfigurada: boolean;
}

/**
 * Uma ficha/talão de pagamento do carnê, no estilo dos carnês de bancos
 * brasileiros: cabeçalho com logo e beneficiário, sacado, cedente,
 * referência, vencimento, valor e QR Code Pix da parcela com o copia e cola.
 * Usada só na versão impressa do carnê (bloco `.impressao`).
 */
export function FichaCarne(props: FichaCarneProps) {
  const {
    logoSrc, logoAlt, titulo, beneficiarioNome, beneficiarioDoc,
    sacadoNome, sacadoId, sacadoCpf, competencia, vencimento,
    valor, situacao, qr, payload, chaveConfigurada,
  } = props;
  return (
    <div
      style={{
        border: '1.5px solid #222', borderRadius: 8, padding: 12, marginBottom: 12,
        pageBreakInside: 'avoid', background: '#fff', color: '#111', fontSize: 13,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, borderBottom: '1px solid #999', paddingBottom: 8 }}>
        <img src={logoSrc} alt={logoAlt} style={{ maxHeight: 44, maxWidth: 130 }} />
        <div style={{ flex: 1 }}>
          <div style={{ fontWeight: 700, fontSize: 14 }}>{titulo}</div>
          <div style={{ fontSize: 12 }}>
            {beneficiarioNome}
            {beneficiarioDoc ? ` — ${beneficiarioDoc}` : ''}
          </div>
        </div>
        <div style={{ textAlign: 'right' }}>
          <div style={{ fontSize: 11, color: '#444' }}>Valor</div>
          <div style={{ fontWeight: 800, fontSize: 18 }}>{brl(valor)}</div>
        </div>
      </div>

      <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', marginTop: 8 }}>
        <div style={{ flex: '1 1 200px' }}>
          <div style={{ fontSize: 11, color: '#444' }}>Cedente / Beneficiário</div>
          <div style={{ fontWeight: 700 }}>
            {beneficiarioNome}
            {beneficiarioDoc ? ` — ${beneficiarioDoc}` : ''}
          </div>
        </div>
        <div style={{ flex: '1 1 200px' }}>
          <div style={{ fontSize: 11, color: '#444' }}>Sacado</div>
          <div style={{ fontWeight: 700 }}>{sacadoNome}</div>
          <div style={{ fontSize: 12 }}>
            {sacadoId}
            {sacadoCpf ? ` • CPF ${sacadoCpf}` : ''}
          </div>
        </div>
        <div>
          <div style={{ fontSize: 11, color: '#444' }}>Referência / Competência</div>
          <div style={{ fontWeight: 700 }}>{competenciaLabel(competencia)}</div>
        </div>
        <div>
          <div style={{ fontSize: 11, color: '#444' }}>Vencimento</div>
          <div style={{ fontWeight: 700 }}>{formatarData(vencimento)}</div>
        </div>
        <div>
          <div style={{ fontSize: 11, color: '#444' }}>Situação</div>
          <div style={{ fontWeight: 700 }}>{situacao}</div>
        </div>
      </div>

      {chaveConfigurada ? (
        <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start', marginTop: 10, borderTop: '1px dashed #999', paddingTop: 10 }}>
          {qr && <img src={qr} alt="QR Code Pix" style={{ width: 120, height: 120, flexShrink: 0 }} />}
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontWeight: 700, marginBottom: 4 }}>Pague com Pix — escaneie o QR Code</div>
            <div style={{ fontSize: 11, color: '#444', marginBottom: 4 }}>Ou copie o código Pix:</div>
            <code style={{ fontSize: 10, wordBreak: 'break-all', display: 'block' }}>{payload}</code>
          </div>
        </div>
      ) : (
        <p style={{ margin: '10px 0 0', borderTop: '1px dashed #999', paddingTop: 10, fontSize: 12 }}>
          Chave Pix não configurada — pague na sede ou procure a administração.
        </p>
      )}
    </div>
  );
}

/**
 * Prévia do carnê (Alex, 14/12/2026): antes de baixar ou imprimir, a pessoa
 * vê exatamente como sai — capa + fichas das parcelas pendentes — rolando
 * no celular. Dentro da prévia: "Baixar carnê em PDF" (caminho principal,
 * funciona no celular/PWA) e "Imprimir" (imprime só a área `.impressao` da
 * prévia). Fechar volta sem baixar nada. Erros mostram mensagem clara.
 */
export function PreviaCarne({
  titulo,
  capa,
  fichas,
  totalPendente,
  aoBaixarPdf,
  aoFechar,
}: {
  titulo: string;
  capa: ReactNode;
  fichas: FichaCarneProps[];
  totalPendente: number;
  aoBaixarPdf: () => Promise<void>;
  aoFechar: () => void;
}) {
  const [gerando, setGerando] = useState(false);
  const [erro, setErro] = useState('');
  const [ok, setOk] = useState('');

  async function baixarPdf() {
    setGerando(true);
    setErro('');
    setOk('');
    try {
      await aoBaixarPdf();
      setOk('PDF do carnê gerado! Confira nos downloads do seu aparelho.');
    } catch (e) {
      setErro(
        e instanceof Error && e.message
          ? `Não foi possível gerar o PDF: ${e.message}`
          : 'Não foi possível gerar o PDF do carnê. Tente novamente; se continuar, use o botão Imprimir ou procure a administração.',
      );
    } finally {
      setGerando(false);
    }
  }

  function imprimir() {
    setErro('');
    try {
      window.print();
    } catch {
      setErro('A impressão direta não abriu neste aparelho. Use "Baixar carnê em PDF" e imprima o arquivo baixado.');
    }
  }

  const botoes = (
    <div className="acoes previa-carne-acoes nao-imprimir">
      <Botao
        variante="secundario"
        style={{ flex: '1 1 200px', padding: '14px 16px', fontSize: '1.05rem' }}
        disabled={gerando}
        onClick={baixarPdf}
      >
        {gerando ? 'Gerando PDF…' : '⬇️ Baixar carnê em PDF'}
      </Botao>
      <Botao
        style={{ flex: '1 1 140px', padding: '14px 16px', fontSize: '1.05rem' }}
        disabled={gerando}
        onClick={imprimir}
      >
        🖨️ Imprimir
      </Botao>
      <Botao
        variante="fantasma"
        style={{ flex: '1 1 100px', padding: '14px 16px', color: 'var(--azul)', borderColor: 'var(--borda)' }}
        disabled={gerando}
        onClick={aoFechar}
      >
        Fechar
      </Botao>
    </div>
  );

  return (
    <Modal titulo={titulo} aoFechar={aoFechar}>
      <p className="nao-imprimir" style={{ marginTop: 0, color: 'var(--muted)', fontSize: '0.9rem' }}>
        Confira abaixo como o carnê vai sair. Role para ver todas as fichas e,
        quando estiver tudo certo, baixe o PDF ou imprima.
      </p>
      {erro && <div className="nao-imprimir"><Aviso tipo="erro" texto={erro} /></div>}
      {ok && <div className="nao-imprimir"><Aviso tipo="sucesso" texto={ok} /></div>}
      {botoes}
      <div className="impressao" style={{ marginTop: 12 }}>
        {capa}
        <div style={{ marginTop: 16 }}>
          {fichas.map((f) => (
            <FichaCarne key={f.competencia} {...f} />
          ))}
        </div>
        <p style={{ fontSize: '0.85rem' }}>
          Total pendente: {brl(totalPendente)} • Emitido em {formatarData(new Date().toISOString().slice(0, 10))}
        </p>
      </div>
      {botoes}
    </Modal>
  );
}
