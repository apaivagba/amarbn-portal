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

/** Portal de Notícias independente (15/12/2026, pedido de Alex): ao
 * clicar numa matéria para ler completa, a pessoa vai para o novo
 * portal, direto na matéria. Ajustar a URL se o domínio final mudar. */
export const PORTAL_NOTICIAS_URL = 'https://www.radionordestefm.com.br';
export function abrirMateriaNoPortal(n: Noticia) {
  window.open(`${PORTAL_NOTICIAS_URL}/#/noticia/${n.id}`, '_blank', 'noopener');
}
export const slugCategoria = (c: string) =>
  c.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
export function abrirCategoriaNoPortal(categoria: string) {
  window.open(`${PORTAL_NOTICIAS_URL}/#/categoria/${slugCategoria(categoria)}`, '_blank', 'noopener');
}
export function abrirPortalNoticias() {
  window.open(PORTAL_NOTICIAS_URL, '_blank', 'noopener');
}

/** Dinâmica das notícias (15/12/2026): cache leve na sessão para a tela
 * abrir na hora com o que já tinha e revalidar em segundo plano, sem
 * travar nem piscar "carregando" a cada entrada. */
const CACHE_NOTICIAS = 'amarbn-noticias-cache-v1';
export function noticiasEmCache(): Noticia[] {
  try {
    const bruto = sessionStorage.getItem(CACHE_NOTICIAS);
    const lista = bruto ? (JSON.parse(bruto) as Noticia[]) : [];
    return Array.isArray(lista) ? lista : [];
  } catch { return []; }
}
export async function carregarNoticias(): Promise<Noticia[]> {
  const lista = await listTodasNoticias();
  try { sessionStorage.setItem(CACHE_NOTICIAS, JSON.stringify(lista.slice(0, 60))); } catch { /* cache é só aceleração */ }
  return lista;
}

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
            <img src={parte} alt="" loading="lazy" referrerPolicy="no-referrer" onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }} />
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
  // Se a foto falhar, mostra o ícone da categoria (nunca degradê vazio).
  // key={img} garante foto nova a cada troca de destaque (14/12/2026).
  const [falhou, setFalhou] = useState(false);
  useEffect(() => { setFalhou(false); }, [img]);
  if (img && !falhou) {
    return (
      <span className={`noticia-imagem ${grande ? 'grande' : ''}`}>
        <img key={img} src={img} alt="" loading={grande ? 'eager' : 'lazy'} referrerPolicy="no-referrer" onError={() => setFalhou(true)} />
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
  const [noticias, setNoticias] = useState<Noticia[]>(() => noticiasEmCache());
  const [carregando, setCarregando] = useState(() => noticiasEmCache().length === 0);
  const [erro, setErro] = useState('');
  const [categoria, setCategoria] = useState<string>('Todas');
  const [busca, setBusca] = useState('');

  useEffect(() => {
    let vivo = true;
    const atualizar = () => carregarNoticias()
      .then((n) => { if (vivo) { setNoticias(n); setCarregando(false); setErro(''); } })
      .catch(() => { if (vivo && noticiasEmCache().length === 0) { setErro('Não foi possível carregar as notícias agora.'); setCarregando(false); } });
    atualizar();
    const t = setInterval(atualizar, 120000);
    return () => { vivo = false; clearInterval(t); };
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
    if (slides.length <= 1) return;
    const t = setInterval(() => setSlide((i) => (i + 1) % slides.length), 6000);
    return () => clearInterval(t);
  }, [slides.length]);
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
        <p>Rádio Nordeste FM 104,9 — Guarabira/PB • Informação de Guarabira e do Brejo Paraibano</p>
        <button type="button" className="btn" onClick={abrirPortalNoticias}>
          📰 Acessar o Portal de Notícias
        </button>
      </header>

      {/* Categorias */}
      <nav className="portal-categorias" aria-label="Categorias de notícias">
        <button
          type="button"
          className={categoria === 'Todas' ? 'ativo' : ''}
          onClick={abrirPortalNoticias}
        >
          Todas ({noticias.length})
        </button>
        {CATEGORIAS_NOTICIA.filter((c) => (contagem.get(c) ?? 0) > 0).map((c) => (
          <button
            key={c}
            type="button"
            className={categoria === c ? 'ativo' : ''}
            onClick={() => abrirCategoriaNoPortal(c)}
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
                onClick={() => abrirMateriaNoPortal(destaque)}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') abrirMateriaNoPortal(destaque); }}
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
                <button type="button" onClick={() => abrirCategoriaNoPortal(grupo.categoria)}
                  style={{ background: 'none', border: 0, font: 'inherit', color: 'inherit', cursor: 'pointer', padding: 0 }}>
                  {grupo.categoria} ›
                </button>
                <span>{grupo.itens.length} {grupo.itens.length === 1 ? 'notícia' : 'notícias'}</span>
              </h3>
              <div className="portal-grade">
                {grupo.itens.map((n) => (
                  <article
                    key={n.id}
                    className="portal-cartao"
                    role="button"
                    tabIndex={0}
                    onClick={() => abrirMateriaNoPortal(n)}
                    onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') abrirMateriaNoPortal(n); }}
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

    </main>
  );
}
