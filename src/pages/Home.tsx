import { useEffect, useState } from 'react';
import { isSupabaseConfigured } from '../lib/supabase';
import { listNoticias, type Noticia } from '../lib/db';
import { formatarData } from '../lib/format';
import { Botao, Aviso } from '../components/ui';
import { CartaoInstalarApp } from '../components/instalar';
import type { TelaPublica } from '../App';

/** Faixa de notícias da página inicial: ocupa toda a largura, em tamanho
 * compacto, exibindo as 10 últimas notícias publicadas e alternando
 * sozinha a cada 6 segundos. Dá para passar manualmente com as setas ou
 * com os pontos. */
function CarrosselNoticias() {
  const [noticias, setNoticias] = useState<Noticia[]>([]);
  const [indice, setIndice] = useState(0);
  const [carregando, setCarregando] = useState(true);

  useEffect(() => {
    listNoticias(true)
      .then((n) => { setNoticias(n); setCarregando(false); })
      .catch(() => setCarregando(false));
  }, []);

  useEffect(() => {
    if (noticias.length <= 1) return;
    const t = setInterval(() => setIndice((i) => (i + 1) % noticias.length), 6000);
    return () => clearInterval(t);
  }, [noticias.length, indice]);

  const atual = noticias[indice];
  const anterior = () => setIndice((i) => (i - 1 + noticias.length) % noticias.length);
  const proximo = () => setIndice((i) => (i + 1) % noticias.length);

  return (
    <section className="carrossel-noticias" aria-label="Notícias">
      <div className="carrossel-cabecalho">
        <h3>Notícias</h3>
        {noticias.length > 1 && (
          <div className="carrossel-controles">
            <button type="button" onClick={anterior} aria-label="Notícia anterior">‹</button>
            <div className="carrossel-pontos">
              {noticias.map((n, i) => (
                <button
                  key={n.id}
                  type="button"
                  className={i === indice ? 'ativo' : ''}
                  onClick={() => setIndice(i)}
                  aria-label={`Notícia ${i + 1}: ${n.titulo}`}
                />
              ))}
            </div>
            <button type="button" onClick={proximo} aria-label="Próxima notícia">›</button>
          </div>
        )}
      </div>
      {carregando ? (
        <p className="noticia-vazia">Carregando notícias…</p>
      ) : noticias.length === 0 || !atual ? (
        <p className="noticia-vazia">Em breve, notícias da AMARBN e da Rádio Nordeste FM 104,9.</p>
      ) : (
        <div className="noticia-slide">
          <p className="noticia-titulo">
            <span className="noticia-data">{formatarData(atual.data_publicacao)}</span>
            {atual.titulo}
          </p>
          {atual.texto && <p className="noticia-texto">{atual.texto}</p>}
          {(atual.autor || atual.link) && (
            <p className="noticia-rodape">
              {atual.autor && <span>Por {atual.autor}</span>}
              {atual.link && (
                <a href={atual.link} target="_blank" rel="noreferrer">Saiba mais</a>
              )}
            </p>
          )}
        </div>
      )}
    </section>
  );
}

export default function Home({ irPara }: { irPara: (tela: TelaPublica) => void }) {
  return (
    <main className="pagina inicio-compacta">
      {/* Identidade da associação no topo */}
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
        <p className="hero-dados">
          CNPJ 08.582.678/0001-31 • Fundada em 10/11/1987 • Rua Celina Pinto, 637 — Bairro Nordeste I,
          Guarabira/PB — CEP 58203-490
        </p>
      </section>

      {/* Notícias em faixa compacta, em toda a largura da página */}
      <CarrosselNoticias />

      <CartaoInstalarApp />

      {!isSupabaseConfigured && (
        <Aviso
          tipo="info"
          texto="Este portal precisa do Supabase configurado para funcionar. A diretoria deve criar o projeto no Supabase, rodar o arquivo supabase/schema.sql e definir as variáveis VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY na hospedagem (veja o README)."
        />
      )}

      {/* Áreas de acesso */}
      <div className="grade grade-3 paineis-inicio">
        <div className="cartao painel">
          <img src="/logo-amarbn.jpg" alt="Logomarca oficial da AMARBN" className="logo-painel" />
          <h3>Área do Associado</h3>
          <p>
            Consulte suas mensalidades, pague via Pix, baixe recibos e acesse sua carteirinha digital.
          </p>
          <div className="painel-botoes">
            <Botao variante="secundario" onClick={() => irPara('login-associado')}>
              Área do Associado
            </Botao>
            <Botao onClick={() => irPara('criar-cadastro')}>
              Criar cadastro
            </Botao>
            <button className="btn btn-fantasma-escuro" onClick={() => irPara('esqueci-senha')}>
              Esqueci minha senha
            </button>
          </div>
        </div>

        <div className="cartao painel">
          <img src="/logo-amarbn.jpg" alt="Logomarca oficial da AMARBN" className="logo-painel" />
          <h3>Diretoria</h3>
          <div className="painel-botoes">
            <Botao onClick={() => irPara('login-admin')}>Acesso da Diretoria</Botao>
          </div>
        </div>

        <div className="cartao painel">
          <img src="/logo-nordeste.png" alt="Logomarca da Rádio Nordeste FM 104,9" className="logo-painel" />
          <h3>Rádio Nordeste FM 104,9 — Colaboradores</h3>
          <div className="painel-botoes">
            <Botao variante="secundario" onClick={() => irPara('login-colaborador')}>
              Acesso do Colaborador
            </Botao>
            <Botao onClick={() => irPara('criar-cadastro-colaborador')}>
              Criar cadastro
            </Botao>
            <Botao variante="secundario" onClick={() => irPara('login-admin')}>
              Acesso da Diretoria
            </Botao>
          </div>
        </div>
      </div>
    </main>
  );
}
