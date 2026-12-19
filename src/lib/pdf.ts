import { jsPDF } from 'jspdf';
import QRCode from 'qrcode';
import { ASSINANTE_AMARBN, ASSINANTE_RADIO, registrarAssinaturaDigital, registrarDocumentoArquivado, type OrigemDocumentoArquivo, type TipoDocumentoArquivo } from './db';
import { brl, competenciaLabel, formatarData, mascararCpf, valorPorExtenso } from './format';
import type { Associado, Recibo } from './db';

const NOME_ASSOC = 'AMARBN — Associação dos Moradores e Agricultores Rurais do Bairro do Nordeste I';
const CNPJ = '08.582.678/0001-31';


/** Opções do Arquivo de documentos (Alex, 14/12/2026): todo documento
 * gerado é arquivado (metadados + payload) para a diretoria baixar/
 * imprimir depois. Ao regerar a partir do arquivo, `naoArquivar` evita
 * duplicar e `assinaturaId` reaproveita a assinatura/QR já registrada;
 * `blob` devolve o PDF sem baixar (prévia/impressão/compartilhar). */
export interface OpcoesPdfArquivo {
  blob?: boolean;
  naoArquivar?: boolean;
  assinaturaId?: string;
  chaveArquivo?: string;
  geradoPor?: string;
  aprovadoPor?: string;
  pessoaId?: string;
}

function chavePadraoArquivo(tipo: TipoDocumentoArquivo, payload: unknown): string {
  const texto = JSON.stringify(payload ?? {});
  let h = 0;
  for (let i = 0; i < texto.length; i++) h = (h * 31 + texto.charCodeAt(i)) >>> 0;
  return `${tipo}-${h.toString(36)}-${texto.length}`;
}

async function arquivarDocumento(
  opcoes: OpcoesPdfArquivo | undefined,
  dados: {
    tipo: TipoDocumentoArquivo; origem: OrigemDocumentoArquivo; titulo: string;
    nome: string; identificacao: string; payload: Record<string, unknown>;
    assinaturaId?: string;
  },
): Promise<void> {
  if (opcoes?.naoArquivar) return;
  try {
    await registrarDocumentoArquivado({
      chave_unica: opcoes?.chaveArquivo ?? chavePadraoArquivo(dados.tipo, dados.payload),
      tipo: dados.tipo, origem: dados.origem, titulo: dados.titulo,
      nome: dados.nome, identificacao: dados.identificacao,
      pessoa_id: opcoes?.pessoaId, gerado_por: opcoes?.geradoPor,
      aprovado_por: opcoes?.aprovadoPor, assinatura_id: dados.assinaturaId,
      payload: dados.payload,
    });
  } catch { /* arquivar não pode impedir a entrega do PDF */ }
}

async function finalizarPdf(
  doc: jsPDF, arquivo: string, opcoes?: OpcoesPdfArquivo,
  compartilhar = false, tituloShare = '', textoWhatsApp = '',
): Promise<Blob | void> {
  if (opcoes?.blob) return doc.output('blob');
  if (compartilhar) {
    const file = new File([doc.output('blob')], arquivo, { type: 'application/pdf' });
    const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
    if (nav.canShare?.({ files: [file] })) {
      try { await nav.share({ files: [file], title: tituloShare }); return; }
      catch { /* cai para baixar + WhatsApp */ }
    }
    doc.save(arquivo);
    if (textoWhatsApp) window.open(`https://wa.me/?text=${encodeURIComponent(textoWhatsApp)}`, '_blank');
    return;
  }
  doc.save(arquivo);
}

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

export async function gerarReciboPdf(recibo: Recibo, associado: Associado, opcoes?: OpcoesPdfArquivo): Promise<Blob | void> {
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
  doc.text(`referente à contribuição: ${recibo.referencia}.`, 14, y);
  y += 16;
  doc.text('Guarabira/PB, ' + formatarData(recibo.data_pagamento) + '.', 14, y);
  y += 16;
  const assinaturaId = await assinaturaDigital(doc, y, 'Recibo de contribuição — AMARBN',
    `Recibo nº ${String(recibo.numero).padStart(4, '0')}: ${associado.nome} (matrícula ${associado.matricula}), contribuição de ${brl(recibo.valor)} referente a ${recibo.referencia}, em ${formatarData(recibo.data_pagamento)}`,
    ASSINANTE_AMARBN.nome, ASSINANTE_AMARBN.cargo, opcoes?.assinaturaId);
  await arquivarDocumento(opcoes, {
    tipo: 'recibo_associado', origem: 'amarbn',
    titulo: `Recibo nº ${String(recibo.numero).padStart(4, '0')} — ${associado.nome}`,
    nome: associado.nome, identificacao: associado.matricula, assinaturaId,
    payload: { recibo, associado },
  });
  return finalizarPdf(doc, `recibo-${String(recibo.numero).padStart(4, '0')}.pdf`, opcoes);
}

/** Carteirinha em PDF, vertical no tamanho de um cartão de crédito (54 x 86
 * mm), para imprimir e usar como crachá. Inclui a foto do associado quando
 * há uma cadastrada. */
export async function gerarCarteirinhaPdf(
  associado: Associado,
  codigo: string,
  qrDataUrl: string,
): Promise<void> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: [54, 86] });
  const foto = associado.foto_url ? await carregarLogo(associado.foto_url) : null;
  doc.setFillColor(30, 90, 168);
  doc.rect(0, 0, 54, 12, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('AMARBN', 4, 5.5);
  doc.setFontSize(5.5);
  doc.setFont('helvetica', 'normal');
  doc.text('CNPJ 08.582.678/0001-31', 4, 9.5);
  let y = foto ? 15 : 22;
  if (foto) {
    const formato = foto.dataUrl.startsWith('data:image/png') ? 'PNG' : 'JPEG';
    doc.addImage(foto.dataUrl, formato, 18, 15, 18, 22.5);
    y = 40;
  }
  doc.setTextColor(30, 90, 168);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  const nomeLinhas = doc.splitTextToSize(associado.nome.toUpperCase(), 46);
  doc.text(nomeLinhas, 27, y, { align: 'center' });
  y += nomeLinhas.length * 4.5;
  doc.setTextColor(20, 20, 20);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  const linhas = [
    `Matrícula: ${associado.matricula}`,
    `Filiação: ${formatarData(associado.data_filiacao)}`,
    `Situação: ${associado.situacao}`,
    `Emissão: ${formatarData(new Date().toISOString().slice(0, 10))}`,
  ];
  linhas.forEach((l) => {
    doc.text(l, 27, y, { align: 'center' });
    y += 3.5;
  });
  y += 2;
  if (qrDataUrl) {
    doc.addImage(qrDataUrl, 'PNG', 21, y, 12, 12);
    doc.setFontSize(5.5);
    doc.text('Aponte a câmera para validar', 27, y + 14.5, { align: 'center' });
  }
  doc.setFontSize(4.8);
  doc.setTextColor(80, 80, 80);
  doc.text(`Emitida pela AMARBN — ${ASSINANTE_AMARBN.nome}, presidente`, 27, 79.5, { align: 'center' });
  doc.setFillColor(122, 199, 79);
  doc.rect(0, 81, 54, 5, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(5.5);
  doc.text('Carteirinha digital — AMARBN • Guarabira/PB', 27, 84.3, { align: 'center' });
  doc.save(`carteirinha-${associado.matricula}.pdf`);
}

/** Crachá do colaborador em PDF (54 x 86 mm), para baixar no celular. */
export async function gerarCrachaPdf(dados: {
  nome: string; cargo: string; programa: string; codigo: string;
  situacao: string; desde: string; fotoUrl?: string | null; qrDataUrl: string;
}, compartilhar = false): Promise<void> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: [54, 86] });
  const foto = dados.fotoUrl ? await carregarLogo(dados.fotoUrl) : null;
  const logo = await carregarLogo('/logo-nordeste.png');
  doc.setFillColor(11, 61, 145);
  doc.rect(0, 0, 54, 14, 'F');
  if (logo) doc.addImage(logo.dataUrl, 'PNG', 3, 2, 10, 10);
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.text('Rádio Nordeste FM', 15, 6);
  doc.setFontSize(6);
  doc.setFont('helvetica', 'normal');
  doc.text('104,9 FM • Guarabira/PB', 15, 10);
  let y = 18;
  if (foto) {
    const formato = foto.dataUrl.startsWith('data:image/png') ? 'PNG' : 'JPEG';
    doc.addImage(foto.dataUrl, formato, 18, 16, 18, 22.5);
    y = 42;
  }
  doc.setTextColor(11, 61, 145);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  const nomeLinhas = doc.splitTextToSize(dados.nome.toUpperCase(), 48);
  doc.text(nomeLinhas, 27, y, { align: 'center' });
  y += nomeLinhas.length * 4 + 1;
  doc.setTextColor(20, 20, 20);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  [
    `Cargo: ${dados.cargo}`,
    `Programa: ${dados.programa || '—'}`,
    `Código: ${dados.codigo}`,
    `Situação: ${dados.situacao}`,
    `Desde: ${dados.desde || '—'}`,
  ].forEach((l) => {
    doc.splitTextToSize(l, 48).forEach((parte: string) => {
      doc.text(parte, 27, y, { align: 'center' });
      y += 3.4;
    });
  });
  if (dados.qrDataUrl && y < 66) {
    doc.addImage(dados.qrDataUrl, 'PNG', 22, y + 1, 10, 10);
    doc.setFontSize(5);
    doc.text('Validar', 27, y + 13, { align: 'center' });
  }
  doc.setFontSize(4.8);
  doc.setTextColor(80, 80, 80);
  doc.text(`Emitido pela Rádio — ${ASSINANTE_RADIO.nome}, diretor geral`, 27, 79.5, { align: 'center' });
  doc.setFillColor(11, 61, 145);
  doc.rect(0, 81, 54, 5, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(5);
  doc.text('Crachá digital — Rádio Nordeste FM 104,9', 27, 84.3, { align: 'center' });
  if (compartilhar) {
    const arquivo = new File([doc.output('blob')], `cracha-${dados.codigo}.pdf`, { type: 'application/pdf' });
    const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
    if (nav.canShare?.({ files: [arquivo] })) {
      await navigator.share({ files: [arquivo], title: 'Meu crachá — Rádio Nordeste FM 104,9' });
      return;
    }
    doc.save(`cracha-${dados.codigo}.pdf`);
    window.open(`https://wa.me/?text=${encodeURIComponent(`Meu crachá digital — Rádio Nordeste FM 104,9: ${dados.nome}, ${dados.cargo}, código ${dados.codigo}. O PDF foi baixado neste aparelho.`)}`, '_blank');
    return;
  }
  doc.save(`cracha-${dados.codigo}.pdf`);
}

/* ------------------------------ Carnê em PDF ----------------------------- */

export interface ParcelaCarnePdf {
  competencia: string;
  vencimento: string;
  valor: number;
  situacao: string;
  qr: string;
  payload: string;
}

/**
 * Carnê em PDF numa ÚNICA folha A4 (Alex, 14/12/2026): capa compacta no
 * topo (logo, nome, matrícula/código, ano/período, valor mensal,
 * vencimento) + grade 2 colunas x 6 linhas com todas as parcelas
 * pendentes do ano (até 12), cada ficha com competência, vencimento,
 * valor, QR Pix e código copia e cola, separadas por linhas tracejadas
 * de corte. Mesmo layout da prévia/impressão (src/components/carne.tsx).
 * Com mais de 12 pendentes, entram as 12 mais antigas e a folha avisa —
 * nunca quebra em 2 folhas sem avisar.
 */
