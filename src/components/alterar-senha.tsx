import { useState, type FormEvent } from 'react';
import { hashSenha, useAuth } from '../lib/auth';
import { requireSupabase } from '../lib/supabase';
import { redefinirSenhaAcesso, type AlvoRedefinirSenha } from '../lib/db';
import { Aviso, Botao, Campo, Modal } from './ui';

/**
 * Botão "Alterar senha" — só aparece para Alex (master), nas listas da
 * AMARBN (associados e diretoria) e da Rádio (colaboradores), pedido dele
 * em 16/12/2026. Modal com nova senha + confirmação; se a pessoa ainda
 * não tiver acesso criado, o acesso é criado com essa senha.
 */
export function BotaoAlterarSenha({
  alvo,
  aoAvisar,
  aoErro,
}: {
  alvo: AlvoRedefinirSenha;
  aoAvisar: (t: string) => void;
  aoErro: (t: string) => void;
}) {
  const [aberto, setAberto] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [erroModal, setErroModal] = useState('');

  async function salvar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const nova = String(fd.get('nova_senha') ?? '');
    const confirma = String(fd.get('confirma_senha') ?? '');
    if (nova.length < 6) {
      setErroModal('A nova senha deve conter, no mínimo, 6 caracteres.');
      return;
    }
    if (nova !== confirma) {
      setErroModal('As senhas informadas não conferem. Informe a mesma senha nos dois campos.');
      return;
    }
    setSalvando(true);
    setErroModal('');
    try {
      const criado = await redefinirSenhaAcesso(alvo, await hashSenha(nova));
      setAberto(false);
      aoAvisar(
        criado
          ? `Acesso de ${alvo.nome} criado com a nova senha (login: ${alvo.login}).`
          : `Senha de ${alvo.nome} alterada com sucesso. A nova senha será utilizada a partir da próxima autenticação.`,
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Não foi possível alterar a senha.';
      setErroModal(msg);
      aoErro(msg);
    } finally {
      setSalvando(false);
    }
  }

  return (
    <>
      <button
        className="btn btn-fantasma-escuro"
        onClick={() => { setErroModal(''); setAberto(true); }}
      >
        🔑 Alterar senha
      </button>
      {aberto && (
        <Modal titulo={`Alterar senha — ${alvo.nome}`} aoFechar={() => setAberto(false)}>
          <p style={{ fontSize: '0.92rem' }}>
            Identificação de acesso: <strong>{alvo.login}</strong>. A nova senha será
            utilizada a partir da próxima autenticação da pessoa, no portal da AMARBN,
            na área da Rádio e no Portal de Notícias.
          </p>
          {erroModal && <Aviso tipo="erro" texto={erroModal} />}
          <form onSubmit={salvar}>
            <Campo
              name="nova_senha"
              type="password"
              required
              minLength={6}
              autoComplete="new-password"
              rotulo="Nova senha (mínimo 6 caracteres)"
            />
            <Campo
              name="confirma_senha"
              type="password"
              required
              minLength={6}
              autoComplete="new-password"
              rotulo="Confirmar nova senha"
            />
            <div className="botoes" style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 12 }}>
              <Botao variante="secundario" type="button" onClick={() => setAberto(false)}>
                Cancelar
              </Botao>
              <Botao disabled={salvando}>{salvando ? 'Salvando…' : 'Salvar nova senha'}</Botao>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}

/**
 * Botão "🔑 Redefinir minha senha" — fica no cabeçalho de toda área logada
 * (associado, colaborador da rádio e diretoria AMARBN/Rádio), pedido de
 * Alex em 16/12/2026: cada um altera a própria senha quando quiser,
 * informando a senha atual + nova + confirmação. O master continua com o
 * botão "Alterar senha" nas listas para redefinir a de todos.
 */
export function BotaoMinhaSenha() {
  const { sessao } = useAuth();
  const [aberto, setAberto] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [erroModal, setErroModal] = useState('');
  const [okModal, setOkModal] = useState('');

  if (!sessao) return null;

  async function salvar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const atual = String(fd.get('senha_atual') ?? '');
    const nova = String(fd.get('nova_senha') ?? '');
    const confirma = String(fd.get('confirma_senha') ?? '');
    if (nova.length < 6) { setErroModal('A nova senha deve conter, no mínimo, 6 caracteres.'); return; }
    if (nova !== confirma) { setErroModal('As senhas informadas não conferem. Informe a mesma nova senha nos dois campos.'); return; }
    if (nova === atual) { setErroModal('A nova senha é idêntica à atual. Defina uma senha diferente.'); return; }
    setSalvando(true); setErroModal(''); setOkModal('');
    try {
      const sb = requireSupabase();
      const { data, error } = await sb.from('usuarios').select('senha_hash').eq('id', sessao!.usuarioId).maybeSingle();
      if (error) throw error;
      if (!data || data.senha_hash !== (await hashSenha(atual))) {
        setErroModal('Senha atual incorreta. Verifique a informação e tente novamente.');
        return;
      }
      const { error: erroUpdate } = await sb.from('usuarios')
        .update({ senha_hash: await hashSenha(nova) }).eq('id', sessao!.usuarioId);
      if (erroUpdate) throw erroUpdate;
      setOkModal('Senha alterada com sucesso. A nova senha será utilizada a partir da próxima autenticação.');
      e.currentTarget.reset();
    } catch (err) {
      setErroModal(err instanceof Error ? err.message : 'Não foi possível alterar a senha.');
    } finally { setSalvando(false); }
  }

  return (
    <>
      <button className="btn btn-fantasma" onClick={() => { setErroModal(''); setOkModal(''); setAberto(true); }}>
        🔑 Redefinir minha senha
      </button>
      {aberto && (
        <Modal titulo="🔑 Redefinir minha senha" aoFechar={() => setAberto(false)}>
          <p style={{ fontSize: '0.92rem' }}>
            Olá, <strong>{sessao.nome}</strong>. Informe sua senha atual e escolha a nova.
            Ela vale para o portal da AMARBN, a área da Rádio e o Portal de Notícias.
          </p>
          {erroModal && <Aviso tipo="erro" texto={erroModal} />}
          {okModal && <Aviso tipo="sucesso" texto={okModal} />}
          <form onSubmit={salvar}>
            <Campo name="senha_atual" type="password" required autoComplete="current-password" rotulo="Senha atual" />
            <Campo name="nova_senha" type="password" required minLength={6} autoComplete="new-password" rotulo="Nova senha (mínimo 6 caracteres)" />
            <Campo name="confirma_senha" type="password" required minLength={6} autoComplete="new-password" rotulo="Confirmar nova senha" />
            <div className="botoes" style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 12 }}>
              <Botao variante="secundario" type="button" onClick={() => setAberto(false)}>Fechar</Botao>
              <Botao disabled={salvando}>{salvando ? 'Salvando…' : 'Salvar nova senha'}</Botao>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}
