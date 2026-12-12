import { useEffect, useState } from 'react';
import {
  deleteNoticia, listNoticiasDoAutor, saveNoticia, type Noticia,
} from '../lib/db';
import { formatarData } from '../lib/format';
import { Botao, Campo, Cartao, Aviso, Modal } from './ui';

/**
 * Enviar notícia: associados e colaboradores colaboram publicando notícias
 * no carrossel da página inicial (associação e rádio). A notícia entra no
 * ar na hora, registrada com o PRIMEIRO NOME de quem publicou. A diretoria
 * pode ocultar ou excluir qualquer notícia na aba Notícias.
 */
export function EnviarNoticia({ nome, autorRef }: { nome: string; autorRef: string }) {
  const primeiroNome = nome.trim().split(/\s+/)[0] || nome;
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
          texto={`Publique apenas notícias importantes e relevantes para a AMARBN e para a Rádio Nordeste FM 104,9. A notícia aparece no carrossel da página inicial registrada com o seu primeiro nome (${primeiroNome}). Notícias fora desse padrão poderão ser removidas pela diretoria.`}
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
              if (editando) {
                // Editar mantém a situação (publicada/oculta) como está.
                await saveNoticia({
                  id: editando.id,
                  titulo: String(fd.get('titulo')),
                  texto: String(fd.get('texto')),
                  link: String(fd.get('link') || '') || null,
                });
              } else {
                await saveNoticia({
                  titulo: String(fd.get('titulo')),
                  texto: String(fd.get('texto')),
                  link: String(fd.get('link') || '') || null,
                  data_publicacao: hoje,
                  ativo: true,
                  autor: primeiroNome,
                  autor_ref: autorRef,
                });
              }
              form.reset();
              setEditando(null);
              await carregar();
              setOk(
                editando
                  ? 'Notícia atualizada.'
                  : 'Notícia publicada! Ela já aparece no carrossel da página inicial.',
              );
            } catch (err) {
              setErro(err instanceof Error ? err.message : 'Não foi possível publicar a notícia.');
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
          <Campo
            name="link"
            rotulo="Link (opcional — abre em “Saiba mais”)"
            placeholder="https://…"
            defaultValue={editando?.link ?? ''}
          />
          <div className="botoes">
            {editando && (
              <Botao type="button" variante="secundario" onClick={() => setEditando(null)}>
                Cancelar edição
              </Botao>
            )}
            <Botao disabled={salvando}>
              {salvando ? 'Publicando…' : editando ? 'Salvar alterações' : 'Publicar notícia'}
            </Botao>
          </div>
        </form>
      </Cartao>

      <Cartao titulo="Minhas notícias">
        {lista.length === 0 ? (
          <p>Você ainda não publicou nenhuma notícia.</p>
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
                    <td>{n.ativo ? 'publicada' : 'oculta'}</td>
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