export async function gerarCarnePdf(dados: {
  titulo: string;
  logoUrl: string;
  logoFormato: 'JPEG' | 'PNG';
  instituicaoNome: string;
  instituicaoLinhas: string[];
  pessoaTitulo: string;
  pessoaLinhas: { rotulo: string; valor: string }[];
  periodo: string;
  quantidade: number;
  total: number;
  totalPendente: number;
  parcelas: ParcelaCarnePdf[];
  beneficiarioNome: string;
  beneficiarioDoc?: string;
  sacadoNome: string;
  sacadoId: string;
  sacadoCpf?: string | null;
  chaveConfigurada: boolean;
  arquivo: string;
}): Promise<void> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const logo = await carregarLogo(dados.logoUrl);
  const hoje = formatarData(new Date().toISOString().slice(0, 10));

  const ordenadas = [...dados.parcelas].sort((a, b) => a.competencia.localeCompare(b.competencia));
  const naFolha = ordenadas.slice(0, 12);
  const foraDaFolha = ordenadas.length - naFolha.length;
  const totalFolha = naFolha.reduce((s, p) => s + p.valor, 0);
  const periodoFolha = naFolha.length
    ? `${competenciaLabel(naFolha[0].competencia)} a ${competenciaLabel(naFolha[naFolha.length - 1].competencia)}`
    : dados.periodo;

  const M = 8; // margem (mm)
  const LARG = 210 - M * 2; // 194

  // ---------- Capa compacta ----------
  let xTexto = M;
  if (logo) {
    const alturaLogo = 20;
    const larguraLogo = Math.min(48, (alturaLogo * logo.largura) / logo.altura);
    doc.addImage(logo.dataUrl, dados.logoFormato, M, M, larguraLogo, alturaLogo);
    xTexto = M + larguraLogo + 5;
  }
  doc.setTextColor(30, 90, 168);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text(dados.titulo, xTexto, M + 6, { maxWidth: 210 - M - xTexto - 38 });
  doc.setTextColor(40, 40, 40);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  const linhaCapa = (texto: string, yy: number) => {
    doc.text(doc.splitTextToSize(texto, 210 - M - xTexto - 38)[0] ?? texto, xTexto, yy);
  };
  linhaCapa(`${dados.sacadoNome} — ${dados.sacadoId}`, M + 12);
  const valorMensal = dados.pessoaLinhas.find((l) => /mensal/i.test(l.rotulo))?.valor;
  const vencimento = dados.pessoaLinhas.find((l) => /vencimento/i.test(l.rotulo))?.valor;
  linhaCapa(
    [
      `Período: ${periodoFolha}`,
      valorMensal ? `Valor mensal: ${valorMensal}` : '',
      vencimento ? `Vencimento: ${vencimento}` : '',
    ].filter(Boolean).join(' • '),
    M + 17.5,
  );
  // Total pendente à direita da capa
  doc.setFontSize(8);
  doc.setTextColor(90, 90, 90);
  doc.text(foraDaFolha > 0 ? 'Total pendente nesta folha' : 'Total pendente', 210 - M, M + 6, { align: 'right' });
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(30, 90, 168);
  doc.text(brl(foraDaFolha > 0 ? totalFolha : dados.totalPendente), 210 - M, M + 13, { align: 'right' });
  doc.setDrawColor(245, 130, 32);
  doc.setLineWidth(0.8);
  doc.line(M, M + 23, 210 - M, M + 23);

  // ---------- Grade 2 x 6 ----------
  const gradeY = M + 26;
  const rodapeY = 297 - M;
  const gradeAltura = rodapeY - 6 - gradeY;
  const colLarg = LARG / 2;
  const linhaAltura = gradeAltura / 6;

  const desenharFicha = (p: ParcelaCarnePdf, x: number, y: number) => {
    const pad = 2.5;
    const ix = x + pad;
    const iLarg = colLarg - pad * 2;
    // Linha de corte tracejada
    doc.setDrawColor(140, 140, 140);
    doc.setLineWidth(0.25);
    doc.setLineDashPattern([1.6, 1.6], 0);
    doc.rect(x, y, colLarg, linhaAltura);
    doc.setLineDashPattern([], 0);

    let yy = y + 5.2;
    doc.setTextColor(30, 90, 168);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    const comp = competenciaLabel(p.competencia);
    const compTitulo = comp.charAt(0).toUpperCase() + comp.slice(1);
    doc.text(compTitulo, ix, yy);
    const compLarg = doc.getTextWidth(compTitulo);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(60, 60, 60);
    doc.text(
      `Venc. ${formatarData(p.vencimento)}${p.situacao === 'atrasado' ? ' • atrasado' : ''}`,
      ix + compLarg + 4,
      yy,
    );
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(20, 20, 20);
    doc.text(brl(p.valor), x + colLarg - pad, yy, { align: 'right' });
    yy += 4.2;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(80, 80, 80);
    const quem = `${dados.sacadoNome} — ${dados.sacadoId} • ${dados.beneficiarioNome}${dados.beneficiarioDoc ? ` — ${dados.beneficiarioDoc}` : ''}`;
    doc.text(doc.splitTextToSize(quem, iLarg)[0] ?? quem, ix, yy);
    yy += 2.2;

    if (dados.chaveConfigurada && p.qr) {
      const qrTam = Math.min(24, y + linhaAltura - pad - yy);
      doc.addImage(p.qr, 'PNG', ix, yy, qrTam, qrTam);
      const tx = ix + qrTam + 3;
      const tLarg = x + colLarg - pad - tx;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(40, 40, 40);
      doc.text(doc.splitTextToSize('Pague com Pix — escaneie o QR Code ou copie o código:', tLarg), tx, yy + 3);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6);
      doc.text(doc.splitTextToSize(p.payload, tLarg), tx, yy + 9.5);
    } else {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(40, 40, 40);
      doc.text(
        doc.splitTextToSize('Chave Pix não configurada — pague na sede ou procure a administração.', iLarg),
        ix,
        yy + 4,
      );
    }
  };

  naFolha.forEach((p, i) => {
    const col = i % 2;
    const lin = Math.floor(i / 2);
    desenharFicha(p, M + col * colLarg, gradeY + lin * linhaAltura);
  });

  // ---------- Rodapé da folha ----------
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(110, 110, 110);
  doc.text(
    `Emitido em ${hoje}` +
      (foraDaFolha > 0
        ? ` • Mostrando ${naFolha.length} de ${ordenadas.length} parcelas pendentes (as mais antigas); as outras ${foraDaFolha} ficam para a próxima folha`
        : ` • ${naFolha.length} parcela(s) pendente(s)`) +
      ' • Pague com Pix pelo QR Code de cada ficha e confirme o pagamento no aplicativo.',
    M,
    rodapeY,
    { maxWidth: LARG },
  );

  doc.save(dados.arquivo);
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

/** Regra de assinaturas (Alex, 19/12/2026): declaração e contrato do
 * Diretor Geral Alex Paiva são assinados pela diretoria da AMARBN —
 * assinatura digital de José Maurício Evaristo da Silva, presidente.
 * Documentos dos demais colaboradores, subordinados ao Diretor Geral,
 * mantêm a assinatura digital de Alex Paiva. */
function ehDiretorGeral(nome: string, cargo: string): boolean {
  const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const n = norm(nome);
  return /diretor(a)?\s+geral/.test(norm(cargo)) || (n.includes('alex') && n.includes('paiva'));
}

function assinanteDeclaracaoContrato(nome: string, cargo: string) {
  return ehDiretorGeral(nome, cargo) ? ASSINANTE_AMARBN : ASSINANTE_RADIO;
}

/** Assinatura digital verificável: registra o documento e desenha o
 * QR Code que leva à página de validação do portal. */
async function assinaturaDigital(
  doc: jsPDF,
  y: number,
  documento: string,
  resumo: string,
  assinante: string = ASSINANTE_RADIO.nome,
  cargo: string = ASSINANTE_RADIO.cargo,
  assinaturaIdExistente?: string,
): Promise<string> {
  const a = assinaturaIdExistente
    ? { id: assinaturaIdExistente }
    : await registrarAssinaturaDigital(documento, resumo, assinante, cargo);
  const url = `https://amarbn.radionordestefm.com.br/?validar-assinatura=${a.id}`;
  try {
    const qr = await QRCode.toDataURL(url, { width: 300, margin: 1 });
    doc.addImage(qr, 'PNG', 160, y - 6, 34, 34);
  } catch { /* sem QR, mantém código e link */ }
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(30, 90, 168);
  doc.text(`Assinado digitalmente por ${assinante}`, 14, y);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(40, 40, 40);
  doc.text(cargo, 14, y + 5);
  doc.text(`Código de verificação: ${a.id}`, 14, y + 10);
  doc.text('Escaneie o QR Code para verificar a autenticidade:', 14, y + 15);
  doc.setTextColor(30, 90, 168);
  doc.text(url, 14, y + 20);
  return a.id;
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

/** Carrega a logomarca da pasta pública e devolve o conteúdo em base64 com
 * as dimensões, para embutir no PDF. Devolve null se não conseguir carregar
 * (neste caso o timbre sai só com o texto, sem quebrar a geração). */
async function carregarLogo(
  url: string,
): Promise<{ dataUrl: string; largura: number; altura: number } | null> {
  try {
    const resp = await fetch(url);
    if (!resp.ok) return null;
    const blob = await resp.blob();
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const leitor = new FileReader();
      leitor.onload = () => resolve(String(leitor.result));
      leitor.onerror = () => reject(new Error('Falha ao ler a logomarca.'));
      leitor.readAsDataURL(blob);
    });
    const dimensoes = await new Promise<{ largura: number; altura: number }>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve({ largura: img.naturalWidth, altura: img.naturalHeight });
      img.onerror = () => reject(new Error('Falha ao carregar a logomarca.'));
      img.src = dataUrl;
    });
    return { dataUrl, ...dimensoes };
  } catch {
    return null;
  }
}

/** Timbre do documento: logomarca à esquerda, nome e dados da instituição à
 * direita, régua laranja e o título. Devolve a posição vertical livre. */
function cabecalhoTimbrado(
  doc: jsPDF,
  titulo: string,
  logo: { dataUrl: string; largura: number; altura: number; formato: 'JPEG' | 'PNG' } | null,
  nome: string,
  linhas: string[],
): number {
  const alturaLogo = 18;
  let xTexto = 14;
  if (logo) {
    const larguraLogo = Math.min(42, (alturaLogo * logo.largura) / logo.altura);
    doc.addImage(logo.dataUrl, logo.formato, 14, 6, larguraLogo, alturaLogo);
    xTexto = 14 + larguraLogo + 5;
  }
  const larguraTexto = 196 - xTexto;
  doc.setTextColor(30, 90, 168);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  const nomeLinhas = doc.splitTextToSize(nome, larguraTexto);
  doc.text(nomeLinhas, xTexto, 12);
  let y = 12 + nomeLinhas.length * 5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(60, 60, 60);
  for (const linha of linhas) {
    const partes = doc.splitTextToSize(linha, larguraTexto);
    doc.text(partes, xTexto, y);
    y += partes.length * 4;
  }
  const yRegua = Math.max(y + 2, 30);
  doc.setDrawColor(245, 130, 32);
  doc.setLineWidth(1);
  doc.line(14, yRegua, 196, yRegua);
  doc.setTextColor(30, 90, 168);
  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.text(titulo, 14, yRegua + 8);
  doc.setTextColor(40, 40, 40);
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  return yRegua + 16;
}

