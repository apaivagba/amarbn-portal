import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { requireSupabase } from './supabase';
import { somenteDigitos } from './format';

export type Papel = 'admin' | 'associado';

export interface Sessao {
  usuarioId: string;
  nome: string;
  login: string;
  papel: Papel;
  nivel?: string | null;
  associadoId?: string | null;
  matricula?: string | null;
}

interface AuthContexto {
  sessao: Sessao | null;
  carregando: boolean;
  entrarAdmin: (email: string, senha: string) => Promise<void>;
  entrarAssociado: (matricula: string, senha: string) => Promise<void>;
  criarPrimeiroAdmin: (nome: string, email: string, senha: string) => Promise<void>;
  primeiroAcesso: (matricula: string, cpf: string, nascimento: string, senha: string) => Promise<void>;
  validarRecuperacao: (matricula: string, cpf: string, nascimento: string) => Promise<boolean>;
  redefinirSenhaAssociado: (matricula: string, novaSenha: string) => Promise<void>;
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
    if (!usuario) throw new Error('Administrador não encontrado.');
    if (usuario.senha_hash !== (await hashSenha(senha))) throw new Error('Senha incorreta.');
    guardar({
      usuarioId: usuario.id,
      nome: usuario.nome,
      login: usuario.login,
      papel: 'admin',
      nivel: usuario.nivel,
    });
  }

  async function entrarAssociado(matricula: string, senha: string) {
    const usuario = await buscarUsuario(matricula.trim(), 'associado');
    if (!usuario) throw new Error('Matrícula não encontrada ou primeiro acesso ainda não realizado.');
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
      matricula: (data as { matricula?: string } | null)?.matricula ?? matricula.trim(),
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
      throw new Error('Já existe um administrador. Use o acesso do administrador.');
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
    const a = data as { cpf: string; nascimento: string };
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
