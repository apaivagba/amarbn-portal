import { useEffect, useState } from 'react';
import {
  deleteNoticia, listNoticiasDoAutor, saveNoticia, uploadFoto, type Noticia,
} from '../lib/db';
import { formatarData } from '../lib/format';
import { Botao, Campo, Cartao, Aviso, Modal } from './ui';

/**
 * Enviar notícia (Alex, 14/12/2026): associados e colaboradores enviam a
 * matéria com imagem anexada, fonte da imagem e fonte da notícia
 * obrigatórias, assinada por quem enviou como responsável pela matéria.
 * A matéria aguarda aprovação da diretoria/administração; aprovada, é
 * publicada no portal (carrossel da inicial e Portal de Notícias da
 * Rádio Nordeste FM). A diretoria aprova, edita ou exclui na aba Notícias.
 */
export function EnviarNoticia({ nome, autorRef }: { nome: string; autorRef: string }) {
  const [lista, setLista] = useState<Noticia[]>([]);
  const [editando, setEditando] = useState<Noticia | null>(null);
  const [excluindo, setExcluindo] = useState<Noticia | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [apagando, setApagando] = useState(false);
  const [ok, setOk] = useState('');
  const [erro, setErro] = useState('');

  async function carregar() {
    try {
      setLista(await listNoticiasDoAutor(autorRef));
    } catch {
      /* lista vazia se a migração do autor ainda não foi rodada */
    }
  }
  useEffect(() => {
    carregar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autorRef]);

  const hoje = new Date().toISOString().slice(0, 10);

  return (
    <div className="grade">
      <Cartao titulo={editando ? 'Editar notícia' : 'Enviar notícia'}>
        <Aviso
          tipo="info"
          texto={`Envie somente matérias relevantes para a AMARBN e para a Rádio Nordeste FM 104,9, acompanhadas de imagem, crédito da imagem e fonte da informação. A publicação está sujeita à aprovação da diretoria e será assinada por ${nome}, responsável pelo conteúdo enviado.`}
        />
        {ok && <Aviso tipo="sucesso" texto={ok} />}
        {erro && <Aviso tipo="erro" texto={erro} />}
        <form
          key={editando ? `editar-${editando.id}` : 'nova'}
          onSubmit={async (e) => {
            e.preventDefault();
            setSalvando(true);
            setOk('');
            setErro('');
            try {
              const form = e.currentTarget as HTMLFormElement;
              const fd = new FormData(form);
              const fonteNoticia = String(fd.get('fonteNoticia') || '').trim();
              const fonteImagem = String(fd.get('fonteImagem') || '').trim();
              const arquivo = fd.get('imagem') as File | null;
              const temImagemNova = !!arquivo && arquivo.size > 0;
              if (!fonteNoticia) throw new Error('Informe a fonte da notícia: de onde você buscou essa informação.');
              if (temImagemNova && !fonteImagem) throw new Error('Informe a fonte da imagem: de onde a imagem foi tirada.');
              let textoBase = String(fd.get('texto')).trim()
                .replace(/^\[img:[^\]]+\]\s*/, '')
                .replace(/\n*Fonte:.*$/s, '');
              let marcadorImg = '';
              if (temImagemNova) {
                const url = await uploadFoto(autorRef, arquivo as File);
                marcadorImg = `[img:${url}] `;
              } else if (editando) {
                const m = (editando.texto ?? '').match(/^\[img:[^\]]+\]\s*/);
                marcadorImg = m ? m[0] : '';
                if (marcadorImg && !fonteImagem) throw new Error('Informe a fonte da imagem: de onde a imagem foi tirada.');
              }
              const textoFinal = `${marcadorImg}${textoBase}\n\nFonte: ${fonteNoticia}` +
                (fonteImagem ? `\nImagem: ${fonteImagem}` : '') +
                `\n\nMatéria de ${nome} (responsável pela matéria)`;
              if (editando) {
                await saveNoticia({
                  id: editando.id,
                  titulo: String(fd.get('titulo')),
                  texto: textoFinal,
                  link: String(fd.get('link') || '') || null,
                  autor: nome,
                });
              } else {
                await saveNoticia({
                  titulo: String(fd.get('titulo')),
                  texto: textoFinal,
                  link: String(fd.get('link') || '') || null,
                  data_publicacao: hoje,
                  ativo: false,
                  autor: nome,
                  autor_ref: autorRef,
                });
              }
              form.reset();
              setEditando(null);
              await carregar();
              setOk(
                editando
                  ? 'Notícia atualizada.'
                  : 'Matéria enviada! Ela aguarda a aprovação da diretoria para ser publicada no portal.',
              );
            } catch (err) {
              setErro(err instanceof Error ? err.message : 'Não foi possível enviar a matéria.');
            } finally {
              setSalvando(false);
            }
          }}
        >
          <Campo name="titulo" required rotulo="Título da notícia" defaultValue={editando?.titulo ?? ''} />
          <div className="campo">
            <label>Texto da notícia</label>
            <textarea name="texto" required defaultValue={editando?.texto ?? ''} />
          </div>
          <div className="campo">
            <label>Imagem da notícia (anexar foto)</label>
            <input name="imagem" type="file" accept="image/*" />
            <span style={{ color: 'var(--muted)', fontSize: '0.85rem' }}>
              {editando ? 'Envie outra imagem só se quiser trocar a atual. ' : ''}
              A imagem aparece na notícia publicada.
            </span>
          </div>
          <Campo
            name="fonteImagem"
            rotulo="Fonte da imagem (de onde a imagem foi tirada) — obrigatória ao anexar"
            placeholder="Ex.: Prefeitura de Guarabira / foto de João Silva"
          />
          <Campo
            name="fonteNoticia"
            required
            rotulo="Fonte da notícia (de onde você buscou essa informação)"
            placeholder="Ex.: Governo da Paraíba / assessoria da AMARBN"
          />
          <Campo
            name="link"
            rotulo="Link da fonte (opcional — abre em “Saiba mais”)"
            placeholder="https://…"
            defaultValue={editando?.link ?? ''}
          />
          <p style={{ fontSize: '0.9rem', color: 'var(--muted)' }}>
            A matéria sai assinada: <b>Matéria de {nome} (responsável pela matéria)</b>.
          </p>
          <div className="botoes">
            {editando && (
              <Botao type="button" variante="secundario" onClick={() => setEditando(null)}>
                Cancelar edição
              </Botao>
            )}
            <Botao disabled={salvando}>
              {salvando ? 'Enviando…' : editando ? 'Salvar alterações' : 'Enviar para aprovação da diretoria'}
            </Botao>
          </div>
        </form>
      </Cartao>

      <Cartao titulo="Minhas notícias">
        {lista.length === 0 ? (
          <p>Você ainda não enviou nenhuma matéria.</p>
        ) : (
          <div className="tabela-wrap">
            <table className="tabela">
              <thead>
                <tr><th>Data</th><th>Título</th><th>Situação</th><th></th></tr>
              </thead>
              <tbody>
                {lista.map((n) => (
                  <tr key={n.id}>
                    <td>{formatarData(n.data_publicacao)}</td>
                    <td>{n.titulo}</td>
                    <td>{n.ativo ? 'publicada' : 'aguardando aprovação da diretoria'}</td>
                    <td>
                      <button className="btn btn-fantasma-escuro" onClick={() => setEditando(n)}>Editar</button>{' '}
                      <button className="btn btn-perigo" onClick={() => setExcluindo(n)}>Excluir</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Cartao>

      {excluindo && (
        <Modal titulo="Excluir notícia?" aoFechar={() => setExcluindo(null)}>
          <p>
            A notícia <strong>{excluindo.titulo}</strong> será excluída do carrossel da página
            inicial. Não é possível desfazer.
          </p>
          <div className="botoes">
            <Botao variante="secundario" onClick={() => setExcluindo(null)}>Cancelar</Botao>
            <button
              className="btn btn-perigo"
              disabled={apagando}
              onClick={async () => {
                const alvo = excluindo;
                setApagando(true);
                try {
                  await deleteNoticia(alvo.id);
                  setExcluindo(null);
                  await carregar();
                  setOk('Notícia excluída com sucesso.');
                } catch (err) {
                  setErro(err instanceof Error ? err.message : 'Erro ao excluir notícia.');
                } finally {
                  setApagando(false);
                }
              }}
            >
              {apagando ? 'Excluindo…' : 'Excluir definitivamente'}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
