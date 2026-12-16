import { useEffect, useState } from 'react';
import { getTodasConfigs, validarCarteirinha, validarCrachaColaborador, validarAssinaturaDigital, type AssinaturaDigital } from '../lib/db';
import { Botao, Campo, Cartao, Aviso } from '../components/ui';

/** Página pública de validação da carteirinha: só nome, matrícula e situações. */
export default function Validate({ codigo, aoVoltar }: { codigo: string; aoVoltar: () => void }) {
  const [busca, setBusca] = useState(codigo);
  const [resultado, setResultado] = useState<{
    nome: string;
    matricula: string;
    situacao: string;
    situacaoFinanceira: string;
  } | null | undefined>(undefined);
  const [erro, setErro] = useState('');

  async function validar(cod: string) {
    setErro('');
    setResultado(undefined);
    try {
      const r = await validarCarteirinha(cod);
      setResultado(r);
    } catch (err) {
      setErro(err instanceof Error ? err.message : 'Não foi possível validar.');
    }
  }

  useEffect(() => {
    if (codigo) validar(codigo);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [codigo]);

  return (
    <main className="pagina" style={{ maxWidth: 560 }}>
      <Cartao titulo="Validar carteirinha digital — AMARBN">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            validar(busca);
          }}
        >
          <Campo
            rotulo="Código da carteirinha"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="AMARBN-XXXXXXXX"
          />
          <Botao>Validar</Botao>
        </form>
        {erro && <Aviso tipo="erro" texto={erro} />}
        {resultado === null && (
          <Aviso tipo="erro" texto="Carteirinha não encontrada. Confira o código e tente novamente." />
        )}
        {resultado && (
          <div style={{ marginTop: 14 }}>
            <Aviso tipo="sucesso" texto="Carteirinha autêntica." />
            <p>
              <b>Nome:</b> {resultado.nome}
            </p>
            <p>
              <b>Matrícula:</b> {resultado.matricula}
            </p>
            <p>
              <b>Situação cadastral:</b> {resultado.situacao}
            </p>
            <p>
              <b>Situação financeira:</b> {resultado.situacaoFinanceira}
            </p>
            <p style={{ fontSize: '0.85rem', color: 'var(--muted)' }}>
              Por segurança, esta página exibe apenas as informações autorizadas.
            </p>
          </div>
        )}
        <div className="acoes">
          <button className="btn btn-fantasma-escuro" onClick={aoVoltar}>
            ← Voltar ao portal
          </button>
        </div>
      </Cartao>
    </main>
  );
}

/** Página pública de validação do crachá digital do colaborador da rádio:
 * só nome, código, cargo, programa e situação. */
export function ValidateColaborador({ codigo, aoVoltar }: { codigo: string; aoVoltar: () => void }) {
  const [busca, setBusca] = useState(codigo);
  const [resultado, setResultado] = useState<{
    nome: string;
    codigo: string;
    cargo: string;
    programa: string;
    situacao: string;
  } | null | undefined>(undefined);
  const [erro, setErro] = useState('');

  async function validar(cod: string) {
    setErro('');
    setResultado(undefined);
    try {
      const r = await validarCrachaColaborador(cod);
      setResultado(r);
    } catch (err) {
      setErro(err instanceof Error ? err.message : 'Não foi possível validar.');
    }
  }

  useEffect(() => {
    if (codigo) validar(codigo);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [codigo]);

  return (
    <main className="pagina" style={{ maxWidth: 560 }}>
      <Cartao titulo="Validar crachá digital — Rádio Nordeste FM 104,9">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            validar(busca);
          }}
        >
          <Campo
            rotulo="Código do colaborador"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="R001"
          />
          <Botao>Validar</Botao>
        </form>
        {erro && <Aviso tipo="erro" texto={erro} />}
        {resultado === null && (
          <Aviso tipo="erro" texto="Crachá não encontrado. Confira o código e tente novamente." />
        )}
        {resultado && (
          <div style={{ marginTop: 14 }}>
            <Aviso tipo="sucesso" texto="Crachá autêntico." />
            <p>
              <b>Nome:</b> {resultado.nome}
            </p>
            <p>
              <b>Código:</b> {resultado.codigo}
            </p>
            <p>
              <b>Cargo:</b> {resultado.cargo}
            </p>
            <p>
              <b>Programa:</b> {resultado.programa}
            </p>
            <p>
              <b>Situação:</b> {resultado.situacao}
            </p>
            <p style={{ fontSize: '0.85rem', color: 'var(--muted)' }}>
              Por segurança, esta página exibe apenas as informações autorizadas.
            </p>
          </div>
        )}
        <div className="acoes">
          <button className="btn btn-fantasma-escuro" onClick={aoVoltar}>
            ← Voltar ao portal
          </button>
        </div>
      </Cartao>
    </main>
  );
}


/** Página pública de verificação de assinatura digital (Alex Paiva nos
 * documentos da rádio; presidente da AMARBN nos recibos da associação):
 * aberta pelo QR Code impresso no documento assinado. */
