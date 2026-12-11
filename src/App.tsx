import { useEffect, useState } from 'react';
import { useAuth } from './lib/auth';
import { isSupabaseConfigured } from './lib/supabase';
import Home from './pages/Home';
import AuthPage from './pages/Auth';
import Admin from './pages/Admin';
import MemberArea from './pages/Member';
import RadioArea from './pages/Radio';
import Validate from './pages/Validate';

export type TelaPublica = 'home' | 'login-admin' | 'login-associado' | 'primeiro-acesso' | 'esqueci-senha' | 'pre-cadastro' | 'login-colaborador' | 'primeiro-acesso-colaborador';

export default function App() {
  const { sessao, carregando, sair } = useAuth();
  const [tela, setTela] = useState<TelaPublica>('home');
  const [codigoValidacao, setCodigoValidacao] = useState<string | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const codigo = params.get('validar');
    if (codigo) setCodigoValidacao(codigo);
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
        <Cabecalho />
        <Validate codigo={codigoValidacao} aoVoltar={() => setCodigoValidacao(null)} />
        <Rodape />
      </div>
    );
  }

  if (sessao?.papel === 'admin') {
    return (
      <div>
        <Cabecalho nome={sessao.nome} aoSair={sair} />
        <Admin />
        <Rodape />
      </div>
    );
  }

  if (sessao?.papel === 'associado') {
    return (
      <div>
        <Cabecalho nome={sessao.nome} aoSair={sair} />
        <MemberArea />
        <Rodape />
      </div>
    );
  }

  if (sessao?.papel === 'colaborador_radio') {
    return <RadioArea />;
  }

  return (
    <div>
      <Cabecalho />
      {tela === 'home' && <Home irPara={setTela} />}
      {tela !== 'home' && <AuthPage tela={tela} irPara={setTela} />}
      <Rodape />
    </div>
  );
}

export function Cabecalho({ nome, aoSair }: { nome?: string; aoSair?: () => void }) {
  return (
    <header className="topo">
      <span className="logo-caixa">
        <img src="/logo-amarbn.jpg" alt="Logomarca AMARBN" />
      </span>
      <div>
        <h1>AMARBN — Portal do Associado</h1>
        <p>Associação dos Moradores e Agricultores Rurais do Bairro do Nordeste I — Guarabira/PB</p>
      </div>
      <span className="spacer" />
      {nome && (
        <nav>
          <span style={{ alignSelf: 'center' }}>Olá, {nome}</span>
          <button className="btn btn-fantasma" onClick={aoSair}>
            Sair
          </button>
        </nav>
      )}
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
