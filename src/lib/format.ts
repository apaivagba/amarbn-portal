/** Formatação PT-BR: moeda, datas, CPF e valor por extenso. */

export function brl(valor: number): string {
  return valor.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

export function formatarData(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso.includes('T') ? iso : `${iso}T12:00:00`);
  return d.toLocaleDateString('pt-BR');
}

export function formatarDataHora(iso: string | null | undefined): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function competenciaLabel(comp: string): string {
  const [ano, mes] = comp.split('-');
  const meses = [
    'janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
    'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro',
  ];
  const mesAno = `${meses[Number(mes) - 1] || ''}/${ano}`;
  // Contribuição avulsa individual (Alex, 17/12/2026): a competência
  // guarda o mês + a descrição ("2026-12-avulsa-cesta-de-natal"), para
  // caber na mesma tabela das mensalidades sem duplicar o mês normal.
  const avulsa = comp.match(/^\d{4}-\d{2}-avulsa-(.+)$/);
  if (avulsa) {
    const descricao = avulsa[1].replace(/-/g, ' ').trim();
    return `Contribuição avulsa${descricao ? ` — ${descricao}` : ''} (${mesAno})`;
  }
  return mesAno;
}

/** A competência é de uma contribuição avulsa individual? */
export function ehCompetenciaAvulsa(comp?: string | null): boolean {
  return /^\d{4}-\d{2}-avulsa-/.test(comp ?? '');
}

export function mascararCpf(cpf: string | null | undefined): string {
  if (!cpf) return '—';
  const digitos = cpf.replace(/\D/g, '');
  if (digitos.length !== 11) return cpf;
  return `${digitos.slice(0, 3)}.***.***-${digitos.slice(9)}`;
}

export function somenteDigitos(valor: string | null | undefined): string {
  if (!valor) return '';
  return valor.replace(/\D/g, '');
}

/** Normaliza um número de telefone para o link wa.me: só dígitos e, quando
 * vier só DDD + número (10 ou 11 dígitos), inclui o DDI 55 do Brasil. */
export function numeroWhatsApp(valor: string | null | undefined): string {
  const digitos = somenteDigitos(valor);
  if (!digitos) return '';
  if (digitos.startsWith('55') && digitos.length >= 12) return digitos;
  if (digitos.length === 10 || digitos.length === 11) return `55${digitos}`;
  return digitos;
}

const UNIDADES = [
  '', 'um', 'dois', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove',
  'dez', 'onze', 'doze', 'treze', 'quatorze', 'quinze', 'dezesseis', 'dezessete', 'dezoito', 'dezenove',
];
const DEZENAS = [
  '', '', 'vinte', 'trinta', 'quarenta', 'cinquenta', 'sessenta', 'setenta', 'oitenta', 'noventa',
];
const CENTENAS = [
  '', 'cento', 'duzentos', 'trezentos', 'quatrocentos', 'quinhentos',
  'seiscentos', 'setecentos', 'oitocentos', 'novecentos',
];

function tresDigitos(n: number): string {
  if (n === 0) return '';
  if (n === 100) return 'cem';
  const c = Math.floor(n / 100);
  const resto = n % 100;
  const partes: string[] = [];
  if (c > 0) partes.push(CENTENAS[c]);
  if (resto > 0) {
    if (resto < 20) partes.push(UNIDADES[resto]);
    else {
      const d = Math.floor(resto / 10);
      const u = resto % 10;
      partes.push(u === 0 ? DEZENAS[d] : `${DEZENAS[d]} e ${UNIDADES[u]}`);
    }
  }
  return partes.join(' e ');
}

/** Converte um valor em reais para texto por extenso, ex.: "cinco reais". */
export function valorPorExtenso(valor: number): string {
  const reais = Math.floor(valor);
  const centavos = Math.round((valor - reais) * 100);
  if (reais === 0 && centavos === 0) return 'zero real';
  const grupos: string[] = [];
  const milhoes = Math.floor(reais / 1_000_000);
  const milhares = Math.floor((reais % 1_000_000) / 1000);
  const unidades = reais % 1000;
  if (milhoes > 0) {
    grupos.push(milhoes === 1 ? 'um milhão' : `${tresDigitos(milhoes)} milhões`);
  }
  if (milhares > 0) {
    grupos.push(milhares === 1 ? 'mil' : `${tresDigitos(milhares)} mil`);
  }
  if (unidades > 0) grupos.push(tresDigitos(unidades));
  let texto = grupos.join(' ');
  if (reais > 0) texto += reais === 1 ? ' real' : ' reais';
  if (centavos > 0) {
    const cent = tresDigitos(centavos);
    texto += reais > 0 ? ` e ${cent}` : cent;
    texto += centavos === 1 ? ' centavo' : ' centavos';
  }
  return texto;
}
