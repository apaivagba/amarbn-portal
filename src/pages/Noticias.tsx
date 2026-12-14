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
  'Cultura',
  'Economia',
  'Policial',
  'Política',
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
  Cultura: ['cultura', 'festa', 'show', 'música', 'musica', 'teatro', 'festival', 'artista', 'cinema', 'exposição', 'exposicao'],
  Economia: ['economia', 'preço', 'preco', 'comércio', 'comercio', 'mercado', 'inflação', 'inflacao', 'salário', 'salario', 'feira'],
  Política: ['prefeito', 'prefeita', 'vereador', 'vereadora', 'câmara municipal', 'governo federal', 'congresso', 'senado', 'deputado', 'governador', 'política', 'eleição', 'eleicao'],
  Policial: ['polícia', 'policia', 'policial', 'prisão', 'prisao', 'preso', 'operação policial', 'operacao policial', 'delegacia', 'bombeiros', 'acidente'],
  AMARBN: ['amarbn', 'associado', 'associação', 'associacao', 'carteirinha', 'crachá', 'cracha', 'rádio nordeste', 'radio nordeste'],
  Cidade: ['guarabira', 'prefeitura', 'bairro', 'rua', 'praça', 'praca', 'obra', 'trânsito', 'transito', 'câmara', 'camara'],
};

/** Categoria da notícia: usa a gravada, se houver; senão, deduz do título
 * e do texto (as notícias antigas não têm categoria gravada). */
/** Imagem da matéria: campo imagem_url (quando existir) ou marcador
 * [img:URL] no início do texto, gravado pela publicação automática a
 * partir da foto oficial da fonte. */
export function imagemDaNoticia(n: Noticia): string | null {
  const direta = (n as { imagem_url?: string | null }).imagem_url;
  if (direta) return direta;
  const m = (n.texto ?? '').match(/^\[img:(https?:\/\/[^\]]+)\]/);
  return m ? m[1] : null;
}
export function textoSemImagem(n: Noticia): string {
  return (n.texto ?? '').replace(/\[img:https?:\/\/[^\]]+\]\s*/g, '');
}

/** Corpo da matéria com fotos ao longo do texto (pedido de Alex,
 * 14/12/2026): marcadores [img:URL] em qualquer posição viram foto
 * no corpo; a primeira foto continua sendo o destaque. */
