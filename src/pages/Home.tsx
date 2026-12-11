import { isSupabaseConfigured } from '../lib/supabase';
import { Botao, Aviso } from '../components/ui';
import type { TelaPublica } from '../App';

const estiloBotoes: React.CSSProperties = {
  display: 'flex',
  gap: 10,
  justifyContent: 'center',
  flexWrap: 'wrap',
};

export default function Home({ irPara }: { irPara: (tela: TelaPublica) => void }) {
  return (
    <main className="pagina inicio-compacta">
      <section className="hero">
        <span className="logo-caixa">
          <img src="/logo-amarbn.jpg" alt="Logomarca oficial da AMARBN" />
        </span>
        <h2>AMARBN</h2>
        <p className="sub">
          Associação dos Moradores e Agricultores Rurais do Bairro do Nordeste I — Guarabira/PB
        </p>
        <div className="faixa-verde" />
        <div className="faixa-laranja" />
        <p style={{ color: 'var(--muted)', fontSize: '0.8rem', margin: 0 }}>
          CNPJ 08.582.678/0001-31 • Fundada em 10/11/1987 • Rua Celina Pinto, 637 — Bairro Nordeste I,
          Guarabira/PB — CEP 58203-490
        </p>
      </section>

      {!isSupabaseConfigured && (
        <Aviso
          tipo="info"
          texto="Este portal precisa do Supabase configurado para funcionar. A diretoria deve criar o projeto no Supabase, rodar o arquivo supabase/schema.sql e definir as variáveis VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY na hospedagem (veja o README)."
        />
      )}

      <div className="grade grade-3" style={{ marginTop: 10 }}>
        <div className="cartao painel" style={{ textAlign: 'center' }}>
          <img src="/logo-amarbn.jpg" alt="Logomarca oficial da AMARBN" className="logo-painel" />
          <h3 style={{ color: 'var(--azul)', margin: '4px 0 2px' }}>Área do Associado</h3>
          <p style={{ marginTop: 0 }}>
            Consulte suas mensalidades, pague via Pix, baixe recibos e acesse sua carteirinha digital.
          </p>
          <div style={estiloBotoes}>
            <Botao variante="secundario" onClick={() => irPara('login-associado')}>
              Área do Associado
            </Botao>
            <Botao variante="secundario" onClick={() => irPara('pre-cadastro')}>
              Quero me associar
            </Botao>
            <Botao variante="secundario" onClick={() => irPara('primeiro-acesso')}>
              Primeiro Acesso
            </Botao>
            <button className="btn btn-fantasma-escuro" onClick={() => irPara('esqueci-senha')}>
              Esqueci minha senha
            </button>
          </div>
        </div>

        <div className="cartao painel" style={{ textAlign: 'center' }}>
          <img src="/logo-amarbn.jpg" alt="Logomarca oficial da AMARBN" className="logo-painel" />
          <h3 style={{ color: 'var(--azul)', margin: '4px 0 2px' }}>Diretoria</h3>
          <p style={{ marginTop: 0 }}>
            Acesso restrito à diretoria: cadastros, mensalidades, pagamentos, recibos, relatórios,
            comunicados e documentos.
          </p>
          <div style={estiloBotoes}>
            <Botao onClick={() => irPara('login-admin')}>Acesso da Diretoria</Botao>
          </div>
        </div>

        <div className="cartao painel" style={{ textAlign: 'center' }}>
          <img src="/logo-nordeste.png" alt="Logomarca da Rádio Nordeste FM 104,9" className="logo-painel" />
          <h3 style={{ color: 'var(--azul)', margin: '4px 0 2px' }}>Rádio Nordeste FM 104,9 — Colaboradores</h3>
          <p style={{ marginTop: 0 }}>
            Colaborador da rádio? Consulte suas mensalidades, veja se está em dia, pague via Pix e
            baixe seu carnê.
          </p>
          <div style={estiloBotoes}>
            <Botao variante="secundario" onClick={() => irPara('login-colaborador')}>
              Acesso do Colaborador
            </Botao>
            <Botao variante="secundario" onClick={() => irPara('primeiro-acesso-colaborador')}>
              Primeiro Acesso do Colaborador
            </Botao>
            <Botao onClick={() => irPara('login-admin')}>Acesso da Diretoria</Botao>
          </div>
        </div>
      </div>

      <div className="grade grade-2" style={{ marginTop: 10 }}>
        <div className="cartao info">
          <h3 style={{ color: 'var(--azul)', marginTop: 0 }}>Para o associado</h3>
          <p>
            Consulte suas mensalidades, pague via Pix, acompanhe seu histórico, baixe recibos em PDF
            e tenha sempre sua carteirinha digital no celular.
          </p>
        </div>
        <div className="cartao info">
          <h3 style={{ color: 'var(--azul)', marginTop: 0 }}>Para a diretoria</h3>
          <p>
            Cadastre associados, gere mensalidades, registre pagamentos, controle a inadimplência,
            emita recibos e relatórios e publique comunicados e documentos.
          </p>
        </div>
      </div>
    </main>
  );
}
