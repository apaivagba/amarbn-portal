import { useEffect, useRef, useState } from 'react';
import { useAuth } from './lib/auth';
import { isSupabaseConfigured } from './lib/supabase';
import Home from './pages/Home';
import AuthPage from './pages/Auth';
import Admin from './pages/Admin';
import MemberArea from './pages/Member';
import RadioArea from './pages/Radio';
import Validate, { ValidateColaborador } from './pages/Validate';
import PortalNoticias from './pages/Noticias';

export type TelaPublica = 'home' | 'noticias' | 'login-admin' | 'login-associado' | 'criar-cadastro' | 'esqueci-senha' | 'login-colaborador' | 'criar-cadastro-colaborador';


/** Mini player flutuante da Rádio Nordeste FM 104,9: pequeno, transparente,
 * desliza por cima do conteúdo no topo sem atrapalhar. Tenta começar já
 * tocando (o navegador pode exigir um toque no play), com botão de
 * pausar/tocar e controle de volume. Streaming oficial (site da rádio e
 * Rádios Net): stm1.aovivodigital.com.br:11954/stream. */
const STREAM_RADIO = 'https://stm1.aovivodigital.com.br:11954/stream';

function ControlesRadio() {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [tocando, setTocando] = useState(false);
  const [volume, setVolume] = useState(0.8);
  const [erro, setErro] = useState(false);

  async function tocar() {
    const audio = audioRef.current;
    if (!audio) return;
    setErro(false);
    if (!audio.src) audio.src = STREAM_RADIO;
    audio.volume = volume;
    try {
      await audio.play();
      setTocando(true);
    } catch {
      setTocando(false);
    }
  }

  function pausar() {
    const audio = audioRef.current;
    if (!audio) return;
    audio.pause();
    audio.removeAttribute('src');
    audio.load();
    setTocando(false);
  }

  // Começa já executando a rádio ao abrir o aplicativo (se o navegador
  // bloquear o som automático, basta tocar no play).
  useEffect(() => {
    tocar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="cabecalho-radio" role="region" aria-label="Rádio Nordeste FM 104,9 ao vivo">
      <img src="/logo-nordeste.png" alt="Rádio Nordeste FM 104,9" />
      <span className="mini-player-nome">
        Nordeste FM 104,9
        <small>{erro ? 'streaming fora do ar' : tocando ? 'ao vivo' : 'toque no play'}</small>
      </span>
      <button
        type="button"
        className="mini-player-botao"
        onClick={() => (tocando ? pausar() : tocar())}
        aria-label={tocando ? 'Pausar a rádio' : 'Ouvir a rádio ao vivo'}
      >
        {tocando ? '❚❚' : '▶'}
      </button>
      <label className="mini-player-volume" aria-label="Volume da rádio">
        <span aria-hidden="true">🔊</span>
        <input
          type="range"
          min={0}
          max={1}
          step={0.05}
          value={volume}
          onChange={(e) => {
            const v = Number(e.target.value);
            setVolume(v);
            if (audioRef.current) audioRef.current.volume = v;
          }}
        />
      </label>
      <audio
        ref={audioRef}
        preload="none"
        onError={() => { if (tocando) setErro(true); }}
      />
    </div>
  );
}

export default function App() {
  const { sessao, carregando, sair } = useAuth();
  // Link direto para a área do colaborador (?area=radio): cai direto no
  // login do colaborador, sem passar pela página inicial da AMARBN.
  const [tela, setTela] = useState<TelaPublica>(() =>
    new URLSearchParams(window.location.search).get('area') === 'radio'
      ? 'login-colaborador'
      : new URLSearchParams(window.location.search).get('area') === 'noticias'
        ? 'noticias'
        : 'home',
  );
  const [codigoValidacao, setCodigoValidacao] = useState<string | null>(null);
  const [codigoCracha, setCodigoCracha] = useState<string | null>(null);
  const [chaveArea, setChaveArea] = useState(0);

  /** Volta a área logada para o início: remonta o componente na aba inicial. */
  function voltarInicioArea() {
    setChaveArea((c) => c + 1);
    window.scrollTo({ top: 0 });
  }

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const codigo = params.get('validar');
    if (codigo) setCodigoValidacao(codigo);
    const cracha = params.get('validar-colaborador');
    if (cracha) setCodigoCracha(cracha);
  }, []);

  if (carregando) {
    return (
      <div className="pagina">
        <p>Carregando o Portal AMARBN…</p>
      </div>
    );
  }

  if (codigoValidacao) {
    return (
      <div>
        <Cabecalho aoClicarLogo={() => setCodigoValidacao(null)} />
        <Validate codigo={codigoValidacao} aoVoltar={() => setCodigoValidacao(null)} />
        <Rodape />
      </div>
    );
  }

  if (codigoCracha) {
    return (
      <div>
        <Cabecalho aoClicarLogo={() => setCodigoCracha(null)} />
        <ValidateColaborador codigo={codigoCracha} aoVoltar={() => setCodigoCracha(null)} />
        <Rodape />
      </div>
    );
  }

  if (sessao?.papel === 'admin') {
    return (
      <div>
        <Cabecalho nome={sessao.nome} aoSair={sair} aoClicarLogo={voltarInicioArea} />
        <Admin key={chaveArea} />
        <Rodape />
      </div>
    );
  }

  if (sessao?.papel === 'associado') {
    return (
      <div>
        <Cabecalho nome={sessao.nome} aoSair={sair} aoClicarLogo={voltarInicioArea} />
        <MemberArea key={chaveArea} />
        <Rodape />
      </div>
    );
  }

  if (sessao?.papel === 'colaborador_radio') {
    return <RadioArea />;
  }

  return (
    <div>
      <Cabecalho aoClicarLogo={() => setTela('home')} />
      {tela === 'home' && <Home irPara={setTela} />}
      {tela === 'noticias' && <PortalNoticias aoVoltar={() => setTela('home')} />}
      {tela !== 'home' && tela !== 'noticias' && <AuthPage tela={tela} irPara={setTela} />}
      <Rodape />
    </div>
  );
}