/** Relatório em PDF com tabela (cabeçalho azul, quebra de página, rodapé com
 * data de emissão e número da página). `peso` distribui a largura útil. */
export async function gerarRelatorioPdf(
  titulo: string,
  subtitulo: string,
  colunas: { rotulo: string; peso: number }[],
  linhas: string[][],
  rodape: string[],
  arquivo: string,
): Promise<void> {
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

  y += 8;
  if (y > 245) { doc.addPage(); y = 24; }
  await assinaturaDigital(doc, y, `${titulo} — AMARBN`,
    `${subtitulo}; ${rodape.join('; ')}`,
    ASSINANTE_AMARBN.nome, ASSINANTE_AMARBN.cargo);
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


/** Relatório financeiro filtrado (Alex, 16/12/2026): pessoa/destinatário,
 * categoria, tipo e período, com totais. Vale para AMARBN e Rádio; a
 * assinatura digital é sempre de José Maurício Evaristo da Silva,
 * presidente da AMARBN, com QR Code de autenticação/veracidade. */
export async function gerarRelatorioFinanceiroFiltradoPdf(dados: {
  origem: 'amarbn' | 'radio';
  filtros: string;
  itens: { data: string; pessoa: string; descricao: string; categoria: string; tipo: 'entrada' | 'saida'; valor: number; referencia?: string | null }[];
  entradas: number;
  saidas: number;
  saldo: number;
}): Promise<Blob> {
  const doc = new jsPDF();
  const radio = dados.origem === 'radio';
  const logo = await carregarLogo(radio ? '/logo-nordeste.png' : '/logo-amarbn.jpg');
  let y = cabecalhoTimbrado(
    doc,
    'RELATÓRIO FINANCEIRO FILTRADO',
    logo ? { ...logo, formato: radio ? 'PNG' : 'JPEG' } : null,
    radio ? 'Rádio Nordeste FM 104,9' : 'AMARBN',
    radio
      ? ['Rua Severino de Paiva Resende, 234, 1º andar, Bairro Nordeste I, Guarabira/PB', 'Telefone: (83) 93300-5455 • E-mail: nordestefmgba1@gmail.com']
      : ['Associação dos Moradores e Agricultores Rurais do Bairro do Nordeste I', `CNPJ: ${CNPJ}`, 'Rua Celina Pinto, 637, Bairro Nordeste I, Guarabira/PB'],
  );
  y = paragrafo(doc, `Filtros aplicados: ${dados.filtros}.`, y, 9.5);
  const cabecalhoTabela = (yy: number) => {
    doc.setFillColor(30, 90, 168);
    doc.rect(14, yy, 182, 8, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.text('Data', 15.5, yy + 5.5);
    doc.text('Pessoa/destinatário', 36, yy + 5.5);
    doc.text('Descrição/categoria', 82, yy + 5.5);
    doc.text('Tipo', 146, yy + 5.5);
    doc.text('Valor', 194.5, yy + 5.5, { align: 'right' });
    return yy + 8;
  };
  y = cabecalhoTabela(y);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  if (dados.itens.length === 0) {
    doc.setTextColor(40, 40, 40);
    doc.text('Nenhum lançamento encontrado com esses filtros.', 14, y + 6);
    y += 12;
  }
  dados.itens.forEach((item, idx) => {
    const pessoa = doc.splitTextToSize(item.pessoa, 42);
    const descricao = doc.splitTextToSize(`${item.descricao} (${item.categoria})${item.referencia ? ` — ${item.referencia}` : ''}`, 58);
    const altura = Math.max(8, Math.max(pessoa.length, descricao.length) * 4.5 + 3);
    if (y + altura > 272) {
      doc.addPage();
      y = cabecalhoTabela(14);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
    }
    if (idx % 2 === 1) { doc.setFillColor(247, 247, 247); doc.rect(14, y, 182, altura, 'F'); }
    doc.setTextColor(40, 40, 40);
    doc.text(formatarData(item.data), 15.5, y + 5.5);
    doc.text(pessoa, 36, y + 5.5);
    doc.text(descricao, 82, y + 5.5);
    doc.text(item.tipo === 'entrada' ? 'Receita' : 'Despesa', 146, y + 5.5);
    doc.text(brl(item.valor), 194.5, y + 5.5, { align: 'right' });
    doc.setDrawColor(220, 220, 220);
    doc.line(14, y + altura, 196, y + altura);
    y += altura;
  });
  y += 7;
  if (y > 232) { doc.addPage(); y = 20; }
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(40, 40, 40);
  doc.text(`Total de receitas/entradas: ${brl(dados.entradas)}`, 14, y); y += 7;
  doc.text(`Total de despesas/saídas: ${brl(dados.saidas)}`, 14, y); y += 7;
  doc.text(`Saldo do filtro: ${brl(dados.saldo)}`, 14, y); y += 7;
  doc.setFont('helvetica', 'normal');
  doc.text(`Quantidade de lançamentos: ${dados.itens.length}`, 14, y); y += 10;
  doc.text(`Guarabira/PB, ${formatarData(new Date().toISOString().slice(0, 10))}.`, 14, y);
  y += 14;
  if (y > 245) { doc.addPage(); y = 24; }
  await assinaturaDigital(doc, y,
    `Relatório financeiro filtrado — ${radio ? 'Rádio Nordeste FM 104,9' : 'AMARBN'}`,
    `Filtros: ${dados.filtros}; ${dados.itens.length} lançamento(s); receitas ${brl(dados.entradas)}; despesas ${brl(dados.saidas)}; saldo ${brl(dados.saldo)}`,
    ASSINANTE_AMARBN.nome, ASSINANTE_AMARBN.cargo);
  const total = doc.getNumberOfPages();
  for (let pagina = 1; pagina <= total; pagina++) {
    doc.setPage(pagina);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(120, 120, 120);
    doc.text(`Emitido em ${formatarData(new Date().toISOString().slice(0, 10))}`, 14, 290);
    doc.text(`Página ${pagina} de ${total}`, 196, 290, { align: 'right' });
  }
  return doc.output('blob');
}

/** Declaração de adimplência da AMARBN (Alex, 17/12/2026): basta não
 * haver parcela mensal anterior pendente; declara-se adimplente até o
 * mês da última contribuição paga registrada no sistema
 * (`ateCompetencia`, "AAAA-MM"). Parcelas de meses posteriores (a vencer
 * ou ainda não pagas) não impedem a declaração, pois ela vale até esse
 * mês. Sem `ateCompetencia` (documentos arquivados antigos), mantém o
 * texto anterior, até a data de emissão. */
export async function gerarDeclaracaoAdimplenciaPdf(
  associado: Associado,
  config: { nome: string; cnpj: string; endereco: string; telefone?: string; email?: string; dataEmissao?: string; ateCompetencia?: string },
  opcoes?: OpcoesPdfArquivo,
): Promise<Blob | void> {
  const doc = new jsPDF();
  const logo = await carregarLogo('/logo-amarbn.jpg');
  const nomeCompleto = config.nome.replace(/^AMARBN\s*[—-]\s*/, '');
  const contato = [config.telefone ? `Telefone: ${config.telefone}` : '', config.email ? `E-mail: ${config.email}` : '']
    .filter(Boolean)
    .join(' • ');
  const dataEmissao = config.dataEmissao ?? new Date().toISOString().slice(0, 10);
  const hoje = formatarData(dataEmissao);
  const cpf = associado.cpf ? mascararCpf(associado.cpf) : 'não informado no cadastro';
  let y = cabecalhoTimbrado(
    doc,
    'DECLARAÇÃO DE ADIMPLÊNCIA',
    logo ? { ...logo, formato: 'JPEG' } : null,
    'AMARBN',
    [
      nomeCompleto,
      `CNPJ: ${config.cnpj}`,
      config.endereco + (contato ? ` • ${contato}` : ''),
    ],
  );
  const ateMes = config.ateCompetencia ? competenciaLabel(config.ateCompetencia) : '';
  y = paragrafo(
    doc,
    ateMes
      ? `${config.nome}, inscrita no CNPJ sob o nº ${config.cnpj}, com sede em ${config.endereco}, DECLARA, para os devidos fins, que o(a) associado(a) ${associado.nome}, matrícula nº ${associado.matricula}, CPF ${cpf}, encontra-se ADIMPLENTE com suas obrigações junto a esta associação até ${ateMes}, mês da última contribuição paga registrada em nosso sistema, não constando parcela mensal anterior pendente até esse mês.`
      : `${config.nome}, inscrita no CNPJ sob o nº ${config.cnpj}, com sede em ${config.endereco}, DECLARA, para os devidos fins, que o(a) associado(a) ${associado.nome}, matrícula nº ${associado.matricula}, CPF ${cpf}, encontra-se ADIMPLENTE com suas obrigações junto a esta associação, estando em dia com o pagamento de suas contribuições mensais até a presente data.`,
    y,
  );
  y = paragrafo(doc, 'Por ser verdade, firmamos a presente declaração.', y);
  y += 4;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11);
  doc.setTextColor(40, 40, 40);
  doc.text(`Guarabira/PB, ${hoje}.`, 14, y);
  y += 18;
  const assinaturaId = await assinaturaDigital(doc, y, 'Declaração de adimplência — AMARBN',
    ateMes
      ? `${associado.nome} (matrícula ${associado.matricula}), adimplente até ${ateMes}, última contribuição paga registrada, sem parcela mensal anterior pendente`
      : `${associado.nome} (matrícula ${associado.matricula}), adimplente com as contribuições até ${hoje}`,
    ASSINANTE_AMARBN.nome, ASSINANTE_AMARBN.cargo, opcoes?.assinaturaId);
  await arquivarDocumento(opcoes, {
    tipo: 'declaracao_adimplencia', origem: 'amarbn',
    titulo: `Declaração de adimplência — ${associado.nome}`,
    nome: associado.nome, identificacao: associado.matricula, assinaturaId,
    payload: { associado, config: { ...config, dataEmissao } },
  });
  return finalizarPdf(doc, `declaracao-adimplencia-${associado.matricula}.pdf`, opcoes);
}

/** Declaração de trabalho voluntário na Rádio Nordeste FM 104,9, nos termos
 * da Lei nº 9.608/1998 (serviço voluntário, sem remuneração e sem vínculo),
 * em papel timbrado com os dados da rádio e da AMARBN, detentora da concessão
 * da emissora conforme o estatuto da associação. */
export async function gerarDeclaracaoVoluntarioPdf(dados: {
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
  amarbn: { nome: string; cnpj: string; endereco: string };
}, opcoes?: OpcoesPdfArquivo): Promise<Blob | void> {
  const doc = new jsPDF();
  const logo = await carregarLogo('/logo-nordeste.png');
  const cpf = dados.cpf ? mascararCpf(dados.cpf) : 'não informado no cadastro';
  const nomeAmarbn = dados.amarbn.nome.replace(/^AMARBN\s*[—-]\s*/, '');
  const linhaRadio = `Rádio comunitária — Guarabira/PB • RADCOM • 104,9 FM${dados.radio.cnpj ? ` • CNPJ: ${dados.radio.cnpj}` : ''}${dados.radio.endereco ? ` • ${dados.radio.endereco}` : ''}`;
  let y = cabecalhoTimbrado(
    doc,
    'DECLARAÇÃO DE TRABALHO VOLUNTÁRIO',
    logo ? { ...logo, formato: 'PNG' } : null,
    dados.radio.nome,
    [
      linhaRadio,
      `Mantenedora e detentora da concessão: AMARBN — ${nomeAmarbn}`,
      `CNPJ: ${dados.amarbn.cnpj} • ${dados.amarbn.endereco}`,
    ],
  );
  y = paragrafo(
    doc,
    `A ${dados.radio.nome}, rádio comunitária mantida pela ${dados.amarbn.nome} (CNPJ ${dados.amarbn.cnpj}), detentora da concessão da emissora conforme o estatuto da associação, DECLARA, para os devidos fins, que ${dados.nome}, CPF ${cpf}, código de colaborador ${dados.codigo}, presta serviços voluntários nesta emissora, no programa "${dados.programa}", na função de ${dados.cargo}, exercendo as atividades de ${dados.atividades}, desde ${formatarData(dados.dataInicio)}${dados.cargaHoraria ? `, com carga horária de ${dados.cargaHoraria} horas semanais` : ''}.`,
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
  const assinaturaId = await assinaturaDigital(doc, y, 'Declaração de trabalho voluntário — Rádio Nordeste FM 104,9',
    `${dados.nome} (${dados.codigo}), ${dados.cargo}, programa ${dados.programa}, desde ${formatarData(dados.dataInicio)}${dados.cargaHoraria ? `, ${dados.cargaHoraria}h semanais` : ''}`,
    assinanteDeclaracaoContrato(dados.nome, dados.cargo).nome,
    assinanteDeclaracaoContrato(dados.nome, dados.cargo).cargo,
    ehDiretorGeral(dados.nome, dados.cargo) ? undefined : opcoes?.assinaturaId);
  await arquivarDocumento(opcoes, {
    tipo: 'declaracao_voluntario', origem: 'radio',
    titulo: `Declaração de trabalho voluntário — ${dados.nome}`,
    nome: dados.nome, identificacao: dados.codigo, assinaturaId,
    payload: { ...dados },
  });
  return finalizarPdf(doc, `declaracao-voluntario-${dados.codigo}.pdf`, opcoes);
}


/** Declaração solicitada pelo colaborador, em papel timbrado da Rádio
 * Nordeste FM, assinada pelo Diretor Geral; se o documento for do próprio
 * Diretor Geral Alex Paiva, quem assina é José Maurício, presidente
 * da AMARBN (regra de Alex, 19/12/2026). */
export async function gerarDeclaracaoColaboradorPdf(dados: {
  nome: string;
  cpf?: string | null;
  codigo: string;
  cargo: string;
  programa: string;
  descricao: string;
  rg?: string;
  endereco?: string;
  telefone?: string;
  dataInicio?: string | null;
  cargaHoraria?: string;
  dataEmissao: string;
}, opcoes?: OpcoesPdfArquivo): Promise<Blob | void> {
  const doc = new jsPDF();
  const logo = await carregarLogo('/logo-nordeste.png');
  const cpf = dados.cpf ? mascararCpf(dados.cpf) : 'não informado no cadastro';
  let y = cabecalhoTimbrado(
    doc,
    'DECLARAÇÃO',
    logo ? { ...logo, formato: 'PNG' } : null,
    'Rádio Nordeste FM 104,9',
    [
      'Rua Severino de Paiva Resende, 234, 1º andar, Bairro Nordeste I, Guarabira/PB',
      'Telefone: (83) 93300-5455 • E-mail: nordestefmgba1@gmail.com',
    ],
  );
  y = paragrafo(
    doc,
    `A Rádio Nordeste FM 104,9, com endereço na Rua Severino de Paiva Resende, 234, 1º andar, Bairro Nordeste I, Guarabira/PB, telefone (83) 93300-5455, e-mail nordestefmgba1@gmail.com, DECLARA, para os devidos fins, que ${dados.nome}, CPF ${cpf}${dados.rg ? `, RG ${dados.rg}` : ''}${dados.endereco ? `, residente e domiciliado(a) em ${dados.endereco}` : ''}${dados.telefone ? `, telefone ${dados.telefone}` : ''}, código de colaborador ${dados.codigo}, atua nesta emissora${dados.programa ? ` no programa "${dados.programa}"` : ''}, na função de ${dados.cargo}${dados.dataInicio ? `, desde ${formatarData(dados.dataInicio)} (data de início)` : ''}${dados.cargaHoraria ? `, com carga horária de ${dados.cargaHoraria} horas semanais` : ''}, exercendo a seguinte atividade: ${dados.descricao}.`,
    y,
  );
  y = paragrafo(doc, 'Por ser verdade, firmamos a presente declaração.', y);
  y += 4;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11);
  doc.setTextColor(40, 40, 40);
  doc.text(`Guarabira/PB, ${formatarData(dados.dataEmissao)}.`, 14, y);
  y += 26;
  const assinaturaId = await assinaturaDigital(doc, y, 'Declaração do colaborador da Rádio Nordeste FM 104,9',
    `${dados.nome} (${dados.codigo}), ${dados.cargo}${dados.programa ? `, programa ${dados.programa}` : ''}${dados.dataInicio ? `, desde ${formatarData(dados.dataInicio)}` : ''}${dados.cargaHoraria ? `, ${dados.cargaHoraria}h semanais` : ''}`,
    assinanteDeclaracaoContrato(dados.nome, dados.cargo).nome,
    assinanteDeclaracaoContrato(dados.nome, dados.cargo).cargo,
    ehDiretorGeral(dados.nome, dados.cargo) ? undefined : opcoes?.assinaturaId);
  await arquivarDocumento(opcoes, {
    tipo: 'declaracao_colaborador', origem: 'radio',
    titulo: `Declaração — ${dados.nome}`,
    nome: dados.nome, identificacao: dados.codigo, assinaturaId,
    payload: { ...dados },
  });
  return finalizarPdf(doc, `declaracao-${dados.codigo}.pdf`, opcoes);
}


/** Lista de adimplentes x inadimplentes para anexar em folha A4 própria
 * (prestações de contas) ou gerar sozinha. `identificacao` é a matrícula
 * do associado ou o código do apresentador. */
export interface ListaAdimplenciaPdf {
  emitidoEm: string;
  adimplentes: { nome: string; identificacao: string; abertas?: number }[];
  inadimplentes: { nome: string; identificacao: string; vencidas: number; desdeCompetencia: string; abertas?: number }[];
  foraDaLista: number;
}

interface ConfigPaginaListaAdimplencia {
  logo: { dataUrl: string; largura: number; altura: number; formato: 'JPEG' | 'PNG' } | null;
  nomeOrganizacao: string;
  linhasOrganizacao: string[];
  titulo: string;
  criterio: string;
  textoVazio: string;
  notaForaDaLista: string; // já com a quantidade, ou '' se ninguém fora
  rodape: string;
  dados: ListaAdimplenciaPdf;
}

/** Desenha a lista adimplentes x inadimplentes na página atual, sempre em
 * UMA folha A4: duas colunas; com muitos nomes a fonte diminui e cada
 * seção vira duas subcolunas. */
function desenharPaginaListaAdimplencia(doc: jsPDF, cfg: ConfigPaginaListaAdimplencia): void {
  const { dados } = cfg;
  const margem = 10;
  const larguraUtil = 210 - margem * 2;
  // Timbre compacto
  let xTexto = margem;
  if (cfg.logo) {
    const alturaLogo = 15;
    const larguraLogo = Math.min(36, (alturaLogo * cfg.logo.largura) / cfg.logo.altura);
    doc.addImage(cfg.logo.dataUrl, cfg.logo.formato, margem, 6, larguraLogo, alturaLogo);
    xTexto = margem + larguraLogo + 4;
  }
  doc.setTextColor(30, 90, 168);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text(cfg.nomeOrganizacao, xTexto, 11);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(60, 60, 60);
  cfg.linhasOrganizacao.forEach((linha, i) => doc.text(linha, xTexto, 15.5 + i * 4));
  doc.setDrawColor(245, 130, 32);
  doc.setLineWidth(1);
  doc.line(margem, 23, 210 - margem, 23);
  doc.setTextColor(30, 90, 168);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text(cfg.titulo, margem, 30);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(60, 60, 60);
  const total = dados.adimplentes.length + dados.inadimplentes.length;
  doc.text(
    `Emitida em ${dados.emitidoEm} • Adimplentes: ${dados.adimplentes.length} • Inadimplentes: ${dados.inadimplentes.length} • Total na lista: ${total}`,
    margem, 35.5,
  );
  doc.setFontSize(7.5);
  doc.text(cfg.criterio, margem, 39.5);

  const topoSecoes = 43;
  const rodapeY = 290;
  const alturaCabecalhoSecao = 8;
  const alturaLinhas = rodapeY - topoSecoes - alturaCabecalhoSecao - 4;
  const maiorSecao = Math.max(dados.adimplentes.length, dados.inadimplentes.length, 1);
  // Muitos nomes: cada seção ganha 2 subcolunas (4 colunas na folha).
  const subcolunas = maiorSecao > 72 ? 2 : 1;
  const linhasPorColuna = Math.ceil(maiorSecao / subcolunas);
  // Fonte ajustada para caber na folha (mínimo 4,5pt em listas enormes).
  const fonte = Math.max(4.5, Math.min(9.5, alturaLinhas / (linhasPorColuna * 0.46)));
  const alturaLinha = Math.min(alturaLinhas / linhasPorColuna, fonte * 0.52);

  const mesesCurtos = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  const desdeCurto = (comp: string) => {
    const [ano, mes] = comp.split('-');
    return `${mesesCurtos[Number(mes) - 1] || mes}/${String(ano).slice(2)}`;
  };
  const truncar = (texto: string, larguraMm: number) => {
    if (doc.getTextWidth(texto) <= larguraMm) return texto;
    let t = texto;
    while (t.length > 3 && doc.getTextWidth(`${t}…`) > larguraMm) t = t.slice(0, -1);
    return `${t}…`;
  };

  const secoes = [
    {
      titulo: `ADIMPLENTES (${dados.adimplentes.length})`,
      cor: [46, 125, 50] as const,
      fundo: [230, 244, 215] as const,
      itens: dados.adimplentes.map((a, i) => ({
        principal: `${i + 1}. ${a.nome}`,
        sufixo: ` (${a.identificacao})${a.abertas ? ` ${a.abertas} aberta${a.abertas > 1 ? 's' : ''}` : ''}`,
      })),
    },
    {
      titulo: `INADIMPLENTES (${dados.inadimplentes.length})`,
      cor: [192, 57, 43] as const,
      fundo: [253, 236, 234] as const,
      itens: dados.inadimplentes.map((a, i) => ({
        principal: `${i + 1}. ${a.nome}`,
        sufixo: subcolunas > 1
          ? ` (${a.identificacao}) ${a.abertas ?? a.vencidas}ab/${a.vencidas}v ${desdeCurto(a.desdeCompetencia)}`
          : ` (${a.identificacao}) — ${a.abertas ?? a.vencidas} parcela${(a.abertas ?? a.vencidas) > 1 ? 's' : ''} aberta${(a.abertas ?? a.vencidas) > 1 ? 's' : ''}, ${a.vencidas} vencida${a.vencidas > 1 ? 's' : ''} desde ${desdeCurto(a.desdeCompetencia)}`,
      })),
    },
  ];

  const larguraSecao = (larguraUtil - 4) / 2;
  secoes.forEach((secao, idx) => {
    const xSecao = margem + idx * (larguraSecao + 4);
    doc.setFillColor(secao.fundo[0], secao.fundo[1], secao.fundo[2]);
    doc.rect(xSecao, topoSecoes, larguraSecao, alturaCabecalhoSecao, 'F');
    doc.setTextColor(secao.cor[0], secao.cor[1], secao.cor[2]);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.text(secao.titulo, xSecao + 2, topoSecoes + 5.6);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(fonte);
    doc.setTextColor(40, 40, 40);
    const larguraSub = larguraSecao / subcolunas;
    secao.itens.forEach((item, i) => {
      const sub = Math.floor(i / linhasPorColuna);
      const linha = i % linhasPorColuna;
      const x = xSecao + sub * larguraSub + 1;
      const y = topoSecoes + alturaCabecalhoSecao + (linha + 1) * alturaLinha - alturaLinha * 0.25;
      const nome = truncar(item.principal, larguraSub - 2 - doc.getTextWidth(item.sufixo));
      doc.text(`${nome}${item.sufixo}`, x, y);
    });
    if (secao.itens.length === 0) {
      doc.setFontSize(8.5);
      doc.setTextColor(100, 100, 100);
      doc.text(cfg.textoVazio, xSecao + 2, topoSecoes + alturaCabecalhoSecao + 6);
    }
  });
  // Divisória entre as seções
  doc.setDrawColor(220, 228, 240);
  doc.setLineWidth(0.3);
  doc.line(margem + larguraSecao + 2, topoSecoes, margem + larguraSecao + 2, rodapeY - 4);

  doc.setFontSize(7.5);
  doc.setTextColor(100, 100, 100);
  const notaFonte = total > 120 ? 'Lista grande: fonte reduzida para caber em uma folha A4. ' : '';
  doc.text(`${cfg.notaForaDaLista}${notaFonte}${cfg.rodape}`, margem, rodapeY);
}

/** Tabela Mês | Entradas | Saídas | Saldo + total, usada nas prestações
 * globais por período (semestral/anual). Devolve o y livre. */
function tabelaMesesPrestacao(
  doc: jsPDF,
  y: number,
  meses: { rotulo: string; entradas: number; saidas: number; saldo: number }[],
  rotuloTotal: string,
  totalEntradas: number,
  totalSaidas: number,
  saldo: number,
): number {
  const colunas = [
    { rotulo: 'Mês', x: 14, align: 'left' as const },
    { rotulo: 'Entradas', x: 104, align: 'right' as const },
    { rotulo: 'Saídas', x: 146, align: 'right' as const },
    { rotulo: 'Saldo', x: 196, align: 'right' as const },
  ];
  doc.setFillColor(30, 90, 168);
  doc.rect(14, y, 182, 9, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  colunas.forEach((c) => doc.text(c.rotulo, c.align === 'left' ? c.x + 2 : c.x - 2, y + 6.2, { align: c.align }));
  y += 9;
  // Ano todo (12 meses): linhas mais baixas para caber com a assinatura.
  const alturaLinha = meses.length > 6 ? 8.2 : 10;
  const linhaTabela = (rotulo: string, entradas: number, saidas: number, saldoLinha: number, destaque = false) => {
    if (destaque) { doc.setFillColor(230, 244, 215); doc.rect(14, y, 182, alturaLinha, 'F'); }
    doc.setFont('helvetica', destaque ? 'bold' : 'normal');
    doc.setFontSize(meses.length > 6 ? 10 : 11);
    doc.setTextColor(40, 40, 40);
    const yTexto = y + alturaLinha * 0.7;
    doc.text(rotulo, 16, yTexto);
    doc.text(brl(entradas), 102, yTexto, { align: 'right' });
    doc.text(brl(saidas), 144, yTexto, { align: 'right' });
    doc.text(brl(saldoLinha), 194, yTexto, { align: 'right' });
    doc.setDrawColor(220, 220, 220);
    doc.setLineWidth(0.2);
    doc.line(14, y + alturaLinha, 196, y + alturaLinha);
    y += alturaLinha;
  };
  meses.forEach((m, i) => {
    if (i % 2 === 1) { doc.setFillColor(247, 247, 247); doc.rect(14, y, 182, alturaLinha, 'F'); }
    linhaTabela(m.rotulo, m.entradas, m.saidas, m.saldo);
  });
  linhaTabela(rotuloTotal, totalEntradas, totalSaidas, saldo, true);
  return y;
}

/** Prestação de contas da Rádio Nordeste FM, igual à da AMARBN (correção
 * de Alex, 14/12/2026): GLOBAL para levar à associação (só valores
 * cheios, mês a mês, 1º/2º semestre ou ano todo) ou DETALHADA só para
 * acompanhamento interno (lançamentos, mensal ou anual). Na
 * DETALHADA vai anexa, em folha A4 própria, a lista de apresentadores
 * adimplentes x inadimplentes da doação voluntária; na GLOBAL, só os
 * valores, sem lista. Assinada digitalmente com QR. Devolve Blob. */
export async function gerarPrestacaoContasPdf(dados: {
  mesRotulo: string;
  periodoRotulo?: string; // ex.: "1º semestre de 2026 (janeiro a junho)"
  tipoPeriodo?: 'mensal' | 'semestral' | 'anual';
  rotuloTotal?: string; // "TOTAL DO SEMESTRE" | "TOTAL DO ANO"
  detalhado: boolean;
  saldoInicial: number;
  entradas: number;
  saidas: number;
  saldoFinal: number;
  lancamentos: { data: string; descricao: string; categoria?: string | null; tipo: string; valor: number }[];
  /** Só na global (semestral/anual): valores cheios mês a mês. */
  meses?: { rotulo: string; entradas: number; saidas: number; saldo: number }[];
  /** Só na detalhada: lista de apresentadores (anexo A4). Ignorada na global. */
  listaApresentadores?: ListaAdimplenciaPdf;
}): Promise<Blob> {
  const anual = dados.tipoPeriodo === 'anual';
  const semestral = dados.tipoPeriodo === 'semestral';
  const periodoRotulo = dados.periodoRotulo ?? dados.mesRotulo;
  const doc = new jsPDF();
  const logo = await carregarLogo('/logo-nordeste.png');
  let y = cabecalhoTimbrado(
    doc,
    dados.detalhado
      ? (anual ? 'PRESTAÇÃO DE CONTAS ANUAL DETALHADA' : 'PRESTAÇÃO DE CONTAS DETALHADA')
      : (anual ? 'PRESTAÇÃO DE CONTAS ANUAL — VALORES GLOBAIS' : 'PRESTAÇÃO DE CONTAS SEMESTRAL — VALORES GLOBAIS'),
    logo ? { ...logo, formato: 'PNG' } : null,
    'Rádio Nordeste FM 104,9',
    [
      'Rua Severino de Paiva Resende, 234, 1º andar, Bairro Nordeste I, Guarabira/PB',
      'Telefone: (83) 93300-5455 • E-mail: nordestefmgba1@gmail.com',
      dados.detalhado && !anual ? `Mês de referência: ${dados.mesRotulo}` : `Período: ${periodoRotulo}`,
    ],
  );
  const linha = (rotulo: string, valor: number, negrito = false) => {
    doc.setFont('helvetica', negrito ? 'bold' : 'normal');
    doc.setFontSize(11);
    doc.setTextColor(40, 40, 40);
    doc.text(rotulo, 14, y);
    doc.text(brl(valor), 196, y, { align: 'right' });
    y += 7;
  };
  if (dados.detalhado) {
    if (dados.lancamentos.length === 0) {
      y = paragrafo(doc, anual ? 'Sem lançamentos neste ano.' : 'Sem lançamentos neste mês.', y);
    } else {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.setTextColor(30, 90, 168);
      doc.text('Data', 14, y); doc.text('Descrição', 36, y); doc.text('Tipo', 140, y);
      doc.text('Valor', 196, y, { align: 'right' });
      y += 3;
      doc.setDrawColor(30, 90, 168); doc.line(14, y, 196, y); y += 6;
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(40, 40, 40);
      for (const l of dados.lancamentos) {
        if (y > 255) { doc.addPage(); y = 20; }
        const desc = doc.splitTextToSize(`${l.descricao}${l.categoria ? ` (${l.categoria})` : ''}`, 100);
        doc.text(formatarData(l.data), 14, y);
        doc.text(desc, 36, y);
        doc.text(l.tipo === 'entrada' ? 'Entrada' : 'Saída', 140, y);
        doc.text(brl(l.valor), 196, y, { align: 'right' });
        y += Math.max(6, desc.length * 5);
      }
      y += 4;
    }
    if (y > 238) { doc.addPage(); y = 20; }
    linha(anual ? 'Saldo inicial do ano' : 'Saldo inicial do mês', dados.saldoInicial);
    linha('Total de entradas', dados.entradas);
    linha('Total de saídas', dados.saidas);
    linha(anual ? 'Saldo final do ano' : 'Saldo final do mês', dados.saldoFinal, true);
  } else {
    // Global (igual à AMARBN): só valores cheios, mês a mês + total do
    // semestre/ano. Sem lista — é a prestação que vai para a associação.
    y = paragrafo(doc,
      semestral
        ? 'Prestação de contas semestral em valores globais: entradas, saídas e saldo de cada mês do semestre e o total do período.'
        : 'Prestação de contas anual em valores globais: entradas, saídas e saldo de cada mês do ano e o total do período.',
      y);
    y += 2;
    y = tabelaMesesPrestacao(doc, y, dados.meses ?? [],
      dados.rotuloTotal ?? (anual ? 'TOTAL DO ANO' : 'TOTAL DO SEMESTRE'),
      dados.entradas, dados.saidas, dados.entradas - dados.saidas);
  }
  y += 8;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11);
  doc.setTextColor(40, 40, 40);
  doc.text(`Guarabira/PB, ${formatarData(new Date().toISOString().slice(0, 10))}.`, 14, y);
  y += 16;
  if (y > 245) { doc.addPage(); y = 24; }
  const lista = dados.detalhado ? dados.listaApresentadores : undefined;
  await assinaturaDigital(doc, y,
    dados.detalhado
      ? (anual ? 'Prestação de contas anual detalhada — Rádio Nordeste FM 104,9' : 'Prestação de contas detalhada — Rádio Nordeste FM 104,9')
      : (anual ? 'Prestação de contas anual (valores globais) — Rádio Nordeste FM 104,9' : 'Prestação de contas semestral (valores globais) — Rádio Nordeste FM 104,9'),
    `${periodoRotulo}: entradas ${brl(dados.entradas)}, saídas ${brl(dados.saidas)}, saldo ${brl(dados.detalhado ? dados.saldoFinal : dados.entradas - dados.saidas)}${lista ? `; anexo com apresentadores: ${lista.adimplentes.length} adimplentes e ${lista.inadimplentes.length} inadimplentes` : ''}`,
    ASSINANTE_AMARBN.nome, ASSINANTE_AMARBN.cargo);
  if (lista) {
    doc.addPage();
    desenharPaginaListaAdimplencia(doc, {
      logo: logo ? { ...logo, formato: 'PNG' } : null,
      nomeOrganizacao: 'Rádio Nordeste FM 104,9',
      linhasOrganizacao: [
        'Rua Severino de Paiva Resende, 234, 1º andar, Bairro Nordeste I, Guarabira/PB',
        'Telefone: (83) 93300-5455 • E-mail: nordestefmgba1@gmail.com',
      ],
      titulo: 'APRESENTADORES — ADIMPLENTES E INADIMPLENTES',
      criterio: 'Critério: adimplente = sem doação voluntária vencida em aberto; inadimplente = com 1 ou mais vencidas (parcelas abertas, vencidas e mês mais antigo ao lado do nome).',
      textoVazio: 'Nenhum apresentador nesta situação.',
      notaForaDaLista: lista.foraDaLista > 0
        ? `Operadores de áudio e cadastros inativos/suspensos fora desta lista: ${lista.foraDaLista}. `
        : '',
      rodape: 'Guarabira/PB • Rádio Nordeste FM 104,9 — anexo da prestação de contas detalhada.',
      dados: lista,
    });
  }
  return doc.output('blob');
}

/** Prestação de contas da AMARBN (Alex, 14 e 17/12/2026), em dois tipos,
 * igual à da rádio:
 * - SIMPLES (valores globais): mês a mês com entradas, saídas e saldo, e
 *   o total do período (mês, semestre ou ano);
 * - ANALÍTICA: lançamento por lançamento do período (contribuições
 *   baixadas + caixa), com saldo inicial e saldo final.
 * Junto vai, em folha A4 anexa, a lista de associados adimplentes x
 * inadimplentes (com a quantidade de parcelas abertas). Timbre da
 * AMARBN, assinatura digital com QR do presidente José Maurício
 * Evaristo da Silva. Devolve Blob para baixar ou compartilhar. */
export async function gerarPrestacaoSemestralAmarbnPdf(dados: {
  periodoRotulo: string; // ex.: "1º semestre de 2026 (janeiro a junho)"
  tipoPeriodo?: 'mensal' | 'semestral' | 'anual';
  /** true = analítica (item a item); false/ausente = simples (global). */
  analitica?: boolean;
  meses: { rotulo: string; entradas: number; saidas: number; saldo: number }[];
  totalEntradas: number;
  totalSaidas: number;
  saldo: number;
  /** Só na analítica: itens do período e saldos inicial/final. */
  itens?: { data: string; descricao: string; categoria?: string | null; tipo: 'entrada' | 'saida'; valor: number }[];
  saldoInicial?: number;
  saldoFinal?: number;
  listaAssociados?: ListaAdimplenciaPdf;
}): Promise<Blob> {
  const anual = dados.tipoPeriodo === 'anual';
  const mensal = dados.tipoPeriodo === 'mensal';
  const analitica = Boolean(dados.analitica);
  const doc = new jsPDF();
  const logo = await carregarLogo('/logo-amarbn.jpg');
  const titulo = analitica
    ? (anual ? 'PRESTAÇÃO DE CONTAS ANUAL ANALÍTICA' : mensal ? 'PRESTAÇÃO DE CONTAS MENSAL ANALÍTICA' : 'PRESTAÇÃO DE CONTAS SEMESTRAL ANALÍTICA')
    : (anual ? 'PRESTAÇÃO DE CONTAS ANUAL — VALORES GLOBAIS' : mensal ? 'PRESTAÇÃO DE CONTAS MENSAL — VALORES GLOBAIS' : 'PRESTAÇÃO DE CONTAS SEMESTRAL — VALORES GLOBAIS');
  let y = cabecalhoTimbrado(
    doc,
    titulo,
    logo ? { ...logo, formato: 'JPEG' } : null,
    'AMARBN',
    [
      'Associação dos Moradores e Agricultores Rurais do Bairro do Nordeste I',
      `CNPJ: ${CNPJ}`,
      'Rua Celina Pinto, 637, Bairro Nordeste I, Guarabira/PB — CEP 58203-490',
      `Período: ${dados.periodoRotulo}`,
    ],
  );
  y = paragrafo(doc,
    analitica
      ? 'Prestação de contas analítica da AMARBN: cada entrada (contribuições baixadas e outras receitas) e cada saída do período, lançamento por lançamento, com saldo inicial e saldo final. Em anexo, a lista de associados adimplentes e inadimplentes.'
      : 'Prestação de contas simples da AMARBN em valores globais: entradas, saídas e saldo de cada mês do período e o total. Em anexo, a lista de associados adimplentes e inadimplentes.',
    y);
  y += 2;
  if (analitica) {
    const itens = dados.itens ?? [];
    if (itens.length === 0) {
      y = paragrafo(doc, 'Sem lançamentos neste período.', y);
    } else {
      const cabecalhoItens = (yy: number) => {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9);
        doc.setTextColor(30, 90, 168);
        doc.text('Data', 14, yy); doc.text('Descrição', 36, yy); doc.text('Tipo', 152, yy);
        doc.text('Valor', 196, yy, { align: 'right' });
        doc.setDrawColor(30, 90, 168); doc.line(14, yy + 2, 196, yy + 2);
        return yy + 7;
      };
      y = cabecalhoItens(y);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(40, 40, 40);
      for (const item of itens) {
        const desc = doc.splitTextToSize(`${item.descricao}${item.categoria ? ` (${item.categoria})` : ''}`, 112);
        const altura = Math.max(6, desc.length * 4.6);
        if (y + altura > 262) { doc.addPage(); y = cabecalhoItens(18); doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(40, 40, 40); }
        doc.text(formatarData(item.data), 14, y);
        doc.text(desc, 36, y);
        doc.text(item.tipo === 'entrada' ? 'Entrada' : 'Saída', 152, y);
        doc.text(brl(item.valor), 196, y, { align: 'right' });
        y += altura;
      }
      y += 4;
    }
    if (y > 228) { doc.addPage(); y = 20; }
    const linhaTotal = (rotulo: string, valor: number, negrito = false) => {
      doc.setFont('helvetica', negrito ? 'bold' : 'normal');
      doc.setFontSize(11);
      doc.setTextColor(40, 40, 40);
      doc.text(rotulo, 14, y);
      doc.text(brl(valor), 196, y, { align: 'right' });
      y += 7;
    };
    linhaTotal('Saldo inicial do período', dados.saldoInicial ?? 0);
    linhaTotal('Total de entradas', dados.totalEntradas);
    linhaTotal('Total de saídas', dados.totalSaidas);
    linhaTotal('Saldo final do período', dados.saldoFinal ?? dados.saldo, true);
    y += 2;
  } else {
    y = tabelaMesesPrestacao(doc, y, dados.meses,
      anual ? 'TOTAL DO ANO' : mensal ? 'TOTAL DO MÊS' : 'TOTAL DO SEMESTRE',
      dados.totalEntradas, dados.totalSaidas, dados.saldo);
    y += anual ? 6 : 8;
  }
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11);
  doc.setTextColor(40, 40, 40);
  doc.text(`Guarabira/PB, ${formatarData(new Date().toISOString().slice(0, 10))}.`, 14, y);
  y += anual && !analitica ? 16 : 20;
  if (y > 252) { doc.addPage(); y = 24; }
  const lista = dados.listaAssociados;
  await assinaturaDigital(doc, y,
    `Prestação de contas ${analitica ? 'analítica' : 'simples (valores globais)'} — AMARBN`,
    `${dados.periodoRotulo}: total de entradas ${brl(dados.totalEntradas)}, total de saídas ${brl(dados.totalSaidas)}, saldo ${brl(analitica ? (dados.saldoFinal ?? dados.saldo) : dados.saldo)}${lista ? `; anexo com associados: ${lista.adimplentes.length} adimplentes e ${lista.inadimplentes.length} inadimplentes` : ''}`,
    ASSINANTE_AMARBN.nome, ASSINANTE_AMARBN.cargo);
  if (lista) {
    doc.addPage();
    desenharPaginaListaAdimplencia(doc, {
      logo: logo ? { ...logo, formato: 'JPEG' } : null,
      nomeOrganizacao: 'AMARBN',
      linhasOrganizacao: [
        'Associação dos Moradores e Agricultores Rurais do Bairro do Nordeste I',
        `CNPJ: ${CNPJ} • Rua Celina Pinto, 637, Bairro Nordeste I, Guarabira/PB`,
      ],
      titulo: 'LISTA DE ASSOCIADOS — ADIMPLENTES E INADIMPLENTES',
      criterio: 'Critério: adimplente = sem contribuição vencida em aberto; inadimplente = com 1 ou mais vencidas (parcelas abertas, vencidas e mês mais antigo ao lado do nome).',
      textoVazio: 'Nenhum associado nesta situação.',
      notaForaDaLista: lista.foraDaLista > 0
        ? `Associados com cadastro inativo/suspenso fora desta lista: ${lista.foraDaLista}. `
        : '',
      rodape: 'Guarabira/PB • AMARBN — anexo da prestação de contas.',
      dados: lista,
    });
  }
  return doc.output('blob');
}

