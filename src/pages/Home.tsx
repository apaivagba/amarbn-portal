import { useEffect, useState } from 'react';
import { isSupabaseConfigured } from '../lib/supabase';
import { listNoticias, type Noticia } from '../lib/db';
import { formatarData } from '../lib/format';
import { Botao, Aviso } from '../components/ui';
import type { TelaPublica } from '../App';

/** Carrossel de notícias da página inicial: exibe as 10 últimas notícias
 * publicadas e vai alternando sozinho a cada 6 segundos. Dá para passar
 * manualmente com as setas ou com os pontos. */
function CarrosselNoticias() {
  const [noticias, setNoticias] = useState<Noticia[]>([]);
  const [indice, setIndice] = useState(0);
  const [carregando, setCarregando] = useState(true);

  useEffect(() => {
    listNoticias(true)
      .then((n) => { setNoticias(n); setCarregando(false); })
      .catch(() => setCarregando(false));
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
    <div className="carrossel-noticias">
      <h3>Notícias</h3>
      {carregando ? (
        <p>Carregando notícias…</p>
      ) : noticias.length === 0 || !atual ? (
        <p>Em breve, notícias da AMARBN e da Rádio Nordeste FM 104,9.</p>
      ) : (
        <>
          <div className="noticia-slide">
            <p className="noticia-data">{formatarData(atual.data_publicacao)}</p>
            <p className="noticia-titulo">{atual.titulo}</p>
            {atual.texto && <p className="noticia-texto">{atual.texto}</p>}
            {atual.link && (
              <a href={atual.link} target="_blank" rel="noreferrer">Saiba mais</a>
            )}
          </div>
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
        </>
      )}
    </div>
  );
}

interface EventoInstalar extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

/** Cartão "Instalar aplicativo" da página inicial. No Android (Chrome), um
 * toque no botão instala o aplicativo do portal no celular: ícone da AMARBN
 * na tela inicial, abertura em tela cheia e sempre atualizado com o site
 * (é o próprio site instalado, sem arquivo para baixar). No iPhone e em
 * navegadores sem o botão automático, o clique mostra o passo a passo
 * manual. O cartão some quando o portal já está aberto como aplicativo. */
function InstalarApp() {
  const [evento, setEvento] = useState<EventoInstalar | null>(null);
  const [instalado, setInstalado] = useState(false);
  const [mostrarPassos, setMostrarPassos] = useState(false);

  const jaEhApp =
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as { standalone?: boolean }).standalone === true;
  const ehIPhone = /iphone|ipad|ipod/i.test(navigator.userAgent);

  useEffect(() => {
    const aoPoderInstalar = (e: Event) => {
      e.preventDefault();
      setEvento(e as EventoInstalar);
    };
    const aoInstalar = () => setInstalado(true);
    window.addEventListener('beforeinstallprompt', aoPoderInstalar);
    window.addEventListener('appinstalled', aoInstalar);
    return () => {
      window.removeEventListener('beforeinstallprompt', aoPoderInstalar);
      window.removeEventListener('appinstalled', aoInstalar);
    };
  }, []);

  if (jaEhApp) return null;

  async function instalar() {
    if (evento) {
      await evento.prompt();
      const escolha = await evento.userChoice;
      if (escolha.outcome === 'accepted') setInstalado(true);
      setEvento(null);
    } else {
      setMostrarPassos((v) => !v);
    }
  }

  return (
    <div className="cartao instalar-app">
      <img src="/icons/icon-192.png" alt="Ícone do aplicativo AMARBN" className="instalar-app-icone" />
      <div className="instalar-app-texto">
        <h3>Aplicativo AMARBN</h3>
        <p>
          {instalado
            ? 'Aplicativo instalado! Procure o ícone da AMARBN na tela inicial do seu celular.'
            : 'Instale o aplicativo da associação no seu celular e acesse o portal direto da tela inicial, sem precisar abrir o navegador.'}
        </p>
        {mostrarPassos && !instalado && (
          <p className="instalar-app-passos">
            {ehIPhone
              ? 'No iPhone: toque no botão Compartilhar do Safari e depois em “Adicionar à Tela de Início”.'
              : 'No Android: toque no menu do navegador (três pontinhos) e depois em “Instalar app” ou “Adicionar à tela inicial”.'}
          </p>
        )}
      </div>
      {!instalado && <Botao onClick={instalar}>Instalar aplicativo</Botao>}
    </div>
  );
}

const estiloBotoes: React.CSSProperties = {
  display: 'flex',
  gap: 10,
  justifyContent: 'center',
  flexWrap: 'wrap',
};

