import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useAuth, hashSenha } from '../lib/auth';
import {
  competenciaAtual, criarAdmin, deleteAssociado, deleteDocumento, exportarBackup, gerarMensalidades,
  getTodasConfigs, listAdmins, listAssociados, listComunicados, listDocumentos, listLogs,
  listMensalidades, listPagamentos, listRecibos, registrarLog, registrarPagamento,
  saveAssociado, saveComunicado, saveConfig, saveDocumento, uploadFoto,
  type AdminRow, type Associado, type Comunicado, type Documento, type LogAdmin,
  type Mensalidade, type Pagamento, type Recibo,
} from '../lib/db';
import { brl, competenciaLabel, formatarData, formatarDataHora } from '../lib/format';
import { gerarReciboPdf } from '../lib/pdf';
import { Botao, Campo, Cartao, Aviso, Modal, SelectCampo } from '../components/ui';
import { DadosAssociado, TabelaMensalidades } from './Member';
import RadioAdmin from './RadioAdmin';

type AbaAdmin =
  | 'painel' | 'associados' | 'mensalidades' | 'pagamentos' | 'recibos'
  | 'relatorios' | 'comunicados' | 'documentos' | 'configuracoes' | 'logs' | 'radio';

const ABAS: { id: AbaAdmin; rotulo: string }[] = [
  { id: 'painel', rotulo: 'Painel' },
  { id: 'associados', rotulo: 'Associados' },
  { id: 'mensalidades', rotulo: 'Mensalidades' },
  { id: 'pagamentos', rotulo: 'Pagamentos' },
  { id: 'recibos', rotulo: 'Recibos' },
  { id: 'relatorios', rotulo: 'Relatórios' },
  { id: 'comunicados', rotulo: 'Comunicados' },
  { id: 'documentos', rotulo: 'Documentos' },
  { id: 'configuracoes', rotulo: 'Configurações' },
  { id: 'logs', rotulo: 'Auditoria' },
  { id: 'radio', rotulo: 'Rádio Nordeste' },
];

export default function Admin() {
  const { sessao } = useAuth();
  const [aba, setAba] = useState<AbaAdmin>('painel');
  const [erro, setErro] = useState('');
  const [ok, setOk] = useState('');

  return (
    <main className="pagina">
      <div className="menu-lateral">
        {ABAS.map((a) => (
          <button
            key={a.id}
            className={`btn ${aba === a.id ? 'btn-primario ativo' : 'btn-fantasma-escuro'}`}
            onClick={() => { setAba(a.id); setErro(''); setOk(''); }}
          >
            {a.rotulo}
          </button>
        ))}
      </div>
      {erro && <Aviso tipo="erro" texto={erro} />}
      {ok && <Aviso tipo="sucesso" texto={ok} />}
      {aba === 'painel' && <Painel irPara={setAba} />}
      {aba === 'associados' && <Associados aoAvisar={(t) => setOk(t)} aoErro={(t) => setErro(t)} />}
      {aba === 'mensalidades' && <MensalidadesAdmin aoAvisar={(t) => setOk(t)} aoErro={(t) => setErro(t)} />}
      {aba === 'pagamentos' && <PagamentosAdmin usuarioId={sessao?.usuarioId ?? null} aoAvisar={(t) => setOk(t)} aoErro={(t) => setErro(t)} />}
      {aba === 'recibos' && <RecibosAdmin />}
      {aba === 'relatorios' && <Relatorios />}
      {aba === 'comunicados' && <ComunicadosAdmin aoAvisar={(t) => setOk(t)} aoErro={(t) => setErro(t)} />}
      {aba === 'documentos' && <DocumentosAdmin aoAvisar={(t) => setOk(t)} aoErro={(t) => setErro(t)} />}
      {aba === 'configuracoes' && <Configuracoes aoAvisar={(t) => setOk(t)} aoErro={(t) => setErro(t)} />}
      {aba === 'logs' && <LogsAdmin />}
      {aba === 'radio' && <RadioAdmin aoAvisar={(t) => setOk(t)} aoErro={(t) => setErro(t)} />}
    </main>
  );
}

/* ------------------------------- Painel ------------------------------ */