/** Contrato de trabalho voluntário do colaborador da Rádio Nordeste FM,
 * em papel timbrado, nos termos da Lei nº 9.608/1998 (serviço voluntário)
 * e da Lei nº 9.612/1998 (radiodifusão comunitária): sem remuneração e sem
 * vínculo empregatício. Só é gerado após a validação da diretoria.
 * Assinado digitalmente pelo Diretor Geral (QR de verificação) e com linha
 * de assinatura do colaborador. */
export async function gerarContratoVoluntarioPdf(dados: {
  nome: string;
  cpf?: string | null;
  codigo: string;
  cargo: string;
  programa: string;
  descricao: string;
  rg?: string;
  endereco?: string;
  telefone?: string;
  dataInicio?: string | null;
  cargaHoraria?: string;
  dataEmissao: string;
  assinaturaDataUrl?: string;
  selfieDataUrl?: string;
}, compartilhar = false, opcoes?: OpcoesPdfArquivo): Promise<Blob | void> {
  const doc = new jsPDF();
  const logo = await carregarLogo('/logo-nordeste.png');
  const digitos = (dados.cpf ?? '').replace(/\D/g, '');
  const cpf = digitos.length === 11
    ? `${digitos.slice(0, 3)}.${digitos.slice(3, 6)}.${digitos.slice(6, 9)}-${digitos.slice(9)}`
    : (dados.cpf || 'não informado no cadastro');
  let y = cabecalhoTimbrado(
    doc,
    'CONTRATO DE TRABALHO VOLUNTÁRIO',
    logo ? { ...logo, formato: 'PNG' } : null,
    'Rádio Nordeste FM 104,9',
    [
      'Rua Severino de Paiva Resende, 234, 1º andar, Bairro Nordeste I, Guarabira/PB',
      'Telefone: (83) 93300-5455 • E-mail: nordestefmgba1@gmail.com',
      'Mantenedora e detentora da concessão: AMARBN — Associação dos Moradores e Agricultores Rurais do Bairro do Nordeste I',
      'CNPJ: 08.582.678/0001-31',
    ],
  );
  const clausula = (titulo: string, texto: string) => {
    if (y > 250) { doc.addPage(); y = 20; }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(30, 90, 168);
    doc.text(titulo, 14, y);
    y += 6;
    y = paragrafo(doc, texto, y);
  };
  y = paragrafo(doc,
    `Pelo presente instrumento, a RÁDIO NORDESTE FM 104,9, emissora comunitária mantida pela AMARBN — Associação dos Moradores e Agricultores Rurais do Bairro do Nordeste I, CNPJ 08.582.678/0001-31, detentora da concessão do serviço de radiodifusão comunitária em Guarabira/PB, com sede na Rua Severino de Paiva Resende, 234, 1º andar, Bairro Nordeste I, Guarabira/PB, telefone (83) 93300-5455, e-mail nordestefmgba1@gmail.com, doravante denominada RÁDIO, e ${dados.nome}, CPF ${cpf}${dados.rg ? `, RG ${dados.rg}` : ''}${dados.endereco ? `, residente e domiciliado(a) em ${dados.endereco}` : ''}${dados.telefone ? `, telefone ${dados.telefone}` : ''}, código de colaborador ${dados.codigo}, doravante denominado(a) VOLUNTÁRIO(A), celebram o presente Contrato de Trabalho Voluntário, mediante as cláusulas seguintes:`,
    y);
  clausula('CLÁUSULA PRIMEIRA — DO OBJETO E DA FUNÇÃO',
    `O(A) VOLUNTÁRIO(A) prestará serviços voluntários à RÁDIO na função de ${dados.cargo}, conforme sua categoria cadastrada na emissora${dados.programa ? `, vinculado(a) ao programa "${dados.programa}"` : ''}, exercendo as seguintes atividades: ${dados.descricao}.`);
  clausula('CLÁUSULA SEGUNDA — DA CARGA HORÁRIA E DA VIGÊNCIA',
    `As atividades serão exercidas${dados.cargaHoraria ? ` com carga horária de ${dados.cargaHoraria} horas semanais` : ''}${dados.dataInicio ? `, a partir de ${formatarData(dados.dataInicio)} (data de início)` : ''}, por prazo indeterminado, enquanto houver interesse de ambas as partes na continuidade da colaboração.`);
  clausula('CLÁUSULA TERCEIRA — DA GRATUIDADE E DA AUSÊNCIA DE VÍNCULO',
    'O serviço é prestado de forma espontânea e gratuita, sem qualquer remuneração, não gerando vínculo empregatício nem obrigação de natureza trabalhista, previdenciária ou afim, nos termos da Lei nº 9.608, de 18 de fevereiro de 1998, que dispõe sobre o serviço voluntário. A colaboração observa ainda a Lei nº 9.612, de 19 de fevereiro de 1998, que institui o serviço de radiodifusão comunitária, de caráter associativo e sem fins lucrativos, voltado à comunidade atendida pela emissora.');
  const ehOperador = /operador/i.test(dados.cargo);
  if (!ehOperador) {
    clausula('CLÁUSULA QUARTA — DA CONTRIBUIÇÃO VOLUNTÁRIA DE APOIO',
      'O(A) VOLUNTÁRIO(A), na condição de apresentador(a) e membro da comunidade atendida, poderá fazer doação voluntária à AMARBN — Associação dos Moradores e Agricultores Rurais do Bairro do Nordeste I, entidade mantenedora e detentora da concessão da emissora —, destinada às finalidades associativas da AMARBN, incluindo a manutenção da infraestrutura, dos equipamentos e do espaço físico da RÁDIO e a continuidade do serviço de radiodifusão comunitária, sem fins lucrativos. A contribuição é ato de liberalidade e de apoio cultural à emissora comunitária, nos termos do art. 18 da Lei nº 9.612/1998: não constitui aluguel, locação, cessão ou compra de horário ou de espaço na grade de programação, não é contraprestação por serviço, não confere direito a horário, programa ou permanência na grade — cuja definição é prerrogativa exclusiva da direção da emissora, segundo o interesse da comunidade —, não gera vínculo de qualquer natureza entre as partes e os valores doados pertencem à associação e serão integralmente aplicados em suas finalidades estatutárias, com registro contábil e prestação de contas pela AMARBN.');
  }
  clausula(ehOperador ? 'CLÁUSULA QUARTA — DAS OBRIGAÇÕES DO(A) VOLUNTÁRIO(A)' : 'CLÁUSULA QUINTA — DAS OBRIGAÇÕES DO(A) VOLUNTÁRIO(A)',
    'O(A) VOLUNTÁRIO(A) obriga-se a: cumprir os horários e a grade de programação combinados com a direção da emissora; zelar pelo bom nome da RÁDIO e da AMARBN; respeitar a legislação de radiodifusão comunitária, não veiculando conteúdo partidário, comercial irregular ou contrário aos fins da emissora; cuidar dos equipamentos e das instalações utilizados; e comunicar previamente à direção qualquer impossibilidade de comparecimento.');
  clausula(ehOperador ? 'CLÁUSULA QUINTA — DAS OBRIGAÇÕES DA RÁDIO' : 'CLÁUSULA SEXTA — DAS OBRIGAÇÕES DA RÁDIO',
    'A RÁDIO obriga-se a: oferecer as condições necessárias ao exercício das atividades voluntárias; orientar o(a) VOLUNTÁRIO(A) quanto à programação e às normas internas da emissora; e reconhecer publicamente a colaboração prestada, inclusive por meio de crachá digital de colaborador.');
  clausula(ehOperador ? 'CLÁUSULA SEXTA — DA RESCISÃO' : 'CLÁUSULA SÉTIMA — DA RESCISÃO',
    'O presente contrato poderá ser rescindido a qualquer tempo, por qualquer das partes, mediante comunicação prévia, sem ônus ou indenização, por se tratar de serviço voluntário e gratuito.');
  clausula(ehOperador ? 'CLÁUSULA SÉTIMA — DO FORO' : 'CLÁUSULA OITAVA — DO FORO',
    'Fica eleito o foro da Comarca de Guarabira/PB para dirimir quaisquer questões oriundas deste contrato.');
  y = paragrafo(doc, 'E, por estarem de acordo, as partes firmam o presente contrato.', y);
  y += 4;
  if (y > 215) { doc.addPage(); y = 20; }
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11);
  doc.setTextColor(40, 40, 40);
  doc.text(`Guarabira/PB, ${formatarData(dados.dataEmissao)}.`, 14, y);
  y += 22;
  if (dados.assinaturaDataUrl) {
    try { doc.addImage(dados.assinaturaDataUrl, 'PNG', 70, y - 18, 70, 17); } catch { /* mantém só a linha */ }
  }
  if (dados.selfieDataUrl) {
    try {
      doc.addImage(dados.selfieDataUrl, 'JPEG', 160, y - 24, 24, 30);
      doc.setFont('helvetica', 'normal'); doc.setFontSize(6); doc.setTextColor(100, 100, 100);
      doc.text('Foto de identificação', 172, y + 9, { align: 'center' });
    } catch { /* sem selfie no PDF */ }
  }
  assinatura(doc, y, dados.nome, `${dados.cargo} — Voluntário(a) • Código ${dados.codigo}`);
  y += 26;
  if (y > 245) { doc.addPage(); y = 24; }
  const assinaturaId = await assinaturaDigital(doc, y, 'Contrato de trabalho voluntário — Rádio Nordeste FM 104,9',
    `${dados.nome} (${dados.codigo}), ${dados.cargo}${dados.programa ? `, programa ${dados.programa}` : ''}${dados.dataInicio ? `, desde ${formatarData(dados.dataInicio)}${dados.cargaHoraria ? `, ${dados.cargaHoraria}h semanais` : ''}` : ''}`,
    assinanteDeclaracaoContrato(dados.nome, dados.cargo).nome,
    assinanteDeclaracaoContrato(dados.nome, dados.cargo).cargo,
    ehDiretorGeral(dados.nome, dados.cargo) ? undefined : opcoes?.assinaturaId);
  await arquivarDocumento(opcoes, {
    tipo: 'contrato_voluntario', origem: 'radio',
    titulo: `Contrato de trabalho voluntário — ${dados.nome}`,
    nome: dados.nome, identificacao: dados.codigo, assinaturaId,
    payload: { ...dados },
  });
  const arquivo = `contrato-voluntario-${dados.codigo}.pdf`;
  return finalizarPdf(doc, arquivo, opcoes, compartilhar,
    'Meu contrato de trabalho voluntário — Rádio Nordeste FM 104,9',
    `Meu contrato de trabalho voluntário — Rádio Nordeste FM 104,9: ${dados.nome}, ${dados.cargo}, código ${dados.codigo}. O PDF foi baixado neste aparelho.`);
}