export default function Home({ irPara }: { irPara: (tela: TelaPublica) => void }) {
  return (
    <main className="pagina inicio-compacta">
      <section className="hero hero-com-noticias">
        <div className="hero-identidade">
          <span className="logo-caixa">
            <img src="/logo-amarbn.jpg" alt="Logomarca oficial da AMARBN" />
          </span>
          <h2>AMARBN</h2>
          <p className="sub">
            Associação dos Moradores e Agricultores Rurais do Bairro do Nordeste I — Guarabira/PB
          </p>
          <div className="faixa-verde" />
          <div className="faixa-laranja" />
          <p style={{ color: 'var(--muted)', fontSize: '0.8rem', margin: 0 }}>
            CNPJ 08.582.678/0001-31 • Fundada em 10/11/1987 • Rua Celina Pinto, 637 — Bairro Nordeste I,
            Guarabira/PB — CEP 58203-490
          </p>
        </div>
        <CarrosselNoticias />
      </section>

      <InstalarApp />

      {!isSupabaseConfigured && (
        <Aviso
          tipo="info"
          texto="Este portal precisa do Supabase configurado para funcionar. A diretoria deve criar o projeto no Supabase, rodar o arquivo supabase/schema.sql e definir as variáveis VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY na hospedagem (veja o README)."
        />
      )}

      <div className="grade grade-3" style={{ marginTop: 10 }}>
        <div className="cartao painel" style={{ textAlign: 'center' }}>
          <img src="/logo-amarbn.jpg" alt="Logomarca oficial da AMARBN" className="logo-painel" />
          <h3 style={{ color: 'var(--azul)', margin: '4px 0 2px' }}>Área do Associado</h3>
          <p style={{ marginTop: 0 }}>
            Consulte suas mensalidades, pague via Pix, baixe recibos e acesse sua carteirinha digital.
          </p>
          <div style={estiloBotoes}>
            <Botao variante="secundario" onClick={() => irPara('login-associado')}>
              Área do Associado
            </Botao>
            <Botao variante="secundario" onClick={() => irPara('pre-cadastro')}>
              Quero me associar
            </Botao>
            <Botao variante="secundario" onClick={() => irPara('primeiro-acesso')}>
              Primeiro Acesso
            </Botao>
            <button className="btn btn-fantasma-escuro" onClick={() => irPara('esqueci-senha')}>
              Esqueci minha senha
            </button>
          </div>
        </div>

        <div className="cartao painel" style={{ textAlign: 'center' }}>
          <img src="/logo-amarbn.jpg" alt="Logomarca oficial da AMARBN" className="logo-painel" />
          <h3 style={{ color: 'var(--azul)', margin: '4px 0 2px' }}>Diretoria</h3>
          <div style={estiloBotoes}>
            <Botao onClick={() => irPara('login-admin')}>Acesso da Diretoria</Botao>
          </div>
        </div>

        <div className="cartao painel" style={{ textAlign: 'center' }}>
          <img src="/logo-nordeste.png" alt="Logomarca da Rádio Nordeste FM 104,9" className="logo-painel" />
          <h3 style={{ color: 'var(--azul)', margin: '4px 0 2px' }}>Rádio Nordeste FM 104,9 — Colaboradores</h3>
          <div style={estiloBotoes}>
            <Botao variante="secundario" onClick={() => irPara('login-colaborador')}>
              Acesso do Colaborador
            </Botao>
            <Botao variante="secundario" onClick={() => irPara('primeiro-acesso-colaborador')}>
              Primeiro Acesso do Colaborador
            </Botao>
            <Botao onClick={() => irPara('login-admin')}>Acesso da Diretoria</Botao>
          </div>
        </div>
      </div>

      <div className="grade grade-2" style={{ marginTop: 10 }}>
        <div className="cartao info">
          <h3 style={{ color: 'var(--azul)', marginTop: 0 }}>Para o associado</h3>
          <p>
            Consulte suas mensalidades, pague via Pix, acompanhe seu histórico, baixe recibos em PDF
            e tenha sempre sua carteirinha digital no celular.
          </p>
        </div>
        <div className="cartao info">
          <h3 style={{ color: 'var(--azul)', marginTop: 0 }}>Para a diretoria</h3>
          <p>
            Cadastre associados, gere mensalidades, registre pagamentos, controle a inadimplência,
            emita recibos e relatórios e publique comunicados e documentos.
          </p>
        </div>
      </div>
    </main>
  );
}
