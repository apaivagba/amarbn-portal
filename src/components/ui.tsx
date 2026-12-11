import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, SelectHTMLAttributes } from 'react';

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