/** Recibo da doação voluntária do apresentador à AMARBN: os valores que o
 * apresentador entrega são doação voluntária à associação mantenedora, em
 * forma de apoio cultural (art. 18 da Lei nº 9.612/1998), destinados às
 * finalidades associativas e à manutenção da infraestrutura, dos
 * equipamentos e do espaço físico da Rádio Nordeste FM 104,9 — não são
 * aluguel, locação, cessão ou compra de horário. Papel timbrado da
 * AMARBN (associação) e assinatura digital autenticada com QR Code do
 * presidente da associação, José Maurício Evaristo da Silva. */
export async function gerarReciboDoacaoVoluntariaPdf(dados: {
  nome: string;
  cpf?: string | null;
  codigo: string;
  cargo?: string | null;
  programa?: string | null;
  valor: number;
  competencia: string;
  dataPagamento: string;
  forma?: string | null;
}, compartilhar = false, opcoes?: OpcoesPdfArquivo): Promise<Blob | void> {
  const doc = new jsPDF();
  const logo = await carregarLogo('/logo-amarbn.jpg');
  const digitos = (dados.cpf ?? '').replace(/\D/g, '');
  const cpf = digitos.length === 11
    ? `${digitos.slice(0, 3)}.${digitos.slice(3, 6)}.${digitos.slice(6, 9)}-${digitos.slice(9)}`
    : (dados.cpf || 'não informado no cadastro');
  const referencia = /^\d{4}-\d{2}$/.test(dados.competencia)
    ? competenciaLabel(dados.competencia)
    : dados.competencia;
  const formaRotulo = dados.forma
    ? ({ pix: 'Pix', dinheiro: 'Dinheiro', transferencia: 'Transferência' } as Record<string, string>)[dados.forma.toLowerCase()]
      ?? dados.forma.toUpperCase()
    : null;
  let y = cabecalhoTimbrado(
    doc,
    'RECIBO DE DOAÇÃO VOLUNTÁRIA',
    logo ? { ...logo, formato: 'JPEG' } : null,
    'AMARBN',
    [
      'Associação dos Moradores e Agricultores Rurais do Bairro do Nordeste I',
      `CNPJ: ${CNPJ}`,
      'Rua Celina Pinto, 637, Bairro Nordeste I, Guarabira/PB, CEP 58203-490',
    ],
  );
  const linha = (rotulo: string, valor: string) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(40, 40, 40);
    doc.text(rotulo, 14, y);
    doc.setFont('helvetica', 'normal');
    const partes = doc.splitTextToSize(valor, 128);
    doc.text(partes, 68, y);
    y += Math.max(7, partes.length * 5 + 2);
  };
  linha('Doador(a):', dados.nome);
  linha('CPF:', cpf);
  linha('Código de colaborador:', dados.codigo);
  if (dados.cargo) linha('Categoria:', dados.cargo);
  if (dados.programa) linha('Programa:', dados.programa);
  linha('Valor da doação:', `${brl(dados.valor)} (${valorPorExtenso(dados.valor)})`);
  linha('Referência:', referencia);
  linha('Data da doação:', formatarData(dados.dataPagamento));
  if (formaRotulo) linha('Forma:', formaRotulo);
  y += 4;
  y = paragrafo(doc,
    `A AMARBN — Associação dos Moradores e Agricultores Rurais do Bairro do Nordeste I, CNPJ ${CNPJ}, entidade mantenedora e detentora da concessão da Rádio Nordeste FM 104,9, declara que recebeu de ${dados.nome}, CPF ${cpf}, código de colaborador ${dados.codigo}, a doação voluntária de ${brl(dados.valor)} (${valorPorExtenso(dados.valor)}), referente a ${referencia}, destinada às finalidades associativas da AMARBN, incluindo a manutenção da infraestrutura, dos equipamentos e do espaço físico da Rádio Nordeste FM 104,9 e a continuidade do serviço de radiodifusão comunitária, sem fins lucrativos.`,
    y);
  y = paragrafo(doc,
    'A doação é ato de liberalidade e de apoio cultural à emissora comunitária, nos termos do art. 18 da Lei nº 9.612/1998: não constitui aluguel, locação, cessão ou compra de horário ou de espaço na grade de programação, não é contraprestação por serviço, não confere direito a horário, programa ou permanência na grade — cuja definição é prerrogativa exclusiva da direção da emissora, segundo o interesse da comunidade — e não gera vínculo de qualquer natureza entre as partes. O valor doado pertence à associação e será integralmente aplicado em suas finalidades estatutárias, com registro contábil e prestação de contas pela AMARBN.',
    y);
  y += 2;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11);
  doc.setTextColor(40, 40, 40);
  doc.text(`Guarabira/PB, ${formatarData(dados.dataPagamento)}.`, 14, y);
  y += 14;
  if (y > 245) { doc.addPage(); y = 24; }
  const assinaturaId = await assinaturaDigital(doc, y, 'Recibo de doação voluntária — AMARBN',
    `${dados.nome} (${dados.codigo})${dados.cargo ? `, ${dados.cargo}` : ''}${dados.programa ? `, programa ${dados.programa}` : ''}, doação voluntária de ${brl(dados.valor)} referente a ${referencia}, em ${formatarData(dados.dataPagamento)}`,
    ASSINANTE_AMARBN.nome, ASSINANTE_AMARBN.cargo, opcoes?.assinaturaId);
  await arquivarDocumento(opcoes, {
    tipo: 'recibo_doacao', origem: 'radio',
    titulo: `Recibo de doação voluntária — ${dados.nome} (${referencia})`,
    nome: dados.nome, identificacao: dados.codigo, assinaturaId,
    payload: { ...dados },
  });
  const arquivo = `recibo-doacao-voluntaria-${dados.codigo}-${dados.competencia.replace(/[^\w-]/g, '')}.pdf`;
  return finalizarPdf(doc, arquivo, opcoes, compartilhar,
    'Recibo de doação voluntária — AMARBN',
    `Recibo de doação voluntária — AMARBN: ${dados.nome}, código ${dados.codigo}, ${brl(dados.valor)} referente a ${referencia}. O PDF foi baixado neste aparelho.`);
}

