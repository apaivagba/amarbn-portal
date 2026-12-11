/**
 * Payload Pix (BR Code / EMV) conforme o padrão do Banco Central.
 * Gera o "copia e cola" a partir da chave Pix configurada pelo administrador.
 * A chave NUNCA é presumida a partir do CNPJ: ela vem das configurações.
 */

function crc16Ccitt(payload: string): string {
  let crc = 0xffff;
  for (let i = 0; i < payload.length; i++) {
    crc ^= payload.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j++) {
      crc = (crc & 0x8000) !== 0 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

function campo(id: string, valor: string): string {
  return `${id}${String(valor.length).padStart(2, '0')}${valor}`;
}

export interface PixDados {
  chave: string;
  beneficiario: string;
  cidade: string;
  valor: number;
  txid: string;
}

/** Monta o payload BR Code completo (com CRC16) para o QR Code Pix. */
export function gerarPayloadPix(dados: PixDados): string {
  const gui = campo('00', 'br.gov.bcb.pix');
  const chave = campo('01', dados.chave);
  const descricao = dados.txid ? campo('02', dados.txid.slice(0, 25)) : '';
  const merchantAccount = campo('26', gui + chave + descricao);
  const valor = campo('54', dados.valor.toFixed(2));
  const semCrc =
    campo('00', '01') +
    merchantAccount +
    campo('52', '0000') +
    campo('53', '986') +
    valor +
    campo('58', 'BR') +
    campo('59', dados.beneficiario.slice(0, 25)) +
    campo('60', (dados.cidade || 'Guarabira').slice(0, 15)) +
    campo('62', campo('05', dados.txid.slice(0, 25))) +
    '6304';
  return semCrc + crc16Ccitt(semCrc);
}

/** Identificação da transação: AMARBN + matrícula + competência, sem espaços. */
export function gerarTxid(matricula: string, competencia: string): string {
  const base = `AMARBN${matricula}${competencia.replace('-', '')}`.replace(/[^A-Za-z0-9]/g, '');
  return base.slice(0, 25);
}
