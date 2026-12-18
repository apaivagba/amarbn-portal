import { useEffect, useState, type FormEvent } from 'react';
import { useAuth } from '../lib/auth';
import { requireSupabase } from '../lib/supabase';
import { Botao, Campo, Cartao, Aviso, SelectCampo } from '../components/ui';
import { listRadioProgramas, verificarCadastroDirecaoColaborador, type CadastroDirecaoColaborador, type RadioPrograma } from '../lib/db';
import { PopupContratoCadastro, registrarAceiteContrato, type TipoAceiteContrato } from '../components/aceite-contrato';
import { BotaoEntrarBiometria } from '../components/biometria';
import type { TelaPublica } from '../App';

const TITULOS: Record<TelaPublica, string> = {
  home: '',
  noticias: 'Portal de Notícias — Rádio Nordeste FM 104,9',
  'login': 'Entrar',
  'login-admin': 'Entrar',
  'login-associado': 'Entrar',
  'criar-cadastro': 'Criar cadastro',
  'esqueci-senha': 'Esqueci Minha Senha',
  'esqueci-senha-colaborador': 'Esqueci Minha Senha — Colaborador Rádio Nordeste',
  'login-colaborador': 'Entrar',
  'criar-cadastro-colaborador': 'Criar cadastro — Colaborador Rádio Nordeste',
};

