import { useMemo, useState } from 'react';
import { brl, formatarData } from '../lib/format';
import { gerarRelatorioFinanceiroFiltradoPdf } from '../lib/pdf';
import { Botao, Campo, Cartao, SelectCampo } from './ui';

export interface ItemFinanceiroFiltrado {
  id: string;
  data: string;
  descricao: string;
  pessoa?: string;
  categoria?: string | null;
  tipo: 'entrada' | 'saida';
  valor: number;
  referencia?: string | null;
  editavel?: boolean;
  comprovanteUrl?: string;
}

function normalizar(valor: string): string {
  return valor.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}

function pessoaDoItem(item: ItemFinanceiroFiltrado): string {
  if (item.pessoa?.trim()) return item.pessoa.trim();
  const partes = item.descricao.split(/\s+[—–-]\s+/);
  return partes.length > 1 ? partes[0].trim() : 'Sem pessoa/destinatário informado';
}

export function FiltrosFinanceiro({
  origem,
  itens,
  somenteLeitura = false,
  aoEditar,
  aoExcluir,
  aoErro,
}: {
  origem: 'amarbn' | 'radio';
  itens: ItemFinanceiroFiltrado[];
  somenteLeitura?: boolean;
  aoEditar?: (id: string) => void;
  aoExcluir?: (id: string) => void;
  aoErro: (texto: string) => void;
}) {
  const [busca, setBusca] = useState('');
  const [pessoa, setPessoa] = useState('');
  const [categoria, setCategoria] = useState('');
  const [tipo, setTipo] = useState<'todas' | 'entrada' | 'saida'>('todas');
  const [inicio, setInicio] = useState('');
  const [fim, setFim] = useState('');
  const [gerando, setGerando] = useState(false);

  const pessoas = useMemo(
    () => [...new Set(itens.map(pessoaDoItem))].sort((a, b) => a.localeCompare(b, 'pt-BR')),
    [itens],
  );
  const categorias = useMemo(
    () => [...new Set(itens.map((i) => i.categoria?.trim() || 'Sem categoria'))].sort((a, b) => a.localeCompare(b, 'pt-BR')),
    [itens],
  );

  const filtrados = useMemo(() => {
    const termo = normalizar(busca);
    return itens
      .filter((item) => {
        const pessoaItem = pessoaDoItem(item);
        const categoriaItem = item.categoria?.trim() || 'Sem categoria';
        const texto = normalizar(`${item.descricao} ${pessoaItem} ${categoriaItem} ${item.referencia ?? ''}`);
        return (!termo || texto.includes(termo))
          && (!pessoa || pessoaItem === pessoa)
          && (!categoria || categoriaItem === categoria)
          && (tipo === 'todas' || item.tipo === tipo)
          && (!inicio || item.data.slice(0, 10) >= inicio)
          && (!fim || item.data.slice(0, 10) <= fim);
      })
      .sort((a, b) => b.data.localeCompare(a.data));
  }, [itens, busca, pessoa, categoria, tipo, inicio, fim]);

  const entradas = filtrados.filter((i) => i.tipo === 'entrada').reduce((s, i) => s + Number(i.valor), 0);
  const saidas = filtrados.filter((i) => i.tipo === 'saida').reduce((s, i) => s + Number(i.valor), 0);
  const saldo = entradas - saidas;
  const nomeOrigem = origem === 'amarbn' ? 'AMARBN' : 'Rádio Nordeste FM 104,9';
  const filtrosTexto = [
    busca.trim() ? `busca: ${busca.trim()}` : '',
    pessoa ? `pessoa/destinatário: ${pessoa}` : '',
    categoria ? `categoria: ${categoria}` : '',
    tipo !== 'todas' ? `tipo: ${tipo === 'entrada' ? 'receitas/entradas' : 'despesas/saídas'}` : '',
    inicio ? `de ${formatarData(inicio)}` : '',
    fim ? `até ${formatarData(fim)}` : '',
  ].filter(Boolean).join(' • ') || 'todos os lançamentos';

  function limpar() {
    setBusca(''); setPessoa(''); setCategoria(''); setTipo('todas'); setInicio(''); setFim('');
  }

  async function baixarPdf() {
    setGerando(true);
    try {
      const blob = await gerarRelatorioFinanceiroFiltradoPdf({
        origem,
        filtros: filtrosTexto,
        itens: filtrados.map((i) => ({ ...i, pessoa: pessoaDoItem(i), categoria: i.categoria?.trim() || 'Sem categoria' })),
        entradas,
        saidas,
        saldo,
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `relatorio-financeiro-filtrado-${origem}-${new Date().toISOString().slice(0, 10)}.pdf`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
    } catch (e) {
      aoErro(e instanceof Error ? e.message : 'Não foi possível gerar o relatório financeiro em PDF.');
    } finally {
      setGerando(false);
    }
  }

  function baixarCsv() {
    const linhas = [
      ['Relatório financeiro filtrado', nomeOrigem],
      ['Filtros', filtrosTexto],
      ['Assinatura digital', 'José Maurício Evaristo da Silva — Presidente da AMARBN (QR Code de autenticação no PDF)'],
      [],
      ['Data', 'Pessoa/destinatário', 'Descrição', 'Categoria', 'Tipo', 'Valor'],
      ...filtrados.map((i) => [
        formatarData(i.data), pessoaDoItem(i), i.descricao,
        i.categoria?.trim() || 'Sem categoria',
        i.tipo === 'entrada' ? 'Receita/entrada' : 'Despesa/saída',
        Number(i.valor).toFixed(2).replace('.', ','),
      ]),
      [],
      ['Total de receitas/entradas', entradas.toFixed(2).replace('.', ',')],
      ['Total de despesas/saídas', saidas.toFixed(2).replace('.', ',')],
      ['Saldo do filtro', saldo.toFixed(2).replace('.', ',')],
    ];
    const csv = `\uFEFF${linhas.map((l) => l.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(';')).join('\n')}`;
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `relatorio-financeiro-filtrado-${origem}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  return (
    <Cartao titulo={`🔎 Filtros do financeiro — ${nomeOrigem}`}>
      <p style={{ marginTop: 0, fontSize: '0.9rem', color: 'var(--muted)' }}>
        Localize tudo que foi pago ou recebido de uma pessoa, de uma categoria ou em um período.
        O relatório sai com totais e assinatura digital de José Maurício Evaristo da Silva, com QR Code de autenticação.
      </p>
      <div className="form-linha filtros-financeiro">
        <Campo rotulo="Buscar" placeholder="Pessoa, descrição, categoria…" value={busca} onChange={(e) => setBusca(e.target.value)} />
        <SelectCampo rotulo="Pessoa/destinatário" value={pessoa} onChange={(e) => setPessoa(e.target.value)}>
          <option value="">Todas as pessoas</option>
          {pessoas.map((p) => <option key={p} value={p}>{p}</option>)}
        </SelectCampo>
        <SelectCampo rotulo="Categoria" value={categoria} onChange={(e) => setCategoria(e.target.value)}>
          <option value="">Todas as categorias</option>
          {categorias.map((c) => <option key={c} value={c}>{c}</option>)}
        </SelectCampo>
        <SelectCampo rotulo="Tipo" value={tipo} onChange={(e) => setTipo(e.target.value as typeof tipo)}>
          <option value="todas">Receitas e despesas</option>
          <option value="entrada">Só receitas/entradas</option>
          <option value="saida">Só despesas/saídas</option>
        </SelectCampo>
        <Campo rotulo="Data inicial" type="date" value={inicio} onChange={(e) => setInicio(e.target.value)} />
        <Campo rotulo="Data final" type="date" value={fim} onChange={(e) => setFim(e.target.value)} />
      </div>
      <div className="acoes">
        <Botao variante="secundario" onClick={limpar}>Limpar filtros</Botao>
        <Botao disabled={gerando} onClick={baixarPdf}>{gerando ? 'Gerando PDF…' : 'Baixar relatório PDF assinado + QR'}</Botao>
        <Botao variante="secundario" onClick={baixarCsv}>Exportar CSV (Excel)</Botao>
      </div>
      <div className="grade grade-3" style={{ marginTop: 12 }}>
        <div className="cartao indicador destaque"><div className="valor">{brl(entradas)}</div><div className="rotulo">Receitas/entradas no filtro</div></div>
        <div className="cartao indicador erro"><div className="valor">{brl(saidas)}</div><div className="rotulo">Despesas/saídas no filtro</div></div>
        <div className="cartao indicador"><div className="valor">{brl(saldo)}</div><div className="rotulo">Saldo • {filtrados.length} lançamento(s)</div></div>
      </div>
      {filtrados.length === 0 ? (
        <p style={{ color: 'var(--muted)' }}>Nenhum lançamento encontrado com esses filtros.</p>
      ) : (
        <div className="financeiro-lista" style={{ marginTop: 12 }}>
          {filtrados.map((item) => (
            <article className="financeiro-item" key={item.id}>
              <div className="financeiro-item-principal">
                <strong>{pessoaDoItem(item)}</strong>
                <span>{item.descricao}</span>
                <small>
                  {formatarData(item.data)} • {item.categoria?.trim() || 'Sem categoria'}
                  {item.referencia ? ` • ${item.referencia}` : ''}
                  {item.comprovanteUrl ? <> • <a href={item.comprovanteUrl} target="_blank" rel="noreferrer">🧾 comprovante</a></> : null}
                </small>
              </div>
              <div className="financeiro-item-valor">
                <span className={`etiqueta ${item.tipo === 'entrada' ? 'etiqueta-ativo' : 'etiqueta-atrasado'}`}>
                  {item.tipo === 'entrada' ? 'Receita' : 'Despesa'}
                </span>
                <strong>{brl(item.valor)}</strong>
                {!somenteLeitura && item.editavel && (
                  <div className="financeiro-item-acoes">
                    {aoEditar && <Botao variante="secundario" onClick={() => aoEditar(item.id)}>Editar</Botao>}
                    {aoExcluir && <Botao variante="perigo" onClick={() => aoExcluir(item.id)}>Excluir</Botao>}
                  </div>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </Cartao>
  );
}
