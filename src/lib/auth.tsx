import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { requireSupabase } from './supabase';
import { somenteDigitos } from './format';
import { getTodasConfigs, proximaMatricula, saveAssociado, uploadFoto } from './db';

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
}

interface AuthContexto {
  sessao: Sessao | null;
  carregando: boolean;
  entrarAdmin: (email: string, senha: string) => Promise<void>;
  entrarAssociado: (matriculaOuCpf: string, senha: string) => Promise<void>;
  criarPrimeiroAdmin: (nome: string, email: string, senha: string) => Promise<void>;
  primeiroAcesso: (matricula: string, cpf: string, nascimento: string, senha: string) => Promise<void>;
  validarRecuperacao: (matricula: string, cpf: string, nascimento: string) => Promise<boolean>;
  redefinirSenhaAssociado: (matricula: string, novaSenha: string) => Promise<void>;
  entrarColaborador: (codigoOuCpf: string, senha: string) => Promise<void>;
  primeiroAcessoColaborador: (codigo: string, cpf: string, senha: string) => Promise<void>;
  preCadastrar: (dados: {
    nome: string;
    cpf: string;
    telefone: string;
    nascimento: string;
    endereco: string;
    bairro: string;
    senha: string;
    foto?: File;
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

  function guardar(s: Sessao) {
    setSessao(s);
    localStorage.setItem(CHAVE_SESSAO, JSON.stringify(s));
  }

  async function entrarAdmin(email: string, senha: string) {
    const usuario = await buscarUsuario(email.trim().toLowerCase(), 'admin');
    if (!usuario) throw new Error('Acesso da diretoria não encontrado.');
    if (usuario.senha_hash !== (await hashSenha(senha))) throw new Error('Senha incorreta.');
    guardar({
      usuarioId: usuario.id,
      nome: usuario.nome,
      login: usuario.login,
      papel: 'admin',
      nivel: usuario.nivel,
    });
  }

  async function entrarAssociado(matriculaOuCpf: string, senha: string) {
    const valor = matriculaOuCpf.trim();
    let usuario = await buscarUsuario(valor, 'associado');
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
    if (!usuario) throw new Error('Matrícula ou CPF não encontrado, ou primeiro acesso ainda não realizado.');
    if (usuario.senha_hash !== (await hashSenha(senha))) throw new Error('Senha incorreta.');
    const sb = requireSupabase();
    const { data } = await sb
      .from('associados')
      .select('matricula')
      .eq('id', usuario.associado_id)
      .maybeSingle();
    guardar({
      usuarioId: usuario.id,
      nome: usuario.nome,
      login: usuario.login,
      papel: 'associado',
      associadoId: usuario.associado_id,
      matricula: (data as { matricula?: string } | null)?.matricula ?? usuario.login,
    });
  }

  async function criarPrimeiroAdmin(nome: string, email: string, senha: string) {
    const sb = requireSupabase();
    const { data: existentes } = await sb
      .from('usuarios')
      .select('id')
      .eq('papel', 'admin')
      .limit(1);
    if (existentes && existentes.length > 0) {
      throw new Error('Já existe um acesso da diretoria. Use o acesso da diretoria.');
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

  async function validarAssociado(matricula: string, cpf: string, nascimento: string) {
    const sb = requireSupabase();
    const { data, error } = await sb
      .from('associados')
      .select('*')
      .eq('matricula', matricula.trim())
      .maybeSingle();
    if (error) throw error;
    if (!data) throw new Error('Matrícula não encontrada.');
    const a = data as { cpf: string | null; nascimento: string | null };
    if (!a.cpf || !a.nascimento) {
      throw new Error('Seus dados estão incompletos. Complete seus dados com a administração para criar o acesso.');
    }
    if (somenteDigitos(a.cpf) !== somenteDigitos(cpf)) {
      throw new Error('CPF não confere com o cadastro.');
    }
    if (String(a.nascimento).slice(0, 10) !== nascimento) {
      throw new Error('Data de nascimento não confere com o cadastro.');
    }
    return data as { id: string; nome: string };
  }

  async function primeiroAcesso(matricula: string, cpf: string, nascimento: string, senha: string) {
    const associado = await validarAssociado(matricula, cpf, nascimento);
    const sb = requireSupabase();
    const { data: existente } = await sb
      .from('usuarios')
      .select('id')
      .eq('login', matricula.trim())
      .eq('papel', 'associado')
      .maybeSingle();
    if (existente) throw new Error('O primeiro acesso já foi realizado. Use Entrar ou "Esqueci minha senha".');
    const { error } = await sb.from('usuarios').insert({
      associado_id: associado.id,
      nome: associado.nome,
      login: matricula.trim(),
      senha_hash: await hashSenha(senha),
      papel: 'associado',
      ativo: true,
    });
    if (error) throw error;
    guardar({
      usuarioId: '',
      nome: associado.nome,
      login: matricula.trim(),
      papel: 'associado',
      associadoId: associado.id,
      matricula: matricula.trim(),
    });
  }

  async function validarRecuperacao(matricula: string, cpf: string, nascimento: string) {
    await validarAssociado(matricula, cpf, nascimento);
    return true;
  }

  async function redefinirSenhaAssociado(matricula: string, novaSenha: string) {
    const sb = requireSupabase();
    const { error } = await sb
      .from('usuarios')
      .update({ senha_hash: await hashSenha(novaSenha) })
      .eq('login', matricula.trim())
      .eq('papel', 'associado');
    if (error) throw error;
  }

  async function entrarColaborador(codigoOuCpf: string, senha: string) {
    const valor = codigoOuCpf.trim();
    const codigoNorm = valor.toUpperCase();
    let usuario = await buscarUsuario(codigoNorm, 'colaborador_radio');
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
    if (!usuario) throw new Error('Código ou CPF não encontrado, ou primeiro acesso ainda não realizado.');
    if (usuario.senha_hash !== (await hashSenha(senha))) throw new Error('Senha incorreta.');
    const sb = requireSupabase();
    const { data } = await sb
      .from('radio_colaboradores')
      .select('codigo')
      .eq('id', usuario.colaborador_id)
      .maybeSingle();
    guardar({
      usuarioId: usuario.id,
      nome: usuario.nome,
      login: usuario.login,
      papel: 'colaborador_radio',
      colaboradorId: usuario.colaborador_id,
      codigo: (data as { codigo?: string } | null)?.codigo ?? usuario.login,
    });
  }

  async function primeiroAcessoColaborador(codigo: string, cpf: string, senha: string) {
    const codigoNorm = codigo.trim().toUpperCase();
    const sb = requireSupabase();
    const { data, error } = await sb
      .from('radio_colaboradores')
      .select('*')
      .eq('codigo', codigoNorm)
      .maybeSingle();
    if (error) throw error;
    if (!data) throw new Error('Código não encontrado.');
    const c = data as { id: string; nome: string; cpf: string | null };
    if (!c.cpf) {
      throw new Error('Seus dados estão incompletos. Procure a administração para completar o cadastro e criar o acesso.');
    }
    if (somenteDigitos(c.cpf) !== somenteDigitos(cpf)) {
      throw new Error('CPF não confere com o cadastro.');
    }
    const { data: existente } = await sb
      .from('usuarios')
      .select('id')
      .eq('login', codigoNorm)
      .eq('papel', 'colaborador_radio')
      .maybeSingle();
    if (existente) throw new Error('O primeiro acesso já foi realizado. Use Entrar.');
    const { data: criado, error: erroInsert } = await sb
      .from('usuarios')
      .insert({
        colaborador_id: c.id,
        nome: c.nome,
        login: codigoNorm,
        senha_hash: await hashSenha(senha),
        papel: 'colaborador_radio',
        ativo: true,
      })
      .select()
      .single();
    if (erroInsert) throw erroInsert;
    guardar({
      usuarioId: (criado as { id: string }).id,
      nome: c.nome,
      login: codigoNorm,
      papel: 'colaborador_radio',
      colaboradorId: c.id,
      codigo: codigoNorm,
    });
  }

  /** Pré-cadastro do associado: cria o associado com os dados essenciais e
   * já cria o usuário de login (matrícula + senha), deixando-o logado. */
  async function preCadastrar(dados: {
    nome: string;
    cpf: string;
    telefone: string;
    nascimento: string;
    endereco: string;
    bairro: string;
    senha: string;
    foto?: File;
  }) {
    const cpfDigitos = somenteDigitos(dados.cpf);
    if (cpfDigitos) {
      const sb = requireSupabase();
      const { data: existentes } = await sb.from('associados').select('id, cpf').not('cpf', 'is', null);
      const duplicado = ((existentes as { id: string; cpf: string }[] | null) ?? []).some(
        (a) => somenteDigitos(a.cpf) === cpfDigitos,
      );
      if (duplicado) {
        throw new Error('Já existe um associado com este CPF. Use o Primeiro Acesso ou procure a administração.');
      }
    }
    const config = await getTodasConfigs();
    const hoje = new Date().toISOString().slice(0, 10);
    const associado = await saveAssociado({
      matricula: await proximaMatricula(),
      nome: dados.nome.trim(),
      cpf: dados.cpf.trim() || null,
      telefone: dados.telefone.trim(),
      whatsapp: dados.telefone.trim(),
      nascimento: dados.nascimento || null,
      endereco: dados.endereco.trim(),
      bairro: dados.bairro.trim(),
      cidade: 'Guarabira',
      estado: 'PB',
      data_filiacao: hoje,
      categoria: 'associado',
      valor_mensalidade: Number(config.valor_mensalidade || 5),
      dia_vencimento: Number(config.dia_vencimento || 10),
      situacao: 'ativo',
    });
    if (dados.foto) {
      const url = await uploadFoto(associado.id, dados.foto);
      await saveAssociado({ id: associado.id, foto_url: url });
    }
    const sb = requireSupabase();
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
    guardar({
      usuarioId: (criado as { id: string }).id,
      nome: associado.nome,
      login: associado.matricula,
      papel: 'associado',
      associadoId: associado.id,
      matricula: associado.matricula,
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
        entrarAssociado,
        criarPrimeiroAdmin,
        primeiroAcesso,
        validarRecuperacao,
        redefinirSenhaAssociado,
        entrarColaborador,
        primeiroAcessoColaborador,
        preCadastrar,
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
