import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  editarDocumentoArquivado, excluirDocumentoArquivado, listAssociados,
  listDocumentosArquivados, listRadioColaboradores, listRecibos,
  listSolicitacoesContrato, listSolicitacoesDeclaracao, registrarDocumentoArquivado,
  ROTULOS_TIPO_DOCUMENTO,
  type Associado, type DocumentoArquivado, type OrigemDocumentoArquivo,
  type Recibo, type TipoDocumentoArquivo,
} from '../lib/db';
import { formatarDataHora } from '../lib/format';
import {
  gerarContratoVoluntarioPdf, gerarDeclaracaoAdimplenciaPdf,
  gerarDeclaracaoColaboradorPdf, gerarDeclaracaoVoluntarioPdf,
  gerarReciboDoacaoVoluntariaPdf, gerarReciboPdf, gerarReciboRemuneracaoOperadorPdf,
  type OpcoesPdfArquivo,
} from '../lib/pdf';
import { Botao, Campo, Cartao, Modal, SelectCampo } from './ui';
import { AceitesContratoAdmin } from './aceite-contrato';

/** Arquivo de documentos gerados (Alex, 14/12/2026): declarações,
 * contratos e recibos ficam arquivados para a diretoria baixar/imprimir
 * o documento físico quando precisar. O PDF é regerado do payload
 * guardado, reaproveitando a mesma assinatura digital/QR registrada. */

const TIPOS_POR_ORIGEM: Record<OrigemDocumentoArquivo, TipoDocumentoArquivo[]> = {
  amarbn: ['declaracao_adimplencia', 'recibo_associado'],
  radio: ['declaracao_colaborador', 'declaracao_voluntario', 'contrato_voluntario', 'recibo_doacao', 'recibo_remuneracao'],
};

function nomeArquivo(doc: DocumentoArquivado): string {
  const base = doc.titulo.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return `${base || 'documento'}.pdf`;
}

/** Regera o PDF do documento arquivado (sem arquivar de novo e sem
 * gerar assinatura nova). */
async function regerarPdf(doc: DocumentoArquivado): Promise<Blob> {
  const p = doc.payload as unknown;
  const opcoes: OpcoesPdfArquivo = {
    blob: true, naoArquivar: true, assinaturaId: doc.assinatura_id,
  };
  let blob: Blob | void;
  switch (doc.tipo) {
    case 'declaracao_colaborador': {
      const dados = { ...(p as object) } as Parameters<typeof gerarDeclaracaoColaboradorPdf>[0];
      if (!dados.cpf || !dados.cargo) {
        // Registro legado (aprovação antiga): completa CPF/cargo do cadastro.
        const colaboradores = await listRadioColaboradores('').catch(() => []);
        const c = colaboradores.find((x) => x.id === doc.pessoa_id || x.codigo === doc.identificacao);
        if (c) {
          dados.cpf = dados.cpf ?? c.cpf ?? null;
          dados.cargo = dados.cargo || c.cargo || 'Apresentador / Repórter / Comentarista';
          dados.dataInicio = dados.dataInicio ?? c.data_inicio ?? null;
        }
      }
      dados.cargo = dados.cargo || 'Apresentador / Repórter / Comentarista';
      blob = await gerarDeclaracaoColaboradorPdf(dados, opcoes);
      break;
    }
    case 'declaracao_voluntario':
      blob = await gerarDeclaracaoVoluntarioPdf(p as Parameters<typeof gerarDeclaracaoVoluntarioPdf>[0], opcoes);
      break;
    case 'contrato_voluntario':
      blob = await gerarContratoVoluntarioPdf(p as Parameters<typeof gerarContratoVoluntarioPdf>[0], false, opcoes);
      break;
    case 'declaracao_adimplencia': {
      const dados = p as unknown as { associado: Associado; config: Parameters<typeof gerarDeclaracaoAdimplenciaPdf>[1] };
      blob = await gerarDeclaracaoAdimplenciaPdf(dados.associado, dados.config, opcoes);
      break;
    }
    case 'recibo_associado': {
      const dados = p as unknown as { recibo: Recibo; associado: Associado };
      blob = await gerarReciboPdf(dados.recibo, dados.associado, opcoes);
      break;
    }
    case 'recibo_doacao':
      blob = await gerarReciboDoacaoVoluntariaPdf(p as Parameters<typeof gerarReciboDoacaoVoluntariaPdf>[0], false, opcoes);
      break;
    case 'recibo_remuneracao':
      blob = await gerarReciboRemuneracaoOperadorPdf(p as Parameters<typeof gerarReciboRemuneracaoOperadorPdf>[0], false, opcoes);
      break;
  }
  if (!blob) throw new Error('Não foi possível regerar o PDF deste documento.');
  return blob;
}

