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
  situacaoFinanceira: string,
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
  doc.text(`Situação: ${associado.situacao}  •  Financeiro: ${situacaoFinanceira}`, 7, 35);
  doc.text(`Emissão: ${formatarData(new Date().toISOString().slice(0, 10))}`, 7, 39);
  if (qrDataUrl) doc.addImage(qrDataUrl, 'PNG', 66, 20, 14, 14);
  doc.setFillColor(122, 199, 79);
  doc.rect(3, 46, 80, 5, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(6);
  doc.text(`Carteirinha digital — valide em: validar código ${codigo}`, 7, 49.5);
  doc.save(`carteirinha-${associado.matricula}.pdf`);
}
