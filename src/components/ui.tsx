import { useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes } from 'react';

export function Botao({
  children,
  variante = 'primario',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variante?: 'primario' | 'secundario' | 'perigo' | 'fantasma' }) {
  const estilos: Record<string, string> = {
    primario: 'btn-primario',
    secundario: 'btn-secundario',
    perigo: 'btn-perigo',
    fantasma: 'btn-fantasma',
  };
  return (
    <button className={`btn ${estilos[variante]}`} {...props}>
      {children}
    </button>
  );
}

export function Campo(props: InputHTMLAttributes<HTMLInputElement> & { rotulo: string }) {
  const { rotulo, ...resto } = props;
  return (
    <label className="campo">
      <span>{rotulo}</span>
      <input {...resto} />
    </label>
  );
}

export function SelectCampo({
  rotulo,
  children,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement> & { rotulo: string }) {
  return (
    <label className="campo">
      <span>{rotulo}</span>
      <select {...props}>{children}</select>
    </label>
  );
}

export function Cartao({ titulo, children, acao }: { titulo?: string; children: ReactNode; acao?: ReactNode }) {
  return (
    <section className="cartao">
      {titulo && (
        <div className="cartao-titulo">
          <h3>{titulo}</h3>
          {acao}
        </div>
      )}
      {children}
    </section>
  );
}

export function Modal({
  titulo,
  children,
  aoFechar,
}: {
  titulo: string;
  children: ReactNode;
  aoFechar: () => void;
}) {
  return (
    <div className="modal-fundo" onClick={aoFechar}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-topo">
          <h3>{titulo}</h3>
          <button className="btn-fechar" onClick={aoFechar} aria-label="Fechar">
            ✕
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Aviso({ tipo, texto }: { tipo: 'erro' | 'sucesso' | 'info'; texto: string }) {
  return <div className={`aviso aviso-${tipo}`}>{texto}</div>;
}

/** Pop-up da importância da contribuição (Alex, 14/12/2026): aparece ao
 * logar, uma vez por sessão; ao fechar, a pessoa segue para a foto e as
 * credenciais. */
export function PopupContribuicao({ chave, titulo, children }: { chave: string; titulo: string; children: ReactNode }) {
  const [aberto, setAberto] = useState(() => {
    try { return sessionStorage.getItem(chave) !== '1'; } catch { return true; }
  });
  if (!aberto) return null;
  const fechar = () => {
    try { sessionStorage.setItem(chave, '1'); } catch { /* segue sem gravar */ }
    setAberto(false);
  };
  return (
    <Modal titulo={titulo} aoFechar={fechar}>
      {children}
      <div className="acoes">
        <Botao onClick={fechar}>Fechar</Botao>
      </div>
    </Modal>
  );
}