export function ValidateAssinatura({ codigo, aoVoltar }: { codigo: string; aoVoltar: () => void }) {
  const [busca, setBusca] = useState(codigo);
  const [resultado, setResultado] = useState<AssinaturaDigital | null | undefined>(undefined);
  const [erro, setErro] = useState('');

  async function validar(cod: string) {
    setErro('');
    setResultado(undefined);
    try {
      setResultado(await validarAssinaturaDigital(cod));
    } catch (err) {
      setErro(err instanceof Error ? err.message : 'Não foi possível validar.');
    }
  }

  useEffect(() => {
    if (codigo) validar(codigo);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [codigo]);

  return (
    <main className="pagina" style={{ maxWidth: 560 }}>
      <Cartao titulo="Verificar assinatura digital">
        <p style={{ fontSize: '0.9rem', color: 'var(--muted)' }}>
          Confira a veracidade/autenticação de documentos assinados digitalmente:
          AMARBN por José Maurício Evaristo da Silva, presidente; Rádio Nordeste
          FM 104,9 por Alex da Silva Paiva, diretor geral.
        </p>
        <form onSubmit={(e) => { e.preventDefault(); validar(busca); }}>
          <Campo rotulo="Código de verificação" value={busca} onChange={(e) => setBusca(e.target.value)} />
          <Botao>Verificar</Botao>
        </form>
        {erro && <Aviso tipo="erro" texto={erro} />}
        {resultado === null && (
          <Aviso tipo="erro" texto="Assinatura não encontrada. O documento pode não ser autêntico — confira o código do QR Code." />
        )}
        {resultado && (
          <div style={{ marginTop: 14 }}>
            <Aviso tipo="sucesso" texto="✅ Assinatura autêntica — documento registrado no portal." />
            <p><b>Documento:</b> {resultado.documento}</p>
            <p><b>Resumo:</b> {resultado.resumo}</p>
            <p><b>Assinante:</b> {resultado.assinante} — {resultado.cargo}</p>
            <p><b>Assinado em:</b> {new Date(resultado.assinado_em).toLocaleString('pt-BR')}</p>
            <p style={{ fontSize: '0.8rem', color: 'var(--muted)', overflowWrap: 'anywhere' }}>
              <b>Código:</b> {resultado.id}<br /><b>Hash:</b> {resultado.hash}
            </p>
          </div>
        )}
        <div className="acoes">
          <button className="btn btn-fantasma-escuro" onClick={aoVoltar}>← Voltar ao portal</button>
        </div>
      </Cartao>
    </main>
  );
}


/** Validação pública do certificado de conclusão de curso da AMARBN
 * (QR Code do certificado, Alex 14/12/2026). Registro em JSON na config
 * certificados_cursos: [{codigo,nome,curso,datas,carga_horaria,emitido_em}]. */
export function ValidateCertificado({ codigo, aoVoltar }: { codigo: string; aoVoltar: () => void }) {
  const [busca, setBusca] = useState(codigo);
  const [resultado, setResultado] = useState<{
    codigo: string; nome: string; curso: string; datas: string;
    carga_horaria?: string; emitido_em?: string; assinante?: string; cargo_assinante?: string;
  } | null | undefined>(undefined);
  const [erro, setErro] = useState('');

  async function validar(cod: string) {
    setErro('');
    setResultado(undefined);
    try {
      const cfg = await getTodasConfigs();
      let lista: Array<{ codigo: string; nome: string; curso: string; datas: string; carga_horaria?: string; emitido_em?: string; assinante?: string; cargo_assinante?: string }> = [];
      try { lista = JSON.parse(cfg.certificados_cursos || '[]'); } catch { lista = []; }
      setResultado(lista.find((x) => x.codigo.toUpperCase() === cod.trim().toUpperCase()) ?? null);
    } catch (err) {
      setErro(err instanceof Error ? err.message : 'Não foi possível validar.');
    }
  }

  useEffect(() => {
    if (codigo) validar(codigo);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [codigo]);

  return (
    <main className="pagina" style={{ maxWidth: 560 }}>
      <Cartao titulo="Validar certificado — AMARBN">
        <form onSubmit={(e) => { e.preventDefault(); validar(busca); }}>
          <Campo rotulo="Código do certificado" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="AMARBN-XXXXXXXXXX" />
          <Botao>Validar</Botao>
        </form>
        {erro && <Aviso tipo="erro" texto={erro} />}
        {resultado === null && (
          <Aviso tipo="erro" texto="Certificado não encontrado. Confira o código e tente novamente." />
        )}
        {resultado && (
          <div style={{ marginTop: 14 }}>
            <Aviso tipo="sucesso" texto="Certificado autêntico, emitido pela AMARBN." />
            <p><b>Participante:</b> {resultado.nome}</p>
            <p><b>Curso:</b> {resultado.curso}</p>
            <p><b>Realizado:</b> {resultado.datas}</p>
            <p><b>Carga horária:</b> {resultado.carga_horaria ?? '7 (sete) horas'}</p>
            <p><b>Assinante:</b> {resultado.assinante ?? 'José Maurício Evaristo da Silva'} — {resultado.cargo_assinante ?? 'Presidente da AMARBN'}</p>
            <p><b>Código:</b> {resultado.codigo}</p>
          </div>
        )}
        <div className="acoes">
          <button className="btn btn-fantasma-escuro" onClick={aoVoltar}>← Voltar à página inicial</button>
        </div>
      </Cartao>
    </main>
  );
}
