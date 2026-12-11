import { useEffect, useMemo, useState } from 'react';
import { useAuth, hashSenha } from '../lib/auth';
import {
  getRadioColaborador, listRadioMensalidades,
  type RadioColaborador, type RadioMensalidade,
} from '../lib/db';
import { requireSupabase } from '../lib/supabase';
import { brl, competenciaLabel, formatarData } from '../lib/format';
import { Botao, Campo, Cartao, Aviso } from '../components/ui';

export default function RadioArea() {
  const { sessao, sair } = useAuth();
  const [colaborador, setColaborador] = useState<RadioColaborador | null>(null);
  const [mensalidades, setMensalidades] = useState<RadioMensalidade[]>([]);
  const [erro, setErro] = useState('');
  const [mostrarCarne, setMostrarCarne] = useState(false);

  const colaboradorId = sessao?.colaboradorId ?? '';

  async function carregar() {
    if (!colaboradorId) return;
    try {
      const [c, m] = await Promise.all([
        getRadioColaborador(colaboradorId),
        listRadioMensalidades({ colaboradorId }),
      ]);
      setColaborador(c);
      setMensalidades(m);
    } catch (err) {
      setErro(err instanceof Error ? err.message : 'Não foi possível carregar seus dados.');
    }
  }

  useEffect(() => {
    carregar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [colaboradorId]);

  const hoje = new Date().toISOString().slice(0, 10);

  const situacao = useMemo(() => {
    const abertas = mensalidades.filter((m) => m.situacao !== 'pago');
    if (abertas.some((m) => m.vencimento < hoje)) return 'Atrasado';
    if (abertas.length > 0) return 'Pendente';
    return 'Em dia';
  }, [mensalidades, hoje]);

  const totalPendente = mensalidades
    .filter((m) => m.situacao !== 'pago')
    .reduce((s, m) => s + m.valor, 0);

  if (!colaborador) {
    return (
      <div>
        <CabecalhoRadio nome={sessao?.nome} aoSair={sair} />
        <main className="pagina">
          {erro ? <Aviso tipo="erro" texto={erro} /> : <p>Carregando seus dados…</p>}
        </main>
      </div>
    );
  }

  return (
    <div>
      <CabecalhoRadio nome={sessao?.nome} aoSair={sair} />
      <main className="pagina">
        {erro && <Aviso tipo="erro" texto={erro} />}

        <div className="grade grade-4">
          <div className="cartao indicador">
            <div className="valor">{colaborador.codigo}</div>
            <div className="rotulo">Código do colaborador</div>
          </div>
          <div className="cartao indicador">
            <div className="valor">{colaborador.programa?.nome ?? '—'}</div>
            <div className="rotulo">Programa</div>
          </div>
          <div className="cartao indicador">
            <div className="valor">{brl(colaborador.valor_mensalidade)}</div>
            <div className="rotulo">Valor mensal</div>
          </div>
          <div className={`cartao indicador ${situacao === 'Em dia' ? 'destaque' : 'erro'}`}>
            <div className="valor">{situacao}</div>
            <div className="rotulo">
              {situacao === 'Em dia' ? 'Situação' : `Pendente: ${brl(totalPendente)}`}
            </div>
          </div>
        </div>

        <div className="grade" style={{ marginTop: 14 }}>
          <Cartao
            titulo="Meu carnê — Rádio Nordeste FM 104,9"
            acao={
              <Botao
                variante="secundario"
                onClick={() => {
                  setMostrarCarne((v) => !v);
                }}
              >
                {mostrarCarne ? 'Ocultar carnê' : 'Ver carnê completo'}
              </Botao>
            }
          >
            <p>
              <b>Colaborador:</b> {colaborador.nome} • <b>Código:</b> {colaborador.codigo} •{' '}
              <b>Programa:</b> {colaborador.programa?.nome ?? '—'} •{' '}
              <b>Vencimento:</b> dia {colaborador.dia_vencimento}
            </p>
            {mensalidades.length === 0 ? (
              <p>Nenhuma mensalidade gerada ainda. A administração gera o carnê do ano.</p>
            ) : (
              <div className="tabela-wrap">
                <table className="tabela">
                  <thead>
                    <tr><th>Competência</th><th>Vencimento</th><th>Valor</th><th>Situação</th></tr>
                  </thead>
                  <tbody>
                    {mensalidades.map((m) => (
                      <tr key={m.id}>
                        <td>{competenciaLabel(m.competencia)}</td>
                        <td>{formatarData(m.vencimento)}</td>
                        <td>{brl(m.valor)}</td>
                        <td>
                          {m.situacao === 'pago' ? (
                            <span className="etiqueta etiqueta-pago">pago</span>
                          ) : m.vencimento < hoje ? (
                            <span className="etiqueta etiqueta-atrasado">atrasado</span>
                          ) : (
                            <span className="etiqueta etiqueta-pendente">pendente</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Cartao>

          {mostrarCarne && (
            <div>
              <div className="impressao">
                <div style={{ textAlign: 'center' }}>
                  <img src="/logo-nordeste.png" alt="Logomarca da Rádio Nordeste FM 104,9" style={{ maxWidth: 260, width: '100%' }} />
                  <h2 style={{ margin: '8px 0 2px' }}>Carnê do Colaborador — Rádio Nordeste FM 104,9</h2>
                  <p style={{ margin: 0 }}>
                    {colaborador.nome} — Código {colaborador.codigo} • Programa:{' '}
                    {colaborador.programa?.nome ?? '—'} • Valor mensal: {brl(colaborador.valor_mensalidade)} • Vencimento: dia {colaborador.dia_vencimento}
                  </p>
                </div>
                <table className="tabela" style={{ marginTop: 16 }}>
                  <thead>
                    <tr><th>Competência</th><th>Vencimento</th><th>Valor</th><th>Situação</th></tr>
                  </thead>
                  <tbody>
                    {mensalidades.map((m) => (
                      <tr key={m.id}>
                        <td>{competenciaLabel(m.competencia)}</td>
                        <td>{formatarData(m.vencimento)}</td>
                        <td>{brl(m.valor)}</td>
                        <td>{m.situacao === 'pago' ? 'pago' : m.vencimento < hoje ? 'atrasado' : 'pendente'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p style={{ fontSize: '0.85rem' }}>
                  Total pendente: {brl(totalPendente)} • Emitido em {formatarData(new Date().toISOString().slice(0, 10))}
                </p>
              </div>
              <div className="acoes">
                <Botao onClick={() => window.print()}>Baixar / Imprimir carnê</Botao>
              </div>
            </div>
          )}

          <Cartao titulo="Alterar senha">
            <AlterarSenhaColaborador />
          </Cartao>
        </div>
      </main>
      <footer className="rodape">
        Rádio Nordeste FM 104,9 — Área do Colaborador
      </footer>
    </div>
  );
}

function CabecalhoRadio({ nome, aoSair }: { nome?: string; aoSair: () => void }) {
  return (
    <header className="topo">
      <span className="logo-caixa logo-nordeste">
        <img src="/logo-nordeste.png" alt="Logomarca da Rádio Nordeste FM 104,9" />
      </span>
      <div>
        <h1>Rádio Nordeste FM 104,9 — Área do Colaborador</h1>
        <p>Carnê, mensalidades e situação do colaborador</p>
      </div>
      <span className="spacer" />
      {nome && (
        <nav>
          <span style={{ alignSelf: 'center' }}>Olá, {nome}</span>
          <button className="btn btn-fantasma" onClick={aoSair}>
            Sair
          </button>
        </nav>
      )}
    </header>
  );
}

function AlterarSenhaColaborador() {
  const { sessao } = useAuth();
  const [erro, setErro] = useState('');
  const [ok, setOk] = useState('');
  const [salvando, setSalvando] = useState(false);
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        setErro('');
        setOk('');
        setSalvando(true);
        try {
          const fd = new FormData(e.currentTarget);
          const nova = String(fd.get('novaSenha'));
          if (nova.length < 6) throw new Error('A nova senha precisa ter ao menos 6 caracteres.');
          const sb = requireSupabase();
          const { error } = await sb
            .from('usuarios')
            .update({ senha_hash: await hashSenha(nova) })
            .eq('id', sessao?.usuarioId);
          if (error) throw error;
          setOk('Senha alterada com sucesso.');
        } catch (err) {
          setErro(err instanceof Error ? err.message : 'Não foi possível alterar a senha.');
        } finally {
          setSalvando(false);
        }
      }}
    >
      {erro && <Aviso tipo="erro" texto={erro} />}
      {ok && <Aviso tipo="sucesso" texto={ok} />}
      <Campo name="novaSenha" type="password" required rotulo="Nova senha (mín. 6 caracteres)" />
      <Botao disabled={salvando}>{salvando ? 'Alterando…' : 'Alterar senha'}</Botao>
    </form>
  );
}
