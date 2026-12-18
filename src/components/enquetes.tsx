import { useEffect, useState } from 'react';
import {
  apurarEnquete, criarEnquete, decidirEnquete, editarEnquete, encerrarEnquete,
  excluirEnquete, liberarResultadoEnquete, listEnquetes, resultadoVisivelEnquete,
  statusEfetivoEnquete, votarEnquete,
  type Enquete, type OrigemEnquete, type StatusEnquete,
} from '../lib/db';
import { formatarDataHora } from '../lib/format';
import { Aviso, Botao, Campo, Cartao, Modal, SelectCampo } from './ui';

/* Votações e resultados (enquetes) — Alex, 14/12/2026.
 * Associado/colaborador cria, a diretoria avalia e libera a votação;
 * encerrada, o resultado só aparece depois que a diretoria publica.
 * Um voto por pessoa, podendo alterar até o encerramento. */

export const ROTULO_STATUS_ENQUETE: Record<StatusEnquete, string> = {
  aguardando_aprovacao: '⏳ Aguardando aprovação da diretoria',
  em_votacao: '🗳️ Em votação',
  encerrada_aguardando_resultado: '🔒 Votação encerrada — resultado aguardando liberação da diretoria',
  resultado_publicado: '✅ Resultado publicado',
  recusada: '🚫 Recusada pela diretoria',
};

function paraInputLocal(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function prazoPadrao(): string {
  const d = new Date();
  d.setDate(d.getDate() + 7);
  d.setHours(23, 59, 0, 0);
  return paraInputLocal(d.toISOString());
}

interface DadosFormEnquete {
  pergunta: string;
  opcoes: string[];
  multipla: boolean;
  resultado_parcial_oculto: boolean;
  encerra_em: string;
}

function FormEnquete({
  inicial, rotuloBotao, aoSalvar, aoCancelar,
}: {
  inicial?: Enquete;
  rotuloBotao: string;
  aoSalvar: (dados: DadosFormEnquete) => Promise<void>;
  aoCancelar?: () => void;
}) {
  const [pergunta, setPergunta] = useState(inicial?.pergunta ?? '');
  const [opcoes, setOpcoes] = useState<string[]>(inicial?.opcoes ?? ['', '']);
  const [multipla, setMultipla] = useState(inicial?.multipla ?? false);
  const [parcialOculto, setParcialOculto] = useState(inicial?.resultado_parcial_oculto ?? true);
  const [encerra, setEncerra] = useState(inicial ? paraInputLocal(inicial.encerra_em) : prazoPadrao());
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState('');

  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        setSalvando(true);
        setErro('');
        try {
          await aoSalvar({
            pergunta,
            opcoes,
            multipla,
            resultado_parcial_oculto: parcialOculto,
            encerra_em: encerra,
          });
        } catch (err) {
          setErro(err instanceof Error ? err.message : 'Não foi possível salvar a enquete.');
        } finally {
          setSalvando(false);
        }
      }}
    >
      {erro && <Aviso tipo="erro" texto={erro} />}
      <label className="campo">
        <span>Pergunta da enquete</span>
        <textarea
          required
          value={pergunta}
          onChange={(e) => setPergunta(e.target.value)}
          placeholder="Ex.: Qual o melhor dia para a próxima reunião?"
          style={{ minHeight: 60 }}
        />
      </label>
      <p style={{ fontWeight: 600, color: 'var(--muted)', fontSize: '0.88rem', margin: '10px 0 6px' }}>
        Opções de resposta (pelo menos 2)
      </p>
      {opcoes.map((opcao, i) => (
        <div key={i} style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
          <div style={{ flex: 1 }}>
            <Campo
              rotulo={`Opção ${i + 1}`}
              required
              value={opcao}
              onChange={(e) => setOpcoes(opcoes.map((o, j) => (j === i ? e.target.value : o)))}
              placeholder={`Opção ${i + 1}`}
            />
          </div>
          {opcoes.length > 2 && (
            <button
              type="button"
              className="btn btn-perigo"
              style={{ marginTop: 22 }}
              onClick={() => setOpcoes(opcoes.filter((_, j) => j !== i))}
            >
              Remover
            </button>
          )}
        </div>
      ))}
      <div className="acoes" style={{ marginTop: 0, marginBottom: 12 }}>
        <button type="button" className="btn btn-fantasma-escuro" onClick={() => setOpcoes([...opcoes, ''])}>
          + Adicionar opção
        </button>
      </div>
      <div className="form-linha">
        <SelectCampo
          rotulo="Tipo de resposta"
          value={multipla ? 'multipla' : 'unica'}
          onChange={(e) => setMultipla(e.target.value === 'multipla')}
        >
          <option value="unica">Resposta única (escolher 1 opção)</option>
          <option value="multipla">Múltiplas respostas (pode escolher várias)</option>
        </SelectCampo>
        <SelectCampo
          rotulo="Resultado parcial durante a votação"
          value={parcialOculto ? 'oculto' : 'visivel'}
          onChange={(e) => setParcialOculto(e.target.value === 'oculto')}
        >
          <option value="oculto">Oculto até a diretoria publicar o resultado</option>
          <option value="visivel">Visível durante a votação</option>
        </SelectCampo>
      </div>
      <Campo
        rotulo="Encerramento da votação (data e hora)"
        type="datetime-local"
        required
        value={encerra}
        onChange={(e) => setEncerra(e.target.value)}
      />
      <div className="acoes">
        <Botao disabled={salvando}>{salvando ? 'Salvando…' : rotuloBotao}</Botao>
        {aoCancelar && (
          <button type="button" className="btn btn-fantasma-escuro" onClick={aoCancelar}>
            Cancelar
          </button>
        )}
      </div>
    </form>
  );
}