function Painel({ irPara }: { irPara: (aba: AbaAdmin) => void }) {
  const [associados, setAssociados] = useState<Associado[]>([]);
  const [mensalidades, setMensalidades] = useState<Mensalidade[]>([]);
  const [pagamentos, setPagamentos] = useState<Pagamento[]>([]);
  const [erro, setErro] = useState('');

  useEffect(() => {
    Promise.all([listAssociados(), listMensalidades({}), listPagamentos({})])
      .then(([a, m, p]) => { setAssociados(a); setMensalidades(m); setPagamentos(p); })
      .catch((e) => setErro(e instanceof Error ? e.message : 'Erro ao carregar o painel.'));
  }, []);

  const hoje = new Date().toISOString().slice(0, 10);
  const mesAtual = competenciaAtual();
  const anoAtual = new Date().getFullYear();

  const ind = useMemo(() => {
    const ativos = associados.filter((a) => a.situacao === 'ativo');
    const vencidas = mensalidades.filter((m) => m.situacao !== 'pago' && m.vencimento < hoje);
    const idsInadimplentes = new Set(vencidas.map((m) => m.associado_id));
    const emDia = ativos.filter((a) => !idsInadimplentes.has(a.id)).length;
    const arrecMes = pagamentos
      .filter((p) => p.data_pagamento.slice(0, 7) === mesAtual)
      .reduce((s, p) => s + p.valor, 0);
    const arrecAno = pagamentos
      .filter((p) => Number(p.data_pagamento.slice(0, 4)) === anoAtual)
      .reduce((s, p) => s + p.valor, 0);
    const novos = associados.filter((a) => (a.created_at ?? '').slice(0, 7) === mesAtual).length;
    return {
      total: associados.length,
      ativos: ativos.length,
      inativos: associados.filter((a) => a.situacao === 'inativo').length,
      suspensos: associados.filter((a) => a.situacao === 'suspenso').length,
      inadimplentes: idsInadimplentes.size,
      emDia,
      arrecMes,
      arrecAno,
      pendentes: mensalidades.filter((m) => m.situacao === 'pendente').length,
      vencidas: vencidas.length,
      novos,
    };
  }, [associados, mensalidades, pagamentos, hoje, mesAtual, anoAtual]);

  const mesesGrafico = useMemo(() => {
    const mapa = new Map<string, number>();
    for (let i = 5; i >= 0; i--) {
      const d = new Date();
      d.setMonth(d.getMonth() - i);
      mapa.set(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`, 0);
    }
    pagamentos.forEach((p) => {
      const chave = p.data_pagamento.slice(0, 7);
      if (mapa.has(chave)) mapa.set(chave, (mapa.get(chave) ?? 0) + p.valor);
    });
    return [...mapa.entries()].map(([comp, valor]) => ({ comp, valor }));
  }, [pagamentos]);

  const anosGrafico = useMemo(() => {
    const mapa = new Map<number, number>();
    pagamentos.forEach((p) => {
      const ano = Number(p.data_pagamento.slice(0, 4));
      mapa.set(ano, (mapa.get(ano) ?? 0) + p.valor);
    });
    return [...mapa.entries()].sort((a, b) => a[0] - b[0]).map(([ano, valor]) => ({ ano, valor }));
  }, [pagamentos]);

  const maxMes = Math.max(1, ...mesesGrafico.map((m) => m.valor));
  const maxAno = Math.max(1, ...anosGrafico.map((m) => m.valor));

  return (
    <div className="grade">
      {erro && <Aviso tipo="erro" texto={erro} />}
      <div className="grade grade-4">
        <div className="cartao indicador"><div className="valor">{ind.total}</div><div className="rotulo">Associados</div></div>
        <div className="cartao indicador destaque"><div className="valor">{ind.ativos}</div><div className="rotulo">Ativos</div></div>
        <div className="cartao indicador"><div className="valor">{ind.inativos}</div><div className="rotulo">Inativos</div></div>
        <div className="cartao indicador"><div className="valor">{ind.suspensos}</div><div className="rotulo">Suspensos</div></div>
        <div className="cartao indicador erro"><div className="valor">{ind.inadimplentes}</div><div className="rotulo">Inadimplentes</div></div>
        <div className="cartao indicador destaque"><div className="valor">{ind.emDia}</div><div className="rotulo">Em dia</div></div>
        <div className="cartao indicador"><div className="valor">{brl(ind.arrecMes)}</div><div className="rotulo">Arrecadado no mês</div></div>
        <div className="cartao indicador"><div className="valor">{brl(ind.arrecAno)}</div><div className="rotulo">Arrecadado no ano</div></div>
        <div className="cartao indicador alerta"><div className="valor">{ind.pendentes}</div><div className="rotulo">Mensalidades pendentes</div></div>
        <div className="cartao indicador erro"><div className="valor">{ind.vencidas}</div><div className="rotulo">Mensalidades vencidas</div></div>
        <div className="cartao indicador"><div className="valor">{ind.novos}</div><div className="rotulo">Novos associados</div></div>
      </div>

      <div className="grade grade-2">
        <Cartao titulo="Arrecadação mensal (últimos 6 meses)">
          <div className="grafico">
            {mesesGrafico.map((m) => (
              <div className="barra-wrap" key={m.comp}>
                <span className="val">{m.valor > 0 ? brl(m.valor) : ''}</span>
                <div className="barra" style={{ height: `${Math.max(2, (m.valor / maxMes) * 100)}%` }} />
                <span className="rot">{competenciaLabel(m.comp).slice(0, 3)}</span>
              </div>
            ))}
          </div>
        </Cartao>
        <Cartao titulo="Arrecadação anual">
          {anosGrafico.length === 0 ? (
            <p>Nenhum pagamento registrado ainda.</p>
          ) : (
            <div className="grafico">
              {anosGrafico.map((a) => (
                <div className="barra-wrap" key={a.ano}>
                  <span className="val">{brl(a.valor)}</span>
                  <div className="barra verde" style={{ height: `${Math.max(2, (a.valor / maxAno) * 100)}%` }} />
                  <span className="rot">{a.ano}</span>
                </div>
              ))}
            </div>
          )}
        </Cartao>
      </div>

      <Cartao titulo="Atalhos">
        <div className="acoes">
          <Botao onClick={() => irPara('associados')}>Cadastrar associado</Botao>
          <Botao onClick={() => irPara('associados')}>Consultar associados</Botao>
          <Botao onClick={() => irPara('pagamentos')}>Registrar pagamento</Botao>
          <Botao onClick={() => irPara('mensalidades')}>Consultar inadimplência</Botao>
          <Botao onClick={() => irPara('recibos')}>Emitir recibos</Botao>
          <Botao onClick={() => irPara('relatorios')}>Emitir relatórios</Botao>
          <Botao onClick={() => irPara('comunicados')}>Publicar comunicados</Botao>
          <Botao onClick={() => irPara('configuracoes')}>Configurar mensalidades</Botao>
        </div>
      </Cartao>
    </div>
  );
}

/* ---------------------------- Associados ----------------------------- */

function Associados({ aoAvisar, aoErro }: { aoAvisar: (t: string) => void; aoErro: (t: string) => void }) {
  const { sessao } = useAuth();
  const [lista, setLista] = useState<Associado[]>([]);
  const [busca, setBusca] = useState('');
  const [editando, setEditando] = useState<Associado | null>(null);
  const [novo, setNovo] = useState(false);
  const [ver, setVer] = useState<Associado | null>(null);
  const [excluindo, setExcluindo] = useState<Associado | null>(null);

  async function carregar() {
    try {
      setLista(await listAssociados(busca));
    } catch (e) {
      aoErro(e instanceof Error ? e.message : 'Erro ao listar associados.');
    }
  }
  useEffect(() => { carregar(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [busca]);

  return (
    <div className="grade">
      <Cartao titulo="Associados" acao={<Botao onClick={() => { setEditando(null); setNovo(true); }}>+ Cadastrar associado</Botao>}>
        <input
          placeholder="Pesquisar por nome, matrícula ou CPF…"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          style={{ width: '100%', padding: 9, border: '1px solid var(--borda)', borderRadius: 8, marginBottom: 12 }}
        />
        <div className="tabela-wrap">
          <table className="tabela">
            <thead>
              <tr><th>Matrícula</th><th>Nome</th><th>CPF</th><th>Situação</th><th>Mensalidade</th><th></th></tr>
            </thead>
            <tbody>
              {lista.map((a) => (
                <tr key={a.id}>
                  <td>{a.matricula}</td>
                  <td>{a.nome}</td>
                  <td>{a.cpf || '—'}</td>
                  <td><span className={`etiqueta etiqueta-${a.situacao}`}>{a.situacao}</span></td>
                  <td>{brl(a.valor_mensalidade)}</td>
                  <td>
                    <button className="btn btn-fantasma-escuro" onClick={() => setVer(a)}>Ver</button>{' '}
                    <button className="btn btn-fantasma-escuro" onClick={() => { setEditando(a); setNovo(false); }}>Editar</button>{' '}
                    <button className="btn btn-perigo" onClick={() => setExcluindo(a)}>Excluir</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {lista.length === 0 && <p>Nenhum associado encontrado.</p>}
      </Cartao>

      {ver && (
        <Modal titulo={`${ver.nome} — matrícula ${ver.matricula}`} aoFechar={() => setVer(null)}>
          <DadosAssociado associado={ver} />
          <p style={{ fontSize: '0.85rem', color: 'var(--muted)' }}>
            O histórico financeiro é preservado mesmo quando o associado é inativado.
          </p>
        </Modal>
      )}

      {excluindo && (
        <Modal titulo={`Excluir ${excluindo.nome}?`} aoFechar={() => setExcluindo(null)}>
          <p>
            Esta ação apaga o associado <strong>{excluindo.nome}</strong> (matrícula{' '}
            {excluindo.matricula}) e todo o seu histórico: mensalidades, pagamentos, recibos e
            carteirinha. Não é possível desfazer.
          </p>
          <div className="botoes">
            <Botao variante="secundario" onClick={() => setExcluindo(null)}>Cancelar</Botao>
            <button
              className="btn btn-perigo"
              onClick={async () => {
                const alvo = excluindo;
                try {
                  await deleteAssociado(alvo.id);
                  setExcluindo(null);
                  await carregar();
                  aoAvisar('Associado excluído com sucesso.');
                  await registrarLog(sessao?.usuarioId ?? null, 'exclusao_associado', `Exclusão de ${alvo.nome} (matrícula ${alvo.matricula})`);
                } catch (e) {
                  aoErro(e instanceof Error ? e.message : 'Erro ao excluir associado.');
                }
              }}
            >
              Excluir definitivamente
            </button>
          </div>
        </Modal>
      )}

      {(novo || editando) && (
        <Modal titulo={novo ? 'Cadastrar associado' : `Editar ${editando?.nome}`} aoFechar={() => { setNovo(false); setEditando(null); }}>
          <FormularioAssociado
            associado={editando ?? undefined}
            aoSalvar={async () => {
              setNovo(false);
              setEditando(null);
              await carregar();
              aoAvisar('Associado salvo com sucesso.');
              await registrarLog(sessao?.usuarioId ?? null, 'cadastro_associado', editando ? `Edição de ${editando.nome}` : 'Novo associado');
            }}
            aoErro={aoErro}
          />
        </Modal>
      )}
    </div>
  );
}

function FormularioAssociado({
  associado, aoSalvar, aoErro,
}: {
  associado?: Associado;
  aoSalvar: () => Promise<void>;
  aoErro: (t: string) => void;
}) {
  const [foto, setFoto] = useState<File | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [config, setConfig] = useState<Record<string, string>>({});

  useEffect(() => {
    getTodasConfigs().then(setConfig).catch(() => undefined);
  }, []);

  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSalvando(true);
    try {
      const fd = new FormData(e.currentTarget);
      const dados: Partial<Associado> & { id?: string } = {
        nome: String(fd.get('nome')),
        cpf: String(fd.get('cpf') || '') || null,
        rg: String(fd.get('rg') || ''),
        nascimento: String(fd.get('nascimento') || '') || null,
        telefone: String(fd.get('telefone') || ''),
        whatsapp: String(fd.get('whatsapp') || ''),
        email: String(fd.get('email') || ''),
        endereco: String(fd.get('endereco') || ''),
        bairro: String(fd.get('bairro') || ''),
        cidade: String(fd.get('cidade') || 'Guarabira'),
        estado: String(fd.get('estado') || 'PB'),
        cep: String(fd.get('cep') || ''),
        data_filiacao: String(fd.get('data_filiacao') || new Date().toISOString().slice(0, 10)),
        categoria: String(fd.get('categoria') || 'associado'),
        valor_mensalidade: Number(fd.get('valor_mensalidade') || config.valor_mensalidade || 5),
        dia_vencimento: Number(fd.get('dia_vencimento') || config.dia_vencimento || 10),
        situacao: String(fd.get('situacao') || 'ativo') as Associado['situacao'],
        agricultor: fd.get('agricultor') === 'sim',
        tipo_producao: String(fd.get('tipo_producao') || ''),
        comunidade: String(fd.get('comunidade') || ''),
        area_atuacao: String(fd.get('area_atuacao') || ''),
        programas: String(fd.get('programas') || ''),
        observacoes: String(fd.get('observacoes') || ''),
      };
      if (associado?.id) dados.id = associado.id;
      const salvo = await saveAssociado(dados);
      if (foto) {
        const url = await uploadFoto(salvo.id, foto);
        await saveAssociado({ id: salvo.id, foto_url: url });
      }
      await aoSalvar();
    } catch (err) {
      aoErro(err instanceof Error ? err.message : 'Não foi possível salvar.');
    } finally {
      setSalvando(false);
    }
  }

  const a = associado;
  return (
    <form onSubmit={enviar}>
      <div className="form-linha">
        <Campo name="nome" required rotulo="Nome completo" defaultValue={a?.nome ?? ''} />
        <Campo name="cpf" rotulo="CPF" defaultValue={a?.cpf ?? ''} />
        <Campo name="rg" rotulo="RG" defaultValue={a?.rg ?? ''} />
        <Campo name="nascimento" type="date" rotulo="Data de nascimento" defaultValue={a?.nascimento ?? ''} />
        <Campo name="telefone" rotulo="Telefone" defaultValue={a?.telefone ?? ''} />
        <Campo name="whatsapp" rotulo="WhatsApp" defaultValue={a?.whatsapp ?? ''} />
        <Campo name="email" type="email" rotulo="E-mail" defaultValue={a?.email ?? ''} />
        <Campo name="cep" rotulo="CEP" defaultValue={a?.cep ?? ''} />
        <Campo name="endereco" rotulo="Endereço completo" defaultValue={a?.endereco ?? ''} />
        <Campo name="bairro" rotulo="Bairro" defaultValue={a?.bairro ?? ''} />
        <Campo name="cidade" rotulo="Cidade" defaultValue={a?.cidade ?? 'Guarabira'} />
        <Campo name="estado" rotulo="Estado" defaultValue={a?.estado ?? 'PB'} />
        <Campo name="data_filiacao" type="date" rotulo="Data de filiação" defaultValue={a?.data_filiacao ?? new Date().toISOString().slice(0, 10)} />
        <Campo name="categoria" rotulo="Categoria" defaultValue={a?.categoria ?? 'associado'} />
        <Campo name="valor_mensalidade" type="number" step="0.01" min="0" rotulo="Valor da contribuição mensal (R$)" defaultValue={a?.valor_mensalidade ?? config.valor_mensalidade ?? ''} />
        <Campo name="dia_vencimento" type="number" min="1" max="28" rotulo="Dia de vencimento" defaultValue={a?.dia_vencimento ?? config.dia_vencimento ?? ''} />
        <SelectCampo name="situacao" rotulo="Situação cadastral" defaultValue={a?.situacao ?? 'ativo'}>
          <option value="ativo">Ativo</option>
          <option value="inativo">Inativo</option>
          <option value="suspenso">Suspenso</option>
        </SelectCampo>
        <label className="campo">
          <span>Fotografia</span>
          <input type="file" accept="image/*" onChange={(e) => setFoto(e.target.files?.[0] ?? null)} />
        </label>
      </div>
      <h4 style={{ color: 'var(--azul)' }}>Agricultor rural</h4>
      <div className="form-linha">
        <SelectCampo name="agricultor" rotulo="Trabalha na agricultura?" defaultValue={a?.agricultor ? 'sim' : 'nao'}>
          <option value="nao">Não</option>
          <option value="sim">Sim</option>
        </SelectCampo>
        <Campo name="tipo_producao" rotulo="Tipo de produção" defaultValue={a?.tipo_producao ?? ''} />
        <Campo name="comunidade" rotulo="Comunidade ou propriedade rural" defaultValue={a?.comunidade ?? ''} />
        <Campo name="area_atuacao" rotulo="Área de atuação" defaultValue={a?.area_atuacao ?? ''} />
        <Campo name="programas" rotulo="Participação em programas agrícolas" defaultValue={a?.programas ?? ''} />
        <Campo name="observacoes" rotulo="Observações" defaultValue={a?.observacoes ?? ''} />
      </div>
      <Botao disabled={salvando}>{salvando ? 'Salvando…' : 'Salvar associado'}</Botao>
    </form>
  );
}

/* --------------------------- Mensalidades ---------------------------- */

function MensalidadesAdmin({ aoAvisar, aoErro }: { aoAvisar: (t: string) => void; aoErro: (t: string) => void }) {
  const [lista, setLista] = useState<Mensalidade[]>([]);
  const [competencia, setCompetencia] = useState(competenciaAtual());
  const [situacao, setSituacao] = useState('');
  const [gerando, setGerando] = useState(false);

  async function carregar() {
    try {
      setLista(await listMensalidades({ competencia, situacao: situacao || undefined }));
    } catch (e) {
      aoErro(e instanceof Error ? e.message : 'Erro ao listar mensalidades.');
    }
  }
  useEffect(() => { carregar(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [competencia, situacao]);

  return (
    <div className="grade">
      <Cartao titulo="Gerar mensalidades do mês">
        <p>
          Gera uma mensalidade para cada associado ativo, sem duplicar competências já geradas.
        </p>
        <div className="form-linha">
          <Campo type="month" rotulo="Competência" value={competencia} onChange={(e) => setCompetencia(e.target.value)} />
        </div>
        <Botao
          disabled={gerando}
          onClick={async () => {
            setGerando(true);
            try {
              const [ano, mes] = competencia.split('-').map(Number);
              const total = await gerarMensalidades(ano, mes);
              aoAvisar(`${total} mensalidade(s) confirmada(s) para ${competenciaLabel(competencia)}.`);
              await carregar();
            } catch (e) {
              aoErro(e instanceof Error ? e.message : 'Não foi possível gerar.');
            } finally {
              setGerando(false);
            }
          }}
        >
          {gerando ? 'Gerando…' : 'Gerar mensalidades'}
        </Botao>
      </Cartao>
      <Cartao titulo="Mensalidades">
        <SelectCampo rotulo="Filtrar por situação" value={situacao} onChange={(e) => setSituacao(e.target.value)}>
          <option value="">Todas</option>
          <option value="pendente">Pendentes</option>
          <option value="pago">Pagas</option>
          <option value="atrasado">Atrasadas</option>
        </SelectCampo>
        <TabelaMensalidades lista={lista} />
      </Cartao>
    </div>
  );
}

/* ---------------------------- Pagamentos ----------------------------- */

function PagamentosAdmin({ usuarioId, aoAvisar, aoErro }: { usuarioId: string | null; aoAvisar: (t: string) => void; aoErro: (t: string) => void }) {
  const [associados, setAssociados] = useState<Associado[]>([]);
  const [associadoId, setAssociadoId] = useState('');
  const [pendentes, setPendentes] = useState<Mensalidade[]>([]);
  const [mensalidadeId, setMensalidadeId] = useState('');
  const [forma, setForma] = useState<'dinheiro' | 'pix' | 'transferencia'>('pix');
  const [txid, setTxid] = useState('');
  const [ultimos, setUltimos] = useState<Pagamento[]>([]);

  useEffect(() => { listAssociados().then(setAssociados).catch(() => {}); }, []);
  useEffect(() => {
    if (!associadoId) { setPendentes([]); return; }
    listMensalidades({ associadoId, situacao: 'pendente' })
      .then((l) => { setPendentes(l); setMensalidadeId(l[0]?.id ?? ''); })
      .catch(() => {});
  }, [associadoId]);
  useEffect(() => { listPagamentos({}).then((p) => setUltimos(p.slice(0, 15))).catch(() => {}); }, []);

  return (
    <div className="grade">
      <Cartao titulo="Registrar pagamento">
        <div className="form-linha">
          <SelectCampo rotulo="Associado" value={associadoId} onChange={(e) => setAssociadoId(e.target.value)}>
            <option value="">Selecione…</option>
            {associados.map((a) => (
              <option key={a.id} value={a.id}>{a.matricula} — {a.nome}</option>
            ))}
          </SelectCampo>
          <SelectCampo rotulo="Mensalidade pendente" value={mensalidadeId} onChange={(e) => setMensalidadeId(e.target.value)}>
            {pendentes.map((m) => (
              <option key={m.id} value={m.id}>
                {competenciaLabel(m.competencia)} — {brl(m.valor)} — vence {formatarData(m.vencimento)}
              </option>
            ))}
          </SelectCampo>
          <SelectCampo rotulo="Forma de pagamento" value={forma} onChange={(e) => setForma(e.target.value as typeof forma)}>
            <option value="pix">Pix</option>
            <option value="dinheiro">Dinheiro</option>
            <option value="transferencia">Transferência</option>
          </SelectCampo>
          <Campo rotulo="Identificação da transação (Pix)" value={txid} onChange={(e) => setTxid(e.target.value)} placeholder="Opcional" />
        </div>
        <Botao
          disabled={!mensalidadeId}
          onClick={async () => {
            const m = pendentes.find((x) => x.id === mensalidadeId);
            if (!m) return;
            try {
              const config = await getTodasConfigs();
              const { recibo } = await registrarPagamento(m, forma, txid || null, usuarioId ?? 'admin', config.responsavel || 'Administração AMARBN');
              aoAvisar(`Pagamento registrado. Recibo nº ${String(recibo.numero).padStart(4, '0')} emitido.`);
              await registrarLog(usuarioId, 'pagamento', `Baixa de ${competenciaLabel(m.competencia)} — ${brl(m.valor)} (${forma})`);
              setUltimos(await listPagamentos({}).then((p) => p.slice(0, 15)));
              setPendentes(pendentes.filter((x) => x.id !== mensalidadeId));
              setTxid('');
            } catch (e) {
              aoErro(e instanceof Error ? e.message : 'Não foi possível registrar.');
            }
          }}
        >
          Registrar pagamento e emitir recibo
        </Botao>
        <p style={{ fontSize: '0.85rem', color: 'var(--muted)' }}>
          A baixa é registrada pela administração com data e hora. O associado paga via Pix usando
          o QR Code da área dele; a confirmação automática por API bancária não está conectada a
          este ambiente.
        </p>
      </Cartao>
      <Cartao titulo="Últimos pagamentos">
        <div className="tabela-wrap">
          <table className="tabela">
            <thead>
              <tr><th>Data</th><th>Associado</th><th>Referência</th><th>Valor</th><th>Forma</th></tr>
            </thead>
            <tbody>
              {ultimos.map((p) => (
                <tr key={p.id}>
                  <td>{formatarDataHora(p.data_pagamento)}</td>
                  <td>{p.associado?.nome ?? p.associado_id}</td>
                  <td>{p.mensalidade ? competenciaLabel(p.mensalidade.competencia) : '—'}</td>
                  <td>{brl(p.valor)}</td>
                  <td>{p.forma}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Cartao>
    </div>
  );
}

/* ------------------------------ Recibos ------------------------------ */

function RecibosAdmin() {
  const [lista, setLista] = useState<Recibo[]>([]);
  const [associados, setAssociados] = useState<Record<string, Associado>>({});
  useEffect(() => {
    listRecibos().then(setLista).catch(() => {});
    listAssociados().then((a) => {
      const mapa: Record<string, Associado> = {};
      a.forEach((x) => { mapa[x.id] = x; });
      setAssociados(mapa);
    }).catch(() => {});
  }, []);
  return (
    <Cartao titulo="Recibos emitidos">
      {lista.length === 0 ? (
        <p>Nenhum recibo emitido ainda.</p>
      ) : (
        <div className="tabela-wrap">
          <table className="tabela">
            <thead>
              <tr><th>Nº</th><th>Associado</th><th>Referência</th><th>Valor</th><th>Data</th><th>Forma</th><th></th></tr>
            </thead>
            <tbody>
              {lista.map((r) => (
                <tr key={r.id}>
                  <td>{String(r.numero).padStart(4, '0')}</td>
                  <td>{r.associado?.nome ?? associados[r.associado_id]?.nome ?? '—'}</td>
                  <td>{r.referencia}</td>
                  <td>{brl(r.valor)}</td>
                  <td>{formatarData(r.data_pagamento)}</td>
                  <td>{r.forma}</td>
                  <td>
                    <button
                      className="btn btn-fantasma-escuro"
                      onClick={() => {
                        const a = r.associado ?? associados[r.associado_id];
                        if (a) gerarReciboPdf(r, a);
                      }}
                    >
                      PDF
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Cartao>
  );
}

/* ----------------------------- Relatórios ---------------------------- */

function baixarArquivo(nome: string, conteudo: string, tipo: string) {
  const blob = new Blob([conteudo], { type: tipo });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nome;
  a.click();
  URL.revokeObjectURL(url);
}

function paraCsv(linhas: (string | number)[][]): string {
  return linhas
    .map((l) => l.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(';'))
    .join('\n');
}

function Relatorios() {
  const [tipo, setTipo] = useState('pagamentos');
  const [competencia, setCompetencia] = useState(competenciaAtual());
  const [forma, setForma] = useState('');
  const [erro, setErro] = useState('');

  async function exportar() {
    setErro('');
    try {
      if (tipo === 'associados') {
        const lista = await listAssociados();
        baixarArquivo(
          'relatorio-associados.csv',
          paraCsv([
            ['Matrícula', 'Nome', 'CPF', 'Situação', 'Mensalidade', 'Vencimento', 'Filiação'],
            ...lista.map((a) => [a.matricula, a.nome, a.cpf ?? '', a.situacao, a.valor_mensalidade, a.dia_vencimento, a.data_filiacao ?? '']),
          ]),
          'text/csv',
        );
      } else if (tipo === 'mensalidades' || tipo === 'inadimplencia') {
        const lista = await listMensalidades({ competencia });
        const filtrada = tipo === 'inadimplencia' ? lista.filter((m) => m.situacao !== 'pago') : lista;
        baixarArquivo(
          `relatorio-${tipo}-${competencia}.csv`,
          paraCsv([
            ['Matrícula', 'Associado', 'Competência', 'Vencimento', 'Valor', 'Situação'],
            ...filtrada.map((m) => [m.associado?.matricula ?? '', m.associado?.nome ?? '', m.competencia, m.vencimento, m.valor, m.situacao]),
          ]),
          'text/csv',
        );
      } else {
        const lista = await listPagamentos({ forma: forma || undefined, competencia });
        baixarArquivo(
          `relatorio-pagamentos-${competencia}.csv`,
          paraCsv([
            ['Data', 'Associado', 'Matrícula', 'Referência', 'Valor', 'Forma', 'Transação'],
            ...lista.map((p) => [p.data_pagamento, p.associado?.nome ?? '', p.associado?.matricula ?? '', p.mensalidade?.competencia ?? '', p.valor, p.forma, p.txid ?? '']),
          ]),
          'text/csv',
        );
      }
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não foi possível exportar.');
    }
  }

  return (
    <Cartao titulo="Relatórios financeiros">
      {erro && <Aviso tipo="erro" texto={erro} />}
      <div className="form-linha">
        <SelectCampo rotulo="Relatório" value={tipo} onChange={(e) => setTipo(e.target.value)}>
          <option value="associados">Associados</option>
          <option value="mensalidades">Mensalidades</option>
          <option value="inadimplencia">Inadimplência</option>
          <option value="pagamentos">Pagamentos</option>
          <option value="arrecadacao">Arrecadação mensal/anual</option>
          <option value="pix">Pagamentos por Pix</option>
          <option value="dinheiro">Pagamentos em dinheiro</option>
        </SelectCampo>
        <Campo type="month" rotulo="Competência" value={competencia} onChange={(e) => setCompetencia(e.target.value)} />
        {(tipo === 'pagamentos' || tipo === 'pix' || tipo === 'dinheiro') && (
          <SelectCampo rotulo="Forma de pagamento" value={forma} onChange={(e) => setForma(e.target.value)}>
            <option value="">Todas</option>
            <option value="pix">Pix</option>
            <option value="dinheiro">Dinheiro</option>
            <option value="transferencia">Transferência</option>
          </SelectCampo>
        )}
      </div>
      <p style={{ fontSize: '0.9rem', color: 'var(--muted)' }}>
        A exportação gera um arquivo CSV (compatível com Excel). O histórico financeiro individual
        pode ser consultado na ficha de cada associado.
      </p>
      <Botao onClick={exportar}>Exportar CSV (Excel)</Botao>
    </Cartao>
  );
}

/* ---------------------------- Comunicados ---------------------------- */

function ComunicadosAdmin({ aoAvisar, aoErro }: { aoAvisar: (t: string) => void; aoErro: (t: string) => void }) {
  const { sessao } = useAuth();
  const [lista, setLista] = useState<Comunicado[]>([]);
  async function carregar() {
    try { setLista(await listComunicados()); } catch (e) { aoErro(e instanceof Error ? e.message : 'Erro ao listar.'); }
  }
  useEffect(() => { carregar(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);
  return (
    <div className="grade">
      <Cartao titulo="Publicar comunicado">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              const fd = new FormData(e.currentTarget);
              await saveComunicado({
                titulo: String(fd.get('titulo')),
                corpo: String(fd.get('corpo')),
                tipo: String(fd.get('tipo')),
                autor: sessao?.nome ?? 'Administração',
              });
              (e.currentTarget as HTMLFormElement).reset();
              await carregar();
              aoAvisar('Comunicado publicado.');
            } catch (err) {
              aoErro(err instanceof Error ? err.message : 'Não foi possível publicar.');
            }
          }}
        >
          <div className="form-linha">
            <Campo name="titulo" required rotulo="Título" />
            <SelectCampo name="tipo" rotulo="Tipo" defaultValue="Comunicado oficial">
              <option>Comunicado oficial</option>
              <option>Convocação para reunião</option>
              <option>Aviso de vencimento</option>
              <option>Assembleia</option>
              <option>Evento</option>
              <option>Campanha social</option>
              <option>Projeto para agricultores</option>
            </SelectCampo>
          </div>
          <label className="campo">
            <span>Texto</span>
            <textarea name="corpo" required />
          </label>
          <Botao>Publicar</Botao>
        </form>
      </Cartao>
      {lista.map((c) => (
        <Cartao key={c.id} titulo={c.titulo}>
          <p style={{ fontSize: '0.85rem', color: 'var(--muted)' }}>{c.tipo} • {formatarData(c.data_publicacao)}</p>
          <p style={{ whiteSpace: 'pre-wrap' }}>{c.corpo}</p>
          <div className="acoes">
            <a
              className="btn btn-secundario"
              href={`https://wa.me/?text=${encodeURIComponent(`AMARBN — ${c.titulo}\n\n${c.corpo}`)}`}
              target="_blank"
              rel="noreferrer"
            >
              Compartilhar no WhatsApp
            </a>
          </div>
        </Cartao>
      ))}
    </div>
  );
}

