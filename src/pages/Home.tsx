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
        <h3>📰 Notícias — Portal de Notícias</h3>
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
      <button type="button" className="btn btn-primario carrossel-portal-btn" onClick={() => window.open(PORTAL_NOTICIAS_URL, '_blank', 'noopener')}>📰 Ir para o Portal de Notícias ›</button>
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
      {/* Proposta em 5 segundos: AMARBN + Rádio, um só lugar */}
      <section className="hero proposta">
        <div className="proposta-logos">
          <span className="logo-caixa"><img src="/logo-amarbn.jpg" alt="Logomarca oficial da AMARBN" /></span>
          <span className="proposta-mais" aria-hidden="true">+</span>
          <span className="logo-caixa"><img src="/logo-nordeste-grande.png" alt="Logomarca da Rádio Nordeste FM 104,9" /></span>
        </div>
        <h2>AMARBN e Rádio Nordeste FM, num só lugar</h2>
        <p className="sub">
          A associação do Bairro Nordeste I e a nossa rádio comunitária 104,9 —
          suas contribuições, recibos, carteirinha, programa e documentos aqui,
          com <b>um só login</b>.
        </p>
      </section>

      {/* ÁREA DE ACESSO EM EVIDÊNCIA (Alex, 17/12/2026) */}
      <section className="acesso-destaque" aria-label="Área de acesso do usuário">
        <h3>👤 Área de acesso</h3>
        <p className="acesso-explica">
          <b>Associado AMARBN</b> entra na AMARBN • <b>Colaborador Rádio Nordeste</b> entra na Rádio •
          Quem é os dois alterna nas abas, sem sair.
        </p>
        <button type="button" className="btn btn-primario acesso-entrar" onClick={() => irPara('login')}>
          Entrar — Associado AMARBN e/ou Colaborador Rádio Nordeste ›
        </button>
        <div className="acesso-secundarios">
          <button type="button" className="btn btn-secundario" onClick={() => irPara('login-admin')}>
            🏛️ Diretoria — um só login (AMARBN + Rádio)
          </button>
          <button type="button" className="btn btn-fantasma-escuro" onClick={() => window.open(`${PORTAL_NOTICIAS_URL}/#/reporter`, '_blank', 'noopener')}>
            ✍️ Área do Repórter
          </button>
        </div>
        <div className="acesso-links">
          <a href="#" onClick={(e) => { e.preventDefault(); irPara('criar-cadastro'); }}>Criar cadastro de Associado AMARBN</a>
          <a href="#" onClick={(e) => { e.preventDefault(); irPara('criar-cadastro-colaborador'); }}>Criar cadastro de Colaborador Rádio Nordeste</a>
          <a href="#" onClick={(e) => { e.preventDefault(); irPara('esqueci-senha'); }}>Esqueci minha senha</a>
        </div>
      </section>

      {/* O que cada um encontra */}
      <div className="grade grade-2 paineis-inicio">
        <div className="cartao painel proposta-cartao">
          <img src="/logo-amarbn.jpg" alt="Logomarca oficial da AMARBN" className="logo-painel" />
          <h3>💚 Sou Associado AMARBN</h3>
          <ul>
            <li>Contribuições e histórico, com Pix e carnê</li>
            <li>Recibos e declaração de adimplência</li>
            <li>Carteirinha digital e votações</li>
          </ul>
        </div>
        <div className="cartao painel proposta-cartao">
          <img src="/logo-nordeste-grande.png" alt="Logomarca da Rádio Nordeste FM 104,9" className="logo-painel" />
          <h3>📻 Sou Colaborador Rádio Nordeste</h3>
          <ul>
            <li>Meu programa e minha contribuição</li>
            <li>Crachá digital, contrato e declarações</li>
            <li>Notificações e envio de notícias</li>
          </ul>
        </div>
      </div>

      <CartaoInstalarApp />

      {!isSupabaseConfigured && (
        <Aviso
          tipo="info"
          texto="Este portal precisa do Supabase configurado para funcionar. A diretoria deve criar o projeto no Supabase, rodar o arquivo supabase/schema.sql e definir as variáveis VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY na hospedagem (veja o README)."
        />
      )}

      {/* Notícias embaixo, discretas e fáceis de acessar (Alex, 17/12/2026) */}
      <div className="noticias-discretas">
        <CarrosselNoticias irPara={irPara} />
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
