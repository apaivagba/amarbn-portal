import { useEffect, useState } from 'react';
import { getTodasConfigs, saveConfig } from '../lib/db';
import { formatarDataHora } from '../lib/format';
import { Botao, Campo, Cartao, Modal } from './ui';

/** Contrato/termo de compromisso no cadastro (Alex, 14/12/2026): ao criar
 * cadastro de associado (AMARBN) ou de colaborador (Rádio Nordeste FM),
 * a pessoa recebe um pop-up com as principais obrigações, marca a caixinha
 * concordando e o aceite fica arquivado para a diretoria consultar. */

export type TipoAceiteContrato = 'associado' | 'colaborador';

export const VERSAO_CONTRATO_CADASTRO = '2026-12-14';

export const TEXTO_CONTRATO_AMARBN: string[] = [
  'Ao me associar à AMARBN — Associação dos Moradores e Agricultores Rurais do Bairro do Nordeste I, declaro conhecer o Estatuto da associação e comprometo-me a observar suas disposições.',
  'Comprometo-me a agir com ética, respeito e boa-fé com os demais associados, com a diretoria e com a comunidade.',
  'Comprometo-me a manter sigilo das informações internas da associação a que tiver acesso, não as divulgando sem autorização da diretoria.',
  'Comprometo-me a participar das reuniões e assembleias para as quais for convocado, contribuindo com as decisões da associação.',
  'Comprometo-me a manter minhas contribuições regulares, ciente de que o atraso pode suspender meus direitos de associado até a regularização.',
  'Comprometo-me a cuidar do patrimônio da associação e a colaborar com suas atividades em benefício da comunidade do Bairro do Nordeste I e de Guarabira/PB.',
];

export const TEXTO_CONTRATO_RADIO: string[] = [
  'Ao me cadastrar como colaborador voluntário da Rádio Nordeste FM 104,9, emissora comunitária mantida pela AMARBN, declaro que conheço e me comprometo a seguir o contrato de colaborador voluntário e as orientações da direção da rádio.',
  'A Rádio Nordeste FM é uma rádio comunitária: seu compromisso é com a comunidade, com a informação de interesse público, a cultura, a educação e o serviço ao povo de Guarabira e região.',
  'Comprometo-me a agir com ética, responsabilidade e respeito no ar e fora dele, zelando pelo nome e pela credibilidade da emissora.',
  'Comprometo-me a buscar sempre a imparcialidade: a rádio comunitária não tem lado partidário. Não usarei o espaço da emissora para propaganda partidária, campanha eleitoral ou defesa de partido, candidato ou grupo político.',
  'Comprometo-me a ajudar a comunidade, dando voz aos moradores, às instituições e às causas de interesse coletivo, sem discriminação.',
  'Comprometo-me a cumprir os dias e horários do programa do qual participo, a comunicar com antecedência eventual impossibilidade de comparecimento e a zelar pelos equipamentos e pelo espaço da rádio.',
  'Estou ciente de que a colaboração é voluntária, de que a grade de programação é definida pela direção da emissora e de que eventual contribuição constitui doação voluntária à AMARBN, sem relação com a concessão de horário ou de espaço na programação.',
];

export interface AceiteContrato {
  id: string;
  tipo: TipoAceiteContrato;
  nome: string;
  cpf: string;
  telefone?: string;
  email?: string;
  programa?: string;
  cargo?: string;
  aceitou_em: string;
  versao: string;
}

const CHAVE = 'aceites_contrato_cadastro';

export async function listAceitesContrato(): Promise<AceiteContrato[]> {
  const cfg = await getTodasConfigs();
  try {
    const lista = JSON.parse(cfg[CHAVE] || '[]') as AceiteContrato[];
    return Array.isArray(lista) ? lista : [];
  } catch {
    return [];
  }
}

