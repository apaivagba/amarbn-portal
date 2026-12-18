import { useEffect, useState } from 'react';
import { useAuth, type Sessao } from '../lib/auth';
import {
  ativarBiometria, biometriaAtivada, desativarBiometria, suporteBiometria,
  type BiometriaAtivada,
} from '../lib/biometria';
import { Aviso, Botao } from './ui';

/**
 * Entrada com digital/Face ID (Alex, 18/12/2026):
 * - BotaoEntrarBiometria: na tela de login único, quando já foi
 *   ativada neste aparelho. Sem suporte, aviso simples e o login com
 *   e-mail/CPF e senha continua.
 * - OfertaBiometria: logo após entrar (com senha), oferece ativar
 *   neste aparelho; quem já ativou vê a confirmação e pode desativar.
 */

export function BotaoEntrarBiometria() {
  const auth = useAuth();
  const [ativada] = useState<BiometriaAtivada | null>(() => biometriaAtivada());
  const [suporte, setSuporte] = useState<boolean | null>(null);
  const [entrando, setEntrando] = useState(false);
  const [erro, setErro] = useState('');

  useEffect(() => {
    if (!ativada) return;
    suporteBiometria().then(setSuporte).catch(() => setSuporte(false));
  }, [ativada]);

  if (!ativada || suporte === null) return null;
  if (!suporte) {
    return (
      <Aviso
        tipo="info"
        texto="Este aparelho ou navegador não oferece entrada com digital/Face ID. Entre com e-mail/CPF e senha."
      />
    );
  }
  return (
    <div style={{ margin: '10px 0' }}>
      {erro && <Aviso tipo="erro" texto={erro} />}
      <Botao
        type="button"
        variante="secundario"
        disabled={entrando}
        onClick={async () => {
          setErro('');
          setEntrando(true);
          try {
            await auth.entrarComBiometria();
          } catch (err) {
            setErro(err instanceof Error ? err.message : 'Não foi possível entrar com digital/Face ID. Entre com e-mail/CPF e senha.');
          } finally {
            setEntrando(false);
          }
        }}
      >
        {entrando ? 'Confirmando a digital/Face ID…' : `🔐 Entrar com digital/Face ID (${ativada.nome})`}
      </Botao>
    </div>
  );
}

export function OfertaBiometria({ sessao }: { sessao: Sessao }) {
  const [suporte, setSuporte] = useState<boolean | null>(null);
  const [ativada, setAtivada] = useState<BiometriaAtivada | null>(() => biometriaAtivada());
  const [ativando, setAtivando] = useState(false);
  const [erro, setErro] = useState('');
  const [ok, setOk] = useState('');
  const chaveDispensadoSessao = `amarbn_biometria_oferta_dispensada_${sessao.usuarioId}`;
  const chaveNaoOferecer = `amarbn_biometria_nao_oferecer_${sessao.usuarioId}`;
  const [dispensado, setDispensado] = useState(() => {
    try {
      return sessionStorage.getItem(chaveDispensadoSessao) === '1'
        || localStorage.getItem(chaveNaoOferecer) === '1';
    } catch { return false; }
  });

  useEffect(() => {
    suporteBiometria().then(setSuporte).catch(() => setSuporte(false));
  }, []);

  if (dispensado || suporte === null) return null;

  const dispensarSessao = () => {
    try { sessionStorage.setItem(chaveDispensadoSessao, '1'); } catch { /* segue */ }
    setDispensado(true);
  };
  const naoOferecerDeNovo = () => {
    try { localStorage.setItem(chaveNaoOferecer, '1'); } catch { /* segue */ }
    setDispensado(true);
  };

  const caixa = {
    display: 'flex', gap: 10, flexWrap: 'wrap' as const, alignItems: 'center',
    background: '#eff6ff', border: '1px solid #bfdbfe', borderRadius: 10,
    padding: '10px 12px', margin: '12px 0 10px',
  };
  const texto = { fontSize: '0.9rem', color: 'var(--muted)', flex: '1 1 260px' };

  if (!suporte) {
    return (
      <div style={caixa}>
        <span style={texto}>
          Este aparelho ou navegador não oferece entrada com digital/Face ID.
          O acesso com e-mail/CPF e senha continua normalmente.
        </span>
        <Botao type="button" variante="secundario" onClick={naoOferecerDeNovo}>Entendi</Botao>
      </div>
    );
  }

  if (ativada?.usuarioId === sessao.usuarioId) {
    return (
      <div style={caixa}>
        <span style={texto}>
          {ok || '🔐 Entrada com digital/Face ID ativada neste aparelho. Nas próximas vezes, use o botão na tela de acesso.'}
        </span>
        <Botao
          type="button"
          variante="secundario"
          onClick={() => { desativarBiometria(); setAtivada(null); setOk(''); }}
        >
          Desativar neste aparelho
        </Botao>
        <button type="button" className="btn btn-fantasma-escuro" onClick={dispensarSessao}>Fechar</button>
      </div>
    );
  }

  return (
    <div style={caixa}>
      <span style={texto}>
        <b>Ativar entrada com digital/Face ID neste aparelho?</b>{' '}
        {ativada
          ? `Neste aparelho a entrada está ativada para ${ativada.nome}; ao ativar para você, ela passa a ser sua. `
          : ''}
        Nas próximas vezes você entra com a digital ou o Face ID, sem digitar a senha.
        A senha continua valendo e nenhum dado biométrico é guardado pelo portal.
      </span>
      {erro && <Aviso tipo="erro" texto={erro} />}
      <Botao
        type="button"
        disabled={ativando}
        onClick={async () => {
          setErro('');
          setAtivando(true);
          try {
            setAtivada(await ativarBiometria(sessao));
            setOk('🔐 Entrada com digital/Face ID ativada neste aparelho. Nas próximas vezes, use o botão na tela de acesso.');
          } catch (err) {
            setErro(err instanceof Error ? err.message : 'Não foi possível ativar a digital/Face ID neste aparelho.');
          } finally {
            setAtivando(false);
          }
        }}
      >
        {ativando ? 'Ativando…' : 'Ativar entrada com digital/Face ID neste aparelho'}
      </Botao>
      <Botao type="button" variante="secundario" onClick={dispensarSessao}>Agora não</Botao>
      <button
        type="button"
        onClick={naoOferecerDeNovo}
        style={{ background: 'none', border: 'none', color: 'var(--muted)', fontSize: '0.82rem', cursor: 'pointer', textDecoration: 'underline' }}
      >
        Não mostrar de novo neste aparelho
      </button>
    </div>
  );
}
