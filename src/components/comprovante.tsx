import { useEffect, useState } from 'react';
import {
  saveLancamentoAmarbn, saveRadioLancamento, uploadComprovante, vincularComprovante,
  listComprovantes, updateComprovante, deleteComprovante,
  getAcessoComprovantes, saveAcessoComprovantes, listAdmins,
  identificarAssociadosPendentes, registrarPagamento, getTodasConfigs,
  type ComprovanteFinanceiro, type AdminRow, type AssociadoPendenteIdentificado,
} from '../lib/db';
import { podeEnviarComprovante, rotuloNivel } from '../lib/permissoes';
import { brl, competenciaLabel, formatarData, formatarDataHora } from '../lib/format';
import { ModalIdentificacaoPendente } from './identificacao-pendente';
import { useAuth } from '../lib/auth';
import { Botao, Campo, Modal, SelectCampo } from './ui';

/* Enviar comprovante de receita/despesa (Alex, 15/12/2026): a diretoria
 * envia foto/PDF, o sistema lê (OCR no navegador) e identifica receita
 * ou despesa, valor, descrição e data sugerida. NADA é lançado sem a
 * pessoa conferir e CONFIRMAR dia, mês e ano (pedido explícito dele,
 * para não haver inserção errada). O comprovante fica guardado e
 * vinculado ao lançamento, no financeiro do lado certo (AMARBN ou
 * Rádio, conforme a diretoria onde foi enviado). */

interface Identificado {
  tipo: 'entrada' | 'saida';
  valor: string;
  /** Informação principal: destinatário do valor (quem recebeu; na
   * receita, quem creditou/pagou). Digitável se o OCR não achar. */
  destinatario: string;
  /** Informação principal: o que foi comprado/pago ou creditado. */
  item: string;
  descricao: string;
  categoria: string;
  dia: string; mes: string; ano: string;
  textoLido: string;
  leu: boolean;
}

