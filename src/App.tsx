import { useEffect, useRef, useState } from 'react';
import { useAuth } from './lib/auth';
import { isSupabaseConfigured } from './lib/supabase';
import Home from './pages/Home';
import AuthPage from './pages/Auth';
import Admin from './pages/Admin';
import MemberArea from './pages/Member';
import RadioAdmin from './pages/RadioAdmin';
import RadioArea from './pages/Radio';
import Validate, { ValidateColaborador, ValidateAssinatura, ValidateCertificado } from './pages/Validate';
import PortalNoticias from './pages/Noticias';
import { Aviso } from './components/ui';
import { BotaoMinhaSenha } from './components/alterar-senha';
import { OfertaBiometria } from './components/biometria';
import { podeEntrarPor } from './lib/permissoes';
import type { Sessao } from './lib/auth';

export type TelaPublica = 'home' | 'noticias' | 'login' | 'login-admin' | 'login-associado' | 'criar-cadastro' | 'esqueci-senha' | 'login-colaborador' | 'criar-cadastro-colaborador' | 'esqueci-senha-colaborador';


/** Mini player flutuante da Rádio Nordeste FM 104,9: pequeno, transparente,
 * desliza por cima do conteúdo no topo sem atrapalhar. Tenta começar já
 * tocando (o navegador pode exigir um toque no play), com botão de
 * pausar/tocar e controle de volume. Streaming oficial (site da rádio e
 * Rádios Net): stm1.aovivodigital.com.br:11954/stream. */
const STREAM_RADIO = 'https://stm1.aovivodigital.com.br:11954/stream';


/** Grade oficial da Rádio Nordeste FM 104,9 (radionordestefm.com/programacao,
 * consultada em 13/12/2026; o site informa só o horário de início).
 * Índice: 0=domingo ... 6=sábado. */
const GRADE_RADIO: { hora: string; programa: string }[][] = [
  [ // domingo
    { hora: '07:00', programa: 'Santa Missa — Comunidade Guadalupe' },
    { hora: '08:30', programa: 'Programação Livre' },
    { hora: '12:00', programa: 'Expressão Cultural — Camaleoa' },
    { hora: '14:00', programa: 'Tapete Rosa — Claudiana Antunes' },
    { hora: '18:00', programa: 'Conexão Jesus' },
    { hora: '19:00', programa: 'Santa Missa — Paróquia Santo Antônio' },
  ],
  [ // segunda
    { hora: '05:00', programa: 'Forró da Nossa Gente — Isac Melo' },
    { hora: '07:00', programa: 'Jornal da Comunidade' },
    { hora: '08:30', programa: 'Manhã da Gente — Germano Ferreira' },
    { hora: '11:00', programa: 'Resenha Esportiva — Hilton Santos' },
    { hora: '12:00', programa: 'Programação Livre' },
    { hora: '16:00', programa: 'Na Fonte do Improviso — Cícero Felipe' },
    { hora: '17:00', programa: 'Caminhando com Maria — Ivanildo Clementino' },
    { hora: '19:00', programa: 'A Voz do Brasil' },
  ],
  [ // terça
    { hora: '05:00', programa: 'Forró da Nossa Gente — Isac Melo' },
    { hora: '07:00', programa: 'Jornal da Comunidade' },
    { hora: '08:30', programa: 'Manhã da Gente — Germano Ferreira' },
    { hora: '11:00', programa: 'Resenha Esportiva — Alberto Nascimento' },
    { hora: '12:00', programa: 'Programação Livre' },
    { hora: '15:00', programa: 'Raio de Luz — Cosme da Silva' },
    { hora: '16:00', programa: 'Sessão da Câmara Municipal de Guarabira' },
    { hora: '18:00', programa: 'Terço das Santas Chagas — Luciano Junior' },
    { hora: '19:00', programa: 'A Voz do Brasil' },
  ],
  [ // quarta
    { hora: '05:00', programa: 'Forró da Nossa Gente — Isac Melo' },
    { hora: '07:00', programa: 'Jornal da Comunidade' },
    { hora: '08:30', programa: 'Manhã da Gente — Germano Ferreira' },
    { hora: '11:00', programa: 'Resenha Esportiva — Hilton Santos' },
    { hora: '12:00', programa: 'Flash Back' },
    { hora: '15:00', programa: 'Raio de Luz — Cosme da Silva' },
    { hora: '16:00', programa: 'Na Fonte do Improviso — Cícero Felipe' },
    { hora: '18:00', programa: 'Terço dos Homens — Josafá e Luciano' },
    { hora: '19:00', programa: 'A Voz do Brasil' },
  ],
  [ // quinta
    { hora: '05:00', programa: 'Forró da Nossa Gente — Isac Melo' },
    { hora: '07:00', programa: 'Jornal da Comunidade' },
    { hora: '08:30', programa: 'Manhã da Gente — Germano Ferreira' },
    { hora: '11:00', programa: 'Resenha Esportiva — Hilton Santos' },
    { hora: '15:00', programa: 'Raio de Luz — Cosme da Silva' },
    { hora: '16:00', programa: 'Sessão da Câmara Municipal de Guarabira' },
    { hora: '18:00', programa: 'Programação Musical' },
    { hora: '19:00', programa: 'A Voz do Brasil' },
  ],
  [ // sexta
    { hora: '05:00', programa: 'Forró da Nossa Gente — Isac Melo' },
    { hora: '07:00', programa: 'Jornal da Comunidade' },
    { hora: '08:30', programa: 'Manhã da Gente — Germano Ferreira' },
    { hora: '11:00', programa: 'Resenha Esportiva — Hilton Santos' },
    { hora: '12:00', programa: 'Programa Itinerante na Comunidade — Márcio Cuiabá' },
    { hora: '16:00', programa: 'Na Fonte do Improviso — Cícero Felipe' },
    { hora: '17:00', programa: 'Testemunhando a Fé — Adão Benício' },
    { hora: '18:00', programa: 'AA na Comunidade' },
    { hora: '19:00', programa: 'A Voz do Brasil' },
  ],
  [ // sábado
    { hora: '07:00', programa: 'Na Construção da Cidadania — Sebastião Santos' },
    { hora: '09:00', programa: 'Trabalhador Consciente' },
    { hora: '10:00', programa: 'Democracia em Foco' },
    { hora: '11:00', programa: 'Bregaiada do Boydhega — Mauricio Evaristo' },
    { hora: '14:00', programa: 'Tapete Rosa — Claudiana Antunes' },
    { hora: '16:00', programa: 'Túnel do Tempo' },
  ],
];

