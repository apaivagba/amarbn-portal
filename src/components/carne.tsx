import { useEffect, useState } from 'react';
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

/** Capa compacta da folha A4 do carnê (Alex, 14/12/2026). */
export interface CapaCarne {
  logoSrc: string;
  logoAlt: string;
  titulo: string;
  /** Nome + matrícula/código, ano, valor mensal, vencimento etc. */
  linhas: string[];
}

/** Máximo de parcelas numa folha A4: grade 2 colunas x 6 linhas. */
export const MAX_PARCELAS_FOLHA = 12;

/**
 * Uma ficha compacta do carnê na folha A4 (grade 2x6): competência,
 * vencimento, valor, QR Pix e código copia e cola em fonte pequena.
 * Tamanhos em cqw (proporcionais à largura da folha) — ver .folha-a4
 * em src/index.css. Linhas tracejadas = corte.
 */
export function FichaCarne(props: FichaCarneProps) {
  const {
    beneficiarioNome, beneficiarioDoc, sacadoNome, sacadoId,
    competencia, vencimento, valor, situacao, qr, payload, chaveConfigurada,
  } = props;
  return (
    <div className="ficha-carne-a4">
      <div className="ficha-carne-topo">
        <b>{competenciaLabel(competencia)}</b>
        <span>Venc. {formatarData(vencimento)}{situacao === 'atrasado' ? ' • atrasado' : ''}</span>
        <b className="ficha-carne-valor">{brl(valor)}</b>
      </div>
      <div className="ficha-carne-quem">
        {sacadoNome} — {sacadoId} • {beneficiarioNome}
        {beneficiarioDoc ? ` — ${beneficiarioDoc}` : ''}
      </div>
      {chaveConfigurada ? (
        <div className="ficha-carne-pix">
          {qr
            ? <img src={qr} alt="QR Code Pix" className="ficha-carne-qr" />
            : <div className="ficha-carne-qr ficha-carne-sem-qr">Pix</div>}
          <div className="ficha-carne-codigo">
            <b>Contribuição via Pix — leia o QR Code ou copie o código:</b>
            <code>{payload}</code>
          </div>
        </div>
      ) : (
        <p className="ficha-carne-sem-chave">
          Chave Pix não configurada — pague na sede ou procure a administração.
        </p>
      )}
    </div>
  );
}

/**
 * Prévia do carnê em UMA folha A4 (Alex, 14/12/2026): capa compacta no
 * topo + grade 2x6 com todas as parcelas pendentes do ano (até 12).
 * Na tela a folha é proporcional (largura da tela, altura A4); imprimir
 * sai só a folha (@page A4, margens pequenas) e o PDF tem o mesmo layout
 * numa página só. Com mais de 12 pendentes, entram as 12 mais antigas
 * (ano selecionado) e a pessoa é avisada — nunca quebra em 2 folhas
 * sem avisar.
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
  capa: CapaCarne;
  fichas: FichaCarneProps[];
  totalPendente: number;
  aoBaixarPdf: () => Promise<void>;
  aoFechar: () => void;
}) {
  const [gerando, setGerando] = useState(false);
  const [erro, setErro] = useState('');
  const [ok, setOk] = useState('');

  const ordenadas = [...fichas].sort((a, b) => a.competencia.localeCompare(b.competencia));
  const naFolha = ordenadas.slice(0, MAX_PARCELAS_FOLHA);
  const foraDaFolha = ordenadas.length - naFolha.length;
  const totalFolha = naFolha.reduce((s, f) => s + f.valor, 0);

  async function baixarPdf() {
    setGerando(true);
    setErro('');
    setOk('');
    try {
      await aoBaixarPdf();
      setOk('PDF do carnê gerado com sucesso, em uma folha A4. Verifique a pasta de downloads do aparelho.');
    } catch (e) {
      setErro(
        e instanceof Error && e.message
          ? `Não foi possível gerar o PDF: ${e.message}`
          : 'Não foi possível gerar o PDF do carnê. Tente novamente; persistindo a dificuldade, utilize a opção de impressão ou entre em contato com a administração.',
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
      setErro('A impressão direta não foi aberta neste aparelho. Utilize a opção "Baixar carnê em PDF" e imprima o arquivo gerado.');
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
        Confira abaixo a folha A4 como ela vai sair: capa + todas as parcelas
        do ano numa folha só. Recorte nas linhas tracejadas. Quando estiver
        tudo certo, baixe o PDF ou imprima.
      </p>
      {foraDaFolha > 0 && (
        <div className="nao-imprimir">
          <Aviso
            tipo="info"
            texto={`⚠️ Você tem ${ordenadas.length} parcelas pendentes. Nesta folha A4 entram as ${naFolha.length} mais antigas; as outras ${foraDaFolha} ficam para a próxima folha (gere novamente depois de pagar estas ou procure a administração).`}
          />
        </div>
      )}
      {erro && <div className="nao-imprimir"><Aviso tipo="erro" texto={erro} /></div>}
      {ok && <div className="nao-imprimir"><Aviso tipo="sucesso" texto={ok} /></div>}
      {botoes}
      <div className="impressao impressao-folha-a4" style={{ marginTop: 12 }}>
        <div className="folha-a4">
          <div className="capa-carne-a4">
            <img src={capa.logoSrc} alt={capa.logoAlt} className="capa-carne-logo" />
            <div className="capa-carne-texto">
              <div className="capa-carne-titulo">{capa.titulo}</div>
              {capa.linhas.map((l) => (
                <div key={l} className="capa-carne-linha">{l}</div>
              ))}
            </div>
            <div className="capa-carne-total">
              <span>Total pendente{foraDaFolha > 0 ? ' nesta folha' : ''}</span>
              <b>{brl(foraDaFolha > 0 ? totalFolha : totalPendente)}</b>
            </div>
          </div>
          <div className="grade-carne-a4">
            {naFolha.map((f) => (
              <FichaCarne key={f.competencia} {...f} />
            ))}
          </div>
          <div className="rodape-carne-a4">
            Emitido em {formatarData(new Date().toISOString().slice(0, 10))}
            {foraDaFolha > 0
              ? ` • Mostrando ${naFolha.length} de ${ordenadas.length} parcelas pendentes (as mais antigas)`
              : ` • ${naFolha.length} parcela(s) pendente(s)`}
            {' '}• Pague com Pix pelo QR Code de cada ficha e confirme o pagamento no aplicativo.
          </div>
        </div>
      </div>
      {botoes}
    </Modal>
  );
}