function semAcento(s: string) {
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

export function analisarTextoComprovante(texto: string): Identificado {
  const t = semAcento(texto);
  const hoje = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  let dia = pad(hoje.getDate()), mes = pad(hoje.getMonth() + 1), ano = String(hoje.getFullYear());
  const datas = [...texto.matchAll(/(\d{2})[\/.\-](\d{2})[\/.\-](\d{4})/g)];
  if (datas.length) { dia = datas[0][1]; mes = datas[0][2]; ano = datas[0][3]; }
  else {
    const meses: Record<string, string> = { jan: '01', fev: '02', mar: '03', abr: '04', mai: '05', jun: '06', jul: '07', ago: '08', set: '09', out: '10', nov: '11', dez: '12' };
    const m = t.match(/(\d{1,2})\s*(?:de\s*)?(jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)[a-z]*\s*(?:de\s*)?(\d{4})/);
    if (m) { dia = pad(Number(m[1])); mes = meses[m[2]]; ano = m[3]; }
  }
  // Valor: maior valor em R$ (ou número com centavos) encontrado.
  const valores = [...texto.matchAll(/(?:R\$\s*)?(\d{1,3}(?:\.\d{3})*,\d{2}|\d+,\d{2})/g)]
    .map((m) => Number(m[1].replace(/\./g, '').replace(',', '.')))
    .filter((v) => v > 0);
  const valor = valores.length ? Math.max(...valores) : 0;
  const sinaisEntrada = ['pix recebido', 'recebido', 'recebemos', 'credito', 'deposito', 'transferencia recebida', 'doacao recebida', 'entrada', 'recibo de recebimento'];
  const sinaisSaida = ['pagamento', 'pago', 'debito', 'compra', 'nota fiscal', 'boleto', 'transferencia enviada', 'pix enviado', 'saida', 'fatura', 'conta de'];
  const pe = sinaisEntrada.reduce((s, p) => s + (t.includes(p) ? 1 : 0), 0);
  const ps = sinaisSaida.reduce((s, p) => s + (t.includes(p) ? 1 : 0), 0);
  const tipo: 'entrada' | 'saida' = pe > ps ? 'entrada' : 'saida';
  // Informação principal (Alex, 15/12/2026): destinatário do valor e
  // identificação do que foi comprado/pago ou creditado. O OCR tenta
  // achar pelos rótulos do comprovante; o que não achar fica vazio
  // para a pessoa DIGITAR no formulário antes de lançar.
  const linhas = texto.split(/\n+/).map((l) => l.trim()).filter((l) => l.length > 3);
  const limpar = (v: string) => v.replace(/^[\s:.-]+/, '').replace(/\s+/g, ' ').trim().slice(0, 90);
  const aposRotulo = (rotulos: string[]): string => {
    for (const linha of linhas) {
      const l = semAcento(linha);
      for (const r of rotulos) {
        // Rótulo como palavra inteira (não dentro de outra palavra);
        // "de"/"para" só valem com dois-pontos ("Para: Fulano").
        const padrao = (r === 'de' || r === 'para')
          ? new RegExp('(^|[^a-z])' + r + '\\s*:')
          : new RegExp('(^|[^a-z])' + r.replace(/ /g, '\\s+') + '([^a-z]|$)');
        const m = l.match(padrao);
        if (m && m.index !== undefined) {
          const resto = limpar(linha.slice(m.index + m[0].length));
          // Evita pegar valor/data como nome.
          if (resto.length > 2 && !/^(r\$|\d{2}[\/.\-])/.test(semAcento(resto))) return resto;
        }
      }
    }
    // PDF costuma vir em texto corrido: procura "rótulo: valor" no todo.
    for (const r of rotulos) {
      const m = t.match(new RegExp(r.replace(/ /g, '\\s+') + '\\s*[:\\-]\\s*([^\\n]{3,60})'));
      if (m) return limpar(m[1]);
    }
    return '';
  };
  const generica = (l: string) => /(comprovante|pix|transferencia|pagamento|banco|agencia|conta|data|valor|autenticacao|transacao|recibo|nota fiscal|boleto|documento)/.test(semAcento(l))
    || /^[\d\s.,:\/\-r$]+$/i.test(l);
  let destinatario = aposRotulo(tipo === 'saida'
    ? ['nome do recebedor', 'recebedor', 'favorecido', 'beneficiario', 'destinatario', 'pago a', 'vendedor', 'fornecedor', 'loja', 'empresa', 'credor', 'para']
    : ['nome do pagador', 'pagador', 'remetente', 'depositante', 'origem', 'de']);
  if (!destinatario) {
    // Primeira linha com cara de nome/empresa, sem ser cabeçalho genérico.
    destinatario = limpar(linhas.find((l) => !generica(l) && /[a-zA-ZÀ-ÿ]{3}/.test(l)) || '');
  }
  let item = aposRotulo(['descricao', 'referente a', 'referencia', 'produto', 'servico', 'item', 'historico', 'finalidade', 'motivo', 'observacao', 'compra de', 'pagamento de']);
  if (!item) {
    const linhaItem = linhas.find((l) => /(energia|agua|internet|telefone|aluguel|combustivel|material|equipamento|manutencao|mensalidade|contribuicao|doacao|anuncio|publicidade|transporte|alimentacao|limpeza|imposto|taxa)/.test(semAcento(l)) && !generica(l));
    item = limpar(linhaItem || '');
  }
  if (item && destinatario && semAcento(item) === semAcento(destinatario)) item = '';
  const descricao = [destinatario, item].filter(Boolean).join(' — ').slice(0, 120);
  return {
    tipo,
    valor: valor ? valor.toFixed(2).replace('.', ',') : '',
    destinatario,
    item,
    descricao,
    categoria: '',
    dia, mes, ano,
    textoLido: texto.slice(0, 1500),
    leu: texto.trim().length > 10,
  };
}

async function lerImagemOcr(arquivo: File, aoProgresso: (p: number) => void): Promise<string> {
  const w = window as unknown as { Tesseract?: { recognize: (f: File, lang: string, o: object) => Promise<{ data: { text: string } }> } };
  if (!w.Tesseract) {
    await new Promise<void>((resolve, reject) => {
      const s = document.createElement('script');
      s.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js';
      s.onload = () => resolve();
      s.onerror = () => reject(new Error('ocr-indisponivel'));
      document.head.appendChild(s);
    });
  }
  const r = await w.Tesseract!.recognize(arquivo, 'por', {
    logger: (m: { status: string; progress: number }) => {
      if (m.status === 'recognizing text') aoProgresso(Math.round(m.progress * 100));
    },
  });
  return r.data.text || '';
}

async function lerPdfTexto(arquivo: File): Promise<string> {
  const w = window as unknown as { pdfjsLib?: any };
  if (!w.pdfjsLib) {
    await new Promise<void>((resolve, reject) => {
      const s = document.createElement('script');
      s.src = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';
      s.onload = () => resolve();
      s.onerror = () => reject(new Error('pdf-indisponivel'));
      document.head.appendChild(s);
    });
    w.pdfjsLib.GlobalWorkerOptions.workerSrc =
      'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
  }
  const buf = await arquivo.arrayBuffer();
  const pdf = await w.pdfjsLib.getDocument({ data: buf }).promise;
  let texto = '';
  for (let i = 1; i <= Math.min(pdf.numPages, 3); i++) {
    const pagina = await pdf.getPage(i);
    const conteudo = await pagina.getTextContent();
    texto += conteudo.items.map((it: { str: string }) => it.str).join(' ') + '\n';
  }
  return texto;
}

/** Comprime a foto do comprovante para arquivar em baixa qualidade
 * (Alex, 15/12/2026: "pode ser em baixa qualidade mesmo") — no máximo
 * 1280px no maior lado, JPEG qualidade 0,55. A leitura (OCR) usa o
 * arquivo original; só o arquivo guardado é comprimido. PDF vai como
 * está. Se algo falhar, arquiva o original. */
export async function comprimirComprovante(arquivo: File): Promise<File> {
  if (!arquivo.type.startsWith('image/') || arquivo.type === 'image/gif') return arquivo;
  try {
    const url = URL.createObjectURL(arquivo);
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = reject;
      i.src = url;
    });
    URL.revokeObjectURL(url);
    const MAX = 1280;
    const escala = Math.min(1, MAX / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.naturalWidth * escala));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * escala));
    const ctx = canvas.getContext('2d');
    if (!ctx) return arquivo;
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.55));
    if (!blob || (blob.size >= arquivo.size && escala === 1)) return arquivo;
    const nome = arquivo.name.replace(/\.[^.]+$/, '') + '.jpg';
    return new File([blob], nome, { type: 'image/jpeg' });
  } catch {
    return arquivo;
  }
}