/** Recibo/comprovante de remuneração do operador de áudio: timbre da Rádio
 * Nordeste FM, assinado digitalmente por Alex (Diretor Geral) com QR.
 * Só deve ser gerado após as duas confirmações (operador + diretoria). */
export async function gerarReciboRemuneracaoOperadorPdf(dados: {
  nome: string;
  cpf?: string | null;
  codigo: string;
  programa?: string | null;
  valor: number;
  competencia: string;
  dataConfirmacao: string;
}, compartilhar = false, opcoes?: OpcoesPdfArquivo): Promise<Blob | void> {
  const doc = new jsPDF();
  const logo = await carregarLogo('/logo-nordeste.png');
  const digitos = (dados.cpf ?? '').replace(/\D/g, '');
  const cpf = digitos.length === 11
    ? `${digitos.slice(0, 3)}.${digitos.slice(3, 6)}.${digitos.slice(6, 9)}-${digitos.slice(9)}`
    : (dados.cpf || 'não informado no cadastro');
  const referencia = /^\d{4}-\d{2}$/.test(dados.competencia)
    ? competenciaLabel(dados.competencia)
    : dados.competencia;
  let y = cabecalhoTimbrado(
    doc,
    'RECIBO DE REMUNERAÇÃO — OPERADOR DE ÁUDIO',
    logo ? { ...logo, formato: 'PNG' } : null,
    'Rádio Nordeste FM 104,9',
    [
      'Rua Severino de Paiva Resende, 234, 1º andar, Bairro Nordeste I, Guarabira/PB',
      'Telefone: (83) 93300-5455 • E-mail: nordestefmgba1@gmail.com',
      'Mantenedora e detentora da concessão: AMARBN — Associação dos Moradores e Agricultores Rurais do Bairro do Nordeste I',
      `CNPJ: ${CNPJ}`,
    ],
  );
  const linha = (rotulo: string, valor: string) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(40, 40, 40);
    doc.text(rotulo, 14, y);
    doc.setFont('helvetica', 'normal');
    const partes = doc.splitTextToSize(valor, 128);
    doc.text(partes, 68, y);
    y += Math.max(7, partes.length * 5 + 2);
  };
  linha('Operador de áudio:', dados.nome);
  linha('CPF:', cpf);
  linha('Código de colaborador:', dados.codigo);
  if (dados.programa) linha('Programa:', dados.programa);
  linha('Valor da remuneração:', `${brl(dados.valor)} (${valorPorExtenso(dados.valor)})`);
  linha('Referência:', referencia);
  linha('Confirmação:', formatarData(dados.dataConfirmacao));
  y += 4;
  y = paragrafo(doc,
    `A Rádio Nordeste FM 104,9, emissora comunitária mantida pela AMARBN — Associação dos Moradores e Agricultores Rurais do Bairro do Nordeste I, CNPJ ${CNPJ}, declara que pagou a ${dados.nome}, CPF ${cpf}, código de colaborador ${dados.codigo}, operador de áudio, a remuneração de ${brl(dados.valor)} (${valorPorExtenso(dados.valor)}), referente a ${referencia}. O recebimento foi confirmado pelo operador e verificado pela diretoria da emissora.`,
    y);
  y += 2;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11);
  doc.setTextColor(40, 40, 40);
  doc.text(`Guarabira/PB, ${formatarData(dados.dataConfirmacao)}.`, 14, y);
  y += 14;
  if (y > 245) { doc.addPage(); y = 24; }
  const assinaturaId = await assinaturaDigital(doc, y, 'Recibo de remuneração de operador de áudio — Rádio Nordeste FM 104,9',
    `${dados.nome} (${dados.codigo}), operador de áudio${dados.programa ? `, programa ${dados.programa}` : ''}, remuneração de ${brl(dados.valor)} referente a ${referencia}, confirmada em ${formatarData(dados.dataConfirmacao)}`,
    ASSINANTE_RADIO.nome, ASSINANTE_RADIO.cargo, opcoes?.assinaturaId);
  await arquivarDocumento(opcoes, {
    tipo: 'recibo_remuneracao', origem: 'radio',
    titulo: `Recibo de remuneração — ${dados.nome} (${referencia})`,
    nome: dados.nome, identificacao: dados.codigo, assinaturaId,
    payload: { ...dados },
  });
  const arquivo = `recibo-remuneracao-operador-${dados.codigo}-${dados.competencia.replace(/[^\w-]/g, '')}.pdf`;
  return finalizarPdf(doc, arquivo, opcoes, compartilhar,
    'Recibo de remuneração — Rádio Nordeste FM 104,9',
    `Recibo de remuneração de ${referencia} — Rádio Nordeste FM 104,9 (PDF baixado, anexe na conversa).`);
}