export async function registrarAceiteContrato(
  dados: Omit<AceiteContrato, 'id' | 'aceitou_em' | 'versao'>,
): Promise<void> {
  const lista = await listAceitesContrato();
  lista.unshift({
    ...dados,
    id: `aceite-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    aceitou_em: new Date().toISOString(),
    versao: VERSAO_CONTRATO_CADASTRO,
  });
  await saveConfig(CHAVE, JSON.stringify(lista));
}

async function salvarAceites(lista: AceiteContrato[]): Promise<void> {
  await saveConfig(CHAVE, JSON.stringify(lista));
}

export function PopupContratoCadastro({
  tipo,
  aoConcordar,
  aoFechar,
}: {
  tipo: TipoAceiteContrato;
  aoConcordar: () => void;
  aoFechar: () => void;
}) {
  const [concordo, setConcordo] = useState(false);
  const paragrafos = tipo === 'associado' ? TEXTO_CONTRATO_AMARBN : TEXTO_CONTRATO_RADIO;
  const titulo = tipo === 'associado'
    ? 'Contrato de associação — AMARBN'
    : 'Contrato de colaborador voluntário — Rádio Nordeste FM 104,9';
  return (
    <Modal titulo={titulo} aoFechar={aoFechar}>
      <div style={{ maxHeight: '52vh', overflowY: 'auto', paddingRight: 4 }}>
        {paragrafos.map((p, i) => (
          <p key={i} style={{ margin: '0 0 10px', lineHeight: 1.5 }}>{p}</p>
        ))}
      </div>
      <label
        style={{
          display: 'flex', gap: 10, alignItems: 'flex-start',
          border: '1px solid var(--borda)', borderRadius: 10,
          padding: '12px', margin: '12px 0', cursor: 'pointer',
        }}
      >
        <input
          type="checkbox"
          checked={concordo}
          onChange={(e) => setConcordo(e.target.checked)}
          style={{ width: 20, height: 20, marginTop: 2, flexShrink: 0 }}
        />
        <span>
          <b>Li e concordo.</b> {tipo === 'associado'
            ? 'Estou me filiando à AMARBN e comprometo-me a observar as disposições do Estatuto da associação.'
            : 'Comprometo-me a observar as disposições do contrato de colaborador voluntário da Rádio Nordeste FM 104,9.'}
        </span>
      </label>
      <div className="acoes">
        <Botao disabled={!concordo} onClick={aoConcordar}>
          Concordar e continuar o cadastro
        </Botao>
        <Botao variante="secundario" onClick={aoFechar}>Fechar</Botao>
      </div>
    </Modal>
  );
}

/** Arquivo dos aceites para a diretoria: quem concordou, quando, com
 * Editar/Excluir (regra permanente de Alex). */
export function AceitesContratoAdmin({
  origem,
  podeEditar = true,
  aoAvisar,
  aoErro,
}: {
  origem: 'amarbn' | 'radio';
  podeEditar?: boolean;
  aoAvisar: (t: string) => void;
  aoErro: (t: string) => void;
}) {
  const tipo: TipoAceiteContrato = origem === 'radio' ? 'colaborador' : 'associado';
  const [lista, setLista] = useState<AceiteContrato[]>([]);
  const [busca, setBusca] = useState('');
  const [editando, setEditando] = useState<AceiteContrato | null>(null);
  const [excluindo, setExcluindo] = useState<AceiteContrato | null>(null);

  async function carregar() {
    try {
      setLista((await listAceitesContrato()).filter((a) => a.tipo === tipo));
    } catch (e) {
      aoErro(e instanceof Error ? e.message : 'Erro ao listar os aceites do contrato.');
    }
  }
  useEffect(() => { carregar(); /* eslint-disable-next-line */ }, [tipo]);

  const q = busca.trim().toLowerCase();
  const filtrada = lista.filter(
    (a) => !q || `${a.nome} ${a.cpf} ${a.programa ?? ''}`.toLowerCase().includes(q),
  );

  return (
    <Cartao titulo={`Aceites do contrato de cadastro — ${origem === 'radio' ? 'colaboradores da rádio' : 'associados AMARBN'}`}>
      <p style={{ marginTop: 0, color: 'var(--muted)', fontSize: '0.9rem' }}>
        Arquivo de quem, ao criar o cadastro, leu o contrato, marcou a caixinha
        concordando e se comprometeu a seguir{' '}
        {origem === 'radio'
          ? 'o contrato de colaborador voluntário da Rádio Nordeste FM 104,9.'
          : 'o Estatuto da AMARBN.'}
      </p>
      <Campo
        name="buscaAceite" rotulo="Buscar por nome ou CPF"
        value={busca} onChange={(e) => setBusca(e.target.value)}
        placeholder="Ex.: Maria"
      />
      {filtrada.length === 0 && <p>Nenhum aceite arquivado{busca ? ' com essa busca' : ' ainda'}.</p>}
      {filtrada.map((a) => (
        <div key={a.id} style={{ borderTop: '1px solid var(--borda)', padding: '10px 0' }}>
          <p style={{ margin: '0 0 4px' }}>
            <b>{a.nome}</b> — concordou em {formatarDataHora(a.aceitou_em)}<br />
            <span style={{ color: 'var(--muted)', fontSize: '0.85rem' }}>
              CPF {a.cpf}
              {a.telefone ? ` • ${a.telefone}` : ''}
              {a.email ? ` • ${a.email}` : ''}
              {a.programa ? ` • Programa: ${a.programa}` : ''}
              {a.cargo ? ` • ${a.cargo}` : ''}
              {` • Contrato versão ${a.versao}`}
            </span>
          </p>
          {podeEditar && (
            <div className="acoes">
              <Botao variante="secundario" onClick={() => setEditando(a)}>Editar</Botao>
              <Botao variante="perigo" onClick={() => setExcluindo(a)}>Excluir</Botao>
            </div>
          )}
        </div>
      ))}

      {editando && (
        <Modal titulo={`Editar aceite — ${editando.nome}`} aoFechar={() => setEditando(null)}>
          <form
            key={editando.id}
            onSubmit={async (e) => {
              e.preventDefault();
              const fd = new FormData(e.currentTarget);
              try {
                const todos = await listAceitesContrato();
                await salvarAceites(todos.map((a) => a.id === editando.id ? {
                  ...a,
                  nome: String(fd.get('nome') || a.nome),
                  cpf: String(fd.get('cpf') || a.cpf),
                  telefone: String(fd.get('telefone') || ''),
                  email: String(fd.get('email') || ''),
                  programa: String(fd.get('programa') || ''),
                } : a));
                setEditando(null);
                await carregar();
                aoAvisar('Aceite atualizado.');
              } catch (err) {
                aoErro(err instanceof Error ? err.message : 'Não foi possível editar o aceite.');
              }
            }}
          >
            <Campo name="nome" required rotulo="Nome" defaultValue={editando.nome} />
            <Campo name="cpf" required rotulo="CPF" defaultValue={editando.cpf} />
            <Campo name="telefone" rotulo="Telefone / WhatsApp" defaultValue={editando.telefone ?? ''} />
            <Campo name="email" rotulo="E-mail" defaultValue={editando.email ?? ''} />
            {origem === 'radio' && (
              <Campo name="programa" rotulo="Programa" defaultValue={editando.programa ?? ''} />
            )}
            <div className="acoes">
              <Botao type="submit">Salvar</Botao>
              <Botao type="button" variante="secundario" onClick={() => setEditando(null)}>Cancelar</Botao>
            </div>
          </form>
        </Modal>
      )}

      {excluindo && (
        <Modal titulo="Excluir aceite do arquivo?" aoFechar={() => setExcluindo(null)}>
          <p>
            Remover o aceite de <b>{excluindo.nome}</b> (concordou em{' '}
            {formatarDataHora(excluindo.aceitou_em)}) do arquivo?
          </p>
          <div className="acoes">
            <Botao
              variante="perigo"
              onClick={async () => {
                try {
                  const todos = await listAceitesContrato();
                  await salvarAceites(todos.filter((a) => a.id !== excluindo.id));
                  setExcluindo(null);
                  await carregar();
                  aoAvisar('Aceite removido do arquivo.');
                } catch (err) {
                  aoErro(err instanceof Error ? err.message : 'Não foi possível excluir o aceite.');
                }
              }}
            >
              Excluir
            </Botao>
            <Botao variante="secundario" onClick={() => setExcluindo(null)}>Cancelar</Botao>
          </div>
        </Modal>
      )}
    </Cartao>
  );
}