export function EnviarComprovante({
  origem, aoAvisar, aoErro, aoLancar,
}: {
  origem: 'amarbn' | 'radio';
  aoAvisar: (t: string) => void;
  aoErro: (t: string) => void;
  aoLancar?: () => void;
}) {
  const { sessao } = useAuth();
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [previa, setPrevia] = useState('');
  const [lendo, setLendo] = useState(false);
  const [progresso, setProgresso] = useState(0);
  const [dados, setDados] = useState<Identificado | null>(null);
  const [dataConfirmada, setDataConfirmada] = useState(false);
  const [lancando, setLancando] = useState(false);
  const [aberto, setAberto] = useState(false);
  const [arquivoAberto, setArquivoAberto] = useState(false);
  const [candidatos, setCandidatos] = useState<AssociadoPendenteIdentificado[]>([]);
  const [processandoIdentificacao, setProcessandoIdentificacao] = useState(false);
  const [recargaArquivo, setRecargaArquivo] = useState(0);
  const nomeLado = origem === 'amarbn' ? 'caixa da AMARBN' : 'financeiro da Rádio Nordeste FM';

  async function aoEscolher(f: File | null) {
    setArquivo(f); setDados(null); setDataConfirmada(false); setProgresso(0);
    setPrevia(f && f.type.startsWith('image/') ? URL.createObjectURL(f) : '');
    if (!f) return;
    setLendo(true);
    try {
      const texto = f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf')
        ? await lerPdfTexto(f)
        : await lerImagemOcr(f, setProgresso);
      const identificado = analisarTextoComprovante(texto);
      setDados(identificado);
      if (!identificado.leu) {
        aoErro('Não consegui ler o texto do comprovante. Confira a foto ou preencha os dados abaixo manualmente — o comprovante fica anexado do mesmo jeito.');
      }
    } catch {
      setDados(analisarTextoComprovante(''));
      aoErro('A leitura automática não funcionou agora. Preencha os dados abaixo manualmente — o comprovante fica anexado do mesmo jeito.');
    } finally { setLendo(false); }
  }

  const dataValida = (() => {
    if (!dados) return false;
    const d = Number(dados.dia), m = Number(dados.mes), a = Number(dados.ano);
    if (!(d >= 1 && d <= 31 && m >= 1 && m <= 12 && a >= 2020 && a <= 2100)) return false;
    const dt = new Date(a, m - 1, d);
    return dt.getDate() === d && dt.getMonth() === m - 1;
  })();
  const valorNum = dados ? Number(dados.valor.replace(/\./g, '').replace(',', '.')) : 0;
  const podeLancar = !!arquivo && !!dados && dataConfirmada && dataValida
    && dados.destinatario.trim().length > 2 && dados.item.trim().length > 2 && valorNum > 0 && !lancando;

  async function confirmarELancar(ignorarIdentificacao = false) {
    if (!arquivo || !dados || !podeLancar) return;
    // Antes de confirmar (Alex, 17/12/2026): comprovante em nome de
    // associado com parcela pendente é identificado para baixar a
    // parcela e notificar, sem duplicar a contribuição no caixa.
    if (origem === 'amarbn' && !ignorarIdentificacao) {
      try {
        const identificados = await identificarAssociadosPendentes(
          `${dados.destinatario} ${dados.item}`, valorNum,
        );
        if (identificados.length > 0) {
          setCandidatos(identificados);
          return;
        }
      } catch { /* identificação nunca trava o lançamento */ }
    }
    setLancando(true);
    try {
      const data = `${dados.ano}-${dados.mes.padStart(2, '0')}-${dados.dia.padStart(2, '0')}`;
      // Descrição do lançamento: destinatário — item, sempre nessa ordem.
      const descricaoLancamento = `${dados.destinatario.trim()} — ${dados.item.trim()}`;
      const arquivado = await comprimirComprovante(arquivo);
      const url = await uploadComprovante(origem, arquivado);
      let lancamentoId = '';
      if (origem === 'amarbn') {
        const l = await saveLancamentoAmarbn({
          tipo: dados.tipo, descricao: descricaoLancamento,
          categoria: dados.categoria.trim() || undefined,
          valor: valorNum, data, registrado_por: sessao?.nome ?? 'Diretoria',
        });
        lancamentoId = l.id;
      } else {
        const l = await saveRadioLancamento({
          tipo: dados.tipo, descricao: descricaoLancamento,
          categoria: dados.categoria.trim() || null,
          valor: valorNum, data,
          referencia: 'Comprovante anexado',
          registrado_por: sessao?.nome ?? 'Diretoria da Rádio',
        });
        lancamentoId = l.id;
      }
      await vincularComprovante({
        origem, lancamento_id: lancamentoId, url,
        nome_arquivo: arquivado.name, tipo: dados.tipo, valor: valorNum, data,
        descricao: descricaoLancamento,
        destinatario: dados.destinatario.trim(),
        item: dados.item.trim(),
        registrado_por: sessao?.nome ?? undefined,
        registrado_por_id: sessao?.usuarioId ?? undefined,
        tamanho_kb: Math.max(1, Math.round(arquivado.size / 1024)),
        comprimido: arquivado !== arquivo,
      });
      aoAvisar(`${dados.tipo === 'entrada' ? 'Receita' : 'Despesa'} lançada no ${nomeLado} e comprovante arquivado para conferência. ✅`);
      setArquivo(null); setDados(null); setPrevia(''); setDataConfirmada(false);
      setRecargaArquivo((n) => n + 1);
      aoLancar?.();
    } catch (e) {
      aoErro(e instanceof Error ? e.message : 'Não foi possível lançar. Verifique os dados e tente novamente.');
    } finally { setLancando(false); }
  }

  /** Baixa a parcela do associado identificado no comprovante, arquiva o
   * anexo vinculado ao pagamento e notifica o associado (recibo liberado
   * só agora, após a confirmação). Nada entra em duplicidade no caixa. */
  async function baixarIdentificado(
    candidato: AssociadoPendenteIdentificado,
    forma: 'dinheiro' | 'pix' | 'transferencia',
  ) {
    if (!arquivo || !dados) return;
    setProcessandoIdentificacao(true);
    try {
      const data = `${dados.ano}-${dados.mes.padStart(2, '0')}-${dados.dia.padStart(2, '0')}`;
      const descricaoLancamento = `${dados.destinatario.trim()} — ${dados.item.trim()}`;
      const arquivado = await comprimirComprovante(arquivo);
      const url = await uploadComprovante(origem, arquivado);
      const config = await getTodasConfigs();
      const { pagamento, recibo } = await registrarPagamento(
        { ...candidato.parcelaSugerida, associado: candidato.associado },
        forma, null, sessao?.usuarioId ?? 'admin',
        config.responsavel || 'Administração AMARBN',
        {
          valor: valorNum, dataPagamento: data, manual: true,
          observacao: `Identificado no comprovante: ${descricaoLancamento}`,
        },
      );
      await vincularComprovante({
        origem, lancamento_id: pagamento.id, url,
        nome_arquivo: arquivado.name, tipo: 'entrada', valor: valorNum, data,
        descricao: descricaoLancamento,
        destinatario: dados.destinatario.trim(),
        item: dados.item.trim(),
        registrado_por: sessao?.nome ?? undefined,
        registrado_por_id: sessao?.usuarioId ?? undefined,
        tamanho_kb: Math.max(1, Math.round(arquivado.size / 1024)),
        comprimido: arquivado !== arquivo,
      });
      aoAvisar(`Parcela de ${candidato.associado.nome} (${competenciaLabel(candidato.parcelaSugerida.competencia)}) baixada pelo comprovante e associado notificado. Recibo nº ${String(recibo.numero).padStart(4, '0')} liberado; comprovante arquivado. ✅`);
      setCandidatos([]);
      setArquivo(null); setDados(null); setPrevia(''); setDataConfirmada(false);
      setRecargaArquivo((n) => n + 1);
      aoLancar?.();
    } catch (e) {
      aoErro(e instanceof Error ? e.message : 'Não foi possível baixar a parcela identificada.');
    } finally { setProcessandoIdentificacao(false); }
  }

  /* Barra compacta e estratégica (Alex, 15/12/2026 22:58): o botão
   * gigante no topo atrapalhava o menu e o histórico de lançamentos.
   * Fechado, ocupa uma linha discreta; o formulário e o arquivo só
   * abrem ao tocar, sem cobrir menu nem histórico. */
  return (
    <div>
      <div style={{
        display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center',
      }}>
        <button
          type="button"
          onClick={() => { setAberto((v) => !v); setArquivoAberto(false); }}
          aria-expanded={aberto}
          style={{
            cursor: 'pointer', border: 0, borderRadius: 999,
            background: 'linear-gradient(135deg, var(--laranja, #f58220), #e06a00)',
            color: '#fff', padding: '9px 16px',
            fontSize: '0.95rem', fontWeight: 700, lineHeight: 1.2,
            boxShadow: '0 2px 8px rgba(245,130,32,0.35)',
          }}
        >
          🧾 Lançar comprovante {aberto ? '▲' : '▼'}
        </button>
        <button
          type="button"
          onClick={() => { setArquivoAberto((v) => !v); setAberto(false); }}
          aria-expanded={arquivoAberto}
          style={{
            cursor: 'pointer', borderRadius: 999, padding: '8px 14px',
            fontSize: '0.9rem', fontWeight: 600, lineHeight: 1.2,
            background: 'transparent', color: 'inherit',
            border: '1px solid var(--borda, #ccc)',
          }}
        >
          🗂️ Arquivo {arquivoAberto ? '▲' : '▼'}
        </button>
        <span style={{ fontSize: '0.82rem', color: 'var(--muted)' }}>
          receita ou despesa → {nomeLado}, com arquivo p/ conferência
        </span>
      </div>
      {arquivoAberto && (
        <div style={{
          border: '1px solid var(--borda, #ddd)', borderRadius: 12,
          padding: 12, marginTop: 10,
        }}>
          <ArquivoComprovantes origem={origem} aoAvisar={aoAvisar} aoErro={aoErro} recarga={recargaArquivo} />
        </div>
      )}
      {aberto && (
      <div style={{
        border: '1px solid var(--borda, #ddd)', borderRadius: 12,
        padding: 12, marginTop: 10,
      }}>
      <p style={{ marginTop: 12, fontSize: '0.9rem', color: 'var(--muted)' }}>
        Envie a foto ou o PDF do comprovante: o sistema identifica se é <b>receita</b> ou{' '}
        <b>despesa</b>, o valor, o <b>destinatário</b> e <b>o que foi comprado ou creditado</b> (se não identificar, você digita). Você confere tudo e <b>confirma o dia, o mês
        e o ano</b> antes de lançar no {nomeLado} — nada entra sem a sua confirmação. O comprovante fica arquivado (foto em baixa qualidade) para conferência posterior no botão Arquivo ao lado.
      </p>
      <div className="campo">
        <span>Comprovante</span>
        <label className="btn btn-primario" style={{ display: 'block', textAlign: 'center', cursor: 'pointer', padding: '14px 16px', fontSize: '1.05rem' }}>
          📎 Enviar comprovante
          <input
            type="file"
            accept="image/*,application/pdf"
            style={{ display: 'none' }}
            onChange={(e) => { aoEscolher(e.target.files?.[0] ?? null); e.target.value = ''; }}
          />
        </label>
        <small style={{ color: 'var(--muted)' }}>Selecione uma das opções: fotografar com a câmera, escolher imagem da galeria ou enviar arquivo em PDF.</small>
      </div>
      {previa && (
        <img src={previa} alt="Comprovante enviado" style={{ maxWidth: '100%', maxHeight: 320, borderRadius: 10, marginTop: 10 }} />
      )}
      {lendo && <p>🔎 Lendo o comprovante… {progresso > 0 ? `${progresso}%` : ''}</p>}

      {dados && !lendo && (
        <>
          <p style={{ fontWeight: 600, marginBottom: 4 }}>
            {dados.leu
              ? `Identificado: ${dados.tipo === 'entrada' ? '✅ RECEITA (entrada)' : '🔴 DESPESA (saída)'} — confira e corrija se precisar:`
              : 'Preencha os dados do comprovante:'}
          </p>
          {/* Informação principal em destaque (Alex, 15/12/2026):
              destinatário do valor + o que foi comprado/creditado.
              Se o OCR não identificar, a pessoa digita — os dois são
              obrigatórios para lançar. */}
          <div style={{
            border: '2px solid var(--laranja, #f58220)', borderRadius: 12,
            padding: 12, marginTop: 8, background: 'rgba(245,130,32,0.07)',
          }}>
            <p style={{ margin: '0 0 8px', fontWeight: 800, fontSize: '1.02rem' }}>
              ⭐ Informação principal do comprovante
            </p>
            <Campo
              rotulo={dados.tipo === 'saida' ? '👤 Destinatário do valor (quem recebeu) *' : '👤 Destinatário / quem creditou o valor *'}
              value={dados.destinatario}
              onChange={(e) => setDados({ ...dados, destinatario: e.target.value })}
              placeholder={dados.tipo === 'saida' ? 'Ex.: Energia Plus, loja, pessoa que recebeu…' : 'Ex.: quem fez o Pix / depositou…'}
            />
            {!dados.destinatario.trim() && (
              <p style={{ color: 'var(--erro, #b00020)', margin: '4px 0 8px', fontSize: '0.88rem' }}>
                Não identifiquei o destinatário no comprovante — digite acima.
              </p>
            )}
            <Campo
              rotulo={dados.tipo === 'saida' ? '🛒 O que foi comprado / pago *' : '💰 O que foi creditado / recebido *'}
              value={dados.item}
              onChange={(e) => setDados({ ...dados, item: e.target.value })}
              placeholder={dados.tipo === 'saida' ? 'Ex.: conta de energia de dezembro, material de limpeza…' : 'Ex.: contribuição mensal, doação, anúncio…'}
            />
            {!dados.item.trim() && (
              <p style={{ color: 'var(--erro, #b00020)', margin: '4px 0 0', fontSize: '0.88rem' }}>
                Não identifiquei o que foi {dados.tipo === 'saida' ? 'comprado/pago' : 'creditado'} — digite acima.
              </p>
            )}
            {(dados.destinatario.trim() || dados.item.trim()) && (
              <p style={{ margin: '8px 0 0', fontSize: '0.9rem' }}>
                No caixa vai entrar como: <b>{dados.destinatario.trim() || '…'} — {dados.item.trim() || '…'}</b>
              </p>
            )}
          </div>
          <div className="form-linha" style={{ marginTop: 10 }}>
            <SelectCampo rotulo="Tipo" value={dados.tipo}
              onChange={(e) => setDados({ ...dados, tipo: e.target.value as 'entrada' | 'saida' })}>
              <option value="entrada">Receita (entrada)</option>
              <option value="saida">Despesa (saída)</option>
            </SelectCampo>
            <Campo rotulo="Valor (R$)" inputMode="decimal" value={dados.valor}
              onChange={(e) => setDados({ ...dados, valor: e.target.value })} placeholder="Ex.: 150,00" />
            <Campo rotulo="Categoria (opcional)" value={dados.categoria}
              onChange={(e) => setDados({ ...dados, categoria: e.target.value })} />
          </div>

          <div style={{
            border: '2px solid var(--primaria, #1a7f37)', borderRadius: 12,
            padding: 12, marginTop: 12, background: 'rgba(26,127,55,0.06)',
          }}>
            <p style={{ margin: '0 0 8px', fontWeight: 700 }}>
              📅 Confirme a data do comprovante (dia, mês e ano)
            </p>
            <div className="form-linha">
              <Campo rotulo="Dia" inputMode="numeric" maxLength={2} value={dados.dia}
                onChange={(e) => { setDados({ ...dados, dia: e.target.value.replace(/\D/g, '') }); setDataConfirmada(false); }} />
              <Campo rotulo="Mês" inputMode="numeric" maxLength={2} value={dados.mes}
                onChange={(e) => { setDados({ ...dados, mes: e.target.value.replace(/\D/g, '') }); setDataConfirmada(false); }} />
              <Campo rotulo="Ano" inputMode="numeric" maxLength={4} value={dados.ano}
                onChange={(e) => { setDados({ ...dados, ano: e.target.value.replace(/\D/g, '') }); setDataConfirmada(false); }} />
            </div>
            {!dataValida && <p style={{ color: 'var(--erro, #b00020)', margin: '6px 0 0' }}>Data inválida — confira dia, mês e ano.</p>}
            <label style={{ display: 'flex', gap: 8, alignItems: 'flex-start', marginTop: 10, fontSize: '0.95rem' }}>
              <input
                type="checkbox"
                checked={dataConfirmada}
                disabled={!dataValida}
                onChange={(e) => setDataConfirmada(e.target.checked)}
                style={{ width: 22, height: 22, flexShrink: 0 }}
              />
              <span>
                Confirmo que a data é <b>{dados.dia.padStart(2, '0')}/{dados.mes.padStart(2, '0')}/{dados.ano}</b> e
                que destinatário, item, tipo e valor estão certos.
              </span>
            </label>
          </div>

          <div className="acoes" style={{ marginTop: 12 }}>
            <Botao disabled={!podeLancar} onClick={() => confirmarELancar()}>
              {lancando ? 'Lançando…' : `Confirmar e lançar no ${nomeLado}`}
            </Botao>
            <Botao variante="secundario" onClick={() => { setArquivo(null); setDados(null); setPrevia(''); setDataConfirmada(false); }}>
              Cancelar
            </Botao>
          </div>
          {!podeLancar && !lancando && (
            <p style={{ fontSize: '0.85rem', color: 'var(--muted)' }}>
              Para liberar o lançamento: preencha destinatário e item, confira o valor e confirme a data acima.
            </p>
          )}
        </>
      )}
      </div>
      )}
      {candidatos.length > 0 && dados && (
        <ModalIdentificacaoPendente
          candidatos={candidatos}
          tipoLancamento={dados.tipo}
          valor={valorNum}
          data={`${dados.ano}-${dados.mes.padStart(2, '0')}-${dados.dia.padStart(2, '0')}`}
          processando={processandoIdentificacao}
          aoBaixar={baixarIdentificado}
          aoLancarMesmoAssim={async () => {
            setCandidatos([]);
            await confirmarELancar(true);
          }}
          aoCancelar={() => setCandidatos([])}
        />
      )}
    </div>
  );
}

