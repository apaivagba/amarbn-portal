import { useEffect, useRef, useState } from 'react';
import { isSupabaseConfigured } from '../lib/supabase';
import { listNoticias, type Noticia } from '../lib/db';
import { formatarData } from '../lib/format';
import { Botao, Aviso } from '../components/ui';
import { CartaoInstalarApp } from '../components/instalar';
import type { TelaPublica } from '../App';

/** Faixa de notícias da página inicial: ocupa toda a largura, em tamanho
 * compacto, exibindo as 10 últimas notícias publicadas e alternando
 * sozinha a cada 6 segundos. Dá para passar manualmente com as setas ou
 * com os pontos. */
function CarrosselNoticias() {
  const [noticias, setNoticias] = useState<Noticia[]>([]);
  const [indice, setIndice] = useState(0);
  const [carregando, setCarregando] = useState(true);
  const [aberta, setAberta] = useState<number | null>(null);

  useEffect(() => {
    listNoticias(true)
      .then((n) => { setNoticias(n); setCarregando(false); })
      .catch(() => setCarregando(false));
  }, []);

  useEffect(() => {
    if (noticias.length <= 1 || aberta !== null) return;
    const t = setInterval(() => setIndice((i) => (i + 1) % noticias.length), 6000);
    return () => clearInterval(t);
  }, [noticias.length, indice, aberta]);

  useEffect(() => {
    if (aberta === null) return;
    const aoTeclar = (e: KeyboardEvent) => { if (e.key === 'Escape') setAberta(null); };
    window.addEventListener('keydown', aoTeclar);
    return () => window.removeEventListener('keydown', aoTeclar);
  }, [aberta]);

  const atual = noticias[indice];
  const anterior = () => setIndice((i) => (i - 1 + noticias.length) % noticias.length);
  const proximo = () => setIndice((i) => (i + 1) % noticias.length);

  return (
    <section className="carrossel-noticias" aria-label="Notícias">
      <div className="carrossel-cabecalho">
        <h3>Notícias</h3>
        {noticias.length > 1 && (
          <div className="carrossel-controles">
            <button type="button" onClick={anterior} aria-label="Notícia anterior">‹</button>
            <div className="carrossel-pontos">
              {noticias.map((n, i) => (
                <button
                  key={n.id}
                  type="button"
                  className={i === indice ? 'ativo' : ''}
                  onClick={() => setIndice(i)}
                  aria-label={`Notícia ${i + 1}: ${n.titulo}`}
                />
              ))}
            </div>
            <button type="button" onClick={proximo} aria-label="Próxima notícia">›</button>
          </div>
        )}
      </div>
      {carregando ? (
        <p className="noticia-vazia">Carregando notícias…</p>
      ) : noticias.length === 0 || !atual ? (
        <p className="noticia-vazia">Em breve, notícias da AMARBN e da Rádio Nordeste FM 104,9.</p>
      ) : (
        <div
          className="noticia-slide noticia-clicavel"
          role="button"
          tabIndex={0}
          onClick={() => setAberta(indice)}
          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') setAberta(indice); }}
          aria-label={`Ler notícia completa: ${atual.titulo}`}
        >
          <p className="noticia-titulo">
            <span className="noticia-data">{formatarData(atual.data_publicacao)}</span>
            {atual.titulo}
          </p>
          {atual.texto && <p className="noticia-texto">{atual.texto}</p>}
          <p className="noticia-rodape">
            {atual.autor && <span>Por {atual.autor}</span>}
            <span className="noticia-ler">Ler notícia completa ›</span>
          </p>
        </div>
      )}
      {aberta !== null && noticias[aberta] && (
        <div className="noticia-fundo" onClick={() => setAberta(null)}>
          <article
            className="noticia-completa"
            role="dialog"
            aria-modal="true"
            aria-label={noticias[aberta].titulo}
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
            <p className="noticia-completa-data">
              {formatarData(noticias[aberta].data_publicacao)}
              {noticias[aberta].autor && <> • Por {noticias[aberta].autor}</>}
            </p>
            <h3>{noticias[aberta].titulo}</h3>
            {noticias[aberta].texto && (
              <div className="noticia-completa-texto">{noticias[aberta].texto}</div>
            )}
            {noticias[aberta].link && (
              <p className="noticia-completa-fonte">
                <a href={noticias[aberta].link} target="_blank" rel="noreferrer">
                  Saiba mais na fonte oficial ›
                </a>
              </p>
            )}
            {noticias.length > 1 && (
              <div className="noticia-completa-nav">
                <button
                  type="button"
                  onClick={() => setAberta((aberta - 1 + noticias.length) % noticias.length)}
                >
                  ‹ Anterior
                </button>
                <span>{aberta + 1} de {noticias.length}</span>
                <button
                  type="button"
                  onClick={() => setAberta((aberta + 1) % noticias.length)}
                >
                  Próxima ›
                </button>
              </div>
            )}
          </article>
        </div>
      )}
    </section>
  );
}


/** Player ao vivo da Rádio Nordeste FM 104,9, no final da página inicial.
 * Streaming oficial do site da rádio (radionordestefm.com). */
const STREAM_RADIO = 'https://stm1.aovivodigital.com.br:11954/stream';