function ResultadoBarras({ enquete }: { enquete: Enquete }) {
  const apuracao = apurarEnquete(enquete);
  const total = enquete.votos.length;
  return (
    <div>
      {enquete.opcoes.map((opcao, i) => (
        <div key={i} style={{ marginBottom: 10 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, fontSize: '0.92rem' }}>
            <span>{opcao}</span>
            <b>{apuracao[i].votos} voto(s) • {apuracao[i].percentual.toFixed(1).replace('.', ',')}%</b>
          </div>
          <div style={{ background: '#eef4fb', borderRadius: 6, height: 14, overflow: 'hidden' }}>
            <div
              style={{
                width: `${apuracao[i].percentual}%`,
                minWidth: apuracao[i].votos > 0 ? 6 : 0,
                height: '100%',
                background: 'var(--verde)',
              }}
            />
          </div>
        </div>
      ))}
      <p style={{ color: 'var(--muted)', fontSize: '0.88rem', margin: '4px 0 0' }}>
        Total de votantes: {total}
        {enquete.multipla ? ' (resposta múltipla: a soma dos percentuais pode passar de 100%)' : ''}
      </p>
    </div>
  );
}

function CabecalhoEnquete({ enquete, rotuloIdentificacao }: { enquete: Enquete; rotuloIdentificacao: string }) {
  const status = statusEfetivoEnquete(enquete);
  return (
    <>
      <p style={{ marginTop: 0, fontSize: '1.02rem' }}><b>{enquete.pergunta}</b></p>
      <p style={{ color: 'var(--muted)', fontSize: '0.88rem', margin: '4px 0' }}>
        Criada por {enquete.autor_nome} ({rotuloIdentificacao} {enquete.autor_identificacao}) em{' '}
        {formatarDataHora(enquete.criada_em)} • {enquete.multipla ? 'Múltiplas respostas' : 'Resposta única'} •
        Encerra em {formatarDataHora(enquete.encerra_em)}
      </p>
      <p style={{ margin: '4px 0 10px' }}>
        <span className={`etiqueta ${status === 'resultado_publicado' || status === 'em_votacao' ? 'etiqueta-ativo' : status === 'recusada' ? 'etiqueta-inativo' : 'etiqueta-pendente'}`}>
          {ROTULO_STATUS_ENQUETE[status]}
        </span>
      </p>
    </>
  );
}