/* ---------------------------- Documentos ----------------------------- */

function DocumentosAdmin({ aoAvisar, aoErro }: { aoAvisar: (t: string) => void; aoErro: (t: string) => void }) {
  const [lista, setLista] = useState<Documento[]>([]);
  async function carregar() {
    try { setLista(await listDocumentos()); } catch (e) { aoErro(e instanceof Error ? e.message : 'Erro ao listar.'); }
  }
  useEffect(() => { carregar(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);
  return (
    <div className="grade">
      <Cartao titulo="Publicar documento institucional">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              const fd = new FormData(e.currentTarget);
              await saveDocumento({
                titulo: String(fd.get('titulo')),
                tipo: String(fd.get('tipo')),
                url: String(fd.get('url')),
                descricao: String(fd.get('descricao') || ''),
              });
              (e.currentTarget as HTMLFormElement).reset();
              await carregar();
              aoAvisar('Documento publicado.');
            } catch (err) {
              aoErro(err instanceof Error ? err.message : 'Não foi possível publicar.');
            }
          }}
        >
          <div className="form-linha">
            <Campo name="titulo" required rotulo="Título" placeholder="Estatuto Social" />
            <SelectCampo name="tipo" rotulo="Tipo" defaultValue="Estatuto social">
              <option>Estatuto social</option>
              <option>Ata de reunião</option>
              <option>Ata de assembleia</option>
              <option>Declaração</option>
              <option>Comunicado oficial</option>
              <option>Regulamento</option>
            </SelectCampo>
            <Campo name="url" required rotulo="Link do documento (URL)" placeholder="https://…" />
            <Campo name="descricao" rotulo="Descrição" />
          </div>
          <Botao>Publicar documento</Botao>
        </form>
      </Cartao>
      <Cartao titulo="Documentos publicados">
        {lista.length === 0 ? (
          <p>Nenhum documento publicado ainda.</p>
        ) : (
          <ul>
            {lista.map((d) => (
              <li key={d.id}>
                <a href={d.url} target="_blank" rel="noreferrer">{d.titulo}</a> ({d.tipo}){' '}
                <button className="btn btn-perigo" onClick={async () => { await deleteDocumento(d.id); await carregar(); }}>
                  Excluir
                </button>
              </li>
            ))}
          </ul>
        )}
      </Cartao>
    </div>
  );
}

