import { useEffect, useState } from 'react';
import { isSupabaseConfigured } from '../lib/supabase';
import { getTodasConfigs, listNoticias, type Noticia } from '../lib/db';
import QRCode from 'qrcode';
import { gerarPayloadPix } from '../lib/pix';
import { formatarData } from '../lib/format';
import { Botao, Aviso } from '../components/ui';
import { CartaoInstalarApp } from '../components/instalar';
import type { TelaPublica } from '../App';
import { ImagemNoticia, textoSemImagem } from './Noticias';

/** Faixa de notícias da página inicial: ocupa toda a largura, em tamanho
 * compacto, exibindo as 10 últimas notícias publicadas e alternando
 * sozinha a cada 6 segundos. Dá para passar manualmente com as setas ou
 * com os pontos. */
function CarrosselNoticias({ irPara }: { irPara: (tela: TelaPublica) => void }) {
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
          onClick={() => irPara('noticias')}
          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') irPara('noticias'); }}
          aria-label={`Ler notícia completa: ${atual.titulo}`}
        >
          <ImagemNoticia noticia={atual} />
          <p className="noticia-titulo">
            <span className="noticia-data">{formatarData(atual.data_publicacao)}</span>
            {atual.titulo}
          </p>
          {textoSemImagem(atual) && <p className="noticia-texto">{textoSemImagem(atual)}</p>}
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
            <ImagemNoticia noticia={noticias[aberta]} grande />
            {textoSemImagem(noticias[aberta]) && (
              <div className="noticia-completa-texto">{textoSemImagem(noticias[aberta])}</div>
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


/** Cantinho discreto de colaboração: QR Code Pix da associação, valor livre. */
function AjudeAssociacao() {
  const [qr, setQr] = useState('');
  const [payload, setPayload] = useState('');
  const [copiado, setCopiado] = useState(false);
  useEffect(() => {
    getTodasConfigs()
      .then((config) => {
        if (!config.pix_chave) return;
        const p = gerarPayloadPix({
          chave: config.pix_chave,
          beneficiario: config.pix_beneficiario || 'AMARBN',
          cidade: config.pix_cidade || 'Guarabira',
          valor: 0,
          txid: 'DOACAOAMARBN',
        });
        setPayload(p);
        QRCode.toDataURL(p, { width: 220, margin: 1 }).then(setQr).catch(() => setQr(''));
      })
      .catch(() => undefined);
  }, []);
  if (!qr) return null;
  return (
    <section className="ajude-associacao" aria-label="Ajude nossa associação">
      <div>
        <h3>💚 Ajude nossa associação</h3>
        <p>Colabore com qualquer valor pelo Pix e fortaleça a AMARBN e o nosso bairro.</p>
        <button
          type="button"
          className="btn btn-fantasma-escuro"
          onClick={async () => {
            await navigator.clipboard.writeText(payload);
            setCopiado(true);
            setTimeout(() => setCopiado(false), 2500);
          }}
        >
          {copiado ? 'Código copiado!' : 'Copiar código Pix'}
        </button>
      </div>
      <img src={qr} alt="QR Code Pix para colaborar com a AMARBN" />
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
      <CarrosselNoticias irPara={irPara} />

      {/* Destaque: Portal de Notícias da Rádio Nordeste FM */}
      <section className="portal-destaque-inicio" aria-label="Portal de Notícias da Rádio Nordeste FM">
        <img src="/logo-nordeste.png" alt="Logomarca da Rádio Nordeste FM 104,9" />
        <div className="portal-destaque-texto">
          <h3>Portal de Notícias da Rádio Nordeste FM 104,9</h3>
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
      <div className="grade grade-2 paineis-inicio">
        <div className="cartao painel">
          <img src="/logo-amarbn.jpg" alt="Logomarca oficial da AMARBN" className="logo-painel" />
          <h3>Área do Associado</h3>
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
            <button className="btn btn-fantasma-escuro" onClick={() => { localStorage.setItem('amarbn_origem_login', 'amarbn'); irPara('login-admin'); }}>
              Acesso da Diretoria da AMARBN
            </button>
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
            <button className="btn btn-fantasma-escuro" onClick={() => irPara('esqueci-senha-colaborador')}>
              Esqueci minha senha
            </button>
            <button className="btn btn-fantasma-escuro" onClick={() => { localStorage.setItem('amarbn_origem_login', 'radio'); irPara('login-admin'); }}>
              Acesso da Diretoria da Rádio
            </button>
          </div>
        </div>
      </div>

      <AjudeAssociacao />

      <footer className="redes-radio">
        <p>Siga a Rádio Nordeste FM 104,9</p>
        <div className="redes-radio-links">
          <a href="https://www.instagram.com/radionordestefm104.9/" target="_blank" rel="noreferrer" aria-label="Instagram da Rádio Nordeste FM">
            <svg viewBox="0 0 24 24" width="34" height="34" aria-hidden="true"><defs><linearGradient id="ig-grad" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stopColor="#feda75"/><stop offset=".5" stopColor="#d62976"/><stop offset="1" stopColor="#4f5bd5"/></linearGradient></defs><rect x="2" y="2" width="20" height="20" rx="5.5" fill="url(#ig-grad)"/><circle cx="12" cy="12" r="4.2" fill="none" stroke="#fff" strokeWidth="1.8"/><circle cx="17.4" cy="6.6" r="1.3" fill="#fff"/></svg>
            <span>@radionordestefm104.9</span>
          </a>
          <a href="https://www.youtube.com/@radionordestefm104.9" target="_blank" rel="noreferrer" aria-label="YouTube da Rádio Nordeste FM">
            <svg viewBox="0 0 24 24" width="38" height="34" aria-hidden="true"><rect x="1.5" y="4.5" width="21" height="15" rx="4" fill="#ff0000"/><path d="M10 8.8v6.4L15.6 12z" fill="#fff"/></svg>
            <span>Rádio Nordeste FM no YouTube</span>
          </a>
        </div>
      </footer>
    </main>
  );
}