function VotarEnquete({
  enquete, pessoaId, nome, identificacao, aoVotar,
}: {
  enquete: Enquete;
  pessoaId: string;
  nome: string;
  identificacao: string;
  aoVotar: () => Promise<void>;
}) {
  const meuVoto = enquete.votos.find((v) => v.votante_id === pessoaId);
  const [selecionadas, setSelecionadas] = useState<number[]>(meuVoto?.opcoes ?? []);
  const [votando, setVotando] = useState(false);
  const [erro, setErro] = useState('');
  const [ok, setOk] = useState('');

  function alternar(i: number) {
    if (enquete.multipla) {
      setSelecionadas(selecionadas.includes(i)
        ? selecionadas.filter((x) => x !== i)
        : [...selecionadas, i]);
    } else {
      setSelecionadas([i]);
    }
  }

  return (
    <div>
      {erro && <Aviso tipo="erro" texto={erro} />}
      {ok && <Aviso tipo="sucesso" texto={ok} />}
      <p style={{ color: 'var(--muted)', fontSize: '0.9rem', marginTop: 0 }}>
        {enquete.multipla
          ? 'Você pode escolher várias opções.'
          : 'Escolha uma opção.'}{' '}
        Um voto por pessoa — você pode alterar o seu voto até o encerramento.
        {meuVoto ? ` Você já votou em ${formatarDataHora(meuVoto.em)}.` : ''}
      </p>
      {enquete.opcoes.map((opcao, i) => (
        <label
          key={i}
          style={{
            display: 'flex', gap: 10, alignItems: 'center', padding: '10px 12px',
            border: '1px solid var(--borda)', borderRadius: 9, marginBottom: 8, cursor: 'pointer',
            background: selecionadas.includes(i) ? '#eef4fb' : '#fff',
          }}
        >
          <input
            type={enquete.multipla ? 'checkbox' : 'radio'}
            name={`enquete-${enquete.id}`}
            checked={selecionadas.includes(i)}
            onChange={() => alternar(i)}
            style={{ width: 18, height: 18 }}
          />
          <span>{opcao}</span>
        </label>
      ))}
      <div className="acoes">
        <Botao
          disabled={votando || selecionadas.length === 0}
          onClick={async () => {
            setVotando(true);
            setErro('');
            setOk('');
            try {
              await votarEnquete(enquete.origem, enquete.id, {
                votante_id: pessoaId, nome, identificacao, opcoes: selecionadas,
              });
              setOk(meuVoto ? 'Voto alterado com sucesso.' : 'Voto registrado com sucesso.');
              await aoVotar();
            } catch (err) {
              setErro(err instanceof Error ? err.message : 'Não foi possível votar.');
            } finally {
              setVotando(false);
            }
          }}
        >
          {votando ? 'Votando…' : meuVoto ? 'Alterar meu voto' : 'Votar'}
        </Botao>
      </div>
      {resultadoVisivelEnquete(enquete) ? (
        <div style={{ marginTop: 14 }}>
          <p style={{ fontWeight: 700, color: 'var(--azul)', margin: '0 0 8px' }}>Resultado parcial</p>
          <ResultadoBarras enquete={enquete} />
        </div>
      ) : (
        <p style={{ color: 'var(--muted)', fontSize: '0.88rem' }}>
          🔒 O resultado fica oculto e só é publicado depois que a diretoria liberar,
          após o encerramento da votação.
        </p>
      )}
    </div>
  );
}

