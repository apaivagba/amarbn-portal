import { useEffect, useState } from 'react';
import { isSupabaseConfigured } from '../lib/supabase';
import { getTodasConfigs, type Noticia } from '../lib/db';
import QRCode from 'qrcode';
import { gerarPayloadPix } from '../lib/pix';
import { formatarData } from '../lib/format';
import { Botao, Aviso } from '../components/ui';
import { CartaoInstalarApp } from '../components/instalar';
import type { TelaPublica } from '../App';
import { abrirMateriaNoPortal, carregarNoticias, ImagemNoticia, noticiasEmCache, PORTAL_NOTICIAS_URL, textoSemImagem } from './Noticias';

/** Faixa de notícias da página inicial: ocupa toda a largura, em tamanho
 * compacto, exibindo as 10 últimas notícias publicadas e alternando
 * sozinha a cada 6 segundos. Dá para passar manualmente com as setas ou
 * com os pontos. */
function CarrosselNoticias({ irPara }: { irPara: (tela: TelaPublica) => void }) {
  const [noticias, setNoticias] = useState<Noticia[]>(() => noticiasEmCache().slice(0, 10));
  const [indice, setIndice] = useState(0);
  const [carregando, setCarregando] = useState(() => noticiasEmCache().length === 0);

  useEffect(() => {
    let vivo = true;
    const atualizar = () => carregarNoticias()
      .then((n) => { if (vivo) { setNoticias(n.slice(0, 10)); setCarregando(false); } })
      .catch(() => { if (vivo) setCarregando(false); });
    atualizar();
    const t = setInterval(atualizar, 120000);
    return () => { vivo = false; clearInterval(t); };
  }, []);

  useEffect(() => {
    if (noticias.length <= 1) return;
    const t = setInterval(() => setIndice((i) => (i + 1) % noticias.length), 6000);
    return () => clearInterval(t);
  }, [noticias.length, indice]);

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
          onClick={() => abrirMateriaNoPortal(atual)}
          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') abrirMateriaNoPortal(atual); }}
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
        <img src="/logo-nordeste-grande.png" alt="Logomarca da Rádio Nordeste FM 104,9" />
        <div className="portal-destaque-texto">
          <h3>Portal de Notícias da Rádio Nordeste FM 104,9</h3>
        </div>
        <Botao onClick={() => window.open(PORTAL_NOTICIAS_URL, '_blank', 'noopener')}>Acessar o portal de notícias</Botao>
      </section>

      {/* NORDESTE FM TV visível na home (Alex, 15/12/2026): player do canal
          oficial; ao vivo entra automático pelo embed live_stream. */}
      <section className="nordeste-tv-inicio" aria-label="Nordeste FM TV">
        <div className="nordeste-tv-player">
          <iframe
            src="https://www.youtube-nocookie.com/embed/live_stream?channel=UCQdCILhhBB4T476y4qRh6_g&autoplay=1&mute=1&playsinline=1&rel=0"
            title="NORDESTE FM TV — Rádio Nordeste FM 104,9 no YouTube"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
          />
        </div>
        <div>
          <h3>📺 NORDESTE FM TV</h3>
          <p>Assista aos programas da Rádio Nordeste FM 104,9. Quando um programa estiver ao vivo, ele aparece aqui.</p>
          <div className="nordeste-tv-botoes">
            <button className="btn btn-primario" onClick={() => window.open(`${PORTAL_NOTICIAS_URL}/#/`, '_blank', 'noopener')}>
              Assistir no Portal de Notícias
            </button>
            <a className="btn btn-secundario" href="https://www.youtube.com/@radionordestefm104.9/live" target="_blank" rel="noreferrer">
              Abrir no YouTube
            </a>
          </div>
        </div>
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
          <img src="/logo-nordeste-grande.png" alt="Logomarca da Rádio Nordeste FM 104,9" className="logo-painel" />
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