/* -------------------------- Configurações ---------------------------- */

function Configuracoes({ aoAvisar, aoErro }: { aoAvisar: (t: string) => void; aoErro: (t: string) => void }) {
  const [config, setConfig] = useState<Record<string, string>>({});
  const [admins, setAdmins] = useState<AdminRow[]>([]);
  useEffect(() => {
    getTodasConfigs().then(setConfig).catch(() => {});
    listAdmins().then(setAdmins).catch(() => {});
  }, []);

  async function salvar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    try {
      const fd = new FormData(e.currentTarget);
      const chaves = [
        'nome_associacao', 'cnpj', 'endereco', 'telefone', 'email', 'pix_chave',
        'pix_banco', 'pix_beneficiario', 'pix_cidade', 'valor_mensalidade',
        'dia_vencimento', 'responsavel',
      ];
      for (const chave of chaves) {
        const valor = fd.get(chave);
        if (valor !== null) await saveConfig(chave, String(valor));
      }
      aoAvisar('Configurações salvas.');
    } catch (err) {
      aoErro(err instanceof Error ? err.message : 'Não foi possível salvar.');
    }
  }

  return (
    <div className="grade">
      <Cartao titulo="Dados da associação e cobrança">
        <form onSubmit={salvar}>
          <div className="form-linha">
            <Campo name="nome_associacao" rotulo="Nome da associação" defaultValue={config.nome_associacao} />
            <Campo name="cnpj" rotulo="CNPJ" defaultValue={config.cnpj} />
            <Campo name="endereco" rotulo="Endereço" defaultValue={config.endereco} />
            <Campo name="telefone" rotulo="Telefone" defaultValue={config.telefone} />
            <Campo name="email" type="email" rotulo="E-mail" defaultValue={config.email} />
            <Campo name="responsavel" rotulo="Responsável pela administração" defaultValue={config.responsavel} />
          </div>
          <h4 style={{ color: 'var(--azul)' }}>Pix — cobrança</h4>
          <p style={{ fontSize: '0.88rem', color: 'var(--muted)' }}>
            A chave Pix é configurada aqui pelo administrador. O CNPJ da associação nunca é usado
            como chave automaticamente.
          </p>
          <div className="form-linha">
            <Campo name="pix_chave" rotulo="Chave Pix" defaultValue={config.pix_chave} placeholder="CPF, CNPJ, e-mail, telefone ou aleatória" />
            <Campo name="pix_banco" rotulo="Banco responsável" defaultValue={config.pix_banco} />
            <Campo name="pix_beneficiario" rotulo="Beneficiário do Pix" defaultValue={config.pix_beneficiario} />
            <Campo name="pix_cidade" rotulo="Cidade do beneficiário" defaultValue={config.pix_cidade} />
          </div>
          <h4 style={{ color: 'var(--azul)' }}>Mensalidade padrão</h4>
          <div className="form-linha">
            <Campo name="valor_mensalidade" type="number" step="0.01" min="0" rotulo="Valor da mensalidade (R$)" defaultValue={config.valor_mensalidade} />
            <Campo name="dia_vencimento" type="number" min="1" max="28" rotulo="Dia de vencimento" defaultValue={config.dia_vencimento} />
          </div>
          <Botao>Salvar configurações</Botao>
        </form>
      </Cartao>

      <Cartao titulo="Administradores">
        <ul>
          {admins.map((a) => (
            <li key={a.id}>{a.nome} — {a.email} ({a.nivel})</li>
          ))}
        </ul>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              const fd = new FormData(e.currentTarget);
              await criarAdmin(
                String(fd.get('nome')),
                String(fd.get('email')),
                await hashSenha(String(fd.get('senha'))),
                String(fd.get('nivel')),
              );
              (e.currentTarget as HTMLFormElement).reset();
              setAdmins(await listAdmins());
              aoAvisar('Administrador criado.');
            } catch (err) {
              aoErro(err instanceof Error ? err.message : 'Não foi possível criar.');
            }
          }}
        >
          <div className="form-linha">
            <Campo name="nome" required rotulo="Nome" />
            <Campo name="email" type="email" required rotulo="E-mail" />
            <Campo name="senha" type="password" required minLength={6} rotulo="Senha" />
            <SelectCampo name="nivel" rotulo="Nível de acesso" defaultValue="admin">
              <option value="admin">Administrador</option>
              <option value="financeiro">Financeiro</option>
              <option value="leitura">Somente leitura</option>
            </SelectCampo>
          </div>
          <Botao>Criar administrador</Botao>
        </form>
      </Cartao>

      <Cartao titulo="Backup e ambiente de testes">
        <p style={{ fontSize: '0.9rem' }}>
          Exporte todos os dados do portal em JSON para backup. Os dados fictícios de demonstração
          são carregados apenas pelo script <code>supabase/seed.sql</code> e nunca entram sozinhos.
        </p>
        <Botao
          onClick={async () => {
            try {
              const dados = await exportarBackup();
              baixarArquivo(
                `backup-amarbn-${new Date().toISOString().slice(0, 10)}.json`,
                JSON.stringify(dados, null, 2),
                'application/json',
              );
              aoAvisar('Backup exportado.');
            } catch (e) {
              aoErro(e instanceof Error ? e.message : 'Não foi possível exportar.');
            }
          }}
        >
          Exportar backup (JSON)
        </Botao>
      </Cartao>
    </div>
  );
}

/* ------------------------------ Auditoria ---------------------------- */

function LogsAdmin() {
  const [logs, setLogs] = useState<LogAdmin[]>([]);
  useEffect(() => { listLogs().then(setLogs).catch(() => {}); }, []);
  return (
    <Cartao titulo="Registro de operações administrativas">
      {logs.length === 0 ? (
        <p>Nenhuma operação registrada ainda.</p>
      ) : (
        <div className="tabela-wrap">
          <table className="tabela">
            <thead>
              <tr><th>Data/hora</th><th>Ação</th><th>Detalhes</th></tr>
            </thead>
            <tbody>
              {logs.map((l) => (
                <tr key={l.id}>
                  <td>{formatarDataHora(l.created_at)}</td>
                  <td>{l.acao}</td>
                  <td>{l.detalhes ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Cartao>
  );
}
