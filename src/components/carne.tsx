import { useEffect, useState } from 'react';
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