/** Lista de associados ADIMPLENTES x INADIMPLENTES em UMA folha A4
 * (pedido de Alex, 14/12/2026): para acompanhar aviso de assembleia ou
 * reunião. Devolve Blob para baixar ou compartilhar no WhatsApp. */
export async function gerarListaAdimplenciaAmarbnPdf(dados: {
  emitidoEm: string; // data/hora já formatada
  adimplentes: { nome: string; matricula: string; abertas?: number }[];
  inadimplentes: { nome: string; matricula: string; vencidas: number; desdeCompetencia: string; abertas?: number }[];
  foraDaLista: number; // cadastro inativo/suspenso
}): Promise<Blob> {
  const doc = new jsPDF(); // A4 retrato
  const logo = await carregarLogo('/logo-amarbn.jpg');
  desenharPaginaListaAdimplencia(doc, {
    logo: logo ? { ...logo, formato: 'JPEG' } : null,
    nomeOrganizacao: 'AMARBN',
    linhasOrganizacao: [
      'Associação dos Moradores e Agricultores Rurais do Bairro do Nordeste I',
      `CNPJ: ${CNPJ} • Rua Celina Pinto, 637, Bairro Nordeste I, Guarabira/PB`,
    ],
    titulo: 'LISTA DE ASSOCIADOS — ADIMPLENTES E INADIMPLENTES',
    criterio: 'Critério: adimplente = sem contribuição vencida em aberto; inadimplente = com 1 ou mais vencidas (parcelas abertas, vencidas e mês mais antigo ao lado do nome).',
    textoVazio: 'Nenhum associado nesta situação.',
    notaForaDaLista: dados.foraDaLista > 0
      ? `Associados com cadastro inativo/suspenso fora desta lista: ${dados.foraDaLista}. `
      : '',
    rodape: 'Guarabira/PB • AMARBN — lista gerada pelo Portal do Associado.',
    dados: {
      emitidoEm: dados.emitidoEm,
      adimplentes: dados.adimplentes.map((a) => ({ nome: a.nome, identificacao: a.matricula, abertas: a.abertas })),
      inadimplentes: dados.inadimplentes.map((a) => ({
        nome: a.nome, identificacao: a.matricula,
        vencidas: a.vencidas, desdeCompetencia: a.desdeCompetencia, abertas: a.abertas,
      })),
      foraDaLista: dados.foraDaLista,
    },
  });
  doc.addPage();
  cabecalho(doc, 'AUTENTICAÇÃO DO DOCUMENTO');
  await assinaturaDigital(doc, 58, 'Lista de associados adimplentes e inadimplentes — AMARBN',
    `Emitida em ${dados.emitidoEm}: ${dados.adimplentes.length} adimplentes e ${dados.inadimplentes.length} inadimplentes`,
    ASSINANTE_AMARBN.nome, ASSINANTE_AMARBN.cargo);
  return doc.output('blob');
}

