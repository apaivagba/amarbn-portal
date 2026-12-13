import { useEffect, useMemo, useState } from 'react';
import { listTodasNoticias, type Noticia } from '../lib/db';
import { formatarData } from '../lib/format';

/** Categorias do Portal de Notícias da Rádio Nordeste FM. */
export const CATEGORIAS_NOTICIA = [
  'Cidade',
  'Saúde',
  'Educação',
  'Social',
  'Agricultura',
  'Empregos e Concursos',
  'Tecnologia',
  'Esporte',
  'AMARBN',
  'Geral',
] as const;

const PALAVRAS: Record<string, string[]> = {
  Saúde: ['saúde', 'saude', 'vacina', 'hospital', 'ubs', 'samu', 'mutirão de saúde', 'atendimento médico', 'castração', 'saúde pet', 'dengue', 'gripe'],
  Educação: ['curso', 'escola', 'matrícula', 'matricula', 'educação', 'educacao', 'ifpb', 'universidade', 'bolsa de estudo', 'enem', 'aula'],
  Social: ['cadúnico', 'cadunico', 'bolsa família', 'bolsa familia', 'benefício', 'beneficio', 'assistência social', 'assistencia social', 'cras', 'documento gratuito', 'tarifa social', 'auxílio', 'auxilio'],
  Agricultura: ['agricultura', 'agricultor', 'rural', 'safra', 'plantio', 'feira livre', 'produtor', 'irrigação', 'irrigacao', 'estiagem', 'chuva'],
  'Empregos e Concursos': ['concurso', 'emprego', 'vaga', 'vagas', 'processo seletivo', 'contratação', 'contratacao', 'trabalho'],
  Tecnologia: ['tecnologia', 'internet', 'aplicativo', 'app', 'digital', 'computador', 'informática', 'informatica', 'portal', 'online'],
  Esporte: ['esporte', 'futebol', 'campeonato', 'jogo', 'torneio', 'atleta', 'corrida'],
  AMARBN: ['amarbn', 'associado', 'associação', 'associacao', 'carteirinha', 'crachá', 'cracha', 'rádio nordeste', 'radio nordeste'],
  Cidade: ['guarabira', 'prefeitura', 'bairro', 'rua', 'praça', 'praca', 'obra', 'trânsito', 'transito', 'câmara', 'camara'],
};

/** Categoria da notícia: usa a gravada, se houver; senão, deduz do título
 * e do texto (as notícias antigas não têm categoria gravada). */
export function categoriaDaNoticia(n: Noticia): string {
  if (n.categoria && (CATEGORIAS_NOTICIA as readonly string[]).includes(n.categoria)) {
    return n.categoria;
  }
  const texto = `${n.titulo} ${n.texto ?? ''}`.toLowerCase();
  for (const [categoria, palavras] of Object.entries(PALAVRAS)) {
    if (palavras.some((p) => texto.includes(p))) return categoria;
  }
  return 'Geral';
}

/**
 * Portal de Notícias da Rádio Nordeste FM 104,9 — página separada dentro
 * do aplicativo da AMARBN, com a logomarca da rádio, as notícias
 * separadas por categoria e todas as já publicadas.
 */