/** Traz para o arquivo o que já existia antes dele: declarações
 * aprovadas e contratos validados (rádio) e recibos emitidos (AMARBN).
 * Idempotente pela chave_unica — abrir a tela de novo não duplica. */
async function migrarLegado(origem: OrigemDocumentoArquivo): Promise<void> {
  if (origem === 'radio') {
    const [declaracoes, contratos, colaboradores] = await Promise.all([
      listSolicitacoesDeclaracao().catch(() => []),
      listSolicitacoesContrato().catch(() => []),
      listRadioColaboradores('').catch(() => []),
    ]);
    for (const s of declaracoes.filter((d) => d.status === 'aprovada')) {
      const c = colaboradores.find((x) => x.id === s.colaborador_id);
      await registrarDocumentoArquivado({
        chave_unica: `declaracao-colaborador-${s.id}`,
        tipo: 'declaracao_colaborador', origem: 'radio',
        titulo: `Declaração — ${s.nome}`, nome: s.nome, identificacao: s.codigo,
        pessoa_id: s.colaborador_id, gerado_em: s.decidido_em ?? s.solicitado_em,
        gerado_por: s.nome, aprovado_por: 'Diretoria da Rádio',
        payload: {
          nome: s.nome, cpf: c?.cpf ?? null, codigo: s.codigo,
          cargo: c?.cargo ?? 'Apresentador / Repórter / Comentarista',
          programa: s.programa, descricao: s.descricao, rg: s.rg, endereco: s.endereco,
          telefone: s.telefone, dataInicio: s.data_inicio ?? c?.data_inicio ?? null,
          cargaHoraria: s.carga_horaria,
          dataEmissao: (s.decidido_em ?? s.solicitado_em).slice(0, 10),
        },
      }).catch(() => undefined);
    }
    for (const s of contratos.filter((d) => d.status === 'validado')) {
      await registrarDocumentoArquivado({
        chave_unica: `contrato-voluntario-${s.id}`,
        tipo: 'contrato_voluntario', origem: 'radio',
        titulo: `Contrato de trabalho voluntário — ${s.nome}`, nome: s.nome,
        identificacao: s.codigo, pessoa_id: s.colaborador_id,
        gerado_em: s.decidido_em ?? s.solicitado_em,
        gerado_por: s.nome, aprovado_por: 'Diretoria da Rádio',
        payload: {
          nome: s.nome, cpf: s.cpf ?? null, codigo: s.codigo, cargo: s.cargo,
          programa: s.programa, descricao: s.descricao, rg: s.rg, endereco: s.endereco,
          telefone: s.telefone, dataInicio: s.data_inicio ?? null,
          cargaHoraria: s.carga_horaria,
          dataEmissao: (s.decidido_em ?? s.solicitado_em).slice(0, 10),
          assinaturaDataUrl: s.assinatura_url, selfieDataUrl: s.selfie_url,
        },
      }).catch(() => undefined);
    }
  } else {
    const [recibos, associados] = await Promise.all([
      listRecibos().catch(() => [] as Recibo[]),
      listAssociados().catch(() => [] as Associado[]),
    ]);
    for (const r of recibos) {
      const associado = r.associado ?? associados.find((a) => a.id === r.associado_id);
      if (!associado) continue;
      await registrarDocumentoArquivado({
        chave_unica: `recibo-associado-${r.id}`,
        tipo: 'recibo_associado', origem: 'amarbn',
        titulo: `Recibo nº ${String(r.numero).padStart(4, '0')} — ${associado.nome}`,
        nome: associado.nome, identificacao: associado.matricula, pessoa_id: associado.id,
        gerado_em: `${r.data_pagamento}T12:00:00`,
        gerado_por: r.responsavel ?? undefined,
        payload: { recibo: r, associado },
      }).catch(() => undefined);
    }
  }
}

