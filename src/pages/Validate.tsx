import { useEffect, useState } from 'react';
import { validarCarteirinha } from '../lib/db';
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