export default function AuthPage({ tela, irPara }: { tela: TelaPublica; irPara: (t: TelaPublica) => void }) {
  const auth = useAuth();
  // LOGIN ÚNICO (Alex, 17/12/2026): não existem mais logins separados
  // de associado, colaborador ou diretoria. Qualquer tela antiga de
  // login cai neste mesmo formulário; ao entrar, está tudo lá dentro.
  const telaEfetiva: TelaPublica = (['login-admin', 'login-associado', 'login-colaborador'] as TelaPublica[]).includes(tela) ? 'login' : tela;
  const [erro, setErro] = useState('');
  const [ok, setOk] = useState('');
  const [carregando, setCarregando] = useState(false);
  const [temAdmin, setTemAdmin] = useState(true);
  const [programas, setProgramas] = useState<RadioPrograma[]>([]);
  const [contratoAberto, setContratoAberto] = useState<TipoAceiteContrato | null>(null);
  const [aceitouContrato, setAceitouContrato] = useState<Record<TipoAceiteContrato, boolean>>({ associado: false, colaborador: false });
  const [identificacaoColaborador, setIdentificacaoColaborador] = useState<{ nome: string; programaId: string } | null>(null);
  const [cadastroDirecao, setCadastroDirecao] = useState<CadastroDirecaoColaborador | null>(null);
  const [verificouColaborador, setVerificouColaborador] = useState(false);
  const [responsavelPrograma, setResponsavelPrograma] = useState(false);

  useEffect(() => {
    if (telaEfetiva !== 'login-admin') return;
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
  }, [telaEfetiva]);

  useEffect(() => {
    if (telaEfetiva === 'criar-cadastro') setContratoAberto('associado');
    // Colaborador: primeiro identifica se a direção já cadastrou; o
    // contrato abre na etapa final, junto da senha/cadastro completo.
  }, [telaEfetiva]);

  useEffect(() => {
    if (telaEfetiva !== 'criar-cadastro-colaborador') return;
    listRadioProgramas(true)
      .then(setProgramas)
      .catch(() => setProgramas([]));
  }, [telaEfetiva]);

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
      <Cartao titulo={TITULOS[telaEfetiva]}>
        {erro && <Aviso tipo="erro" texto={erro} />}
        {ok && <Aviso tipo="sucesso" texto={ok} />}

        {telaEfetiva === 'login-admin' && (
          <>
            {!temAdmin ? (
              <PrimeiroAdmin onOk={() => setOk('Acesso da diretoria criado e sessão iniciada.')} />
            ) : (
              <form
                onSubmit={(e) =>
                  enviar(async () => {
                    const fd = new FormData(e.currentTarget);
                    await auth.entrarAdmin(String(fd.get('emailOuCpf')), String(fd.get('senha')));
                  }, e)
                }
              >
                <p style={{ fontSize: '0.9rem', color: 'var(--muted)' }}>
                  Acesso da diretoria às áreas da <b>AMARBN</b> e da <b>Rádio Nordeste FM</b>. Informe seu e-mail ou CPF e a sua senha para continuar. Após a autenticação, selecione a área desejada; o cadastro pessoal correspondente permanecerá disponível em cada área e, caso ainda não exista, poderá ser concluído sem o encerramento da sessão.
                </p>
                <Campo name="emailOuCpf" required rotulo="E-mail ou CPF" placeholder="seu@email.com ou 000.000.000-00" autoComplete="username" />
                <Campo name="senha" type="password" required rotulo="Senha" />
                <Botao disabled={carregando}>{carregando ? 'Entrando…' : 'Entrar'}</Botao>
                <p style={{ fontSize: '0.88rem' }}>
                  Para acessar como associado ou colaborador, utilize o acesso único.{' '}
                  <a href="#" onClick={(ev) => { ev.preventDefault(); irPara('login'); }}>Acessar</a>
                </p>
              </form>
            )}
          </>
        )}

        {telaEfetiva === 'login' && (
          <form
            onSubmit={(e) =>
              enviar(async () => {
                const fd = new FormData(e.currentTarget);
                await auth.entrarTudo(String(fd.get('login')), String(fd.get('senha')));
              }, e)
            }
          >
            <div className="login-logos">
              <img src="/logo-amarbn.jpg" alt="AMARBN" />
              <img src="/logo-nordeste-grande.png" alt="Rádio Nordeste FM 104,9" />
            </div>
            <p style={{ fontSize: '0.92rem', color: 'var(--muted)' }}>
              Acesso exclusivo para a diretoria, associados da AMARBN e colaboradores da Rádio Nordeste FM. Informe seu e-mail, CPF, matrícula ou código e a sua senha para continuar. Após a autenticação, serão apresentadas as áreas correspondentes ao seu cadastro.
            </p>
            <Campo name="login" required rotulo="E-mail, CPF, matrícula ou código" placeholder="seu@email.com, CPF, 0001 ou R001" autoComplete="username" />
            <Campo name="senha" type="password" required rotulo="Senha" />
            <Botao disabled={carregando}>{carregando ? 'Entrando…' : 'Entrar'}</Botao>
            {/* Digital/Face ID só em smartphone (Alex, 18/12/2026):
                botão só aparece no smartphone de quem já ativou; no
                computador, login normal com senha, sem botão nem aviso. */}
            <BotaoEntrarBiometria />
            <div className="login-links">
              <a href="#" onClick={(ev) => { ev.preventDefault(); irPara('criar-cadastro'); }}>Criar cadastro de Associado AMARBN</a>
              <a href="#" onClick={(ev) => { ev.preventDefault(); irPara('criar-cadastro-colaborador'); }}>Criar cadastro de Colaborador Rádio Nordeste</a>
              <a href="#" onClick={(ev) => { ev.preventDefault(); irPara('esqueci-senha'); }}>Esqueci minha senha (Associado AMARBN)</a>
              <a href="#" onClick={(ev) => { ev.preventDefault(); irPara('esqueci-senha-colaborador'); }}>Esqueci minha senha (Colaborador Rádio Nordeste)</a>
            </div>
          </form>
        )}

        {telaEfetiva === 'login-associado' && (
          <form
            onSubmit={(e) =>
              enviar(async () => {
                const fd = new FormData(e.currentTarget);
                await auth.entrarUnificado(String(fd.get('emailOuCpf')), String(fd.get('senha')));
              }, e)
            }
          >
            <p style={{ fontSize: '0.9rem', color: 'var(--muted)' }}>
              Informe o e-mail, o CPF ou a matrícula cadastrada.
            </p>
            <Campo name="emailOuCpf" required rotulo="E-mail ou CPF" placeholder="seu@email.com ou 000.000.000-00" autoComplete="username" />
            <Campo name="senha" type="password" required rotulo="Senha" />
            <Botao disabled={carregando}>{carregando ? 'Entrando…' : 'Entrar'}</Botao>
            <p style={{ fontSize: '0.88rem' }}>
              Ainda não possui cadastro?{' '}
              <a href="#" onClick={(ev) => { ev.preventDefault(); irPara('criar-cadastro'); }}>
                Criar cadastro
              </a>
            </p>
          </form>
        )}

        {telaEfetiva === 'criar-cadastro' && (
          <form
            onSubmit={(e) =>
              enviar(async () => {
                const fd = new FormData(e.currentTarget);
                if (!aceitouContrato.associado) {
                  setContratoAberto('associado');
                  throw new Error('Leia o contrato de associação e selecione a opção de concordância para finalizar o cadastro.');
                }
                await auth.criarCadastro({
                  nome: String(fd.get('nome')),
                  cpf: String(fd.get('cpf')),
                  email: String(fd.get('email') || ''),
                  telefone: String(fd.get('telefone')),
                  nascimento: String(fd.get('nascimento')),
                  senha: String(fd.get('senha')),
                });
                await registrarAceiteContrato({
                  tipo: 'associado',
                  nome: String(fd.get('nome')),
                  cpf: String(fd.get('cpf')),
                  telefone: String(fd.get('telefone')),
                  email: String(fd.get('email') || ''),
                }).catch(() => undefined);
                setOk('Cadastro concluído. A sessão da área do associado foi iniciada.');
              }, e)
            }
          >
            <p style={{ fontSize: '0.9rem', color: 'var(--muted)' }}>
              Informe os dados solicitados e defina a senha de acesso. Após a conclusão do cadastro, o acesso será disponibilizado imediatamente, tanto para novos associados quanto para associados já cadastrados que ainda não possuem senha.
            </p>
            <Campo name="nome" required rotulo="Nome completo" />
            <Campo name="cpf" required rotulo="CPF" placeholder="000.000.000-00" />
            <Campo name="email" type="email" rotulo="E-mail (opcional; recomendado para o acesso)" placeholder="seu@email.com" autoComplete="email" />
            <Campo name="telefone" required rotulo="Telefone / WhatsApp" placeholder="(83) 99999-9999" />
            <Campo name="nascimento" type="date" required rotulo="Data de nascimento" />
            <Campo name="senha" type="password" required minLength={6} rotulo="Defina uma senha (mínimo de 6 caracteres)" />
            <label style={{ display: 'flex', gap: 10, alignItems: 'flex-start', border: '1px solid var(--borda)', borderRadius: 10, padding: 12, margin: '0 0 12px', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={aceitouContrato.associado}
                onChange={(e) => e.target.checked ? setContratoAberto('associado') : setAceitouContrato((a) => ({ ...a, associado: false }))}
                style={{ width: 20, height: 20, marginTop: 2, flexShrink: 0 }}
              />
              <span>Li e concordo com o <b>contrato de associação</b> e comprometo-me a observar as disposições do Estatuto da AMARBN.</span>
            </label>
            <Botao disabled={carregando}>{carregando ? 'Criando cadastro…' : 'Criar cadastro'}</Botao>
            <p style={{ fontSize: '0.88rem' }}>
              Já possui cadastro e senha?{' '}
              <a href="#" onClick={(ev) => { ev.preventDefault(); irPara('login'); }}>
                Entrar
              </a>
            </p>
          </form>
        )}

        {telaEfetiva === 'login-colaborador' && (
          <form
            onSubmit={(e) =>
              enviar(async () => {
                const fd = new FormData(e.currentTarget);
                await auth.entrarUnificado(String(fd.get('emailOuCpf')), String(fd.get('senha')));
              }, e)
            }
          >
            <div style={{ textAlign: 'center', marginBottom: 12 }}>
              <img src="/logo-nordeste.png" alt="Logomarca da Rádio Nordeste FM 104,9" style={{ maxWidth: 220, width: '100%' }} />
            </div>
            <p style={{ fontSize: '0.9rem', color: 'var(--muted)' }}>
              Acesso exclusivo para colaboradores da Rádio Nordeste FM 104,9. Informe seu e-mail, CPF ou código e a sua senha para continuar.
            </p>
            <Campo name="emailOuCpf" required rotulo="E-mail ou CPF" placeholder="seu@email.com ou 000.000.000-00" autoComplete="username" />
            <Campo name="senha" type="password" required rotulo="Senha" />
            <Botao disabled={carregando}>{carregando ? 'Entrando…' : 'Entrar'}</Botao>
            <p style={{ fontSize: '0.88rem' }}>
              Ainda não possui cadastro?{' '}
              <a href="#" onClick={(ev) => { ev.preventDefault(); irPara('criar-cadastro-colaborador'); }}>
                Criar cadastro
              </a>
            </p>
          </form>
        )}

        {telaEfetiva === 'criar-cadastro-colaborador' && !verificouColaborador && (
          <form
            onSubmit={(e) =>
              enviar(async () => {
                const fd = new FormData(e.currentTarget);
                const nome = String(fd.get('nome') || '').trim();
                const programaId = String(fd.get('programa') || '');
                const achado = await verificarCadastroDirecaoColaborador(nome, programaId);
                setIdentificacaoColaborador({ nome, programaId });
                setCadastroDirecao(achado);
                setVerificouColaborador(true);
              }, e)
            }
          >
            <div style={{ textAlign: 'center', marginBottom: 12 }}>
              <img src="/logo-nordeste.png" alt="Logomarca da Rádio Nordeste FM 104,9" style={{ maxWidth: 220, width: '100%' }} />
            </div>
            <p style={{ fontSize: '0.9rem', color: 'var(--muted)' }}>
              Informe seu nome e o programa do qual participa. Caso já exista cadastro registrado pela direção, será solicitada apenas a definição da senha de acesso; as demais informações poderão ser completadas após a autenticação.
            </p>
            <Campo name="nome" required rotulo="Nome (conforme a grade de programação)" />
            {programas.length > 0 && (
              <SelectCampo name="programa" required rotulo="Programa do qual participa">
                <option value="">Selecione o programa…</option>
                {programas.map((p) => (
                  <option key={p.id} value={p.id}>{p.nome}</option>
                ))}
              </SelectCampo>
            )}
            <Botao disabled={carregando}>{carregando ? 'Verificando…' : 'Continuar'}</Botao>
            <p style={{ fontSize: '0.88rem' }}>
              Já possui cadastro e senha?{' '}
              <a href="#" onClick={(ev) => { ev.preventDefault(); irPara('login'); }}>
                Entrar
              </a>
            </p>
          </form>
        )}

        {telaEfetiva === 'criar-cadastro-colaborador' && verificouColaborador && cadastroDirecao && (
          <form
            onSubmit={(e) =>
              enviar(async () => {
                if (cadastroDirecao.jaTemAcesso) {
                  irPara('login');
                  return;
                }
                const fd = new FormData(e.currentTarget);
                if (!aceitouContrato.colaborador) {
                  setContratoAberto('colaborador');
                  throw new Error('Leia o contrato de colaborador voluntário e selecione a opção de concordância para finalizar.');
                }
                await auth.ativarCadastroColaboradorDirecao({
                  nome: identificacaoColaborador?.nome ?? cadastroDirecao.nome,
                  programaId: identificacaoColaborador?.programaId ?? '',
                  senha: String(fd.get('senha')),
                });
                await registrarAceiteContrato({
                  tipo: 'colaborador',
                  nome: cadastroDirecao.nome,
                  cpf: '',
                  telefone: '',
                  email: '',
                  programa: cadastroDirecao.programaNome ?? '',
                  cargo: 'Apresentador / Repórter / Comentarista',
                }).catch(() => undefined);
                setOk('Senha definida e sessão iniciada. Complete as informações cadastrais na área do colaborador.');
              }, e)
            }
          >
            <div style={{ textAlign: 'center', marginBottom: 12 }}>
              <img src="/logo-nordeste.png" alt="Logomarca da Rádio Nordeste FM 104,9" style={{ maxWidth: 220, width: '100%' }} />
            </div>
            <Aviso
              tipo="sucesso"
              texto={cadastroDirecao.jaTemAcesso
                ? `Seu cadastro foi registrado pela direção (${cadastroDirecao.nome} — ${cadastroDirecao.identificacao}) e o acesso já se encontra habilitado. Autentique-se com a senha cadastrada ou utilize a opção "Esqueci minha senha".`
                : `Seu cadastro foi registrado pela direção: ${cadastroDirecao.nome} (${cadastroDirecao.identificacao})${cadastroDirecao.programaNome ? ` — ${cadastroDirecao.programaNome}` : ''}. Não é necessário realizar novo cadastro: defina a senha de acesso e, após a autenticação, complete as informações cadastrais.`}
            />
            {!cadastroDirecao.jaTemAcesso && (
              <>
                <Campo name="senha" type="password" required minLength={6} rotulo="Defina uma senha (mínimo de 6 caracteres)" />
                <label style={{ display: 'flex', gap: 10, alignItems: 'flex-start', border: '1px solid var(--borda)', borderRadius: 10, padding: 12, margin: '0 0 12px', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={aceitouContrato.colaborador}
                    onChange={(e) => e.target.checked ? setContratoAberto('colaborador') : setAceitouContrato((a) => ({ ...a, colaborador: false }))}
                    style={{ width: 20, height: 20, marginTop: 2, flexShrink: 0 }}
                  />
                  <span>Li e concordo com o <b>contrato de colaborador voluntário</b> da Rádio Nordeste FM 104,9.</span>
                </label>
              </>
            )}
            <Botao disabled={carregando}>
              {carregando ? 'Definindo senha…' : cadastroDirecao.jaTemAcesso ? 'Entrar' : 'Definir senha e entrar'}
            </Botao>
            <p style={{ fontSize: '0.88rem' }}>
              As informações não correspondem ao seu cadastro?{' '}
              <a href="#" onClick={(ev) => { ev.preventDefault(); setVerificouColaborador(false); setCadastroDirecao(null); }}>
                Informar outro nome ou programa
              </a>
            </p>
          </form>
        )}

        {telaEfetiva === 'criar-cadastro-colaborador' && verificouColaborador && !cadastroDirecao && (
          <form
            onSubmit={(e) =>
              enviar(async () => {
                const fd = new FormData(e.currentTarget);
                if (!aceitouContrato.colaborador) {
                  setContratoAberto('colaborador');
                  throw new Error('Leia o contrato de colaborador voluntário e selecione a opção de concordância para finalizar o cadastro.');
                }
                await auth.criarCadastroColaborador({
                  nome: String(fd.get('nome')),
                  cpf: String(fd.get('cpf')),
                  email: String(fd.get('email') || ''),
                  telefone: String(fd.get('telefone')),
                  programaId: String(fd.get('programa') || ''),
                  cargo: String(fd.get('cargo') || ''),
                  valorMensal: responsavelPrograma ? Number(String(fd.get('valorPrograma') || '').replace(',', '.')) || 0 : 0,
                  responsavelPrograma,
                  diaVencimento: 10,
                  senha: String(fd.get('senha')),
                });
                await registrarAceiteContrato({
                  tipo: 'colaborador',
                  nome: String(fd.get('nome')),
                  cpf: String(fd.get('cpf')),
                  telefone: String(fd.get('telefone')),
                  email: String(fd.get('email') || ''),
                  programa: programas.find((p) => p.id === String(fd.get('programa') || ''))?.nome ?? '',
                  cargo: String(fd.get('cargo') || ''),
                }).catch(() => undefined);
                setOk('Cadastro concluído. A sessão da área do colaborador foi iniciada.');
              }, e)
            }
          >
            <div style={{ textAlign: 'center', marginBottom: 12 }}>
              <img src="/logo-nordeste.png" alt="Logomarca da Rádio Nordeste FM 104,9" style={{ maxWidth: 220, width: '100%' }} />
            </div>
            <p style={{ fontSize: '0.9rem', color: 'var(--muted)' }}>
              Não foi localizado cadastro registrado pela direção com o nome e o programa informados. Complete os dados solicitados e defina a senha de acesso, que será disponibilizado após a conclusão do cadastro.
            </p>
            <Campo name="nome" required rotulo="Nome completo" defaultValue={identificacaoColaborador?.nome ?? ''} />
            <Campo name="cpf" required rotulo="CPF" placeholder="000.000.000-00" />
            <Campo name="email" type="email" rotulo="E-mail (opcional; recomendado para o acesso)" placeholder="seu@email.com" autoComplete="email" />
            <Campo name="telefone" required rotulo="Telefone / WhatsApp" placeholder="(83) 99999-9999" />
            {programas.length > 0 ? (
              <SelectCampo name="programa" required rotulo="Programa do qual participa" defaultValue={identificacaoColaborador?.programaId ?? ''}>
                <option value="">Selecione o programa…</option>
                {programas.map((p) => (
                  <option key={p.id} value={p.id}>{p.nome}</option>
                ))}
              </SelectCampo>
            ) : (
              <p style={{ fontSize: '0.88rem', color: 'var(--muted)' }}>
                Não há programas disponíveis para seleção no momento. A vinculação ao programa poderá ser solicitada posteriormente à diretoria.
              </p>
            )}
            <SelectCampo name="cargo" rotulo="Categoria / cargo" defaultValue="Apresentador / Repórter / Comentarista">
              <option value="Apresentador / Repórter / Comentarista">Apresentador / Repórter / Comentarista</option>
              <option value="Operador de Áudio">Operador de Áudio (sem contribuição)</option>
              <option value="Diretor">Diretor</option>
            </SelectCampo>
            <p style={{ fontSize: '0.88rem', color: 'var(--muted)' }}>
              O operador de áudio não realiza contribuição. Dispõe de crachá digital de
              operador, com fotografia, e pode solicitar declaração.
            </p>
            <fieldset style={{ border: '1px solid var(--borda)', borderRadius: 10, padding: '10px 12px', margin: '0 0 12px' }}>
              <legend style={{ fontWeight: 700, color: 'var(--muted)', padding: '0 6px' }}>
                Você é o responsável pela contribuição do programa?
              </legend>
              <label style={{ display: 'flex', gap: 8, alignItems: 'center', padding: '6px 0' }}>
                <input type="radio" name="responsavelPrograma" checked={responsavelPrograma} onChange={() => setResponsavelPrograma(true)} />
                Sim, sou o responsável pelo programa
              </label>
              <label style={{ display: 'flex', gap: 8, alignItems: 'center', padding: '6px 0' }}>
                <input type="radio" name="responsavelPrograma" checked={!responsavelPrograma} onChange={() => setResponsavelPrograma(false)} />
                Não, sou agregado do programa (sem contribuição)
              </label>
              <p style={{ fontSize: '0.88rem', color: 'var(--muted)', margin: '6px 0 0' }}>
                A contribuição do programa é única e de responsabilidade exclusiva do
                responsável, na condição de doação voluntária à AMARBN. O agregado não
                recebe cobrança nem notificações de contribuição. Caso o programa já
                possua responsável, o cadastro será vinculado na condição de agregado,
                com aviso ao colaborador.
              </p>
            </fieldset>
            {responsavelPrograma && (
              <Campo
                name="valorPrograma"
                type="number"
                step="0.01"
                min="0.01"
                required
                rotulo="Valor mensal da doação voluntária à AMARBN (R$)"
                placeholder="Ex.: 150,00"
              />
            )}
            <Campo name="senha" type="password" required minLength={6} rotulo="Defina uma senha (mínimo de 6 caracteres)" />
            <label style={{ display: 'flex', gap: 10, alignItems: 'flex-start', border: '1px solid var(--borda)', borderRadius: 10, padding: 12, margin: '0 0 12px', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={aceitouContrato.colaborador}
                onChange={(e) => e.target.checked ? setContratoAberto('colaborador') : setAceitouContrato((a) => ({ ...a, colaborador: false }))}
                style={{ width: 20, height: 20, marginTop: 2, flexShrink: 0 }}
              />
              <span>Li e concordo com o <b>contrato de colaborador voluntário</b> da Rádio Nordeste FM 104,9.</span>
            </label>
            <Botao disabled={carregando}>{carregando ? 'Criando cadastro…' : 'Criar cadastro'}</Botao>
            <p style={{ fontSize: '0.88rem' }}>
              Já possui cadastro e senha?{' '}
              <a href="#" onClick={(ev) => { ev.preventDefault(); irPara('login'); }}>
                Entrar
              </a>
            </p>
          </form>
        )}

        {telaEfetiva === 'esqueci-senha' && (
          <form
            onSubmit={(e) =>
              enviar(async () => {
                const fd = new FormData(e.currentTarget);
                await auth.recuperarSenha(
                  String(fd.get('cpf')),
                  String(fd.get('nascimento')),
                  String(fd.get('novaSenha')),
                );
                setOk('Senha redefinida com sucesso. Autentique-se com a nova senha.');
              }, e)
            }
          >
            <p style={{ fontSize: '0.9rem', color: 'var(--muted)' }}>
              Informe o CPF e a data de nascimento cadastrados e defina uma nova senha.
            </p>
            <Campo name="cpf" required rotulo="CPF" placeholder="000.000.000-00" />
            <Campo name="nascimento" type="date" required rotulo="Data de nascimento" />
            <Campo name="novaSenha" type="password" required minLength={6} rotulo="Nova senha (mín. 6 caracteres)" />
            <Botao disabled={carregando}>{carregando ? 'Redefinindo…' : 'Redefinir senha'}</Botao>
          </form>
        )}

        {telaEfetiva === 'esqueci-senha-colaborador' && (
          <form
            onSubmit={(e) =>
              enviar(async () => {
                const fd = new FormData(e.currentTarget);
                await auth.recuperarSenhaColaborador(
                  String(fd.get('cpf')),
                  String(fd.get('telefone')),
                  String(fd.get('novaSenha')),
                );
                setOk('Senha redefinida com sucesso. Autentique-se com a nova senha.');
              }, e)
            }
          >
            <div style={{ textAlign: 'center', marginBottom: 12 }}>
              <img src="/logo-nordeste.png" alt="Logomarca da Rádio Nordeste FM 104,9" style={{ maxWidth: 220, width: '100%' }} />
            </div>
            <p style={{ fontSize: '0.9rem', color: 'var(--muted)' }}>
              Informe o CPF e o telefone/WhatsApp cadastrados e defina uma nova senha.
            </p>
            <Campo name="cpf" required rotulo="CPF" placeholder="000.000.000-00" />
            <Campo name="telefone" required rotulo="Telefone / WhatsApp do cadastro" placeholder="(83) 99999-9999" />
            <Campo name="novaSenha" type="password" required minLength={6} rotulo="Nova senha (mín. 6 caracteres)" />
            <Botao disabled={carregando}>{carregando ? 'Redefinindo…' : 'Redefinir senha'}</Botao>
          </form>
        )}

        <div className="acoes">
          <button className="btn btn-fantasma-escuro" onClick={() => irPara('home')}>
            ← Voltar à página inicial
          </button>
        </div>
        {contratoAberto && (
          <PopupContratoCadastro
            tipo={contratoAberto}
            aoFechar={() => setContratoAberto(null)}
            aoConcordar={() => {
              setAceitouContrato((a) => ({ ...a, [contratoAberto]: true }));
              setContratoAberto(null);
            }}
          />
        )}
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
        Não há acesso da diretoria cadastrado. Crie o primeiro acesso.
      </p>
      <Campo name="nome" required rotulo="Nome completo" />
      <Campo name="email" type="email" required rotulo="E-mail" />
      <Campo name="senha" type="password" required minLength={6} rotulo="Senha (mínimo de 6 caracteres)" />
      <Botao disabled={salvando}>{salvando ? 'Criando…' : 'Criar acesso da diretoria'}</Botao>
    </form>
  );
}
