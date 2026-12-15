import { useState } from 'react';
import {
  saveLancamentoAmarbn, saveRadioLancamento, uploadComprovante, vincularComprovante,
} from '../lib/db';
import { useAuth } from '../lib/auth';
import { Botao, Campo, Cartao, SelectCampo } from './ui';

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
  // Descrição: linha com pagador/recebedor/favorecido ou primeira linha útil.
  const linhas = texto.split(/\n+/).map((l) => l.trim()).filter((l) => l.length > 3);
  const linhaNome = linhas.find((l) => /(pagador|recebedor|favorecido|beneficiario|nome|de:|para:)/i.test(semAcento(l)));
  const descricao = (linhaNome || linhas[0] || '').replace(/\s+/g, ' ').slice(0, 90);
  return {
    tipo,
    valor: valor ? valor.toFixed(2).replace('.', ',') : '',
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
    && dados.descricao.trim().length > 2 && valorNum > 0 && !lancando;

  async function confirmarELancar() {
    if (!arquivo || !dados || !podeLancar) return;
    setLancando(true);
    try {
      const data = `${dados.ano}-${dados.mes.padStart(2, '0')}-${dados.dia.padStart(2, '0')}`;
      const url = await uploadComprovante(origem, arquivo);
      let lancamentoId = '';
      if (origem === 'amarbn') {
        const l = await saveLancamentoAmarbn({
          tipo: dados.tipo, descricao: dados.descricao.trim(),
          categoria: dados.categoria.trim() || undefined,
          valor: valorNum, data, registrado_por: sessao?.nome ?? 'Diretoria',
        });
        lancamentoId = l.id;
      } else {
        const l = await saveRadioLancamento({
          tipo: dados.tipo, descricao: dados.descricao.trim(),
          categoria: dados.categoria.trim() || null,
          valor: valorNum, data,
          referencia: 'Comprovante anexado',
          registrado_por: sessao?.nome ?? 'Diretoria da Rádio',
        });
        lancamentoId = l.id;
      }
      await vincularComprovante({
        origem, lancamento_id: lancamentoId, url,
        nome_arquivo: arquivo.name, tipo: dados.tipo, valor: valorNum, data,
        registrado_por: sessao?.nome ?? undefined,
      });
      aoAvisar(`${dados.tipo === 'entrada' ? 'Receita' : 'Despesa'} lançada no ${nomeLado} com o comprovante anexado. ✅`);
      setArquivo(null); setDados(null); setPrevia(''); setDataConfirmada(false);
      aoLancar?.();
    } catch (e) {
      aoErro(e instanceof Error ? e.message : 'Não foi possível lançar. Confira os dados e tente de novo.');
    } finally { setLancando(false); }
  }

  return (
    <Cartao titulo="🧾 Enviar comprovante de receita ou despesa">
      <p style={{ marginTop: 0, fontSize: '0.9rem', color: 'var(--muted)' }}>
        Envie a foto ou o PDF do comprovante: o sistema identifica se é <b>receita</b> ou{' '}
        <b>despesa</b>, o valor e a descrição. Você confere tudo e <b>confirma o dia, o mês
        e o ano</b> antes de lançar no {nomeLado} — nada entra sem a sua confirmação.
      </p>
      <div className="campo">
        <span>Comprovante</span>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <label className="btn btn-primario" style={{ flex: '1 1 150px', textAlign: 'center', cursor: 'pointer' }}>
            📷 Tirar foto com a câmera
            <input
              type="file"
              accept="image/*"
              capture="environment"
              style={{ display: 'none' }}
              onChange={(e) => { aoEscolher(e.target.files?.[0] ?? null); e.target.value = ''; }}
            />
          </label>
          <label className="btn btn-secundario" style={{ flex: '1 1 150px', textAlign: 'center', cursor: 'pointer' }}>
            🖼️ Buscar na galeria / arquivo
            <input
              type="file"
              accept="image/*,application/pdf"
              style={{ display: 'none' }}
              onChange={(e) => { aoEscolher(e.target.files?.[0] ?? null); e.target.value = ''; }}
            />
          </label>
        </div>
        <small style={{ color: 'var(--muted)' }}>Foto tirada na hora, imagem da galeria ou PDF.</small>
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
          <div className="form-linha">
            <SelectCampo rotulo="Tipo" value={dados.tipo}
              onChange={(e) => setDados({ ...dados, tipo: e.target.value as 'entrada' | 'saida' })}>
              <option value="entrada">Receita (entrada)</option>
              <option value="saida">Despesa (saída)</option>
            </SelectCampo>
            <Campo rotulo="Valor (R$)" inputMode="decimal" value={dados.valor}
              onChange={(e) => setDados({ ...dados, valor: e.target.value })} placeholder="Ex.: 150,00" />
            <Campo rotulo="Descrição" value={dados.descricao}
              onChange={(e) => setDados({ ...dados, descricao: e.target.value })}
              placeholder="Ex.: Pix recebido / energia elétrica" />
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
                que tipo, valor e descrição estão certos.
              </span>
            </label>
          </div>

          <div className="acoes" style={{ marginTop: 12 }}>
            <Botao disabled={!podeLancar} onClick={confirmarELancar}>
              {lancando ? 'Lançando…' : `Confirmar e lançar no ${nomeLado}`}
            </Botao>
            <Botao variante="secundario" onClick={() => { setArquivo(null); setDados(null); setPrevia(''); setDataConfirmada(false); }}>
              Cancelar
            </Botao>
          </div>
          {!dataConfirmada && (
            <p style={{ fontSize: '0.85rem', color: 'var(--muted)' }}>
              O botão de lançar só libera depois de confirmar a data acima.
            </p>
          )}
        </>
      )}
    </Cartao>
  );
}
