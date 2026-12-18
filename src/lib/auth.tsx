import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { requireSupabase } from './supabase';
import { somenteDigitos } from './format';
import { gerarMensalidadesDoCadastro, getTodasConfigs, nomeCanonicoGrade, normalizarTexto, proximaMatricula, registrarAcesso, registrarNotificacao, saveAssociado, saveRadioColaborador } from './db';
import { autenticarBiometria, desativarBiometria } from './biometria';
import { podeEntrarPor } from './permissoes';

export type Papel = 'admin' | 'associado' | 'colaborador_radio';

export interface Sessao {
  usuarioId: string;
  nome: string;
  login: string;
  papel: Papel;
  nivel?: string | null;
  associadoId?: string | null;
  matricula?: string | null;
  colaboradorId?: string | null;
  codigo?: string | null;
  origem?: 'amarbn' | 'radio';
}

interface AuthContexto {
  sessao: Sessao | null;
  carregando: boolean;
  entrarAdmin: (emailOuCpf: string, senha: string, origem?: 'amarbn' | 'radio') => Promise<void>;
  /** Login único da pessoa comum (Alex, 17/12/2026): um só login para
   * associado e/ou colaborador — quem tem os dois cadastros entra uma
   * vez e alterna nas abas AMARBN / Rádio Nordeste FM. */
  entrarUnificado: (login: string, senha: string) => Promise<void>;
  /** LOGIN ÚNICO PARA TODOS (Alex, 17/12/2026): um só botão/formulário
   * para diretoria, associado e colaborador. Tenta primeiro a
   * diretoria (quem é diretoria já entra com tudo dentro: AMARBN,
   * Rádio e cadastro pessoal); se não for diretoria, entra como
   * pessoa comum no cadastro que tiver. */
  entrarTudo: (login: string, senha: string) => Promise<void>;
  /** Entrada com digital/Face ID ativada neste aparelho (Alex,
   * 18/12/2026): o aparelho confirma a biometria e a sessão é
   * reconstruída a partir do cadastro, pelo mesmo caminho do login
   * normal. Limitação documentada em lib/biometria.ts. */
  entrarComBiometria: () => Promise<void>;
  entrarAssociado: (emailCpfOuMatricula: string, senha: string) => Promise<void>;
  criarPrimeiroAdmin: (nome: string, email: string, senha: string) => Promise<void>;
  criarCadastro: (dados: {
    nome: string;
    cpf: string;
    email?: string;
    telefone: string;
    nascimento: string;
    senha: string;
  }) => Promise<void>;
  recuperarSenha: (cpf: string, nascimento: string, novaSenha: string) => Promise<void>;
  recuperarSenhaColaborador: (cpf: string, telefone: string, novaSenha: string) => Promise<void>;
  entrarColaborador: (emailCpfOuCodigo: string, senha: string) => Promise<void>;
  ativarCadastroColaboradorDirecao: (dados: {
    nome: string;
    programaId: string;
    senha: string;
  }) => Promise<void>;
  criarCadastroColaborador: (dados: {
    nome: string;
    cpf: string;
    email?: string;
    telefone: string;
    programaId: string;
    cargo: string;
    valorMensal: number;
    diaVencimento: number;
    senha: string;
    /** true = responsável pela contribuição; false = agregado sem custo. */
    responsavelPrograma?: boolean;
  }) => Promise<void>;
  sair: () => void;
}

const Contexto = createContext<AuthContexto | null>(null);

const CHAVE_SESSAO = 'amarbn_sessao';

/** Hash SHA-256 da senha (com sal fixo da instalação). Produção: prefira Supabase Auth. */
export async function hashSenha(senha: string): Promise<string> {
  const dados = new TextEncoder().encode(`amarbn:${senha}`);
  const hash = await crypto.subtle.digest('SHA-256', dados);
  return Array.from(new Uint8Array(hash))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function buscarUsuario(login: string, papel: Papel) {
  const sb = requireSupabase();
  const { data, error } = await sb
    .from('usuarios')
    .select('*')
    .eq('login', login)
    .eq('papel', papel)
    .eq('ativo', true)
    .maybeSingle();
  if (error) throw error;
  return data as {
    id: string;
    nome: string;
    login: string;
    senha_hash: string;
    papel: Papel;
    nivel: string | null;
    associado_id: string | null;
    colaborador_id: string | null;
  } | null;
}

/** E-mail digitado no login/cadastro (login aceita e-mail ou CPF — Alex, 14/12/2026). */
type UsuarioRow = {
  id: string; nome: string; login: string; senha_hash: string; papel: Papel;
  nivel: string | null; associado_id: string | null; colaborador_id: string | null;
};
type PessoaRow = {
  id: string; nome: string; cpf: string | null; email: string | null;
  matricula?: string; codigo?: string;
};

/** Mesma pessoa nos dois cadastros? Compara CPF e e-mail (só quando os
 * dois lados têm o dado). Nome igual sozinho NÃO liga cadastros. */
function mesmaPessoa(a: PessoaRow, b: PessoaRow): boolean {
  const cpfA = somenteDigitos(a.cpf ?? ''); const cpfB = somenteDigitos(b.cpf ?? '');
  if (cpfA.length === 11 && cpfA === cpfB) return true;
  const emA = (a.email ?? '').trim().toLowerCase(); const emB = (b.email ?? '').trim().toLowerCase();
  return Boolean(emA) && emA === emB;
}

async function listarPessoas(tabela: 'associados' | 'radio_colaboradores'): Promise<PessoaRow[]> {
  const sb = requireSupabase();
  const cols = tabela === 'associados' ? 'id, nome, cpf, email, matricula' : 'id, nome, cpf, email, codigo';
  const { data } = await sb.from(tabela).select(cols);
  return ((data as PessoaRow[] | null) ?? []);
}

/** Acha a pessoa pelo identificador digitado (e-mail, CPF, matrícula ou
 * código R) em cada cadastro. */
function acharPorLogin(pessoas: PessoaRow[], valor: string, tipo: 'associado' | 'colaborador'): PessoaRow | null {
  const v = valor.trim();
  const digitos = somenteDigitos(v);
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) {
    return pessoas.find((x) => (x.email ?? '').trim().toLowerCase() === v.toLowerCase()) ?? null;
  }
  if (digitos.length === 11) return pessoas.find((x) => somenteDigitos(x.cpf ?? '') === digitos) ?? null;
  if (tipo === 'associado' && digitos.length > 0 && digitos.length <= 4) {
    return pessoas.find((x) => x.matricula === digitos.padStart(4, '0')) ?? null;
  }
  if (tipo === 'colaborador') {
    const cod = v.toUpperCase();
    return pessoas.find((x) => x.codigo === cod)
      ?? (digitos.length > 0 && digitos.length <= 3 ? pessoas.find((x) => x.codigo === `R${digitos.padStart(3, '0')}`) ?? null : null);
  }
  return null;
}

