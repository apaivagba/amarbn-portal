import { useState, type FormEvent } from 'react';
import { hashSenha } from '../lib/auth';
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
      setErroModal('A nova senha precisa ter pelo menos 6 caracteres.');
      return;
    }
    if (nova !== confirma) {
      setErroModal('As senhas não conferem. Digite a mesma senha nos dois campos.');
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
          : `Senha de ${alvo.nome} alterada com sucesso. Vale já no próximo login.`,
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
            Login de acesso: <strong>{alvo.login}</strong>. A nova senha vale já no
            próximo login da pessoa, no portal da AMARBN, na área da Rádio e no
            Portal de Notícias.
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
