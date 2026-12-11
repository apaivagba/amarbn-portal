import { jsPDF } from 'jspdf';
import { brl, formatarData, mascararCpf } from './format';
import type { Associado, Recibo } from './db';

const NOME_ASSOC = 'AMARBN — Associação dos Moradores e Agricultores Rurais do Bairro do Nordeste I';
const CNPJ = '08.582.678/0001-31';

function cabecalho(doc: jsPDF, titulo: string) {
  doc.setFillColor(30, 90, 168);
  doc.rect(0, 0, 210, 26, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text('AMARBN', 14, 11);
  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');
  doc.text('Associação dos Moradores e Agricultores Rurais do Bairro do Nordeste I', 14, 18);
  doc.text(`CNPJ: ${CNPJ}`, 14, 23);
  doc.setTextColor(30, 90, 168);
  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.text(titulo, 14, 38);
  doc.setDrawColor(245, 130, 32);
  doc.setLineWidth(1);
  doc.line(14, 41, 196, 41);
  doc.setTextColor(40, 40, 40);
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
}

export function gerarReciboPdf(recibo: Recibo, associado: Associado): void {
  const doc = new jsPDF();
  cabecalho(doc, `RECIBO Nº ${String(recibo.numero).padStart(4, '0')}`);
  let y = 52;
  const linha = (rotulo: string, valor: string) => {
    doc.setFont('helvetica', 'bold');
    doc.text(rotulo, 14, y);
    doc.setFont('helvetica', 'normal');
    doc.text(valor, 62, y);
    y += 8;
  };
  linha('Associado:', associado.nome);
  linha('Matrícula:', associado.matricula);
  linha('CPF:', mascararCpf(associado.cpf));
  linha('Valor recebido:', brl(recibo.valor));
  linha('Valor por extenso:', recibo.valor_extenso);
  linha('Referência:', recibo.referencia);
  linha('Data do pagamento:', formatarData(recibo.data_pagamento));
  linha('Forma de pagamento:', recibo.forma.toUpperCase());
  if (recibo.txid) linha('Identificação Pix:', recibo.txid);
  if (recibo.responsavel) linha('Responsável:', recibo.responsavel);
  y += 6;
  doc.setFontSize(10);
  doc.text(
    `Recebemos de ${associado.nome} a importância de ${brl(recibo.valor)} (${recibo.valor_extenso}),`,
    14,
    y,
  );
  y += 7;
  doc.text(`referente à contribuição mensal ${recibo.referencia}.`, 14, y);
  y += 16;
  doc.text('Guarabira/PB, ' + formatarData(recibo.data_pagamento) + '.', 14, y);
  y += 22;
  doc.line(60, y, 150, y);
  doc.setFontSize(9);
  doc.text(NOME_ASSOC, 105, y + 6, { align: 'center' });
  doc.text(`CNPJ: ${CNPJ}`, 105, y + 11, { align: 'center' });
  doc.save(`recibo-${String(recibo.numero).padStart(4, '0')}.pdf`);
}

export async function gerarCarteirinhaPdf(
  associado: Associado,
  codigo: string,
  qrDataUrl: string,
): Promise<void> {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: [86, 54] });
  doc.setFillColor(30, 90, 168);
  doc.rect(0, 0, 86, 54, 'F');
  doc.setFillColor(255, 255, 255);
  doc.roundedRect(3, 3, 80, 48, 2, 2, 'F');
  doc.setTextColor(30, 90, 168);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('AMARBN', 7, 10);
  doc.setFontSize(5.5);
  doc.setFont('helvetica', 'normal');
  doc.text('Assoc. dos Moradores e Agricultores Rurais do Bairro do Nordeste I', 7, 14);
  doc.text(`CNPJ: ${CNPJ}`, 7, 17);
  doc.setTextColor(20, 20, 20);
  doc.setFontSize(8);
  doc.setFont('helvetica', 'bold');
  doc.text(associado.nome.toUpperCase(), 7, 23);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.text(`Matrícula: ${associado.matricula}`, 7, 27);
  doc.text(`Filiação: ${formatarData(associado.data_filiacao)}`, 7, 31);
  doc.text(`Situação: ${associado.situacao}`, 7, 35);
  doc.text(`Emissão: ${formatarData(new Date().toISOString().slice(0, 10))}`, 7, 39);
  if (qrDataUrl) doc.addImage(qrDataUrl, 'PNG', 66, 20, 14, 14);
  doc.setFillColor(122, 199, 79);
  doc.rect(3, 46, 80, 5, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(6);
  doc.text(`Carteirinha digital — valide em: validar código ${codigo}`, 7, 49.5);
  doc.save(`carteirinha-${associado.matricula}.pdf`);
}