/** Lista de apresentadores ADIMPLENTES x INADIMPLENTES em PDF SEPARADO
 * (pedido de Alex, 14/12/2026 01:08): acompanha a prestação GLOBAL da
 * rádio que vai para a associação como segundo documento — o PDF da
 * prestação global segue só com os valores. Uma folha A4, timbre da
 * rádio. Devolve Blob para baixar ou compartilhar no WhatsApp. */
export async function gerarListaApresentadoresRadioPdf(dados: ListaAdimplenciaPdf): Promise<Blob> {
  const doc = new jsPDF(); // A4 retrato
  const logo = await carregarLogo('/logo-nordeste.png');
  desenharPaginaListaAdimplencia(doc, {
    logo: logo ? { ...logo, formato: 'PNG' } : null,
    nomeOrganizacao: 'Rádio Nordeste FM 104,9',
    linhasOrganizacao: [
      'Rua Severino de Paiva Resende, 234, 1º andar, Bairro Nordeste I, Guarabira/PB',
      'Telefone: (83) 93300-5455 • E-mail: nordestefmgba1@gmail.com',
    ],
    titulo: 'APRESENTADORES — ADIMPLENTES E INADIMPLENTES',
    criterio: 'Critério: adimplente = sem doação voluntária vencida em aberto; inadimplente = com 1 ou mais vencidas (parcelas abertas, vencidas e mês mais antigo ao lado do nome).',
    textoVazio: 'Nenhum apresentador nesta situação.',
    notaForaDaLista: dados.foraDaLista > 0
      ? `Operadores de áudio e cadastros inativos/suspensos fora desta lista: ${dados.foraDaLista}. `
      : '',
    rodape: 'Guarabira/PB • Rádio Nordeste FM 104,9 — documento que acompanha a prestação de contas global.',
    dados,
  });
  doc.addPage();
  cabecalho(doc, 'AUTENTICAÇÃO DO DOCUMENTO');
  await assinaturaDigital(doc, 58, 'Lista de apresentadores adimplentes e inadimplentes — Rádio Nordeste FM 104,9',
    `Emitida em ${dados.emitidoEm}: ${dados.adimplentes.length} adimplentes e ${dados.inadimplentes.length} inadimplentes`,
    ASSINANTE_AMARBN.nome, ASSINANTE_AMARBN.cargo);
  return doc.output('blob');
}