function PlayerRadio() {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [tocando, setTocando] = useState(false);
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState(false);

  async function alternar() {
    const audio = audioRef.current;
    if (!audio) return;
    if (tocando) {
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
      setTocando(false);
      return;
    }
    setErro(false);
    setCarregando(true);
    audio.src = STREAM_RADIO;
    try {
      await audio.play();
      setTocando(true);
    } catch {
      setErro(true);
    } finally {
      setCarregando(false);
    }
  }

  return (
    <section className="player-radio" aria-label="Ouça a Rádio Nordeste FM ao vivo">
      <img src="/logo-nordeste.png" alt="Logomarca da Rádio Nordeste FM 104,9" />
      <div className="player-radio-texto">
        <h3>Ouça a Rádio Nordeste FM 104,9 ao vivo</h3>
        <p>
          {erro
            ? 'O streaming está fora do ar no momento. Tente novamente daqui a pouco.'
            : tocando
              ? 'Você está ouvindo a Rádio Nordeste FM 104,9 — sua rádio cidadã.'
              : 'Aperte o play e escute a programação da nossa rádio de qualquer lugar.'}
        </p>
      </div>
      <button
        type="button"
        className="player-radio-botao"
        onClick={alternar}
        aria-label={tocando ? 'Pausar a Rádio Nordeste FM' : 'Ouvir a Rádio Nordeste FM ao vivo'}
      >
        {carregando ? '…' : tocando ? '❚❚' : '▶'}
      </button>
      <audio ref={audioRef} preload="none" />
    </section>
  );
}

export default function Home({ irPara }: { irPara: (tela: TelaPublica) => void }) {
  return (
    <main className="pagina inicio-compacta">
      {/* Identidade da associação no topo */}
      <section className="hero">
        <span className="logo-caixa">
          <img src="/logo-amarbn.jpg" alt="Logomarca oficial da AMARBN" />
        </span>
        <h2>AMARBN</h2>
        <p className="sub">
          Associação dos Moradores e Agricultores Rurais do Bairro do Nordeste I — Guarabira/PB
        </p>
        <div className="faixa-verde" />
        <div className="faixa-laranja" />
        <p className="hero-dados">
          CNPJ 08.582.678/0001-31 • Fundada em 10/11/1987 • Rua Celina Pinto, 637 — Bairro Nordeste I,
          Guarabira/PB — CEP 58203-490
        </p>
      </section>

      {/* Notícias em faixa compacta, em toda a largura da página */}
      <CarrosselNoticias />

      {/* Destaque: Portal de Notícias da Rádio Nordeste FM */}
      <section className="portal-destaque-inicio" aria-label="Portal de Notícias da Rádio Nordeste FM">
        <img src="/logo-nordeste.png" alt="Logomarca da Rádio Nordeste FM 104,9" />
        <div className="portal-destaque-texto">
          <h3>Portal de Notícias da Rádio Nordeste FM 104,9</h3>
          <p>
            Todas as notícias da nossa região, separadas por categoria: cidade, saúde,
            educação, social, agricultura, empregos e concursos e muito mais.
          </p>
        </div>
        <Botao onClick={() => irPara('noticias')}>Acessar o portal de notícias</Botao>
      </section>

      <CartaoInstalarApp />

      {!isSupabaseConfigured && (
        <Aviso
          tipo="info"
          texto="Este portal precisa do Supabase configurado para funcionar. A diretoria deve criar o projeto no Supabase, rodar o arquivo supabase/schema.sql e definir as variáveis VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY na hospedagem (veja o README)."
        />
      )}

      {/* Áreas de acesso */}
      <div className="grade grade-3 paineis-inicio">
        <div className="cartao painel">
          <img src="/logo-amarbn.jpg" alt="Logomarca oficial da AMARBN" className="logo-painel" />
          <h3>Área do Associado</h3>
          <p>
            Consulte suas mensalidades, pague via Pix, baixe recibos e acesse sua carteirinha digital.
          </p>
          <div className="painel-botoes">
            <Botao variante="secundario" onClick={() => irPara('login-associado')}>
              Área do Associado
            </Botao>
            <Botao onClick={() => irPara('criar-cadastro')}>
              Criar cadastro
            </Botao>
            <button className="btn btn-fantasma-escuro" onClick={() => irPara('esqueci-senha')}>
              Esqueci minha senha
            </button>
          </div>
        </div>

        <div className="cartao painel">
          <img src="/logo-amarbn.jpg" alt="Logomarca oficial da AMARBN" className="logo-painel" />
          <h3>Diretoria</h3>
          <div className="painel-botoes">
            <Botao onClick={() => irPara('login-admin')}>Acesso da Diretoria</Botao>
          </div>
        </div>

        <div className="cartao painel">
          <img src="/logo-nordeste.png" alt="Logomarca da Rádio Nordeste FM 104,9" className="logo-painel" />
          <h3>Rádio Nordeste FM 104,9 — Colaboradores</h3>
          <div className="painel-botoes">
            <Botao variante="secundario" onClick={() => irPara('login-colaborador')}>
              Acesso do Colaborador
            </Botao>
            <Botao onClick={() => irPara('criar-cadastro-colaborador')}>
              Criar cadastro
            </Botao>
            <Botao variante="secundario" onClick={() => irPara('login-admin')}>
              Acesso da Diretoria
            </Botao>
          </div>
        </div>
      </div>

      {/* Player ao vivo da rádio, no final da página */}
      <PlayerRadio />
    </main>
  );
}