export function ArquivoDocumentos({
  origem, podeEditar = true, aoAvisar, aoErro,
}: {
  origem: OrigemDocumentoArquivo;
  podeEditar?: boolean;
  aoAvisar: (t: string) => void;
  aoErro: (t: string) => void;
}) {
  const [lista, setLista] = useState<DocumentoArquivado[]>([]);
  const [busca, setBusca] = useState('');
  const [tipo, setTipo] = useState('');
  const [ano, setAno] = useState('');
  const [editando, setEditando] = useState<DocumentoArquivado | null>(null);
  const [excluindo, setExcluindo] = useState<DocumentoArquivado | null>(null);
  const [previa, setPrevia] = useState<{ doc: DocumentoArquivado; url: string } | null>(null);
  const [ocupado, setOcupado] = useState('');
  const iframeRef = useRef<HTMLIFrameElement>(null);

  async function carregar() {
    try {
      await migrarLegado(origem);
      setLista(await listDocumentosArquivados(origem));
    } catch (e) {
      aoErro(e instanceof Error ? e.message : 'Erro ao carregar o arquivo de documentos.');
    }
  }
  useEffect(() => { carregar(); /* eslint-disable-next-line */ }, [origem]);
  useEffect(() => () => { if (previa) URL.revokeObjectURL(previa.url); }, [previa]);

  const anos = useMemo(
    () => [...new Set(lista.map((d) => d.gerado_em.slice(0, 4)))].sort().reverse(),
    [lista],
  );
  const filtrada = lista.filter((d) => {
    if (tipo && d.tipo !== tipo) return false;
    if (ano && !d.gerado_em.startsWith(ano)) return false;
    const q = busca.trim().toLowerCase();
    if (q && !`${d.nome} ${d.identificacao} ${d.titulo}`.toLowerCase().includes(q)) return false;
    return true;
  });

  async function comPdf(doc: DocumentoArquivado, acao: (blob: Blob) => Promise<void> | void) {
    setOcupado(doc.id);
    try {
      await acao(await regerarPdf(doc));
    } catch (e) {
      aoErro(e instanceof Error ? e.message : 'Não foi possível gerar o PDF.');
    } finally {
      setOcupado('');
    }
  }

  const baixar = (doc: DocumentoArquivado) => comPdf(doc, (blob) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = nomeArquivo(doc); a.click();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    aoAvisar(`PDF de "${doc.titulo}" baixado.`);
  });

  const verPrevia = (doc: DocumentoArquivado) => comPdf(doc, (blob) => {
    setPrevia({ doc, url: URL.createObjectURL(blob) });
  });

  const compartilhar = (doc: DocumentoArquivado) => comPdf(doc, async (blob) => {
    const file = new File([blob], nomeArquivo(doc), { type: 'application/pdf' });
    const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
    if (nav.canShare?.({ files: [file] })) {
      try { await nav.share({ files: [file], title: doc.titulo }); return; }
      catch { /* cai para baixar + WhatsApp */ }
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = nomeArquivo(doc); a.click();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    window.open(`https://wa.me/?text=${encodeURIComponent(`${doc.titulo} — ${origem === 'radio' ? 'Rádio Nordeste FM 104,9' : 'AMARBN'} (PDF baixado neste aparelho, anexe na conversa).`)}`, '_blank');
  });

  async function salvarEdicao(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!editando) return;
    const fd = new FormData(e.currentTarget);
    try {
      await editarDocumentoArquivado(editando.id, {
        titulo: String(fd.get('titulo') || '').trim(),
        nome: String(fd.get('nome') || '').trim(),
        gerado_por: String(fd.get('gerado_por') || '').trim() || undefined,
        observacao: String(fd.get('observacao') || '').trim() || undefined,
      });
      aoAvisar('Registro do arquivo atualizado.');
      setEditando(null);
      await carregar();
    } catch (err) {
      aoErro(err instanceof Error ? err.message : 'Erro ao editar o registro.');
    }
  }

  async function excluir() {
    if (!excluindo) return;
    try {
      await excluirDocumentoArquivado(excluindo.id);
      aoAvisar('Documento removido do arquivo.');
      setExcluindo(null);
      await carregar();
    } catch (e) {
      aoErro(e instanceof Error ? e.message : 'Erro ao excluir do arquivo.');
    }
  }

  return (
    <>
    <Cartao titulo={`Arquivo de documentos — ${origem === 'radio' ? 'Rádio Nordeste FM 104,9' : 'AMARBN'}`}>
      <p style={{ marginTop: 0, color: 'var(--muted)', fontSize: '0.9rem' }}>
        Declarações, contratos e recibos gerados ficam arquivados aqui para baixar
        ou imprimir o documento físico quando precisar. O PDF é regerado com a
        mesma assinatura digital e o mesmo QR Code de verificação.
      </p>
      <div className="form-linha">
        <Campo
          name="buscaArquivo" rotulo="Buscar por nome, matrícula/código"
          value={busca} onChange={(e) => setBusca(e.target.value)}
          placeholder="Ex.: Maria"
        />
        <SelectCampo rotulo="Tipo de documento" value={tipo} onChange={(e) => setTipo(e.target.value)}>
          <option value="">Todos os tipos</option>
          {TIPOS_POR_ORIGEM[origem].map((t) => (
            <option key={t} value={t}>{ROTULOS_TIPO_DOCUMENTO[t]}</option>
          ))}
        </SelectCampo>
        <SelectCampo rotulo="Ano" value={ano} onChange={(e) => setAno(e.target.value)}>
          <option value="">Todos os anos</option>
          {anos.map((a) => <option key={a} value={a}>{a}</option>)}
        </SelectCampo>
      </div>
      {filtrada.length === 0 && <p>Nenhum documento arquivado{busca || tipo || ano ? ' com esses filtros' : ' ainda'}.</p>}
      {filtrada.map((d) => (
        <div key={d.id} style={{ borderTop: '1px solid var(--borda)', padding: '10px 0' }}>
          <p style={{ margin: '0 0 4px' }}>
            <b>{d.titulo}</b><br />
            <span style={{ color: 'var(--muted)', fontSize: '0.85rem' }}>
              {ROTULOS_TIPO_DOCUMENTO[d.tipo]} • {d.nome} ({d.identificacao}) •{' '}
              Gerado em {formatarDataHora(d.gerado_em)}
              {d.gerado_por ? ` • Por ${d.gerado_por}` : ''}
              {d.aprovado_por ? ` • Aprovado por ${d.aprovado_por}` : ''}
              {d.assinatura_id ? ` • Assinatura ${d.assinatura_id}` : ''}
              {d.observacao ? <><br />{d.observacao}</> : null}
            </span>
          </p>
          <div className="acoes">
            <Botao disabled={ocupado === d.id} onClick={() => baixar(d)}>
              {ocupado === d.id ? 'Gerando…' : '⬇️ Baixar PDF'}
            </Botao>
            <Botao variante="secundario" disabled={ocupado === d.id} onClick={() => verPrevia(d)}>
              🖨️ Prévia / Imprimir
            </Botao>
            <Botao variante="secundario" disabled={ocupado === d.id} onClick={() => compartilhar(d)}>
              Compartilhar no WhatsApp
            </Botao>
            {podeEditar && (
              <>
                <Botao variante="secundario" onClick={() => setEditando(d)}>Editar</Botao>
                <Botao variante="perigo" onClick={() => setExcluindo(d)}>Excluir</Botao>
              </>
            )}
          </div>
        </div>
      ))}

      {previa && (
        <Modal titulo={`Prévia — ${previa.doc.titulo}`} aoFechar={() => setPrevia(null)}>
          <iframe
            ref={iframeRef}
            title={previa.doc.titulo}
            src={previa.url}
            style={{ width: '100%', height: '65vh', border: '1px solid var(--borda)', borderRadius: 8 }}
          />
          <div className="acoes" style={{ marginTop: 12 }}>
            <Botao onClick={() => {
              try {
                iframeRef.current?.contentWindow?.focus();
                iframeRef.current?.contentWindow?.print();
              } catch {
                window.open(previa.url, '_blank');
              }
            }}>
              🖨️ Imprimir
            </Botao>
            <Botao variante="secundario" onClick={() => baixar(previa.doc)}>⬇️ Baixar PDF</Botao>
            <Botao variante="secundario" onClick={() => setPrevia(null)}>Fechar</Botao>
          </div>
          <p style={{ color: 'var(--muted)', fontSize: '0.85rem' }}>
            Se o celular não imprimir direto da prévia, baixe o PDF e imprima a partir dele.
          </p>
        </Modal>
      )}

      {editando && (
        <Modal titulo={`Editar registro — ${editando.nome}`} aoFechar={() => setEditando(null)}>
          <form key={editando.id} onSubmit={salvarEdicao}>
            <Campo name="titulo" required rotulo="Título do documento" defaultValue={editando.titulo} />
            <Campo name="nome" required rotulo="Nome da pessoa" defaultValue={editando.nome} />
            <Campo name="gerado_por" rotulo="Gerado por" defaultValue={editando.gerado_por ?? ''} />
            <Campo name="observacao" rotulo="Observação" defaultValue={editando.observacao ?? ''} />
            <p style={{ color: 'var(--muted)', fontSize: '0.85rem' }}>
              Editar aqui muda só o registro do arquivo — o conteúdo do PDF continua o documento original.
            </p>
            <div className="acoes">
              <Botao type="submit">Salvar</Botao>
              <Botao type="button" variante="secundario" onClick={() => setEditando(null)}>Cancelar</Botao>
            </div>
          </form>
        </Modal>
      )}

      {excluindo && (
        <Modal titulo="Excluir do arquivo?" aoFechar={() => setExcluindo(null)}>
          <p>
            Remover <b>{excluindo.titulo}</b> do arquivo de documentos? O registro
            some da lista e o PDF não poderá mais ser regerado por aqui.
          </p>
          <div className="acoes">
            <Botao variante="perigo" onClick={excluir}>Excluir</Botao>
            <Botao variante="secundario" onClick={() => setExcluindo(null)}>Cancelar</Botao>
          </div>
        </Modal>
      )}
    </Cartao>
    <AceitesContratoAdmin origem={origem} podeEditar={podeEditar} aoAvisar={aoAvisar} aoErro={aoErro} />
    </>
  );
}