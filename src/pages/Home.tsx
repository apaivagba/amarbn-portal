import { isSupabaseConfigured } from '../lib/supabase';
import { Botao, Aviso } from '../components/ui';
import type { TelaPublica } from '../App';

export default function Home({ irPara }: { irPara: (tela: TelaPublica) => void }) {
  return (
    <main className="pagina">
      <section className="hero">
        <span className="logo-caixa">
          <img src="/logo-amarbn.jpg" alt="Logomarca oficial da AMARBN" />
        </span>
        <h2>AMARBN</h2>
        <p className="sub">
          Associação dos Moradores e Agricultores Rurais do Bairro do Nordeste I — Guarabira/PB
        </p>
        <p>
          Bem-vindo ao Portal do Associado. Aqui você consulta suas mensalidades, paga sua
          contribuição via Pix, baixa seus recibos e acessa sua carteirinha digital.
        </p>
        <div className="botoes">
          <Botao onClick={() => irPara('login-admin')}>Acesso do Administrador</Botao>
          <Botao variante="secundario" onClick={() => irPara('login-associado')}>
            Área do Associado
          </Botao>
          <Botao variante="secundario" onClick={() => irPara('primeiro-acesso')}>
            Primeiro Acesso
          </Botao>
          <button className="btn btn-fantasma-escuro" onClick={() => irPara('esqueci-senha')}>
            Esqueci minha senha
          </button>
        </div>
        <div className="faixa-verde" />
        <div className="faixa-laranja" />
        <p style={{ color: 'var(--muted)', fontSize: '0.9rem', margin: 0 }}>
          CNPJ 08.582.678/0001-31 • Fundada em 10/11/1987 • Rua Celina Pinto, 637 — Bairro Nordeste I,
          Guarabira/PB — CEP 58203-490
        </p>
      </section>

      {!isSupabaseConfigured && (
        <Aviso
          tipo="info"
          texto="Este portal precisa do Supabase configurado para funcionar. O administrador deve criar o projeto no Supabase, rodar o arquivo supabase/schema.sql e definir as variáveis VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY na hospedagem (veja o README)."
        />
      )}

      <div className="grade grade-3" style={{ marginTop: 16 }}>
        <div className="cartao indicador">
          <div className="valor">R$ 5,00</div>
          <div className="rotulo">Contribuição mensal</div>
        </div>
        <div className="cartao indicador">
          <div className="valor">Dia 10</div>
          <div className="rotulo">Vencimento padrão</div>
        </div>
        <div className="cartao indicador">
          <div className="valor">Pix</div>
          <div className="rotulo">Pague com QR Code</div>
        </div>
      </div>

      <div className="grade grade-2" style={{ marginTop: 16 }}>
        <div className="cartao">
          <h3 style={{ color: 'var(--azul)', marginTop: 0 }}>Para o associado</h3>
          <p>
            Consulte suas mensalidades, pague via Pix, acompanhe seu histórico, baixe recibos em PDF
            e tenha sempre sua carteirinha digital no celular.
          </p>
        </div>
        <div className="cartao">
          <h3 style={{ color: 'var(--azul)', marginTop: 0 }}>Para a administração</h3>
          <p>
            Cadastre associados, gere mensalidades, registre pagamentos, controle a inadimplência,
            emita recibos e relatórios e publique comunicados e documentos.
          </p>
        </div>
      </div>
    </main>
  );
}