export function CorpoNoticia({ noticia }: { noticia: Noticia }) {
  const bruto = (noticia.texto ?? '').replace(/^\[img:https?:\/\/[^\]]+\]\s*/, '');
  const partes = bruto.split(/\[img:(https?:\/\/[^\]]+)\]/);
  return (
    <div className="noticia-completa-texto">
      {partes.map((parte, i) =>
        i % 2 === 1 ? (
          <span key={i} className="noticia-imagem grande" style={{ display: 'block', margin: '12px 0' }}>
            <img src={parte} alt="" loading="lazy" onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }} />
          </span>
        ) : (
          parte.split(/\n{2,}/).filter((t) => t.trim()).map((par, j) => <p key={`${i}-${j}`}>{par.trim()}</p>)
        ),
      )}
    </div>
  );
}
const ICONE_CATEGORIA: Record<string, string> = {
  Cidade: '🏙️', Saúde: '🩺', Educação: '🎓', Social: '🤝', Agricultura: '🌱',
  'Empregos e Concursos': '💼', Tecnologia: '💻', Esporte: '⚽', Cultura: '🎭',
  Economia: '📈', Policial: '🚔', Política: '🏛️', AMARBN: '🏠', Geral: '📰',
};
export function ImagemNoticia({ noticia, grande }: { noticia: Noticia; grande?: boolean }) {
  const img = imagemDaNoticia(noticia);
  const categoria = categoriaDaNoticia(noticia);
  if (img) {
    return (
      <span className={`noticia-imagem ${grande ? 'grande' : ''}`}>
        <img src={img} alt="" loading="lazy" onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }} />
      </span>
    );
  }
  // Matéria da associação sem foto real: mostra a logomarca da AMARBN
  // (pedido de Alex, 13/12/2026), até ele pedir para trocar por foto real.
  // Vale mesmo quando a categoria deduzida é outra (ex.: curso da AMARBN
  // cai em Educação pela palavra "curso", mas a imagem é a logo).
  const textoAssociacao = `${noticia.titulo} ${textoSemImagem(noticia)}`.toLowerCase();
  const ehDaAssociacao = ['amarbn', 'associação', 'associacao', 'associado', 'carteirinha']
    .some((p) => textoAssociacao.includes(p));
  if (categoria === 'AMARBN' || ehDaAssociacao) {
    return (
      <span className={`noticia-imagem sem-foto logo-amarbn ${grande ? 'grande' : ''}`}>
        <img src="/logo-amarbn.jpg" alt="Logomarca da AMARBN" loading="lazy" />
      </span>
    );
  }
  return (
    <span className={`noticia-imagem sem-foto ${grande ? 'grande' : ''}`} aria-hidden="true">
      <span className="noticia-imagem-icone">{ICONE_CATEGORIA[categoria] ?? '📰'}</span>
    </span>
  );
}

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

  const slides = filtradas.slice(0, 5);
  const [slide, setSlide] = useState(0);
  useEffect(() => { setSlide(0); }, [categoria, busca]);
  useEffect(() => {
    if (slides.length <= 1 || aberta) return;
    const t = setInterval(() => setSlide((i) => (i + 1) % slides.length), 6000);
    return () => clearInterval(t);
  }, [slides.length, aberta]);
  const destaque = slides[Math.min(slide, Math.max(slides.length - 1, 0))];
  const porCategoria = CATEGORIAS_NOTICIA
    .map((c) => ({ categoria: c, itens: filtradas.filter((n) => categoriaDaNoticia(n) === c) }))
    .filter((g) => g.itens.length > 0);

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
          {/* Slide de destaque maior, com as últimas notícias */}
          {destaque && (
            <section className="portal-slide" aria-label="Notícias em destaque">
              <article
                className="portal-slide-item"
                role="button"
                tabIndex={0}
                onClick={() => setAberta(destaque)}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') setAberta(destaque); }}
              >
                <ImagemNoticia noticia={destaque} grande />
                <p className="portal-etiquetas">
                  <span className="portal-selo">{categoriaDaNoticia(destaque)}</span>
                  <span>{formatarData(destaque.data_publicacao)}</span>
                  {destaque.autor && <span>Por {destaque.autor}</span>}
                </p>
                <h3>{destaque.titulo}</h3>
                {textoSemImagem(destaque) && <p className="portal-slide-resumo">{textoSemImagem(destaque)}</p>}
                <p className="portal-assinatura-materia">Alex Paiva — Rádio Nordeste FM 104,9</p>
                <p className="noticia-ler">Ler notícia completa ›</p>
              </article>
              {slides.length > 1 && (
                <div className="portal-slide-controles">
                  <button type="button" aria-label="Destaque anterior"
                    onClick={() => setSlide((slide - 1 + slides.length) % slides.length)}>‹</button>
                  <div className="carrossel-pontos">
                    {slides.map((n, i) => (
                      <button key={n.id} type="button" className={i === slide ? 'ativo' : ''}
                        onClick={() => setSlide(i)} aria-label={`Destaque ${i + 1}: ${n.titulo}`} />
                    ))}
                  </div>
                  <button type="button" aria-label="Próximo destaque"
                    onClick={() => setSlide((slide + 1) % slides.length)}>›</button>
                </div>
              )}
            </section>
          )}

          {/* Categorias menores, cada uma com suas publicações */}
          {porCategoria.map((grupo) => (
            <section key={grupo.categoria} className="portal-secao" aria-label={`Notícias de ${grupo.categoria}`}>
              <h3 className="portal-secao-titulo">
                {grupo.categoria}
                <span>{grupo.itens.length} {grupo.itens.length === 1 ? 'notícia' : 'notícias'}</span>
              </h3>
              <div className="portal-grade">
                {grupo.itens.map((n) => (
                  <article
                    key={n.id}
                    className="portal-cartao"
                    role="button"
                    tabIndex={0}
                    onClick={() => setAberta(n)}
                    onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') setAberta(n); }}
                  >
                    <ImagemNoticia noticia={n} />
                    <p className="portal-etiquetas">
                      <span>{formatarData(n.data_publicacao)}</span>
                      {n.autor && <span>Por {n.autor}</span>}
                    </p>
                    <h4>{n.titulo}</h4>
                    {textoSemImagem(n) && <p className="portal-resumo">{textoSemImagem(n)}</p>}
                    <p className="portal-assinatura-materia">Alex Paiva — Rádio Nordeste FM 104,9</p>
                    <p className="noticia-ler">Ler notícia completa ›</p>
                  </article>
                ))}
              </div>
            </section>
          ))}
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
            <ImagemNoticia noticia={aberta} grande />
            {textoSemImagem(aberta) && <CorpoNoticia noticia={aberta} />}
            {aberta.link && (
              <p className="noticia-completa-fonte">
                <a href={aberta.link} target="_blank" rel="noreferrer">
                  Saiba mais na fonte oficial ›
                </a>
              </p>
            )}
            <p className="portal-assinatura">Alex Paiva — Rádio Nordeste FM 104,9<br />@eu_alexpaiva</p>
          </article>
        </div>
      )}
    </main>
  );
}