/* ------------------------- Relatórios e declarações ------------------------ */

/** Escreve um parágrafo com quebra de linha (largura útil 182 mm) e devolve
 * a posição vertical livre seguinte. */
function paragrafo(doc: jsPDF, texto: string, y: number, tamanho = 11): number {
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(tamanho);
  doc.setTextColor(40, 40, 40);
  const linhas = doc.splitTextToSize(texto, 182);
  doc.text(linhas, 14, y);
  return y + linhas.length * (tamanho * 0.62) + 5;
}

function cabecalhoRadio(doc: jsPDF, titulo: string) {
  doc.setFillColor(30, 90, 168);
  doc.rect(0, 0, 210, 26, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text('Rádio Nordeste FM 104,9', 14, 11);
  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');
  doc.text('Rádio comunitária — Guarabira/PB', 14, 18);
  doc.text('RADCOM • 104,9 FM', 14, 23);
  doc.setTextColor(30, 90, 168);
  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.text(titulo, 14, 38);
  doc.setDrawColor(245, 130, 32);
  doc.setLineWidth(1);
  doc.line(14, 41, 196, 41);
  doc.setTextColor(40, 40, 40);
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
}

function assinatura(doc: jsPDF, y: number, nome: string, linha2: string): void {
  doc.setDrawColor(40, 40, 40);
  doc.setLineWidth(0.4);
  doc.line(60, y, 150, y);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(40, 40, 40);
  doc.text(nome, 105, y + 6, { align: 'center' });
  doc.text(linha2, 105, y + 11, { align: 'center' });
}

/** Relatório em PDF com tabela (cabeçalho azul, quebra de página, rodapé com
 * data de emissão e número da página). `peso` distribui a largura útil. */
export function gerarRelatorioPdf(
  titulo: string,
  subtitulo: string,
  colunas: { rotulo: string; peso: number }[],
  linhas: string[][],
  rodape: string[],
  arquivo: string,
): void {
  const doc = new jsPDF();
  cabecalho(doc, titulo);
  const larguraTotal = 182;
  const somaPesos = colunas.reduce((s, c) => s + c.peso, 0);
  const larguras = colunas.map((c) => (larguraTotal * c.peso) / somaPesos);
  const xs: number[] = [];
  larguras.reduce((acc, w) => { xs.push(acc); return acc + w; }, 14);

  let y = 48;
  if (subtitulo) {
    doc.setFontSize(9);
    doc.setTextColor(100, 100, 100);
    doc.text(subtitulo, 14, y);
    y += 8;
  }

  function desenharCabecalhoTabela(yy: number): number {
    doc.setFillColor(30, 90, 168);
    doc.rect(14, yy, larguraTotal, 8, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    colunas.forEach((c, i) => doc.text(c.rotulo, xs[i] + 1.5, yy + 5.5));
    return yy + 8;
  }

  y = desenharCabecalhoTabela(y);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  linhas.forEach((linha, idx) => {
    const celulas = linha.map((cel, i) => doc.splitTextToSize(cel, larguras[i] - 3));
    const altura = Math.max(8, Math.max(...celulas.map((c) => c.length)) * 5 + 3);
    if (y + altura > 280) {
      doc.addPage();
      y = desenharCabecalhoTabela(14);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
    }
    if (idx % 2 === 1) {
      doc.setFillColor(247, 247, 247);
      doc.rect(14, y, larguraTotal, altura, 'F');
    }
    doc.setTextColor(40, 40, 40);
    celulas.forEach((ls, i) => doc.text(ls, xs[i] + 1.5, y + 5.5));
    doc.setDrawColor(220, 220, 220);
    doc.setLineWidth(0.2);
    doc.line(14, y + altura, 196, y + altura);
    y += altura;
  });

  y += 6;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(40, 40, 40);
  rodape.forEach((r) => {
    doc.text(r, 14, y);
    y += 7;
  });

  const total = doc.getNumberOfPages();
  for (let p = 1; p <= total; p++) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(120, 120, 120);
    doc.text(`Emitido em ${formatarData(new Date().toISOString().slice(0, 10))}`, 14, 290);
    doc.text(`Página ${p} de ${total}`, 196, 290, { align: 'right' });
  }

  doc.save(arquivo);
}

/** Declaração de que o associado está em dia com a associação. */
export function gerarDeclaracaoAdimplenciaPdf(
  associado: Associado,
  config: { nome: string; cnpj: string; endereco: string },
): void {
  const doc = new jsPDF();
  cabecalho(doc, 'DECLARAÇÃO DE ADIMPLÊNCIA');
  const hoje = formatarData(new Date().toISOString().slice(0, 10));
  const cpf = associado.cpf ? mascararCpf(associado.cpf) : 'não informado no cadastro';
  let y = 54;
  y = paragrafo(
    doc,
    `${config.nome}, inscrita no CNPJ sob o nº ${config.cnpj}, com sede em ${config.endereco}, DECLARA, para os devidos fins, que o(a) associado(a) ${associado.nome}, matrícula nº ${associado.matricula}, CPF ${cpf}, encontra-se ADIMPLENTE com suas obrigações junto a esta associação, estando em dia com o pagamento de suas contribuições mensais até a presente data.`,
    y,
  );
  y = paragrafo(doc, 'Por ser verdade, firmamos a presente declaração.', y);
  y += 4;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11);
  doc.setTextColor(40, 40, 40);
  doc.text(`Guarabira/PB, ${hoje}.`, 14, y);
  y += 26;
  assinatura(doc, y, 'Diretoria da AMARBN', `${config.nome} — CNPJ ${config.cnpj}`);
  doc.save(`declaracao-adimplencia-${associado.matricula}.pdf`);
}