function programaNoAr(agora: Date) {
  const minutos = agora.getHours() * 60 + agora.getMinutes();
  const hoje = GRADE_RADIO[agora.getDay()];
  let atual: { hora: string; programa: string } | null = null;
  let proximo: { hora: string; programa: string } | null = null;
  for (const item of hoje) {
    const [h, m] = item.hora.split(':').map(Number);
    if (h * 60 + m <= minutos) atual = item;
    else { proximo = item; break; }
  }
  if (!proximo) {
    const amanha = GRADE_RADIO[(agora.getDay() + 1) % 7];
    if (amanha.length) proximo = amanha[0];
  }
  return { atual, proximo };
}

function ControlesRadio() {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [tocando, setTocando] = useState(false);
  const [volume, setVolume] = useState(0.8);
  const [erro, setErro] = useState(false);
  const [noAr, setNoAr] = useState(() => programaNoAr(new Date()));
  useEffect(() => {
    const t = setInterval(() => setNoAr(programaNoAr(new Date())), 60000);
    return () => clearInterval(t);
  }, []);

  // Compatibilidade com o carro e a tela de bloqueio: nome do programa,
  // logomarca e controles de play/pausa no painel do carro (Bluetooth),
  // na tela de bloqueio e nos fones — via Media Session.
  useEffect(() => {
    if (!('mediaSession' in navigator)) return;
    navigator.mediaSession.metadata = new MediaMetadata({
      title: noAr.atual ? noAr.atual.programa : 'Rádio Nordeste FM 104,9 ao vivo',
      artist: 'Rádio Nordeste FM 104,9 — Guarabira/PB',
      album: 'AMARBN — Portal do Associado',
      artwork: [
        { src: '/logo-nordeste.png', sizes: '512x512', type: 'image/png' },
        { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
      ],
    });
    navigator.mediaSession.playbackState = tocando ? 'playing' : 'paused';
    navigator.mediaSession.setActionHandler('play', () => { tocar(); });
    navigator.mediaSession.setActionHandler('pause', () => { pausar(); });
    navigator.mediaSession.setActionHandler('stop', () => { pausar(); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [noAr, tocando]);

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
      <span className="radio-tela" aria-live="polite">
        <strong>
          {erro
            ? 'Streaming fora do ar no momento'
            : noAr.atual
              ? `No ar agora: ${noAr.atual.programa} (desde ${noAr.atual.hora})`
              : 'Rádio Nordeste FM 104,9 — Guarabira/PB'}
        </strong>
        <small>
          {noAr.proximo
            ? `A seguir, às ${noAr.proximo.hora}: ${noAr.proximo.programa}`
            : tocando
              ? 'Transmissão ao vivo em reprodução'
              : 'Selecione reproduzir para ouvir a transmissão ao vivo'}
        </small>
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
      ? 'login'
      : new URLSearchParams(window.location.search).get('area') === 'noticias'
        ? 'noticias'
        : 'home',
  );
  const [codigoValidacao, setCodigoValidacao] = useState<string | null>(null);
  const [codigoCracha, setCodigoCracha] = useState<string | null>(null);
  const [codigoAssinatura, setCodigoAssinatura] = useState<string | null>(null);
  const [codigoCertificado, setCodigoCertificado] = useState<string | null>(null);
  const [chaveArea, setChaveArea] = useState(0);
  const [avisoRadio, setAvisoRadio] = useState('');
  const [erroRadio, setErroRadio] = useState('');
  const [identidadeFinanceiro, setIdentidadeFinanceiro] = useState<'amarbn' | 'radio' | null>(null);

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
    const assinatura = params.get('validar-assinatura');
    if (assinatura) setCodigoAssinatura(assinatura);
    const certificado = params.get('validar-certificado');
    if (certificado) setCodigoCertificado(certificado);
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

  if (codigoAssinatura) {
    return (
      <div>
        <Cabecalho aoClicarLogo={() => setCodigoAssinatura(null)} />
        <ValidateAssinatura codigo={codigoAssinatura} aoVoltar={() => setCodigoAssinatura(null)} />
        <Rodape />
      </div>
    );
  }

  if (codigoCertificado) {
    return (
      <div>
        <Cabecalho aoClicarLogo={() => setCodigoCertificado(null)} />
        <ValidateCertificado codigo={codigoCertificado} aoVoltar={() => setCodigoCertificado(null)} />
        <Rodape />
      </div>
    );
  }

  if (sessao) {
    return (
      <AreaLogada
        key={sessao.usuarioId}
        sessao={sessao}
        chaveArea={chaveArea}
        aoSair={sair}
        aoClicarLogo={voltarInicioArea}
        identidadeFinanceiro={identidadeFinanceiro}
        aoMudarIdentidadeFinanceiro={setIdentidadeFinanceiro}
        avisoRadio={avisoRadio}
        erroRadio={erroRadio}
        aoAvisarRadio={(t) => { setErroRadio(''); setAvisoRadio(t); window.scrollTo({ top: 0, behavior: 'smooth' }); }}
        aoErroRadio={(t) => { setAvisoRadio(''); setErroRadio(t); window.scrollTo({ top: 0, behavior: 'smooth' }); }}
      />
    );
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

type AreaId = 'associado' | 'colaborador';
type LadoDiretoria = 'amarbn' | 'radio';

/** Área logada única (Alex, 17/12/2026): um só login.
 * - Pessoa comum: associado vê AMARBN, colaborador vê a Rádio, quem
 *   tem os dois alterna nas abas.
 * - Diretoria: UM ÚNICO botão "Diretoria" (nada de quatro botões).
 *   Logando, já está dentro dos dois lados que tem acesso e escolhe
 *   AMARBN ou Rádio Nordeste FM lá dentro. O cadastro pessoal fica
 *   dentro de cada lado: quem já tem, abre direto; quem não tem,
 *   cria/entra lá dentro mesmo, sem deslogar da diretoria. */
function AreaLogada({ sessao, chaveArea, aoSair, aoClicarLogo, identidadeFinanceiro, aoMudarIdentidadeFinanceiro, avisoRadio, erroRadio, aoAvisarRadio, aoErroRadio }: {
  sessao: Sessao;
  chaveArea: number;
  aoSair: () => void;
  aoClicarLogo: () => void;
  identidadeFinanceiro: 'amarbn' | 'radio' | null;
  aoMudarIdentidadeFinanceiro: (i: 'amarbn' | 'radio' | null) => void;
  avisoRadio: string;
  erroRadio: string;
  aoAvisarRadio: (t: string) => void;
  aoErroRadio: (t: string) => void;
}) {
  const ehDiretoria = sessao.papel === 'admin';
  const lados: { id: LadoDiretoria; rotulo: string; descricao: string; logo: string; cadastro: string }[] = [];
  if (ehDiretoria && podeEntrarPor(sessao.nivel, 'amarbn')) lados.push({ id: 'amarbn', rotulo: '🏛️ AMARBN', descricao: 'Associados, contribuições, financeiro e documentos da AMARBN', logo: '/logo-amarbn.jpg', cadastro: sessao.associadoId ? '💚 Cadastro de Associado AMARBN vinculado a este acesso.' : '💚 Cadastro de Associado AMARBN ainda não vinculado a este acesso; o registro pode ser concluído nesta área.' });
  if (ehDiretoria && podeEntrarPor(sessao.nivel, 'radio')) lados.push({ id: 'radio', rotulo: '📻 Rádio Nordeste FM', descricao: 'Programas, colaboradores e financeiro da Rádio Nordeste FM', logo: '/logo-nordeste-grande.png', cadastro: sessao.colaboradorId ? '🎙️ Cadastro de Colaborador Rádio Nordeste vinculado a este acesso.' : '🎙️ Cadastro de Colaborador Rádio Nordeste ainda não vinculado a este acesso; o registro pode ser concluído nesta área.' });

  const areasPessoais: { id: AreaId; rotulo: string }[] = [];
  if (sessao.associadoId) areasPessoais.push({ id: 'associado', rotulo: '💚 Associado AMARBN' });
  if (sessao.colaboradorId) areasPessoais.push({ id: 'colaborador', rotulo: '📻 Colaborador Rádio Nordeste' });

  const ladoPadrao: LadoDiretoria | null = !ehDiretoria ? null
    : sessao.origem && lados.some((l) => l.id === sessao.origem) ? sessao.origem
    : lados.length === 1 ? lados[0].id
    : null; // diretoria dos dois lados: escolhe lá dentro
  const [lado, setLado] = useState<LadoDiretoria | null>(ladoPadrao);
  const [visao, setVisao] = useState<'diretoria' | 'pessoal' | 'cadastro'>('diretoria');
  const [areaPessoal, setAreaPessoal] = useState<AreaId | null>(areasPessoais[0]?.id ?? null);
  const [telaCadastro, setTelaCadastro] = useState<TelaPublica>('criar-cadastro');
  const ladoAtual = lado && lados.some((l) => l.id === lado) ? lado : ladoPadrao;
  const areaPessoalAtual = areaPessoal && areasPessoais.some((a) => a.id === areaPessoal) ? areaPessoal : areasPessoais[0]?.id ?? null;
  const identidade = identidadeFinanceiro ?? ((ehDiretoria ? ladoAtual === 'radio' : areaPessoalAtual === 'colaborador') ? 'radio' : 'amarbn');
  const temCadastroDoLado = ladoAtual === 'amarbn' ? Boolean(sessao.associadoId) : Boolean(sessao.colaboradorId);

  function abrirLado(novoLado: LadoDiretoria) {
    setLado(novoLado);
    setVisao('diretoria');
    aoMudarIdentidadeFinanceiro(null);
    window.scrollTo({ top: 0 });
  }

  return (
    <div>
      <Cabecalho interno identidade={identidade} nome={sessao.nome} aoSair={aoSair} aoClicarLogo={aoClicarLogo} />
      {/* Após entrar com senha, oferece ativar a digital/Face ID
          só no smartphone (Alex, 18/12/2026); dispensável. No
          computador nada é oferecido. */}
      <main className="pagina" style={{ paddingTop: 0, paddingBottom: 0 }}>
        <OfertaBiometria sessao={sessao} />
      </main>
      {ehDiretoria ? (
        <nav className="abas-areas" aria-label="Diretoria">
          <button type="button" className="ativa botao-diretoria-unico" onClick={() => { setLado(null); setVisao('diretoria'); aoMudarIdentidadeFinanceiro(null); window.scrollTo({ top: 0 }); }}>
            🏛️ Diretoria{ladoAtual ? ` — ${ladoAtual === 'amarbn' ? 'AMARBN' : 'Rádio Nordeste FM'} (alterar área)` : ''}
          </button>
        </nav>
      ) : areasPessoais.length > 1 && (
        <nav className="abas-areas" aria-label="Suas áreas">
          {areasPessoais.map((a) => (
            <button key={a.id} type="button" className={a.id === areaPessoalAtual ? 'ativa' : ''} onClick={() => { setAreaPessoal(a.id); aoMudarIdentidadeFinanceiro(null); window.scrollTo({ top: 0 }); }}>
              {a.rotulo}
            </button>
          ))}
        </nav>
      )}
      {ehDiretoria && !ladoAtual ? (
        <main className="pagina">
          <section className="escolha-areas">
            <h2>Área da Diretoria — {sessao.nome}</h2>
            <p>Selecione a área institucional que deseja administrar. O cadastro pessoal correspondente permanece disponível em cada área, sem necessidade de nova autenticação.</p>
            <div className="escolha-grade">
              {lados.map((l) => (
                <button key={l.id} type="button" className="escolha-cartao" onClick={() => abrirLado(l.id)}>
                  <img src={l.logo} alt="" />
                  <strong>{l.rotulo}</strong>
                  <span>{l.descricao}</span>
                  <span className="escolha-status">{l.cadastro}</span>
                </button>
              ))}
            </div>
          </section>
        </main>
      ) : ehDiretoria && ladoAtual ? (
        <>
          <nav className="segmento-dentro" aria-label={ladoAtual === 'amarbn' ? 'Área da AMARBN' : 'Área da Rádio Nordeste FM'}>
            <button type="button" className={visao === 'diretoria' ? 'ativa' : ''} onClick={() => setVisao('diretoria')}>
              '🏛️ Diretoria'
            </button>
            <button type="button" className={visao !== 'diretoria' ? 'ativa' : ''} onClick={() => { setTelaCadastro(ladoAtual === 'amarbn' ? 'criar-cadastro' : 'criar-cadastro-colaborador'); setVisao(temCadastroDoLado ? 'pessoal' : 'cadastro'); window.scrollTo({ top: 0 }); }}>
              {temCadastroDoLado ? '👤 Meu cadastro' : '➕ Criar meu cadastro'}
            </button>
          </nav>
          {visao === 'diretoria' && ladoAtual === 'amarbn' && (
            <Admin key={chaveArea} aoMudarIdentidadeFinanceiro={aoMudarIdentidadeFinanceiro} />
          )}
          {visao === 'diretoria' && ladoAtual === 'radio' && (
            <main className="pagina">
              {avisoRadio && <Aviso tipo="sucesso" texto={avisoRadio} />}
              {erroRadio && <Aviso tipo="erro" texto={erroRadio} />}
              <RadioAdmin key={chaveArea} aoMudarIdentidadeFinanceiro={aoMudarIdentidadeFinanceiro} aoAvisar={aoAvisarRadio} aoErro={aoErroRadio} nivel={sessao.nivel} />
            </main>
          )}
          {visao !== 'diretoria' && ladoAtual === 'amarbn' && (
            sessao.associadoId ? (
              <main className="pagina">
                <Aviso tipo="info" texto="Cadastro pessoal de Associado AMARBN acessado por meio do perfil da diretoria." />
                <MemberArea key={chaveArea} associadoIdDireto={sessao.associadoId} embutido />
              </main>
            ) : (
              <>
                <main className="pagina"><Aviso tipo="info" texto="Não há cadastro de Associado AMARBN vinculado a este acesso. O registro pode ser concluído nesta área, mantida a sessão da diretoria." /></main>
                <AuthPage tela={telaCadastro === 'criar-cadastro-colaborador' ? 'criar-cadastro' : telaCadastro} irPara={setTelaCadastro} />
              </>
            )
          )}
          {visao !== 'diretoria' && ladoAtual === 'radio' && (
            sessao.colaboradorId ? (
              <main className="pagina">
                <Aviso tipo="info" texto="Cadastro pessoal de Colaborador Rádio Nordeste acessado por meio do perfil da diretoria." />
                <RadioArea key={chaveArea} colaboradorIdDireto={sessao.colaboradorId} embutido />
              </main>
            ) : (
              <>
                <main className="pagina"><Aviso tipo="info" texto="Não há cadastro de Colaborador Rádio Nordeste vinculado a este acesso. O registro pode ser concluído nesta área, mantida a sessão da diretoria." /></main>
                <AuthPage tela={telaCadastro === 'criar-cadastro' ? 'criar-cadastro-colaborador' : telaCadastro} irPara={setTelaCadastro} />
              </>
            )
          )}
        </>
      ) : areaPessoalAtual === 'associado' ? (
        <main className="pagina">
          <MemberArea key={chaveArea} associadoIdDireto={sessao.associadoId ?? undefined} embutido />
        </main>
      ) : areaPessoalAtual === 'colaborador' ? (
        <main className="pagina">
          <RadioArea key={chaveArea} colaboradorIdDireto={sessao.colaboradorId ?? undefined} embutido />
        </main>
      ) : (
        <main className="pagina"><Aviso tipo="info" texto="A vinculação do cadastro está em processamento. Encerre a sessão e autentique-se novamente para acessar a área correspondente." /></main>
      )}
      <Rodape />
    </div>
  );
}

export function Cabecalho({ nome, aoSair, aoClicarLogo, interno, identidade = 'amarbn' }: { nome?: string; aoSair?: () => void; aoClicarLogo?: () => void; interno?: boolean; identidade?: 'amarbn' | 'radio' }) {
  if (interno) {
    // Páginas internas: sem o play da rádio, para não atrapalhar quem está logado.
    const logoInterno = identidade === 'radio'
      ? { src: '/logo-nordeste-grande.png', alt: 'Logomarca Rádio Nordeste FM 104,9' }
      : { src: '/logo-amarbn.jpg', alt: 'Logomarca AMARBN' };
    return (
      <header className={`topo topo-identidade-${identidade}`}>
        {aoClicarLogo ? (
          <button type="button" className="logo-caixa" onClick={aoClicarLogo} title="Ir para a página inicial" style={{ cursor: 'pointer', border: 'none' }}>
            <img src={logoInterno.src} alt={logoInterno.alt} />
          </button>
        ) : (
          <span className="logo-caixa">
            <img src={logoInterno.src} alt={logoInterno.alt} />
          </span>
        )}
        <span className="spacer" />
        {nome && (
          <nav>
            <span style={{ alignSelf: 'center' }}>Olá, {nome}</span>
            <BotaoMinhaSenha />
            <button className="btn btn-fantasma" onClick={aoSair}>
              Sair
            </button>
          </nav>
        )}
      </header>
    );
  }
  return (
    <>
    <header className="topo topo-radio">
      {aoClicarLogo ? (
        <button type="button" className="logo-caixa logo-radio-caixa" onClick={aoClicarLogo} title="Ir para a página inicial" style={{ cursor: 'pointer', border: 'none' }}>
          <img src="/logo-nordeste-grande.png" alt="Logomarca Rádio Nordeste FM 104,9" />
        </button>
      ) : (
        <span className="logo-caixa logo-radio-caixa">
          <img src="/logo-nordeste-grande.png" alt="Logomarca Rádio Nordeste FM 104,9" />
        </span>
      )}
      {nome && (
        <nav>
          <span style={{ alignSelf: 'center' }}>Olá, {nome}</span>
          <button className="btn btn-fantasma" onClick={aoSair}>
            Sair
          </button>
        </nav>
      )}
    </header>
    {/* Play fora do cabeçalho: barra transparente FIXA na tela, desliza
        por cima da página ao rolar (Alex, 14/12/2026). Dentro do header
        com backdrop-filter o position:fixed quebrava e o play sumia. */}
    <ControlesRadio />
    </>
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
      <br />
      <strong>Desenvolvido por Alex Paiva ® 2026</strong>
      {!isSupabaseConfigured && (
        <p style={{ color: '#b25e00' }}>
          Serviço temporariamente indisponível. Por favor, tente novamente mais tarde ou procure a diretoria.
        </p>
      )}
    </footer>
  );
}
