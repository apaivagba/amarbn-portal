import { useEffect, useState } from 'react';
import { useAuth, type Sessao } from '../lib/auth';
import {
  ativarBiometria, biometriaAtivada, desativarBiometria, ehSmartphone,
  suporteBiometria, type BiometriaAtivada,
} from '../lib/biometria';
import { Aviso, Botao } from './ui';

/**
 * Entrada com digital/Face ID só em smartphone, nunca em computador
 * nem tablet (Alex, 18/12/2026): fora de smartphone nada disto
 * aparece — login normal com senha, sem botão, oferta ou aviso.
 * - BotaoEntrarBiometria: na tela de login único, quando já foi
 *   ativada neste smartphone. Smartphone sem suporte: aviso simples
 *   e o login com e-mail/CPF e senha continua.
 * - OfertaBiometria: logo após entrar (com senha), oferece ativar
 *   neste smartphone; quem já ativou vê a confirmação e pode desativar.
 */

export function BotaoEntrarBiometria() {
  const auth = useAuth();
  const [ativada] = useState<BiometriaAtivada | null>(() => biometriaAtivada());
  const [suporte, setSuporte] = useState<boolean | null>(null);
  const [entrando, setEntrando] = useState(false);
  const [erro, setErro] = useState('');

  useEffect(() => {
    if (!ativada || !ehSmartphone()) return;
    suporteBiometria().then(setSuporte).catch(() => setSuporte(false));
  }, [ativada]);

  // Computador/tablet: sem botão e sem aviso — só o login com senha.
  if (!ehSmartphone() || !ativada || suporte === null) return null;
  if (!suporte) {
    return (
      <Aviso
        tipo="info"
        texto="O acesso por biometria (digital ou Face ID) não está disponível neste aparelho ou navegador. Utilize seu e-mail, CPF ou código e a sua senha para continuar."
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
            setErro(err instanceof Error ? err.message : 'Não foi possível concluir o acesso por biometria. Utilize seu e-mail, CPF ou código e a sua senha para continuar.');
          } finally {
            setEntrando(false);
          }
        }}
      >
        {entrando ? 'Confirmando a biometria…' : `🔐 Acessar com biometria — ${ativada.nome}`}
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

  // Computador/tablet: sem oferta e sem aviso de biometria.
  if (!ehSmartphone() || dispensado || suporte === null) return null;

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
          O acesso por biometria (digital ou Face ID) não está disponível neste
          aparelho ou navegador. O acesso por e-mail, CPF ou código e senha
          permanece disponível.
        </span>
        <Botao type="button" variante="secundario" onClick={naoOferecerDeNovo}>Entendi</Botao>
      </div>
    );
  }

  if (ativada?.usuarioId === sessao.usuarioId) {
    return (
      <div style={caixa}>
        <span style={texto}>
          {ok || '🔐 Acesso por biometria (digital ou Face ID) ativado neste aparelho. Nas próximas autenticações, utilize a opção correspondente na tela de acesso.'}
        </span>
        <Botao
          type="button"
          variante="secundario"
          onClick={() => { desativarBiometria(); setAtivada(null); setOk(''); }}
        >
          Desativar biometria neste aparelho
        </Botao>
        <button type="button" className="btn btn-fantasma-escuro" onClick={dispensarSessao}>Fechar</button>
      </div>
    );
  }

  return (
    <div style={caixa}>
      <span style={texto}>
        <b>Deseja ativar o acesso por biometria neste aparelho?</b>{' '}
        {ativada
          ? `Neste aparelho, o acesso por biometria está ativado para ${ativada.nome}; ao concluir a ativação, ele passará a corresponder ao seu cadastro. `
          : ''}
        Nas próximas autenticações, o acesso poderá ser realizado por digital ou
        Face ID, sem a digitação da senha. O acesso por senha permanece
        disponível e nenhum dado biométrico é armazenado pelo portal.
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
            setOk('🔐 Acesso por biometria (digital ou Face ID) ativado neste aparelho. Nas próximas autenticações, utilize a opção correspondente na tela de acesso.');
          } catch (err) {
            setErro(err instanceof Error ? err.message : 'Não foi possível ativar o acesso por biometria neste aparelho.');
          } finally {
            setAtivando(false);
          }
        }}
      >
        {ativando ? 'Ativando…' : 'Ativar acesso por biometria neste aparelho'}
      </Botao>
      <Botao type="button" variante="secundario" onClick={dispensarSessao}>Decidir depois</Botao>
      <button
        type="button"
        onClick={naoOferecerDeNovo}
        style={{ background: 'none', border: 'none', color: 'var(--muted)', fontSize: '0.82rem', cursor: 'pointer', textDecoration: 'underline' }}
      >
        Não exibir novamente neste aparelho
      </button>
    </div>
  );
}