async function usuarioDaPessoa(pessoa: PessoaRow, papel: Papel): Promise<UsuarioRow | null> {
  const sb = requireSupabase();
  const coluna = papel === 'associado' ? 'associado_id' : 'colaborador_id';
  const { data } = await sb.from('usuarios').select('*').eq(coluna, pessoa.id).eq('papel', papel).eq('ativo', true).maybeSingle();
  return (data as UsuarioRow | null) ?? null;
}

/** Completa a sessão com o outro cadastro da mesma pessoa (associado +
 * colaborador) e com o cadastro pessoal de quem é da diretoria, para
 * ninguém precisar deslogar e logar de novo (Alex, 17/12/2026). */
async function completarCadastros(base: Sessao): Promise<Sessao> {
  try {
    const [associados, colaboradores] = await Promise.all([listarPessoas('associados'), listarPessoas('radio_colaboradores')]);
    let meuAssociado = associados.find((a) => a.id === base.associadoId) ?? null;
    let meuColaborador = colaboradores.find((c) => c.id === base.colaboradorId) ?? null;
    const emailLogin = (base.login ?? '').trim().toLowerCase();
    if (!meuAssociado && emailLogin.includes('@')) meuAssociado = associados.find((a) => (a.email ?? '').trim().toLowerCase() === emailLogin) ?? null;
    if (!meuColaborador && emailLogin.includes('@')) meuColaborador = colaboradores.find((c) => (c.email ?? '').trim().toLowerCase() === emailLogin) ?? null;
    if (base.papel === 'admin') {
      // Cadastro pessoal do diretor: e-mail primeiro; sem e-mail que
      // bata, nome completo único (mesma regra da antiga Minha área).
      const nomeNorm = normalizarTexto(base.nome ?? '');
      if (!meuAssociado && nomeNorm) { const c = associados.filter((a) => normalizarTexto(a.nome) === nomeNorm); if (c.length === 1) meuAssociado = c[0]; }
      if (!meuColaborador && nomeNorm) { const c = colaboradores.filter((x) => normalizarTexto(x.nome) === nomeNorm); if (c.length === 1) meuColaborador = c[0]; }
    }
    if (meuAssociado && !meuColaborador) meuColaborador = colaboradores.find((c) => mesmaPessoa(meuAssociado!, c)) ?? null;
    if (meuColaborador && !meuAssociado) meuAssociado = associados.find((a) => mesmaPessoa(meuColaborador!, a)) ?? null;
    return {
      ...base,
      associadoId: meuAssociado?.id ?? base.associadoId ?? null,
      matricula: meuAssociado?.matricula ?? base.matricula ?? null,
      colaboradorId: meuColaborador?.id ?? base.colaboradorId ?? null,
      codigo: meuColaborador?.codigo ?? base.codigo ?? null,
    };
  } catch { return base; }
}

function ehEmail(valor: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(valor.trim());
}

function normalizarEmail(email?: string | null): string {
  return (email ?? '').trim().toLowerCase();
}

/** Valida o e-mail opcional do cadastro rápido; devolve normalizado ou ''. */
function validarEmailOpcional(email?: string): string {
  const e = normalizarEmail(email);
  if (e && !ehEmail(e)) throw new Error('Informe um e-mail válido ou deixe o campo de e-mail em branco.');
  return e;
}

/** Bloqueia e-mail já usado por outra pessoa (CPF diferente) em associados
 * ou colaboradores, para o login por e-mail nunca cair na pessoa errada. */