/* ------- Arquivo de comprovantes (conferência posterior) ------- */
/* Lista tudo que foi enviado e arquivado, com busca, filtro, ver,
 * baixar, editar descrição e excluir o anexo (o lançamento continua).
 * Master/financeiro do lado veem tudo; diretor liberado só vê os que
 * ele mesmo enviou. */

export function ArquivoComprovantes({
  origem, aoAvisar, aoErro, recarga = 0,
}: {
  origem: 'amarbn' | 'radio';
  aoAvisar: (t: string) => void;
  aoErro: (t: string) => void;
  recarga?: number;
}) {
  const { sessao } = useAuth();
  const [lista, setLista] = useState<ComprovanteFinanceiro[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [busca, setBusca] = useState('');
  const [filtroTipo, setFiltroTipo] = useState<'todas' | 'entrada' | 'saida'>('todas');
  const [mes, setMes] = useState('');
  const [editando, setEditando] = useState<ComprovanteFinanceiro | null>(null);
  const [descricaoEdit, setDescricaoEdit] = useState('');
  const [destinatarioEdit, setDestinatarioEdit] = useState('');
  const [itemEdit, setItemEdit] = useState('');
  const [excluindo, setExcluindo] = useState<ComprovanteFinanceiro | null>(null);
  const [trabalhando, setTrabalhando] = useState(false);
  const veTudo = sessao?.nivel === 'master'
    || (origem === 'amarbn' ? sessao?.nivel === 'financeiro' : sessao?.nivel === 'financeiro_radio');

  async function carregar() {
    setCarregando(true);
    try {
      const todos = await listComprovantes(origem);
      setLista(veTudo ? todos : todos.filter((c) =>
        (c.registrado_por_id && c.registrado_por_id === sessao?.usuarioId)
        || (!c.registrado_por_id && c.registrado_por === sessao?.nome)));
    } catch {
      aoErro('Não foi possível carregar o arquivo de comprovantes.');
    } finally { setCarregando(false); }
  }
  useEffect(() => { carregar(); /* eslint-disable-next-line */ }, [origem, recarga]);

  const filtrada = lista.filter((c) => {
    if (filtroTipo !== 'todas' && c.tipo !== filtroTipo) return false;
    if (mes && !c.data.startsWith(mes)) return false;
    const q = busca.trim().toLowerCase();
    if (q && !`${c.destinatario ?? ''} ${c.item ?? ''} ${c.descricao ?? ''} ${c.nome_arquivo} ${c.registrado_por ?? ''}`.toLowerCase().includes(q)) return false;
    return true;
  });
  const totalEntradas = filtrada.filter((c) => c.tipo === 'entrada').reduce((s, c) => s + Number(c.valor), 0);
  const totalSaidas = filtrada.filter((c) => c.tipo === 'saida').reduce((s, c) => s + Number(c.valor), 0);

  async function baixar(c: ComprovanteFinanceiro) {
    try {
      const r = await fetch(c.url);
      if (!r.ok) throw new Error('download');
      const blob = await r.blob();
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = c.nome_arquivo || 'comprovante';
      a.click();
      URL.revokeObjectURL(a.href);
    } catch {
      window.open(c.url, '_blank', 'noreferrer');
    }
  }

  async function salvarEdicao() {
    if (!editando) return;
    setTrabalhando(true);
    try {
      await updateComprovante(editando.id, {
        descricao: [destinatarioEdit.trim(), itemEdit.trim()].filter(Boolean).join(' — ') || descricaoEdit,
        destinatario: destinatarioEdit,
        item: itemEdit,
      });
      aoAvisar('Destinatário e item do comprovante atualizados. ✅');
      setEditando(null);
      await carregar();
    } catch { aoErro('Não foi possível editar o comprovante.'); }
    finally { setTrabalhando(false); }
  }

  async function excluir() {
    if (!excluindo) return;
    setTrabalhando(true);
    try {
      await deleteComprovante(excluindo.id);
      aoAvisar('Comprovante excluído do arquivo. O lançamento no caixa continua. ✅');
      setExcluindo(null);
      await carregar();
    } catch { aoErro('Não foi possível excluir o comprovante.'); }
    finally { setTrabalhando(false); }
  }

  const ehImagem = (c: ComprovanteFinanceiro) => /\.(jpe?g|png|webp)$/i.test(c.nome_arquivo || c.url);

  return (
    <div style={{ marginTop: 12, borderTop: '1px solid var(--borda)', paddingTop: 12 }}>
      <p style={{ margin: '0 0 8px', fontWeight: 700 }}>
        🗂️ Arquivo de comprovantes — {origem === 'amarbn' ? 'AMARBN' : 'Rádio Nordeste FM'}
        {!veTudo && ' (só os que você enviou)'}
      </p>
      <div className="form-linha">
        <Campo rotulo="Buscar" value={busca} onChange={(e) => setBusca(e.target.value)}
          placeholder="Destinatário, item, arquivo ou quem enviou" />
        <SelectCampo rotulo="Tipo" value={filtroTipo}
          onChange={(e) => setFiltroTipo(e.target.value as 'todas' | 'entrada' | 'saida')}>
          <option value="todas">Receitas e despesas</option>
          <option value="entrada">Só receitas</option>
          <option value="saida">Só despesas</option>
        </SelectCampo>
        <Campo rotulo="Mês" type="month" value={mes} onChange={(e) => setMes(e.target.value)} />
      </div>
      {carregando ? <p>Carregando arquivo…</p> : filtrada.length === 0 ? (
        <p style={{ color: 'var(--muted)' }}>Nenhum comprovante arquivado{busca || mes || filtroTipo !== 'todas' ? ' com esse filtro' : ' ainda'}.</p>
      ) : (
        <>
          <p style={{ fontSize: '0.88rem', color: 'var(--muted)', margin: '4px 0 8px' }}>
            {filtrada.length} comprovante(s) • receitas {brl(totalEntradas)} • despesas {brl(totalSaidas)}
          </p>
          <div className="grade" style={{ gap: 8 }}>
            {filtrada.map((c) => (
              <div key={c.id} style={{
                display: 'flex', gap: 10, alignItems: 'flex-start',
                border: '1px solid var(--borda)', borderRadius: 10, padding: 10,
              }}>
                {ehImagem(c) ? (
                  <a href={c.url} target="_blank" rel="noreferrer" style={{ flexShrink: 0 }}>
                    <img src={c.url} alt="Comprovante" loading="lazy"
                      style={{ width: 64, height: 64, objectFit: 'cover', borderRadius: 8, border: '1px solid var(--borda)' }} />
                  </a>
                ) : (
                  <span style={{ fontSize: '2rem', flexShrink: 0, width: 64, textAlign: 'center' }}>📄</span>
                )}
                <div style={{ flex: 1, minWidth: 0 }}>
                  {/* Informação principal primeiro: destinatário e item */}
                  <p style={{ margin: 0, fontWeight: 800, fontSize: '1.02rem', overflowWrap: 'anywhere' }}>
                    👤 {c.destinatario || 'Destinatário não informado'}
                  </p>
                  <p style={{ margin: '2px 0', fontWeight: 600, overflowWrap: 'anywhere' }}>
                    {c.tipo === 'saida' ? '🛒' : '💰'} {c.item || c.descricao || c.nome_arquivo}
                  </p>
                  <p style={{ margin: 0, fontWeight: 700 }}>
                    {c.tipo === 'entrada' ? '✅ Receita' : '🔴 Despesa'} • {brl(Number(c.valor))} • {formatarData(c.data)}
                  </p>
                  <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--muted)' }}>
                    Enviado por {c.registrado_por || 'diretoria'} em {formatarDataHora(c.criado_em)}
                    {c.tamanho_kb ? ` • ${c.tamanho_kb} KB${c.comprimido ? ' (baixa qualidade)' : ''}` : ''}
                  </p>
                  <div className="acoes" style={{ marginTop: 6 }}>
                    <a className="btn btn-primario" href={c.url} target="_blank" rel="noreferrer"
                      style={{ textDecoration: 'none', padding: '7px 12px', fontSize: '0.88rem' }}>👁️ Ver</a>
                    <Botao variante="secundario" onClick={() => baixar(c)}>⬇️ Baixar</Botao>
                    <Botao variante="fantasma" onClick={() => { setEditando(c); setDescricaoEdit(c.descricao ?? ''); setDestinatarioEdit(c.destinatario ?? ''); setItemEdit(c.item ?? ''); }}
                      style={{ color: 'var(--azul)', borderColor: 'var(--borda)' }}>✏️ Editar</Botao>
                    <Botao variante="perigo" onClick={() => setExcluindo(c)}>🗑️ Excluir</Botao>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {editando && (
        <Modal titulo="Editar comprovante" aoFechar={() => setEditando(null)}>
          <Campo rotulo="👤 Destinatário do valor" value={destinatarioEdit}
            onChange={(e) => setDestinatarioEdit(e.target.value)}
            placeholder="Quem recebeu / quem creditou" />
          <Campo rotulo={editando.tipo === 'saida' ? '🛒 O que foi comprado / pago' : '💰 O que foi creditado / recebido'}
            value={itemEdit} onChange={(e) => setItemEdit(e.target.value)}
            placeholder="Identificação da compra ou do crédito" />
          <p style={{ fontSize: '0.85rem', color: 'var(--muted)' }}>
            Só a identificação do arquivo muda — valor, data e o lançamento no caixa continuam como estão.
          </p>
          <div className="acoes">
            <Botao disabled={trabalhando} onClick={salvarEdicao}>{trabalhando ? 'Salvando…' : 'Salvar'}</Botao>
            <Botao variante="secundario" onClick={() => setEditando(null)}>Cancelar</Botao>
          </div>
        </Modal>
      )}
      {excluindo && (
        <Modal titulo="Excluir comprovante do arquivo?" aoFechar={() => setExcluindo(null)}>
          <p>
            Excluir <b>{excluindo.descricao || excluindo.nome_arquivo}</b> ({brl(Number(excluindo.valor))},
            {' '}{formatarData(excluindo.data)}) do arquivo? O lançamento no caixa <b>não</b> é apagado.
          </p>
          <div className="acoes">
            <Botao variante="perigo" disabled={trabalhando} onClick={excluir}>
              {trabalhando ? 'Excluindo…' : 'Sim, excluir anexo'}
            </Botao>
            <Botao variante="secundario" onClick={() => setExcluindo(null)}>Cancelar</Botao>
          </div>
        </Modal>
      )}
    </div>
  );
}

/* ------- Quem pode enviar (só Alex/master escolhe) ------- */

export function AcessoComprovantesAdmin({
  origem, aoAvisar, aoErro,
}: {
  origem: 'amarbn' | 'radio';
  aoAvisar: (t: string) => void;
  aoErro: (t: string) => void;
}) {
  const { sessao } = useAuth();
  const [aberto, setAberto] = useState(false);
  const [admins, setAdmins] = useState<AdminRow[]>([]);
  const [liberados, setLiberados] = useState<string[]>([]);
  const [salvando, setSalvando] = useState('');
  const nomeLado = origem === 'amarbn' ? 'caixa da AMARBN' : 'financeiro da Rádio';
  const nivelFinanceiro = origem === 'amarbn' ? 'financeiro' : 'financeiro_radio';
  const niveisRadio = ['diretoria_radio', 'financeiro_radio', 'apoiadores_radio'];

  async function carregar() {
    try {
      const [lista, acesso] = await Promise.all([listAdmins(), getAcessoComprovantes()]);
      setAdmins(lista.filter((a) => a.ativo && a.usuario_id
        && (origem === 'radio' ? niveisRadio.includes(a.nivel) || a.nivel === 'master' : !niveisRadio.includes(a.nivel))));
      setLiberados(acesso[origem]);
    } catch { aoErro('Não foi possível carregar a lista de diretores.'); }
  }
  useEffect(() => { if (aberto) carregar(); /* eslint-disable-next-line */ }, [aberto, origem]);

  if (sessao?.nivel !== 'master') return null;

  async function alternar(a: AdminRow, liberar: boolean) {
    if (!a.usuario_id) return;
    const novos = liberar
      ? [...new Set([...liberados, a.usuario_id])]
      : liberados.filter((id) => id !== a.usuario_id);
    setSalvando(a.id);
    try {
      await saveAcessoComprovantes(origem, novos);
      setLiberados(novos);
      aoAvisar(liberar
        ? `${a.nome} agora pode enviar comprovantes para o ${nomeLado}. ✅`
        : `${a.nome} não pode mais enviar comprovantes para o ${nomeLado}.`);
    } catch { aoErro('Não foi possível salvar o acesso.'); }
    finally { setSalvando(''); }
  }

  /* Compacto (Alex, 15/12/2026 22:58): só um botão discreto fechado;
   * a lista de diretores abre ao tocar, sem empurrar menu/histórico. */
  return (
    <div style={{ marginTop: 6 }}>
      <button
        type="button"
        onClick={() => setAberto((v) => !v)}
        aria-expanded={aberto}
        style={{
          cursor: 'pointer', borderRadius: 999, padding: '6px 12px',
          fontSize: '0.85rem', fontWeight: 600, lineHeight: 1.2,
          background: 'transparent', color: 'var(--muted)',
          border: '1px solid var(--borda, #ccc)',
        }}
      >
        ⚙️ Quem pode enviar comprovantes {aberto ? '▲' : '▼'}
      </button>
      {aberto && (
        <div style={{
          border: '1px solid var(--borda, #ddd)', borderRadius: 12,
          padding: 12, marginTop: 8,
        }}>
          <p style={{ marginTop: 0, fontSize: '0.9rem', color: 'var(--muted)' }}>
            Você escolhe quais diretores podem lançar comprovante direto no {nomeLado}.
            Liberar aqui <b>não</b> libera ver o financeiro inteiro — só enviar o comprovante
            e ver os que a própria pessoa enviou.
          </p>
        <div className="grade" style={{ gap: 8 }}>
          {admins.length === 0 && <p style={{ color: 'var(--muted)' }}>Nenhum diretor cadastrado neste lado.</p>}
          {admins.map((a) => {
            const automatico = a.nivel === 'master' || a.nivel === nivelFinanceiro;
            const marcado = automatico || (!!a.usuario_id && liberados.includes(a.usuario_id));
            return (
              <label key={a.id} style={{
                display: 'flex', gap: 10, alignItems: 'flex-start',
                border: '1px solid var(--borda)', borderRadius: 10, padding: 10,
                opacity: automatico ? 0.75 : 1,
              }}>
                <input
                  type="checkbox"
                  checked={marcado}
                  disabled={automatico || salvando === a.id}
                  onChange={(e) => alternar(a, e.target.checked)}
                  style={{ width: 24, height: 24, flexShrink: 0 }}
                />
                <span>
                  <b>{a.nome}</b>
                  <span style={{ display: 'block', fontSize: '0.83rem', color: 'var(--muted)' }}>
                    {rotuloNivel(a.nivel)}
                    {automatico ? ' • já tem acesso automático' : marcado ? ' • liberado por você' : ' • sem acesso'}
                  </span>
                </span>
              </label>
            );
          })}
        </div>
        </div>
      )}
    </div>
  );
}

/* ------- Seção completa: barra compacta + arquivo + acesso ------- */
/* Só aparece para quem pode enviar (master, financeiro do lado ou
 * diretor liberado por Alex). Barra discreta de uma linha, depois do
 * menu da diretoria e dentro do financeiro acima do histórico —
 * nunca gigante no topo cobrindo menu/lançamentos (Alex, 22:58). */

export function SecaoComprovante({
  origem, aoAvisar, aoErro, aoLancar, mostrarAcesso = true,
}: {
  origem: 'amarbn' | 'radio';
  aoAvisar: (t: string) => void;
  aoErro: (t: string) => void;
  aoLancar?: () => void;
  mostrarAcesso?: boolean;
}) {
  const { sessao } = useAuth();
  const [permitido, setPermitido] = useState<boolean | null>(null);

  useEffect(() => {
    let vivo = true;
    getAcessoComprovantes()
      .then((acesso) => {
        if (vivo) setPermitido(podeEnviarComprovante(sessao?.nivel, sessao?.usuarioId, origem, acesso[origem]));
      })
      .catch(() => {
        if (vivo) setPermitido(podeEnviarComprovante(sessao?.nivel, sessao?.usuarioId, origem, []));
      });
    return () => { vivo = false; };
  }, [origem, sessao?.nivel, sessao?.usuarioId]);

  if (!permitido) return null;
  return (
    <div>
      <EnviarComprovante origem={origem} aoAvisar={aoAvisar} aoErro={aoErro} aoLancar={aoLancar} />
      {mostrarAcesso && sessao?.nivel === 'master' && (
        <AcessoComprovantesAdmin origem={origem} aoAvisar={aoAvisar} aoErro={aoErro} />
      )}
    </div>
  );
}
