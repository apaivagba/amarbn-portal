/**
 * Payload Pix (BR Code / EMV) conforme o padrão do Banco Central.
 * Gera o "copia e cola" a partir da chave Pix configurada pelo administrador.
 * A chave NUNCA é presumida a partir do CNPJ: ela vem das configurações.
 *
 * Correções aplicadas:
 * - A chave é normalizada: CPF/CNPJ/telefone com pontos, barra, traço ou
 *   espaços viram só dígitos (o Pix exige o CNPJ com 14 dígitos, sem
 *   formatação). E-mail e chave aleatória passam intactas.
 * - Os tamanhos dos campos e o CRC16 são calculados em bytes UTF-8 (o padrão
 *   BR Code conta bytes, não caracteres), e o nome do beneficiário e a cidade
 *   perdem os acentos para máxima compatibilidade com os bancos.
 */

const encoder = new TextEncoder();

function tamanhoBytes(valor: string): number {
  return encoder.encode(valor).length;
}

function crc16Ccitt(payload: string): string {
  const bytes = encoder.encode(payload);
  let crc = 0xffff;
  for (let i = 0; i < bytes.length; i++) {
    crc ^= bytes[i] << 8;
    for (let j = 0; j < 8; j++) {
      crc = (crc & 0x8000) !== 0 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

function campo(id: string, valor: string): string {
  return `${id}${String(tamanhoBytes(valor)).padStart(2, '0')}${valor}`;
}

/** Remove acentos e caracteres fora do ASCII (ex.: "—" vira "-"). */
function semAcentos(valor: string): string {
  return valor
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[—–]/g, '-')
    .replace(/[^\x00-\x7F]/g, '');
}

/**
 * Normaliza a chave Pix digitada pelo administrador.
 * CPF (11 dígitos), CNPJ (14 dígitos) e telefone passam a ter só dígitos,
 * mesmo que tenham sido digitados com pontos, barra, traço ou espaços.
 * E-mail e chave aleatória (UUID) não são alterados.
 */
export function normalizarChavePix(chave: string): string {
  const limpa = chave.trim();
  if (/^[+\d\s()./-]+$/.test(limpa)) {
    const digitos = limpa.replace(/\D/g, '');
    if (
      digitos.length === 10 ||
      digitos.length === 11 ||
      digitos.length === 13 ||
      digitos.length === 14
    ) {
      return digitos;
    }
  }
  return limpa;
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
  const chave = normalizarChavePix(dados.chave);
  const beneficiario = semAcentos(dados.beneficiario || 'AMARBN').slice(0, 25);
  const cidade = semAcentos(dados.cidade || 'Guarabira').slice(0, 15);
  const gui = campo('00', 'br.gov.bcb.pix');
  const chaveCampo = campo('01', chave);
  const descricao = dados.txid ? campo('02', dados.txid.slice(0, 25)) : '';
  const merchantAccount = campo('26', gui + chaveCampo + descricao);
  // Valor livre (doação): sem o campo 54, quem paga digita o valor.
  const valor = dados.valor > 0 ? campo('54', dados.valor.toFixed(2)) : '';
  const semCrc =
    campo('00', '01') +
    merchantAccount +
    campo('52', '0000') +
    campo('53', '986') +
    valor +
    campo('58', 'BR') +
    campo('59', beneficiario) +
    campo('60', cidade) +
    campo('62', campo('05', dados.txid.slice(0, 25))) +
    '6304';
  return semCrc + crc16Ccitt(semCrc);
}

/** Identificação da transação: AMARBN + matrícula + competência, sem espaços. */
export function gerarTxid(matricula: string, competencia: string): string {
  const base = `AMARBN${matricula}${competencia.replace('-', '')}`.replace(/[^A-Za-z0-9]/g, '');
  return base.slice(0, 25);
}