async function garantirEmailLivre(email: string, cpfDigitos: string) {
  if (!email) return;
  const sb = requireSupabase();
  for (const tabela of ['associados', 'radio_colaboradores'] as const) {
    const { data } = await sb.from(tabela).select('cpf, email').ilike('email', email);
    const conflito = ((data as { cpf: string | null; email: string | null }[] | null) ?? []).some(
      (p) => normalizarEmail(p.email) === email && somenteDigitos(p.cpf ?? '') !== cpfDigitos,
    );
    if (conflito) {
      throw new Error('Este e-mail já se encontra cadastrado para outra pessoa. Informe outro e-mail ou deixe o campo em branco e utilize o CPF para o acesso.');
    }
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [sessao, setSessao] = useState<Sessao | null>(null);
  const [carregando, setCarregando] = useState(true);

  useEffect(() => {
    try {
      const salvo = localStorage.getItem(CHAVE_SESSAO);
      if (salvo) setSessao(JSON.parse(salvo));
    } catch {
      localStorage.removeItem(CHAVE_SESSAO);
    }
    setCarregando(false);
  }, []);

  function guardar(s: Sessao, metodoLogin?: 'senha' | 'biometria') {
    setSessao(s);
    localStorage.setItem(CHAVE_SESSAO, JSON.stringify(s));
    // Registro de acessos (Alex, 18/12/2026): só login de verdade
    // (senha ou digital/Face ID) entra no registro — criação de
    // cadastro/sessão restaurada, não. Fire-and-forget: nunca trava
    // nem quebra a entrada.
    if (metodoLogin) {
      void registrarAcesso({
        usuarioId: s.usuarioId,
        nome: s.nome,
        login: s.login,
        papel: s.papel,
        metodo: metodoLogin,
      }).catch(() => undefined);
    }
  }

  /** Cadastro pessoal criado/ativado lá dentro (Alex, 17/12/2026): quem
   * está logado na diretoria e ainda não tinha cadastro de associado
   * ou colaborador cria dentro do próprio login — a sessão da
   * diretoria é mantida e o cadastro pessoal entra nela, sem deslogar
   * nem trocar de login. Fora da diretoria, vale a sessão nova. */
  function guardarCadastroPessoal(nova: Sessao) {
    if (sessao?.papel === 'admin') {
      guardar({
        ...sessao,
        associadoId: nova.associadoId ?? sessao.associadoId ?? null,
        matricula: nova.matricula ?? sessao.matricula ?? null,
        colaboradorId: nova.colaboradorId ?? sessao.colaboradorId ?? null,
        codigo: nova.codigo ?? sessao.codigo ?? null,
      });
    } else {
      guardar(nova);
    }
  }

  async function entrarAdmin(emailOuCpf: string, senha: string, origem?: 'amarbn' | 'radio') {
    const valor = emailOuCpf.trim();
    let usuario = ehEmail(valor) ? await buscarUsuario(normalizarEmail(valor), 'admin') : null;
    if (!usuario && somenteDigitos(valor).length === 11) {
      // Login da diretoria por CPF: acha a pessoa pelo CPF, pega o e-mail
      // cadastrado dela e tenta o acesso da diretoria com esse e-mail.
      const digitos = somenteDigitos(valor);
      const sb = requireSupabase();
      const emails: string[] = [];
      for (const tabela of ['associados', 'radio_colaboradores'] as const) {
        const { data } = await sb.from(tabela).select('cpf, email').not('cpf', 'is', null);
        for (const p of (data as { cpf: string; email: string | null }[] | null) ?? []) {
          const e = normalizarEmail(p.email);
          if (somenteDigitos(p.cpf) === digitos && e && !emails.includes(e)) emails.push(e);
        }
      }
      if (emails.length === 0) {
        throw new Error('Não foi localizado cadastro da diretoria com o CPF informado. Utilize o e-mail da diretoria ou entre em contato com a administração.');
      }
      for (const e of emails) {
        const candidato = await buscarUsuario(e, 'admin');
        if (candidato && candidato.senha_hash === (await hashSenha(senha))) { usuario = candidato; break; }
        if (candidato && !usuario) usuario = candidato;
      }
    }
    if (!usuario) throw new Error('Acesso da diretoria não localizado. Verifique o e-mail ou o CPF informado.');
    if (usuario.senha_hash !== (await hashSenha(senha))) throw new Error('Senha incorreta.');
    // Login único da diretoria (Alex, 17/12/2026): entra uma vez e
    // escolhe AMARBN ou Nordeste FM na tela seguinte — respeitando o
    // nível: quem só tem um lado liberado cai direto nele.
    if (origem && !podeEntrarPor(usuario.nivel, origem)) {
      throw new Error(
        origem === 'radio'
          ? 'Este cadastro é da diretoria da AMARBN e não tem acesso à área da rádio.'
          : 'Este cadastro é da diretoria da rádio e não tem acesso à área da AMARBN.',
      );
    }
    const origemFinal = origem ?? (usuario.nivel === 'master' ? undefined : podeEntrarPor(usuario.nivel, 'radio') ? 'radio' : 'amarbn');
    // Minha área sem novo login: liga o diretor ao cadastro de
    // associado dele pelo e-mail (quando houver).
    let associadoIdDiretor: string | null = null;
    try {
      const sb = requireSupabase();
      const { data } = await sb.from('associados').select('id, email').ilike('email', normalizarEmail(usuario.login));
      const achado = ((data as { id: string; email: string | null }[] | null) ?? []).find(
        (a) => normalizarEmail(a.email) === normalizarEmail(usuario.login),
      );
      associadoIdDiretor = achado?.id ?? null;
    } catch { /* Minha área resolve pelo nome depois */ }
    guardar(await completarCadastros({
      usuarioId: usuario.id,
      nome: usuario.nome,
      login: usuario.login,
      papel: 'admin',
      nivel: usuario.nivel,
      associadoId: associadoIdDiretor,
      origem: origemFinal,
    }), 'senha');
  }

  async function entrarAssociado(emailCpfOuMatricula: string, senha: string) {
    const valor = emailCpfOuMatricula.trim();
    let usuario = ehEmail(valor) ? null : await buscarUsuario(valor, 'associado');
    if (!usuario && ehEmail(valor)) {
      // Login por e-mail: busca o associado pelo e-mail e usa a matrícula dele.
      const sb = requireSupabase();
      const { data } = await sb.from('associados').select('matricula, email').ilike('email', normalizarEmail(valor));
      const achado = ((data as { matricula: string; email: string | null }[] | null) ?? []).find(
        (a) => normalizarEmail(a.email) === normalizarEmail(valor),
      );
      if (achado) usuario = await buscarUsuario(achado.matricula, 'associado');
    }
    if (!usuario) {
      const digitos = somenteDigitos(valor);
      const sb = requireSupabase();
      if (digitos.length === 11) {
        // Login por CPF: busca o associado pelo CPF (só dígitos) e usa a matrícula dele.
        const { data: associados } = await sb
          .from('associados')
          .select('matricula, cpf')
          .not('cpf', 'is', null);
        const achado = ((associados as { matricula: string; cpf: string }[] | null) ?? []).find(
          (a) => somenteDigitos(a.cpf) === digitos,
        );
        if (achado) usuario = await buscarUsuario(achado.matricula, 'associado');
      } else if (digitos.length > 0 && digitos.length <= 4) {
        // Matrícula digitada sem os zeros à esquerda (ex.: "1" vira "0001").
        usuario = await buscarUsuario(digitos.padStart(4, '0'), 'associado');
      }
    }
    if (!usuario) throw new Error('Não foi localizado cadastro com o e-mail, CPF ou matrícula informado. Verifique as informações ou, caso ainda não possua cadastro, selecione “Criar cadastro”.');
    if (usuario.senha_hash !== (await hashSenha(senha))) throw new Error('Senha incorreta.');
    const sb = requireSupabase();
    const { data } = await sb
      .from('associados')
      .select('matricula')
      .eq('id', usuario.associado_id)
      .maybeSingle();
    guardar(await completarCadastros({
      usuarioId: usuario.id,
      nome: usuario.nome,
      login: usuario.login,
      papel: 'associado',
      associadoId: usuario.associado_id,
      matricula: (data as { matricula?: string } | null)?.matricula ?? usuario.login,
    }), 'senha');
  }

  /** Login único da pessoa comum: acha a pessoa como associado e/ou
   * colaborador pelo e-mail, CPF, matrícula ou código. Quem tem os
   * dois cadastros (mesmo CPF/e-mail) entra uma vez só e vê as duas
   * abas; quem tem um só vê só a aba dele. */
  async function entrarUnificado(login: string, senha: string) {
    const valor = login.trim();
    if (!valor) throw new Error('Informe seu e-mail, CPF, matrícula ou código.');
    const [associados, colaboradores] = await Promise.all([listarPessoas('associados'), listarPessoas('radio_colaboradores')]);
    let associado = acharPorLogin(associados, valor, 'associado');
    let colaborador = acharPorLogin(colaboradores, valor, 'colaborador');
    if (associado && !colaborador) colaborador = colaboradores.find((c) => mesmaPessoa(associado!, c)) ?? null;
    if (colaborador && !associado) associado = associados.find((a) => mesmaPessoa(colaborador!, a)) ?? null;
    if (!associado && !colaborador) {
      throw new Error('Cadastro não localizado. Verifique o e-mail, CPF, matrícula ou código informado ou selecione “Criar cadastro”.');
    }
    const hash = await hashSenha(senha);
    const [uAssoc, uColab] = await Promise.all([
      associado ? usuarioDaPessoa(associado, 'associado') : Promise.resolve(null),
      colaborador ? usuarioDaPessoa(colaborador, 'colaborador_radio') : Promise.resolve(null),
    ]);
    const okAssoc = Boolean(uAssoc && uAssoc.senha_hash === hash);
    const okColab = Boolean(uColab && uColab.senha_hash === hash);
    if (!okAssoc && !okColab) {
      if (!uAssoc && !uColab) throw new Error('Seu cadastro já se encontra registrado, mas a senha de acesso ainda não foi definida. Selecione "Criar cadastro" para concluir o acesso, sem duplicidade de cadastro.');
      throw new Error('Senha incorreta.');
    }
    // Senha conferida num dos cadastros da mesma pessoa libera os dois
    // (login único); o papel guardado é o do cadastro conferido.
    const principal = okAssoc ? uAssoc! : uColab!;
    guardar({
      usuarioId: principal.id,
      nome: principal.nome,
      login: principal.login,
      papel: okAssoc ? 'associado' : 'colaborador_radio',
      associadoId: associado?.id ?? null,
      matricula: associado?.matricula ?? null,
      colaboradorId: colaborador?.id ?? null,
      codigo: colaborador?.codigo ?? null,
    }, 'senha');
  }

  async function entrarTudo(login: string, senha: string) {
    const valor = login.trim();
    if (!valor) throw new Error('Informe seu e-mail, CPF, matrícula ou código.');
    // Diretoria primeiro: logando, já está tudo lá dentro.
    try {
      await entrarAdmin(valor, senha);
      return;
    } catch { /* não é diretoria (ou senha de pessoa comum): segue */ }
    await entrarUnificado(valor, senha);
  }

  /** Entrada com digital/Face ID (Alex, 18/12/2026): o aparelho
   * confirma a biometria da credencial ativada nele e a sessão é
   * reconstruída a partir do cadastro atual no Supabase — mesmo
   * caminho do login normal (papel, nível, lados da diretoria e
   * cadastros pessoais ligados por completarCadastros), conferindo
   * se o usuário continua ativo. Sem servidor de verificação
   * WebAuthn, a prova é a biometria local do aparelho — limitação
   * documentada em lib/biometria.ts. */
  async function entrarComBiometria() {
    const ativada = await autenticarBiometria();
    const sb = requireSupabase();
    const { data } = await sb
      .from('usuarios')
      .select('*')
      .eq('id', ativada.usuarioId)
      .eq('ativo', true)
      .maybeSingle();
    const usuario = data as UsuarioRow | null;
    if (!usuario) {
      desativarBiometria();
      throw new Error('Seu cadastro não foi localizado ou não se encontra ativo. Autentique-se com e-mail ou CPF e senha ou entre em contato com a administração.');
    }
    let base: Sessao;
    if (usuario.papel === 'admin') {
      base = {
        usuarioId: usuario.id,
        nome: usuario.nome,
        login: usuario.login,
        papel: 'admin',
        nivel: usuario.nivel,
        origem: usuario.nivel === 'master' ? undefined : podeEntrarPor(usuario.nivel, 'radio') ? 'radio' : 'amarbn',
      };
    } else if (usuario.papel === 'associado') {
      const { data: assoc } = await sb
        .from('associados')
        .select('matricula')
        .eq('id', usuario.associado_id)
        .maybeSingle();
      base = {
        usuarioId: usuario.id,
        nome: usuario.nome,
        login: usuario.login,
        papel: 'associado',
        associadoId: usuario.associado_id,
        matricula: (assoc as { matricula?: string } | null)?.matricula ?? usuario.login,
      };
    } else {
      const { data: colab } = await sb
        .from('radio_colaboradores')
        .select('codigo')
        .eq('id', usuario.colaborador_id)
        .maybeSingle();
      base = {
        usuarioId: usuario.id,
        nome: usuario.nome,
        login: usuario.login,
        papel: 'colaborador_radio',
        colaboradorId: usuario.colaborador_id,
        codigo: (colab as { codigo?: string } | null)?.codigo ?? usuario.login,
      };
    }
    guardar(await completarCadastros(base), 'biometria');
  }

  async function criarPrimeiroAdmin(nome: string, email: string, senha: string) {
    const sb = requireSupabase();
    const { data: existentes } = await sb
      .from('usuarios')
      .select('id')
      .eq('papel', 'admin')
      .limit(1);
    if (existentes && existentes.length > 0) {
      throw new Error('Já existe acesso da diretoria cadastrado. Utilize as credenciais correspondentes.');
    }
    const { data, error } = await sb
      .from('usuarios')
      .insert({
        nome,
        login: email.trim().toLowerCase(),
        senha_hash: await hashSenha(senha),
        papel: 'admin',
        nivel: 'master',
        ativo: true,
      })
      .select()
      .single();
    if (error) throw error;
    await sb.from('administradores').insert({
      usuario_id: (data as { id: string }).id,
      nome,
      email: email.trim().toLowerCase(),
      nivel: 'master',
      ativo: true,
    });
    guardar({
      usuarioId: (data as { id: string }).id,
      nome,
      login: email.trim().toLowerCase(),
      papel: 'admin',
      nivel: 'master',
    });
  }

  /** Associados já cadastrados com este CPF (comparando só os dígitos). */
  async function associadosPorCpf(cpfDigitos: string) {
    const sb = requireSupabase();
    const { data } = await sb.from('associados').select('*').not('cpf', 'is', null);
    return (
      (data as {
        id: string;
        matricula: string;
        nome: string;
        cpf: string;
        nascimento: string | null;
        email: string | null;
        telefone: string | null;
        whatsapp: string | null;
        situacao: string;
        valor_mensalidade?: number | null;
        dia_vencimento?: number | null;
        observacoes?: string | null;
      }[] | null) ?? []
    ).filter((a) => somenteDigitos(a.cpf) === cpfDigitos);
  }

  /** Criar cadastro (botão único da página inicial): cadastro simples com
   * CPF e dados essenciais, com acesso liberado na hora, sem depender da
   * administração. Serve para os dois casos:
   * - pessoa nova: cria o associado (ativo, matrícula automática) e o login;
   * - pessoa pré-cadastrada pela diretoria, ainda sem acesso ao app
   *   (Alex, 17/12/2026): o acesso é vinculado a ESSE cadastro — parcelas
   *   mensais lançadas/baixadas e recibos já estão lá, sem duplicar.
   *   Reconhece por CPF; sem CPF no pré-cadastro, por nome+nascimento,
   *   nome+telefone/WhatsApp ou nome+e-mail. Confere o nascimento (se
   *   estiver no cadastro), completa os dados que faltam e cria o login.
   * Quem já tem acesso é orientado a entrar ou recuperar a senha. */
  async function criarCadastro(dados: {
    nome: string;
    cpf: string;
    email?: string;
    telefone: string;
    nascimento: string;
    senha: string;
  }) {
    const sb = requireSupabase();
    const cpfDigitos = somenteDigitos(dados.cpf);
    if (cpfDigitos.length !== 11) {
      throw new Error('Informe um CPF válido, com 11 dígitos.');
    }
    const email = validarEmailOpcional(dados.email);
    await garantirEmailLivre(email, cpfDigitos);
    let comCpf = await associadosPorCpf(cpfDigitos);
    if (comCpf.length === 0) {
      // Pré-cadastro da diretoria sem CPF: reconhece pelo nome combinado
      // com nascimento, telefone/WhatsApp ou e-mail, e vincula o acesso
      // a esse cadastro (parcelas/recibos preservados, sem duplicar).
      const { data: todos } = await sb.from('associados').select('*');
      const nomeNorm = normalizarTexto(dados.nome);
      const fone = (v?: string | null) => {
        const d = somenteDigitos(v ?? '');
        return d.startsWith('55') && d.length >= 12 ? d.slice(2) : d;
      };
      const foneDados = fone(dados.telefone);
      const pendente = ((todos as typeof comCpf | null) ?? []).find((a) => {
        if (somenteDigitos(a.cpf ?? '')) return false;
        if (normalizarTexto(a.nome) !== nomeNorm) return false;
        const mesmoNascimento = Boolean(dados.nascimento)
          && String(a.nascimento ?? '').slice(0, 10) === dados.nascimento;
        const mesmoTelefone = Boolean(foneDados)
          && (fone(a.whatsapp) === foneDados || fone(a.telefone) === foneDados);
        const mesmoEmail = Boolean(email)
          && normalizarEmail(a.email) === email;
        return mesmoNascimento || mesmoTelefone || mesmoEmail;
      });
      if (pendente) comCpf = [pendente];
      if (!pendente) {
        // Pré-cadastro retroativo só com o nome (Alex, 17/12/2026): os
        // contribuintes antigos foram lançados sem CPF/telefone para
        // completarem os dados ao criar o acesso. Vincula pelo nome
        // exato (ou nome lançado sem o último sobrenome, ex.: "José
        // Maurício Evaristo") quando houver UM único pré-cadastro da
        // diretoria sem nenhum dado de contato — sem duplicar pessoa,
        // histórico nem recibos. Havendo mais de um candidato, não
        // vincula sozinho: a diretoria confere.
        const tokensDados = nomeNorm.split(' ').filter(Boolean);
        const candidatos = ((todos as typeof comCpf | null) ?? []).filter((a) => {
          if (somenteDigitos(a.cpf ?? '')) return false;
          if (a.nascimento || somenteDigitos(a.telefone ?? '') || somenteDigitos(a.whatsapp ?? '') || normalizarEmail(a.email)) return false;
          if (!/Pré-cadastro feito pela diretoria/.test(a.observacoes ?? '')) return false;
          const tokensCadastro = normalizarTexto(a.nome).split(' ').filter(Boolean);
          return tokensDados.length >= 3
            && tokensDados.every((t) => tokensCadastro.includes(t));
        });
        if (candidatos.length === 1) comCpf = candidatos;
      }
    }

    if (comCpf.length > 0) {
      const { data: usuarios } = await sb
        .from('usuarios')
        .select('associado_id')
        .eq('papel', 'associado');
      const idsComAcesso = new Set(
        ((usuarios as { associado_id: string | null }[] | null) ?? []).map((u) => u.associado_id),
      );
      if (comCpf.some((a) => idsComAcesso.has(a.id))) {
        throw new Error(
          'Seu cadastro já se encontra registrado. Utilize o acesso único para autenticação ou a opção "Esqueci minha senha", caso não se recorde da senha.',
        );
      }
      const existente = comCpf.find((a) => a.situacao === 'ativo' && !idsComAcesso.has(a.id))
        ?? comCpf.find((a) => !idsComAcesso.has(a.id))
        ?? comCpf[0];
      if (existente.nascimento && String(existente.nascimento).slice(0, 10) !== dados.nascimento) {
        throw new Error(
          'A data de nascimento informada não confere com o cadastro. Verifique as informações ou entre em contato com a administração.',
        );
      }
      const observacoesSemMarcador = (existente.observacoes ?? '')
        .replace(/Pré-cadastro feito pela diretoria[^.]*\./, '')
        .trim();
      await saveAssociado({
        id: existente.id,
        cpf: somenteDigitos(existente.cpf ?? '') ? existente.cpf : dados.cpf.trim(),
        email: existente.email || email || null,
        telefone: existente.telefone || dados.telefone.trim(),
        whatsapp: existente.whatsapp || dados.telefone.trim(),
        nascimento: existente.nascimento || dados.nascimento || null,
        situacao: 'ativo',
        observacoes: observacoesSemMarcador,
      });
      // Completa as parcelas do ano sem duplicar as já lançadas/baixadas
      // no pré-cadastro, no valor e dia combinados com a diretoria.
      try {
        await gerarMensalidadesDoCadastro(
          existente.id, existente.valor_mensalidade, existente.dia_vencimento,
        );
      } catch { /* segue o cadastro */ }
      const { data: criado, error } = await sb
        .from('usuarios')
        .insert({
          associado_id: existente.id,
          nome: existente.nome,
          login: existente.matricula,
          senha_hash: await hashSenha(dados.senha),
          papel: 'associado',
          ativo: true,
        })
        .select()
        .single();
      if (error) throw error;
      // A diretoria fica sabendo que o pré-cadastro foi ativado, com o
      // histórico já vinculado (parcelas abertas e recibos liberados).
      try {
        const [{ data: parcelas }, { data: recibos }] = await Promise.all([
          sb.from('mensalidades').select('situacao').eq('associado_id', existente.id),
          sb.from('recibos').select('id').eq('associado_id', existente.id),
        ]);
        const abertas = ((parcelas as { situacao: string }[] | null) ?? [])
          .filter((m) => m.situacao !== 'pago').length;
        await registrarNotificacao('amarbn', {
          tipo: 'novo_cadastro', aba: 'associados',
          titulo: `Pré-cadastro ativado — ${existente.nome}`,
          detalhe: `Matrícula ${existente.matricula} • concluiu o cadastro no portal, com vinculação do histórico sem duplicidade: ${abertas} parcela(s) em aberto e ${(recibos as unknown[] | null)?.length ?? 0} recibo(s) disponíveis em sua área.`,
          pessoa_id: existente.id, identificacao: existente.matricula,
          chave_unica: `pre-cadastro-ativado-${existente.id}`,
        });
      } catch { /* notificação nunca trava a ativação */ }
      guardarCadastroPessoal({
        usuarioId: (criado as { id: string }).id,
        nome: existente.nome,
        login: existente.matricula,
        papel: 'associado',
        associadoId: existente.id,
        matricula: existente.matricula,
      });
      return;
    }

    const config = await getTodasConfigs();
    const hoje = new Date().toISOString().slice(0, 10);
    const associado = await saveAssociado({
      matricula: await proximaMatricula(),
      nome: dados.nome.trim(),
      cpf: dados.cpf.trim(),
      email: email || null,
      telefone: dados.telefone.trim(),
      whatsapp: dados.telefone.trim(),
      nascimento: dados.nascimento || null,
      cidade: 'Guarabira',
      estado: 'PB',
      data_filiacao: hoje,
      categoria: 'associado',
      valor_mensalidade: Number(config.valor_mensalidade || 5),
      dia_vencimento: Number(config.dia_vencimento || 10),
      situacao: 'ativo',
    });
    const { data: criado, error } = await sb
      .from('usuarios')
      .insert({
        associado_id: associado.id,
        nome: associado.nome,
        login: associado.matricula,
        senha_hash: await hashSenha(dados.senha),
        papel: 'associado',
        ativo: true,
      })
      .select()
      .single();
    if (error) throw error;
    guardarCadastroPessoal({
      usuarioId: (criado as { id: string }).id,
      nome: associado.nome,
      login: associado.matricula,
      papel: 'associado',
      associadoId: associado.id,
      matricula: associado.matricula,
    });
  }

  /** Esqueci minha senha: confirma CPF + data de nascimento e redefine. */
  async function recuperarSenha(cpf: string, nascimento: string, novaSenha: string) {
    const sb = requireSupabase();
    const cpfDigitos = somenteDigitos(cpf);
    if (cpfDigitos.length !== 11) {
      throw new Error('Informe um CPF válido, com 11 dígitos.');
    }
    const comCpf = await associadosPorCpf(cpfDigitos);
    const associado = comCpf.find((a) => a.situacao === 'ativo') ?? comCpf[0];
    if (!associado) throw new Error('CPF não localizado no cadastro.');
    if (!associado.nascimento) {
      throw new Error('Não consta data de nascimento em seu cadastro. Entre em contato com a administração para a redefinição da senha.');
    }
    if (String(associado.nascimento).slice(0, 10) !== nascimento) {
      throw new Error('A data de nascimento informada não confere com o cadastro.');
    }
    const { data: usuario } = await sb
      .from('usuarios')
      .select('id')
      .eq('associado_id', associado.id)
      .eq('papel', 'associado')
      .maybeSingle();
    if (!usuario) {
      throw new Error('O cadastro de acesso ainda não foi concluído. Selecione "Criar cadastro" na página inicial.');
    }
    const { error } = await sb
      .from('usuarios')
      .update({ senha_hash: await hashSenha(novaSenha) })
      .eq('id', (usuario as { id: string }).id);
    if (error) throw error;
  }

  /** Esqueci minha senha do colaborador da rádio: confirma CPF + telefone
   * cadastrado e cria uma nova senha. */
  async function recuperarSenhaColaborador(cpf: string, telefone: string, novaSenha: string) {
    const sb = requireSupabase();
    const cpfDigitos = somenteDigitos(cpf);
    if (cpfDigitos.length !== 11) throw new Error('Informe um CPF válido, com 11 dígitos.');
    const telDigitos = somenteDigitos(telefone);
    const { data } = await sb.from('radio_colaboradores').select('*').not('cpf', 'is', null);
    const colaborador = ((data ?? []) as { id: string; cpf: string; telefone: string | null; whatsapp: string | null }[])
      .find((c) => somenteDigitos(c.cpf) === cpfDigitos);
    if (!colaborador) throw new Error('CPF não localizado no cadastro de colaboradores.');
    const tels = [colaborador.telefone, colaborador.whatsapp]
      .map((t) => somenteDigitos(t ?? ''))
      .filter(Boolean);
    const confere = tels.some((t) => t.endsWith(telDigitos.slice(-9)) || telDigitos.endsWith(t.slice(-9)));
    if (!confere) throw new Error('O telefone informado não confere com o cadastro. Utilize o telefone/WhatsApp registrado.');
    const { data: usuario } = await sb
      .from('usuarios')
      .select('id')
      .eq('colaborador_id', colaborador.id)
      .eq('papel', 'colaborador_radio')
      .maybeSingle();
    if (!usuario) throw new Error('O cadastro de acesso ainda não foi concluído. Selecione "Criar cadastro" na página inicial.');
    const { error } = await sb
      .from('usuarios')
      .update({ senha_hash: await hashSenha(novaSenha) })
      .eq('id', (usuario as { id: string }).id);
    if (error) throw error;
  }

  async function entrarColaborador(emailCpfOuCodigo: string, senha: string) {
    const valor = emailCpfOuCodigo.trim();
    const codigoNorm = valor.toUpperCase();
    let usuario = ehEmail(valor) ? null : await buscarUsuario(codigoNorm, 'colaborador_radio');
    if (!usuario && ehEmail(valor)) {
      // Login por e-mail: busca o colaborador pelo e-mail e usa o código dele.
      const sb = requireSupabase();
      const { data } = await sb.from('radio_colaboradores').select('codigo, email').ilike('email', normalizarEmail(valor));
      const achado = ((data as { codigo: string; email: string | null }[] | null) ?? []).find(
        (c) => normalizarEmail(c.email) === normalizarEmail(valor),
      );
      if (achado) usuario = await buscarUsuario(achado.codigo, 'colaborador_radio');
    }
    if (!usuario) {
      const digitos = somenteDigitos(valor);
      const sb = requireSupabase();
      if (digitos.length === 11) {
        // Login por CPF: busca o colaborador pelo CPF (só dígitos) e usa o código dele.
        const { data: colaboradores } = await sb
          .from('radio_colaboradores')
          .select('codigo, cpf')
          .not('cpf', 'is', null);
        const achado = ((colaboradores as { codigo: string; cpf: string }[] | null) ?? []).find(
          (c) => somenteDigitos(c.cpf) === digitos,
        );
        if (achado) usuario = await buscarUsuario(achado.codigo, 'colaborador_radio');
      } else if (digitos.length > 0 && digitos.length <= 3) {
        // Código digitado só com o número (ex.: "1" vira "R001").
        usuario = await buscarUsuario(`R${digitos.padStart(3, '0')}`, 'colaborador_radio');
      }
    }
    if (!usuario) throw new Error('Não foi localizado cadastro com o e-mail, CPF ou código informado. Verifique as informações ou, caso ainda não possua cadastro, selecione “Criar cadastro”.');
    if (usuario.senha_hash !== (await hashSenha(senha))) throw new Error('Senha incorreta.');
    const sb = requireSupabase();
    const { data } = await sb
      .from('radio_colaboradores')
      .select('codigo')
      .eq('id', usuario.colaborador_id)
      .maybeSingle();
    guardar(await completarCadastros({
      usuarioId: usuario.id,
      nome: usuario.nome,
      login: usuario.login,
      papel: 'colaborador_radio',
      colaboradorId: usuario.colaborador_id,
      codigo: (data as { codigo?: string } | null)?.codigo ?? usuario.login,
    }), 'senha');
  }

  /** Quem a direção já cadastrou (pendente da grade ou associada como a
   * Paula Duarte) só cria a senha: o cadastro existente é ativado/
   * reaproveitado, o restante fica em branco para preencher logado e
   * nenhuma pessoa é duplicada. */
  async function ativarCadastroColaboradorDirecao(dados: {
    nome: string;
    programaId: string;
    senha: string;
  }) {
    if (dados.senha.length < 6) throw new Error('Defina uma senha com, no mínimo, 6 caracteres.');
    const sb = requireSupabase();
    const canonico = nomeCanonicoGrade(dados.nome);
    const { data: colaboradores } = await sb.from('radio_colaboradores').select('*');
    const existente = ((colaboradores as {
      id: string; codigo: string; nome: string; cpf: string | null;
      programa_id: string | null; situacao: string;
    }[] | null) ?? []).find((c) => nomeCanonicoGrade(c.nome) === canonico);

    let colaborador: { id: string; codigo: string; nome: string };
    if (existente) {
      const { data: usuarioExistente } = await sb
        .from('usuarios')
        .select('id')
        .eq('colaborador_id', existente.id)
        .eq('papel', 'colaborador_radio')
        .maybeSingle();
      if (usuarioExistente) {
        throw new Error('Seu acesso de colaborador já se encontra habilitado. Autentique-se com e-mail, CPF ou código e senha, ou utilize a opção "Esqueci minha senha".');
      }
      colaborador = await saveRadioColaborador({
        id: existente.id,
        programa_id: existente.programa_id || dados.programaId || null,
        situacao: 'ativo',
      });
    } else {
      const { data: associados } = await sb.from('associados').select('*');
      const associado = ((associados as {
        id: string; matricula: string; nome: string; cpf: string | null;
        email: string | null; telefone: string | null; whatsapp: string | null;
      }[] | null) ?? []).find((a) => nomeCanonicoGrade(a.nome) === canonico);
      if (!associado) {
        throw new Error('Não foi localizado cadastro registrado pela direção. Verifique o nome e o programa informados ou conclua o cadastro completo.');
      }
      // Mesma pessoa já associada: cria só o vínculo de colaboradora,
      // reaproveitando nome/CPF/contatos já cadastrados (sem duplicar
      // a associada nem pedir os dados de novo).
      colaborador = await saveRadioColaborador({
        nome: associado.nome,
        cpf: associado.cpf,
        email: associado.email,
        telefone: associado.telefone,
        whatsapp: associado.whatsapp,
        programa_id: dados.programaId || null,
        cargo: 'Apresentador / Repórter / Comentarista',
        valor_mensalidade: 0,
        dia_vencimento: 10,
        situacao: 'ativo',
        observacoes: `Vínculo de colaboradora ativado a partir do cadastro de associada matrícula ${associado.matricula}, sem duplicar a pessoa.`,
      });
    }

    const { data: criado, error } = await sb
      .from('usuarios')
      .insert({
        colaborador_id: colaborador.id,
        nome: colaborador.nome,
        login: colaborador.codigo,
        senha_hash: await hashSenha(dados.senha),
        papel: 'colaborador_radio',
        ativo: true,
      })
      .select()
      .single();
    if (error) throw error;
    guardarCadastroPessoal({
      usuarioId: (criado as { id: string }).id,
      nome: colaborador.nome,
      login: colaborador.codigo,
      papel: 'colaborador_radio',
      colaboradorId: colaborador.id,
      codigo: colaborador.codigo,
    });
  }

  /** Criar cadastro do colaborador da rádio: dados essenciais + programa
   * do qual participa, com acesso liberado na hora, sem depender da
   * administração. Quem já foi cadastrado pela diretoria e ainda não tem
   * senha também usa este mesmo cadastro: os dados que faltam são
   * completados e o acesso é criado. Quem já tem acesso é orientado a
   * entrar. */
  async function criarCadastroColaborador(dados: {
    nome: string;
    cpf: string;
    email?: string;
    telefone: string;
    programaId: string;
    cargo: string;
    valorMensal: number;
    diaVencimento: number;
    senha: string;
    responsavelPrograma?: boolean;
  }) {
    const sb = requireSupabase();
    const cpfDigitos = somenteDigitos(dados.cpf);
    if (cpfDigitos.length !== 11) {
      throw new Error('Informe um CPF válido, com 11 dígitos.');
    }
    const email = validarEmailOpcional(dados.email);
    await garantirEmailLivre(email, cpfDigitos);
    const { data: colaboradores } = await sb
      .from('radio_colaboradores')
      .select('*');
    const existentePorCpf = (
      (colaboradores as {
        id: string;
        codigo: string;
        nome: string;
        cpf: string;
        email: string | null;
        telefone: string | null;
        whatsapp: string | null;
        programa_id: string | null;
        cargo: string | null;
        situacao: string;
      }[] | null) ?? []
    ).find((c) => somenteDigitos(c.cpf ?? '') === cpfDigitos);
    // Cadastro pendente da grade oficial (sem CPF): mesmo nome, e mesmo
    // programa quando informado, completa o existente — nunca duplica.
    const existente = existentePorCpf ?? (
      (colaboradores as {
        id: string; codigo: string; nome: string; cpf: string | null;
        email: string | null; telefone: string | null; whatsapp: string | null;
        programa_id: string | null; cargo: string | null; situacao: string;
      }[] | null) ?? []
    ).find(
      (c) => !somenteDigitos(c.cpf ?? '')
        && normalizarTexto(c.nome) === normalizarTexto(dados.nome)
        && (!dados.programaId || !c.programa_id || c.programa_id === dados.programaId),
    );

    // Responsável x agregado: só o responsável tem valor de
    // contribuição. Agregado entra sem custo; se marcar responsável
    // onde já existe um, saveRadioColaborador vincula como agregado
    // com aviso (só a diretoria transfere a responsabilidade).
    const ehOperador = /operador/i.test(dados.cargo);
    const querResponsavel = !ehOperador && dados.responsavelPrograma !== false && (dados.valorMensal || 0) > 0;
    if (!ehOperador && dados.responsavelPrograma && !dados.programaId) {
      throw new Error('Escolha o programa do qual você é o responsável.');
    }
    if (!ehOperador && dados.responsavelPrograma && !(dados.valorMensal > 0)) {
      throw new Error('Informe o valor da contribuição mensal do responsável pelo programa.');
    }
    const valorPrograma = querResponsavel ? dados.valorMensal : 0;
    const papelPrograma = ehOperador ? undefined : querResponsavel ? 'responsavel' as const : 'agregado' as const;

    let colaborador: { id: string; codigo: string; nome: string };
    if (existente) {
      const { data: usuarioExistente } = await sb
        .from('usuarios')
        .select('id')
        .eq('colaborador_id', existente.id)
        .eq('papel', 'colaborador_radio')
        .maybeSingle();
      if (usuarioExistente) {
        throw new Error('Seu cadastro já se encontra registrado. Utilize o acesso único para autenticação.');
      }
      colaborador = await saveRadioColaborador({
        id: existente.id,
        cpf: somenteDigitos(existente.cpf ?? '') ? existente.cpf : dados.cpf.trim(),
        nome: dados.nome.trim(),
        email: existente.email || email || null,
        telefone: existente.telefone || dados.telefone.trim(),
        whatsapp: existente.whatsapp || dados.telefone.trim(),
        programa_id: dados.programaId || existente.programa_id || null,
        valor_mensalidade: valorPrograma,
        dia_vencimento: dados.diaVencimento || undefined,
        cargo: existente.cargo || dados.cargo.trim() || 'Apresentador / Repórter / Comentarista',
        situacao: 'ativo',
      }, { papelPrograma });
    } else {
      colaborador = await saveRadioColaborador({
        nome: dados.nome.trim(),
        cpf: dados.cpf.trim(),
        email: email || null,
        telefone: dados.telefone.trim(),
        whatsapp: dados.telefone.trim(),
        programa_id: dados.programaId || null,
        valor_mensalidade: valorPrograma,
        dia_vencimento: dados.diaVencimento || 10,
        cargo: dados.cargo.trim() || 'Apresentador / Repórter / Comentarista',
        situacao: 'ativo',
        data_inicio: new Date().toISOString().slice(0, 10),
      }, { papelPrograma });
    }

    const { data: criado, error } = await sb
      .from('usuarios')
      .insert({
        colaborador_id: colaborador.id,
        nome: colaborador.nome,
        login: colaborador.codigo,
        senha_hash: await hashSenha(dados.senha),
        papel: 'colaborador_radio',
        ativo: true,
      })
      .select()
      .single();
    if (error) throw error;
    guardarCadastroPessoal({
      usuarioId: (criado as { id: string }).id,
      nome: colaborador.nome,
      login: colaborador.codigo,
      papel: 'colaborador_radio',
      colaboradorId: colaborador.id,
      codigo: colaborador.codigo,
    });
  }

  function sair() {
    setSessao(null);
    localStorage.removeItem(CHAVE_SESSAO);
  }

  return (
    <Contexto.Provider
      value={{
        sessao,
        carregando,
        entrarAdmin,
        entrarUnificado,
        entrarTudo,
        entrarComBiometria,
        entrarAssociado,
        criarPrimeiroAdmin,
        criarCadastro,
        recuperarSenha,
        recuperarSenhaColaborador,
        entrarColaborador,
        ativarCadastroColaboradorDirecao,
        criarCadastroColaborador,
        sair,
      }}
    >
      {children}
    </Contexto.Provider>
  );
}

export function useAuth(): AuthContexto {
  const ctx = useContext(Contexto);
  if (!ctx) throw new Error('useAuth fora do AuthProvider.');
  return ctx;
}