export function Cabecalho({ nome, aoSair, aoClicarLogo }: { nome?: string; aoSair?: () => void; aoClicarLogo?: () => void }) {
  return (
    <header className="topo">
      {aoClicarLogo ? (
        <button type="button" className="logo-caixa" onClick={aoClicarLogo} title="Ir para a página inicial" style={{ cursor: 'pointer', border: 'none' }}>
          <img src="/logo-amarbn.jpg" alt="Logomarca AMARBN" />
        </button>
      ) : (
        <span className="logo-caixa">
          <img src="/logo-amarbn.jpg" alt="Logomarca AMARBN" />
        </span>
      )}
      <div className="topo-titulo">
        <h1>AMARBN — Portal do Associado</h1>
      </div>
      <span className="spacer" />
      <ControlesRadio />
      {nome && (
        <nav>
          <span style={{ alignSelf: 'center' }}>Olá, {nome}</span>
          <button className="btn btn-fantasma" onClick={aoSair}>
            Sair
          </button>
        </nav>
      )}
      <p className="topo-legenda">Associação dos Moradores e Agricultores Rurais do Bairro do Nordeste I — Guarabira/PB</p>
    </header>
  );
}

function Rodape() {
  return (
    <footer className="rodape">
      AMARBN — Associação dos Moradores e Agricultores Rurais do Bairro do Nordeste I
      <br />
      CNPJ 08.582.678/0001-31 • Rua Celina Pinto, 637 — Bairro Nordeste I, Guarabira/PB — CEP 58203-490
      <br />
      Fundada em 10/11/1987
      {!isSupabaseConfigured && (
        <p style={{ color: '#b25e00' }}>
          Supabase não configurado neste ambiente. Defina VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY
          conforme o README para liberar cadastros e pagamentos.
        </p>
      )}
    </footer>
  );
}
