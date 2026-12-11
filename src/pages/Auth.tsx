import { useEffect, useState, type FormEvent } from 'react';
import { useAuth } from '../lib/auth';
import { requireSupabase } from '../lib/supabase';
import { Botao, Campo, Cartao, Aviso } from '../components/ui';
import type { TelaPublica } from '../App';

const TITULOS: Record<TelaPublica, string> = {
  home: '',
  'login-admin': 'Acesso do Administrador',
  'login-associado': 'Área do Associado',
  'primeiro-acesso': 'Primeiro Acesso do Associado',
  'esqueci-senha': 'Esqueci Minha Senha',
};

export default function AuthPage({ tela, irPara }: { tela: TelaPublica; irPara: (t: TelaPublica) => void }) {
  const auth = useAuth();
  const [erro, setErro] = useState('');
  const [ok, setOk] = useState('');
  const [carregando, setCarregando] = useState(false);
  const [temAdmin, setTemAdmin] = useState(true);
  const [etapaRecuperacao, setEtapaRecuperacao] = useState(false);

  useEffect(() => {
    if (tela !== 'login-admin') return;
    (async () => {
      try {
        const { count } = await requireSupabase()
          .from('usuarios')
          .select('id', { count: 'exact', head: true })
          .eq('papel', 'admin');
        setTemAdmin((count ?? 0) > 0);
      } catch {
        setTemAdmin(true);
      }
    })();
  }, [tela]);

  async function enviar(fn: () => Promise<void>, e: FormEvent) {
    e.preventDefault();
    setErro('');
    setOk('');
    setCarregando(true);
    try {
      await fn();
    } catch (err) {
      setErro(err instanceof Error ? err.message : 'Ocorreu um erro. Tente novamente.');
    } finally {
      setCarregando(false);
    }
  }

  return (
    <main className="pagina" style={{ maxWidth: 560 }}>
      <Cartao titulo={TITULOS[tela]}>
        {erro && <Aviso tipo="erro" texto={erro} />}
        {ok && <Aviso tipo="sucesso" texto={ok} />}

        {tela === 'login-admin' && (
          <>
            {!temAdmin ? (
              <PrimeiroAdmin onOk={() => setOk('Administrador criado. Você já está logado.')} />
            ) : (
              <form
                onSubmit={(e) =>
                  enviar(async () => {
                    const fd = new FormData(e.currentTarget);
                    await auth.entrarAdmin(String(fd.get('email')), String(fd.get('senha')));
                  }, e)
                }
              >
                <Campo name="email" type="email" required rotulo="E-mail do administrador" placeholder="admin@amarbn.org.br" />
                <Campo name="senha" type="password" required rotulo="Senha" />
                <Botao disabled={carregando}>{carregando ? 'Entrando…' : 'Entrar'}</Botao>
              </form>
            )}
          </>
        )}

        {tela === 'login-associado' && (
          <form
            onSubmit={(e) =>
              enviar(async () => {
                const fd = new FormData(e.currentTarget);
                await auth.entrarAssociado(String(fd.get('matricula')), String(fd.get('senha')));
              }, e)
            }
          >
            <Campo name="matricula" required rotulo="Número de matrícula" placeholder="0001" />
            <Campo name="senha" type="password" required rotulo="Senha" />
            <Botao disabled={carregando}>{carregando ? 'Entrando…' : 'Entrar'}</Botao>
            <p style={{ fontSize: '0.88rem' }}>
              Ainda não tem senha?{' '}
              <a href="#" onClick={(ev) => { ev.preventDefault(); irPara('primeiro-acesso'); }}>
                Faça seu primeiro acesso
              </a>
            </p>
          </form>
        )}

        {tela === 'primeiro-acesso' && (
          <form
            onSubmit={(e) =>
              enviar(async () => {
                const fd = new FormData(e.currentTarget);
                await auth.primeiroAcesso(
                  String(fd.get('matricula')),
                  String(fd.get('cpf')),
                  String(fd.get('nascimento')),
                  String(fd.get('senha')),
                );
                setOk('Senha criada com sucesso. Você já está logado.');
              }, e)
            }
          >
            <p style={{ fontSize: '0.9rem', color: 'var(--muted)' }}>
              Informe os dados do seu cadastro para criar sua senha de acesso.
            </p>
            <Campo name="matricula" required rotulo="Número de matrícula" placeholder="0001" />
            <Campo name="cpf" required rotulo="CPF" placeholder="000.000.000-00" />
            <Campo name="nascimento" type="date" required rotulo="Data de nascimento" />
            <Campo name="senha" type="password" required minLength={6} rotulo="Crie uma senha (mín. 6 caracteres)" />
            <Botao disabled={carregando}>{carregando ? 'Validando…' : 'Criar minha senha'}</Botao>
          </form>
        )}

        {tela === 'esqueci-senha' && !etapaRecuperacao && (
          <form
            onSubmit={(e) =>
              enviar(async () => {
                const fd = new FormData(e.currentTarget);
                const okValidacao = await auth.validarRecuperacao(
                  String(fd.get('matricula')),
                  String(fd.get('cpf')),
                  String(fd.get('nascimento')),
                );
                if (okValidacao) setEtapaRecuperacao(true);
              }, e)
            }
          >
            <p style={{ fontSize: '0.9rem', color: 'var(--muted)' }}>
              Para sua segurança, confirme sua identidade com os dados do cadastro.
            </p>
            <Campo name="matricula" required rotulo="Número de matrícula" placeholder="0001" />
            <Campo name="cpf" required rotulo="CPF" placeholder="000.000.000-00" />
            <Campo name="nascimento" type="date" required rotulo="Data de nascimento" />
            <Botao disabled={carregando}>Validar meus dados</Botao>
          </form>
        )}

        {tela === 'esqueci-senha' && etapaRecuperacao && (
          <form
            onSubmit={(e) =>
              enviar(async () => {
                const fd = new FormData(e.currentTarget);
                await auth.redefinirSenhaAssociado(String(fd.get('matricula')), String(fd.get('novaSenha')));
                setOk('Senha redefinida. Volte e faça login com a nova senha.');
                setEtapaRecuperacao(false);
              }, e)
            }
          >
            <Campo name="matricula" required rotulo="Número de matrícula" placeholder="0001" />
            <Campo name="novaSenha" type="password" required minLength={6} rotulo="Nova senha (mín. 6 caracteres)" />
            <Botao disabled={carregando}>Redefinir senha</Botao>
          </form>
        )}

        <div className="acoes">
          <button className="btn btn-fantasma-escuro" onClick={() => irPara('home')}>
            ← Voltar à página inicial
          </button>
        </div>
      </Cartao>
    </main>
  );
}

function PrimeiroAdmin({ onOk }: { onOk: () => void }) {
  const auth = useAuth();
  const [erro, setErro] = useState('');
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        setErro('');
        try {
          const fd = new FormData(e.currentTarget);
          await auth.criarPrimeiroAdmin(
            String(fd.get('nome')),
            String(fd.get('email')),
            String(fd.get('senha')),
          );
          onOk();
        } catch (err) {
          setErro(err instanceof Error ? err.message : 'Não foi possível criar o administrador.');
        }
      }}
    >
      {erro && <Aviso tipo="erro" texto={erro} />}
      <p style={{ fontSize: '0.9rem', color: 'var(--muted)' }}>
        Nenhum administrador cadastrado ainda. Crie o primeiro administrador da associação.
      </p>
      <Campo name="nome" required rotulo="Nome completo" />
      <Campo name="email" type="email" required rotulo="E-mail" />
      <Campo name="senha" type="password" required minLength={6} rotulo="Senha (mín. 6 caracteres)" />
      <Botao>Criar primeiro administrador</Botao>
    </form>
  );
}