/** Aba/seção "Votações e resultados" do associado ou do colaborador. */
export function VotacoesArea({
  origem, pessoaId, nome, identificacao, rotuloIdentificacao, publico,
}: {
  origem: OrigemEnquete;
  pessoaId: string;
  nome: string;
  identificacao: string;
  /** "Matrícula" (associado) ou "Código" (colaborador). */
  rotuloIdentificacao: string;
  /** "associados" ou "colaboradores", para os textos. */
  publico: string;
}) {
  const [lista, setLista] = useState<Enquete[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState('');
  const [ok, setOk] = useState('');
  const [criando, setCriando] = useState(false);
  const [editando, setEditando] = useState<Enquete | null>(null);
  const [excluindo, setExcluindo] = useState<Enquete | null>(null);

  async function carregar() {
    try {
      setLista(await listEnquetes(origem));
    } catch (err) {
      setErro(err instanceof Error ? err.message : 'Não foi possível carregar as enquetes.');
    } finally {
      setCarregando(false);
    }
  }
  useEffect(() => { carregar(); }, [origem]);

  const emVotacao = lista.filter((e) => statusEfetivoEnquete(e) === 'em_votacao');
  const resultados = lista.filter((e) => statusEfetivoEnquete(e) === 'resultado_publicado');
  const minhas = lista.filter((e) => e.autor_id === pessoaId
    && ['aguardando_aprovacao', 'encerrada_aguardando_resultado', 'recusada'].includes(statusEfetivoEnquete(e)));

  return (
    <div className="grade">
      <Cartao titulo="🗳️ Votações e resultados">
        <p style={{ marginTop: 0, color: 'var(--muted)', fontSize: '0.92rem' }}>
          Enquetes dos {publico}: qualquer um pode criar, mas a enquete é submetida à
          diretoria para avaliar e liberar — só depois entra em votação. Encerrada a
          votação, o resultado também só é publicado depois da liberação da diretoria.
        </p>
        {erro && <Aviso tipo="erro" texto={erro} />}
        {ok && <Aviso tipo="sucesso" texto={ok} />}
        {!criando && (
          <Botao onClick={() => { setCriando(true); setOk(''); }}>+ Criar enquete</Botao>
        )}
        {criando && (
          <FormEnquete
            rotuloBotao="Enviar enquete para a diretoria avaliar"
            aoCancelar={() => setCriando(false)}
            aoSalvar={async (dados) => {
              await criarEnquete(origem, {
                autor_id: pessoaId,
                autor_nome: nome,
                autor_identificacao: identificacao,
                ...dados,
              });
              setCriando(false);
              setOk('Enquete enviada com sucesso. A votação será disponibilizada após avaliação e liberação pela diretoria.');
              await carregar();
            }}
          />
        )}
      </Cartao>

      {carregando && <p>Carregando enquetes…</p>}

      {!carregando && emVotacao.length === 0 && resultados.length === 0 && minhas.length === 0 && (
        <Cartao titulo="Não há enquetes disponíveis no momento">
          <p style={{ margin: 0 }}>Crie a primeira enquete por meio da opção correspondente. A votação será disponibilizada após avaliação da diretoria.</p>
        </Cartao>
      )}

      {emVotacao.map((e) => (
        <Cartao key={e.id} titulo="🗳️ Em votação">
          <CabecalhoEnquete enquete={e} rotuloIdentificacao={rotuloIdentificacao} />
          <VotarEnquete
            key={`${e.id}-${e.votos.find((v) => v.votante_id === pessoaId)?.em ?? 'sem-voto'}`}
            enquete={e}
            pessoaId={pessoaId}
            nome={nome}
            identificacao={identificacao}
            aoVotar={carregar}
          />
        </Cartao>
      ))}

      {minhas.map((e) => (
        <Cartao key={e.id} titulo="Minha enquete">
          <CabecalhoEnquete enquete={e} rotuloIdentificacao={rotuloIdentificacao} />
          <ul style={{ margin: '0 0 8px', paddingLeft: 20 }}>
            {e.opcoes.map((o, i) => <li key={i}>{o}</li>)}
          </ul>
          {statusEfetivoEnquete(e) === 'aguardando_aprovacao' && (
            <>
              <p style={{ color: 'var(--muted)', fontSize: '0.9rem' }}>
                Aguardando a diretoria avaliar e liberar para votação. Você ainda pode editar ou excluir.
              </p>
              <div className="acoes">
                <button className="btn btn-fantasma-escuro" onClick={() => setEditando(e)}>Editar</button>
                <button className="btn btn-perigo" onClick={() => setExcluindo(e)}>Excluir</button>
              </div>
            </>
          )}
          {statusEfetivoEnquete(e) === 'encerrada_aguardando_resultado' && (
            <p style={{ color: 'var(--muted)', fontSize: '0.9rem' }}>
              🔒 A votação encerrou com {e.votos.length} votante(s). O resultado fica oculto
              até a diretoria liberar a publicação.
            </p>
          )}
          {statusEfetivoEnquete(e) === 'recusada' && (
            <p style={{ color: 'var(--muted)', fontSize: '0.9rem' }}>
              A diretoria não liberou esta enquete{e.recusado_em ? ` (em ${formatarDataHora(e.recusado_em)})` : ''}.
            </p>
          )}
        </Cartao>
      ))}

      {resultados.map((e) => (
        <Cartao key={e.id} titulo="✅ Resultado publicado">
          <CabecalhoEnquete enquete={e} rotuloIdentificacao={rotuloIdentificacao} />
          <ResultadoBarras enquete={e} />
          {e.resultado_liberado_em && (
            <p style={{ color: 'var(--muted)', fontSize: '0.85rem' }}>
              Resultado liberado pela diretoria em {formatarDataHora(e.resultado_liberado_em)}.
            </p>
          )}
        </Cartao>
      ))}

      {editando && (
        <Modal titulo="Editar minha enquete" aoFechar={() => setEditando(null)}>
          <FormEnquete
            inicial={editando}
            rotuloBotao="Salvar alterações"
            aoCancelar={() => setEditando(null)}
            aoSalvar={async (dados) => {
              await editarEnquete(origem, editando.id, dados);
              setEditando(null);
              setOk('Enquete atualizada com sucesso. Permanece aguardando a avaliação da diretoria.');
              await carregar();
            }}
          />
        </Modal>
      )}

      {excluindo && (
        <Modal titulo="Excluir minha enquete?" aoFechar={() => setExcluindo(null)}>
          <p>A enquete <strong>{excluindo.pergunta}</strong> será excluída. Esta ação não poderá ser desfeita.</p>
          <div className="acoes">
            <button className="btn btn-fantasma-escuro" onClick={() => setExcluindo(null)}>Cancelar</button>
            <button
              className="btn btn-perigo"
              onClick={async () => {
                try {
                  await excluirEnquete(origem, excluindo.id);
                  setExcluindo(null);
                  setOk('Enquete excluída.');
                  await carregar();
                } catch (err) {
                  setErro(err instanceof Error ? err.message : 'Não foi possível excluir.');
                }
              }}
            >
              Excluir definitivamente
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}

function CartaoEnqueteAdmin({
  enquete, rotuloIdentificacao, nomeDiretor, aoMudar, aoAvisar, aoErro,
}: {
  enquete: Enquete;
  rotuloIdentificacao: string;
  nomeDiretor: string;
  aoMudar: () => Promise<void>;
  aoAvisar: (t: string) => void;
  aoErro: (t: string) => void;
}) {
  const [editando, setEditando] = useState(false);
  const [excluindo, setExcluindo] = useState(false);
  const [verVotos, setVerVotos] = useState(false);
  const [agindo, setAgindo] = useState(false);
  const status = statusEfetivoEnquete(enquete);

  async function agir(acao: () => Promise<void>, mensagem: string) {
    setAgindo(true);
    try {
      await acao();
      aoAvisar(mensagem);
      await aoMudar();
    } catch (err) {
      aoErro(err instanceof Error ? err.message : 'Não foi possível concluir a ação.');
    } finally {
      setAgindo(false);
    }
  }

  return (
    <Cartao titulo={ROTULO_STATUS_ENQUETE[status]}>
      <CabecalhoEnquete enquete={enquete} rotuloIdentificacao={rotuloIdentificacao} />
      <p style={{ color: 'var(--muted)', fontSize: '0.88rem', margin: '0 0 10px' }}>
        Resultado parcial: {enquete.resultado_parcial_oculto ? 'oculto durante a votação' : 'visível durante a votação'}
        {' • '}Votantes até agora: {enquete.votos.length}
        {enquete.aprovado_por ? ` • Liberada por ${enquete.aprovado_por} em ${formatarDataHora(enquete.aprovado_em)}` : ''}
        {enquete.resultado_liberado_por ? ` • Resultado liberado por ${enquete.resultado_liberado_por} em ${formatarDataHora(enquete.resultado_liberado_em)}` : ''}
      </p>

      {/* A diretoria vê o resultado sempre, mesmo antes de publicar. */}
      <ResultadoBarras enquete={enquete} />

      <div className="acoes">
        {status === 'aguardando_aprovacao' && (
          <>
            <Botao
              variante="secundario"
              disabled={agindo}
              onClick={() => agir(
                () => decidirEnquete(enquete.origem, enquete.id, true, nomeDiretor),
                'Enquete aprovada e votação disponibilizada.',
              )}
            >
              ✅ Liberar para votação
            </Botao>
            <button
              className="btn btn-perigo"
              disabled={agindo}
              onClick={() => agir(
                () => decidirEnquete(enquete.origem, enquete.id, false, nomeDiretor),
                'Enquete recusada.',
              )}
            >
              Recusar
            </button>
          </>
        )}
        {status === 'em_votacao' && (
          <Botao
            disabled={agindo}
            onClick={() => agir(
              () => encerrarEnquete(enquete.origem, enquete.id, nomeDiretor),
              'Votação encerrada. O resultado continua oculto até você liberar a publicação.',
            )}
          >
            Encerrar votação agora
          </Botao>
        )}
        {status === 'encerrada_aguardando_resultado' && (
          <Botao
            variante="secundario"
            disabled={agindo}
            onClick={() => agir(
              () => liberarResultadoEnquete(enquete.origem, enquete.id, nomeDiretor),
              'Resultado publicado para todos.',
            )}
          >
            ✅ Liberar resultado
          </Botao>
        )}
        <button className="btn btn-fantasma-escuro" onClick={() => setVerVotos(!verVotos)}>
          {verVotos ? 'Ocultar votos' : `Ver votos (${enquete.votos.length})`}
        </button>
        <button className="btn btn-fantasma-escuro" onClick={() => setEditando(true)}>Editar</button>
        <button className="btn btn-perigo" onClick={() => setExcluindo(true)}>Excluir</button>
      </div>

      {verVotos && (
        enquete.votos.length === 0 ? (
          <p style={{ color: 'var(--muted)' }}>Nenhum voto ainda.</p>
        ) : (
          <div className="tabela-wrap" style={{ marginTop: 12 }}>
            <table className="tabela">
              <thead>
                <tr><th>Votante</th><th>{rotuloIdentificacao}</th><th>Escolha</th><th>Quando</th></tr>
              </thead>
              <tbody>
                {[...enquete.votos]
                  .sort((a, b) => a.em.localeCompare(b.em))
                  .map((v) => (
                    <tr key={v.votante_id}>
                      <td>{v.nome}</td>
                      <td>{v.identificacao}</td>
                      <td>{v.opcoes.map((i) => enquete.opcoes[i]).filter(Boolean).join('; ')}</td>
                      <td>{formatarDataHora(v.em)}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        )
      )}

      {editando && (
        <Modal titulo="Editar enquete" aoFechar={() => setEditando(false)}>
          {enquete.votos.length > 0 && (
            <Aviso
              tipo="info"
              texto="Atenção: se mudar as opções ou o tipo de resposta, os votos já dados serão descartados."
            />
          )}
          <FormEnquete
            inicial={enquete}
            rotuloBotao="Salvar alterações"
            aoCancelar={() => setEditando(false)}
            aoSalvar={async (dados) => {
              await editarEnquete(enquete.origem, enquete.id, dados);
              setEditando(false);
              aoAvisar('Enquete atualizada.');
              await aoMudar();
            }}
          />
        </Modal>
      )}

      {excluindo && (
        <Modal titulo="Excluir enquete?" aoFechar={() => setExcluindo(false)}>
          <p>
            A enquete <strong>{enquete.pergunta}</strong> e os {enquete.votos.length} voto(s)
            serão excluídos. Não é possível desfazer.
          </p>
          <div className="acoes">
            <button className="btn btn-fantasma-escuro" onClick={() => setExcluindo(false)}>Cancelar</button>
            <button
              className="btn btn-perigo"
              disabled={agindo}
              onClick={() => agir(
                async () => { await excluirEnquete(enquete.origem, enquete.id); setExcluindo(false); },
                'Enquete excluída.',
              )}
            >
              Excluir definitivamente
            </button>
          </div>
        </Modal>
      )}
    </Cartao>
  );
}

/** Aba "Enquetes" da diretoria (AMARBN ou rádio, conforme a origem). */
export function EnquetesAdmin({
  origem, nomeDiretor, aoAvisar, aoErro,
}: {
  origem: OrigemEnquete;
  nomeDiretor: string;
  aoAvisar: (t: string) => void;
  aoErro: (t: string) => void;
}) {
  const [lista, setLista] = useState<Enquete[]>([]);
  const [carregando, setCarregando] = useState(true);
  const rotuloIdentificacao = origem === 'amarbn' ? 'Matrícula' : 'Código';
  const publico = origem === 'amarbn' ? 'associados' : 'colaboradores';

  async function carregar() {
    try {
      setLista(await listEnquetes(origem));
    } catch (err) {
      aoErro(err instanceof Error ? err.message : 'Não foi possível carregar as enquetes.');
    } finally {
      setCarregando(false);
    }
  }
  useEffect(() => { carregar(); }, [origem]);

  const grupos: { titulo: string; status: StatusEnquete[] }[] = [
    { titulo: '⏳ Aguardando avaliação da diretoria', status: ['aguardando_aprovacao'] },
    { titulo: '🔒 Encerradas — aguardando liberação do resultado', status: ['encerrada_aguardando_resultado'] },
    { titulo: '🗳️ Em votação', status: ['em_votacao'] },
    { titulo: '✅ Resultados publicados e recusadas', status: ['resultado_publicado', 'recusada'] },
  ];

  return (
    <div className="grade">
      <Cartao titulo="🗳️ Enquetes — votações e resultados">
        <p style={{ margin: 0, color: 'var(--muted)', fontSize: '0.92rem' }}>
          Os {publico} criam as enquetes; a diretoria avalia e libera para votação.
          Encerrada a votação (pelo prazo ou pelo botão), o resultado só aparece para
          todos depois que a diretoria liberar. Aqui a diretoria vê o resultado e os
          votos a qualquer momento.
        </p>
      </Cartao>
      {carregando && <p>Carregando enquetes…</p>}
      {!carregando && lista.length === 0 && (
        <Cartao titulo="Nenhuma enquete ainda">
          <p style={{ margin: 0 }}>Quando um {origem === 'amarbn' ? 'associado' : 'colaborador'} criar uma enquete, ela será apresentada nesta área para avaliação.</p>
        </Cartao>
      )}
      {grupos.map((grupo) => {
        const doGrupo = lista.filter((e) => grupo.status.includes(statusEfetivoEnquete(e)));
        if (doGrupo.length === 0) return null;
        return (
          <div key={grupo.titulo} className="grade">
            <h3 style={{ margin: '6px 0 0', color: 'var(--azul)' }}>{grupo.titulo} ({doGrupo.length})</h3>
            {doGrupo.map((e) => (
              <CartaoEnqueteAdmin
                key={e.id}
                enquete={e}
                rotuloIdentificacao={rotuloIdentificacao}
                nomeDiretor={nomeDiretor}
                aoMudar={carregar}
                aoAvisar={aoAvisar}
                aoErro={aoErro}
              />
            ))}
          </div>
        );
      })}
    </div>
  );
}
