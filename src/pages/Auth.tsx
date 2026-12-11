import { useEffect, useState, type FormEvent } from 'react';
import { useAuth } from '../lib/auth';
import { requireSupabase } from '../lib/supabase';
import { Botao, Campo, Cartao, Aviso } from '../components/ui';
import type { TelaPublica } from '../App';

const TITULOS: Record<TelaPublica, string> = {
  home: '',
  'login-admin': 'Acesso da Diretoria',
  'login-associado': 'Área do Associado',
  'primeiro-acesso': 'Primeiro Acesso do Associado',
  'esqueci-senha': 'Esqueci Minha Senha',
  'pre-cadastro': 'Quero me associar — Pré-cadastro',
  'login-colaborador': 'Rádio Nordeste FM 104,9 — Área do Colaborador',
  'primeiro-acesso-colaborador': 'Primeiro Acesso — Colaborador da Rádio',
};

export default function AuthPage({ tela, irPara }: { tela: TelaPublica; irPara: (t: TelaPublica) => void }) {
  const auth = useAuth();
  const [erro, setErro] = useState('');
  const [ok, setOk] = useState('');
  const [carregando, setCarregando] = useState(false);
  const [temAdmin, setTemAdmin] = useState(true);
  const [etapaRecuperacao, setEtapaRecuperacao] = useState(false);
  const [fotoPreCadastro, setFotoPreCadastro] = useState<File | null>(null);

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
              <PrimeiroAdmin onOk={() => setOk('Acesso da diretoria criado. Você já está logado.')} />
            ) : (
              <form
                onSubmit={(e) =>
                  enviar(async () => {
                    const fd = new FormData(e.currentTarget);
                    await auth.entrarAdmin(String(fd.get('email')), String(fd.get('senha')));
                  }, e)
                }
              >
                <Campo name="email" type="email" required rotulo="E-mail da diretoria" placeholder="admin@amarbn.org.br" />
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
                await auth.entrarAssociado(String(fd.get('matriculaOuCpf')), String(fd.get('senha')));
              }, e)
            }
          >
            <Campo name="matriculaOuCpf" required rotulo="Matrícula ou CPF" placeholder="0001 ou 000.000.000-00" />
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

        {tela === 'pre-cadastro' && (
          <form
            onSubmit={(e) =>
              enviar(async () => {
                const fd = new FormData(e.currentTarget);
                await auth.preCadastrar({
                  nome: String(fd.get('nome')),
                  cpf: String(fd.get('cpf')),
                  telefone: String(fd.get('telefone')),
                  nascimento: String(fd.get('nascimento')),
                  endereco: String(fd.get('endereco')),
                  bairro: String(fd.get('bairro') || ''),
                  senha: String(fd.get('senha')),
                  foto: fotoPreCadastro ?? undefined,
                });
                setOk('Pré-cadastro realizado com sucesso. Você já está logado na área do associado.');
              }, e)
            }
          >
            <p style={{ fontSize: '0.9rem', color: 'var(--muted)' }}>
              Preencha os dados essenciais para se associar. Você poderá completar o restante do
              cadastro depois, com a administração.
            </p>
            <Campo name="nome" required rotulo="Nome completo" />
            <Campo name="cpf" required rotulo="CPF" placeholder="000.000.000-00" />
            <Campo name="telefone" required rotulo="Telefone / WhatsApp" placeholder="(84) 99999-9999" />
            <Campo name="nascimento" type="date" required rotulo="Data de nascimento" />
            <Campo name="endereco" required rotulo="Endereço (rua e número)" />
            <Campo name="bairro" rotulo="Bairro" />
            <Campo name="senha" type="password" required minLength={6} rotulo="Crie uma senha (mín. 6 caracteres)" />
            <label className="campo">
              <span>Fotografia</span>
              <input type="file" accept="image/*" onChange={(e) => setFotoPreCadastro(e.target.files?.[0] ?? null)} />
            </label>
            <Botao disabled={carregando}>{carregando ? 'Cadastrando…' : 'Fazer meu pré-cadastro'}</Botao>
            <p style={{ fontSize: '0.88rem' }}>
              Já é associado e ainda não tem senha?{' '}
              <a href="#" onClick={(ev) => { ev.preventDefault(); irPara('primeiro-acesso'); }}>
                Faça seu primeiro acesso
              </a>
            </p>
          </form>
        )}

        {tela === 'login-colaborador' && (
          <form
            onSubmit={(e) =>
              enviar(async () => {
                const fd = new FormData(e.currentTarget);
                await auth.entrarColaborador(String(fd.get('codigoOuCpf')), String(fd.get('senha')));
              }, e)
            }
          >
            <div style={{ textAlign: 'center', marginBottom: 12 }}>
              <img src="/logo-nordeste.png" alt="Logomarca da Rádio Nordeste FM 104,9" style={{ maxWidth: 220, width: '100%' }} />
            </div>
            <p style={{ fontSize: '0.9rem', color: 'var(--muted)' }}>
              Acesso exclusivo dos colaboradores da Rádio Nordeste FM 104,9. Use o código informado
              pela diretoria (ex.: R001) ou o seu CPF, e sua senha.
            </p>
            <Campo name="codigoOuCpf" required rotulo="Código ou CPF" placeholder="R001 ou 000.000.000-00" />
            <Campo name="senha" type="password" required rotulo="Senha" />
            <Botao disabled={carregando}>{carregando ? 'Entrando…' : 'Entrar'}</Botao>
            <p style={{ fontSize: '0.88rem' }}>
              Ainda não tem senha?{' '}
              <a href="#" onClick={(ev) => { ev.preventDefault(); irPara('primeiro-acesso-colaborador'); }}>
                Faça seu primeiro acesso
              </a>
            </p>
          </form>
        )}

        {tela === 'primeiro-acesso-colaborador' && (
          <form
            onSubmit={(e) =>
              enviar(async () => {
                const fd = new FormData(e.currentTarget);
                await auth.primeiroAcessoColaborador(
                  String(fd.get('codigo')),
                  String(fd.get('cpf')),
                  String(fd.get('senha')),
                );
                setOk('Senha criada com sucesso. Você já está logado.');
              }, e)
            }
          >
            <div style={{ textAlign: 'center', marginBottom: 12 }}>
              <img src="/logo-nordeste.png" alt="Logomarca da Rádio Nordeste FM 104,9" style={{ maxWidth: 220, width: '100%' }} />
            </div>
            <p style={{ fontSize: '0.9rem', color: 'var(--muted)' }}>
              Informe seu código e CPF cadastrados para criar sua senha de acesso.
            </p>
            <Campo name="codigo" required rotulo="Código do colaborador" placeholder="R001" />
            <Campo name="cpf" required rotulo="CPF" placeholder="000.000.000-00" />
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
  const [salvando, setSalvando] = useState(false);
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        setErro('');
        setSalvando(true);
        try {
          const fd = new FormData(e.currentTarget);
          await auth.criarPrimeiroAdmin(
            String(fd.get('nome')),
            String(fd.get('email')),
            String(fd.get('senha')),
          );
          onOk();
        } catch (err) {
          setErro(err instanceof Error ? err.message : 'Não foi possível criar o acesso da diretoria.');
        } finally {
          setSalvando(false);
        }
      }}
    >
      {erro && <Aviso tipo="erro" texto={erro} />}
      <p style={{ fontSize: '0.9rem', color: 'var(--muted)' }}>
        Nenhum acesso da diretoria cadastrado ainda. Crie o primeiro acesso da diretoria.
      </p>
      <Campo name="nome" required rotulo="Nome completo" />
      <Campo name="email" type="email" required rotulo="E-mail" />
      <Campo name="senha" type="password" required minLength={6} rotulo="Senha (mín. 6 caracteres)" />
      <Botao disabled={salvando}>{salvando ? 'Criando…' : 'Criar acesso da diretoria'}</Botao>
    </form>
  );
}