export default function PortalNoticias({ aoVoltar }: { aoVoltar: () => void }) {
  const [noticias, setNoticias] = useState<Noticia[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState('');
  const [categoria, setCategoria] = useState<string>('Todas');
  const [busca, setBusca] = useState('');
  const [aberta, setAberta] = useState<Noticia | null>(null);

  useEffect(() => {
    listTodasNoticias()
      .then((n) => { setNoticias(n); setCarregando(false); })
      .catch(() => { setErro('Não foi possível carregar as notícias agora.'); setCarregando(false); });
  }, []);

  const contagem = useMemo(() => {
    const mapa = new Map<string, number>();
    for (const n of noticias) {
      const c = categoriaDaNoticia(n);
      mapa.set(c, (mapa.get(c) ?? 0) + 1);
    }
    return mapa;
  }, [noticias]);

  const filtradas = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    return noticias.filter((n) => {
      if (categoria !== 'Todas' && categoriaDaNoticia(n) !== categoria) return false;
      if (termo && !`${n.titulo} ${n.texto ?? ''}`.toLowerCase().includes(termo)) return false;
      return true;
    });
  }, [noticias, categoria, busca]);

  const destaque = filtradas[0];
  const demais = filtradas.slice(1);

  return (
    <main className="pagina portal-noticias">
      <button type="button" className="btn btn-fantasma-escuro portal-voltar" onClick={aoVoltar}>
        ‹ Voltar para a página inicial da AMARBN
      </button>

      {/* Cabeçalho do portal, com a logomarca da rádio */}
      <header className="portal-cabecalho">
        <img src="/logo-nordeste.png" alt="Logomarca da Rádio Nordeste FM 104,9" />
        <h2>Portal de Notícias</h2>
        <p>Rádio Nordeste FM 104,9 — Guarabira/PB • Informação da nossa região</p>
      </header>

      {/* Categorias */}
      <nav className="portal-categorias" aria-label="Categorias de notícias">
        <button
          type="button"
          className={categoria === 'Todas' ? 'ativo' : ''}
          onClick={() => setCategoria('Todas')}
        >
          Todas ({noticias.length})
        </button>
        {CATEGORIAS_NOTICIA.filter((c) => (contagem.get(c) ?? 0) > 0).map((c) => (
          <button
            key={c}
            type="button"
            className={categoria === c ? 'ativo' : ''}
            onClick={() => setCategoria(c)}
          >
            {c} ({contagem.get(c)})
          </button>
        ))}
      </nav>

      <label className="campo portal-busca">
        <span>Buscar notícia</span>
        <input
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="Digite uma palavra, por exemplo: curso, saúde, Guarabira…"
        />
      </label>

      {carregando ? (
        <p className="noticia-vazia">Carregando notícias…</p>
      ) : erro ? (
        <p className="noticia-vazia">{erro}</p>
      ) : filtradas.length === 0 ? (
        <p className="noticia-vazia">
          Nenhuma notícia {categoria !== 'Todas' ? `na categoria ${categoria}` : ''} por enquanto.
        </p>
      ) : (
        <>
          {/* Manchete em destaque */}
          {destaque && (
            <article
              className="portal-destaque"
              role="button"
              tabIndex={0}
              onClick={() => setAberta(destaque)}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') setAberta(destaque); }}
            >
              <p className="portal-etiquetas">
                <span className="portal-selo">{categoriaDaNoticia(destaque)}</span>
                <span>{formatarData(destaque.data_publicacao)}</span>
                {destaque.autor && <span>Por {destaque.autor}</span>}
              </p>
              <h3>{destaque.titulo}</h3>
              {destaque.texto && <p className="portal-resumo">{destaque.texto}</p>}
              <p className="noticia-ler">Ler notícia completa ›</p>
            </article>
          )}

          {/* Demais notícias */}
          <div className="portal-grade">
            {demais.map((n) => (
              <article
                key={n.id}
                className="portal-cartao"
                role="button"
                tabIndex={0}
                onClick={() => setAberta(n)}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') setAberta(n); }}
              >
                <p className="portal-etiquetas">
                  <span className="portal-selo">{categoriaDaNoticia(n)}</span>
                  <span>{formatarData(n.data_publicacao)}</span>
                  {n.autor && <span>Por {n.autor}</span>}
                </p>
                <h4>{n.titulo}</h4>
                {n.texto && <p className="portal-resumo">{n.texto}</p>}
                <p className="noticia-ler">Ler notícia completa ›</p>
              </article>
            ))}
          </div>
        </>
      )}

      {/* Leitura completa */}
      {aberta && (
        <div className="noticia-fundo" onClick={() => setAberta(null)}>
          <article
            className="noticia-completa"
            role="dialog"
            aria-modal="true"
            aria-label={aberta.titulo}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              className="noticia-fechar"
              onClick={() => setAberta(null)}
              aria-label="Fechar notícia"
            >
              ×
            </button>
            <img
              src="/logo-nordeste.png"
              alt="Logomarca da Rádio Nordeste FM 104,9"
              className="portal-logo-leitura"
            />
            <p className="portal-etiquetas">
              <span className="portal-selo">{categoriaDaNoticia(aberta)}</span>
              <span>{formatarData(aberta.data_publicacao)}</span>
              {aberta.autor && <span>Por {aberta.autor}</span>}
            </p>
            <h3>{aberta.titulo}</h3>
            {aberta.texto && <div className="noticia-completa-texto">{aberta.texto}</div>}
            {aberta.link && (
              <p className="noticia-completa-fonte">
                <a href={aberta.link} target="_blank" rel="noreferrer">
                  Saiba mais na fonte oficial ›
                </a>
              </p>
            )}
            <p className="portal-assinatura">Rádio Nordeste FM 104,9 — Portal de Notícias</p>
          </article>
        </div>
      )}
    </main>
  );
}