/** Declaração de trabalho voluntário na Rádio Nordeste FM 104,9, nos termos
 * da Lei nº 9.608/1998 (serviço voluntário, sem remuneração e sem vínculo). */
export function gerarDeclaracaoVoluntarioPdf(dados: {
  nome: string;
  cpf?: string | null;
  codigo: string;
  cargo: string;
  programa: string;
  atividades: string;
  dataInicio: string;
  cargaHoraria: string;
  dataEmissao: string;
  radio: { nome: string; cnpj: string; endereco: string };
}): void {
  const doc = new jsPDF();
  cabecalhoRadio(doc, 'DECLARAÇÃO DE TRABALHO VOLUNTÁRIO');
  const cpf = dados.cpf ? mascararCpf(dados.cpf) : 'não informado no cadastro';
  const identificacao = dados.radio.cnpj
    ? `${dados.radio.nome}, inscrita no CNPJ sob o nº ${dados.radio.cnpj}${dados.radio.endereco ? `, com sede em ${dados.radio.endereco}` : ''}`
    : `${dados.radio.nome}, rádio comunitária sediada em Guarabira/PB`;
  let y = 54;
  y = paragrafo(
    doc,
    `${identificacao}, DECLARA, para os devidos fins, que ${dados.nome}, CPF ${cpf}, código de colaborador ${dados.codigo}, presta serviços voluntários nesta emissora, no programa "${dados.programa}", na função de ${dados.cargo}, exercendo as atividades de ${dados.atividades}, desde ${formatarData(dados.dataInicio)}${dados.cargaHoraria ? `, com carga horária de ${dados.cargaHoraria} horas semanais` : ''}.`,
    y,
  );
  y = paragrafo(
    doc,
    'O trabalho voluntário é prestado de forma espontânea e sem remuneração, não gerando vínculo empregatício nem obrigação de natureza trabalhista, previdenciária ou afim, nos termos da Lei nº 9.608, de 18 de fevereiro de 1998.',
    y,
  );
  y = paragrafo(doc, 'Por ser verdade, firmamos a presente declaração.', y);
  y += 4;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11);
  doc.setTextColor(40, 40, 40);
  doc.text(`Guarabira/PB, ${formatarData(dados.dataEmissao)}.`, 14, y);
  y += 26;
  assinatura(doc, y, 'Direção da Rádio Nordeste FM 104,9', dados.radio.nome);
  doc.save(`declaracao-voluntario-${dados.codigo}.pdf`);
}
