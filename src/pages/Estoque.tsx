import { useState, useEffect } from 'react';
import { Package, TrendingUp, TrendingDown, History, Download } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { formatCurrency } from '../lib/formatters';

interface EstoqueItem {
  parceiro_id: string;
  parceiro_nome: string;
  programa_id: string;
  programa_nome: string;
  estoque_atual: number;
  venda_consignada: number;
  saldo_final: number;
  cpfs_disponiveis: number;
  emissao_ideal: number;
  custo_medio: number;
}

interface Movimentacao {
  id: string;
  data: string;
  tipo: string;
  parceiro_nome: string;
  programa_nome: string;
  quantidade: number;
  valor_total?: number;
  origem?: string;
  destino?: string;
}

export default function Estoque() {
  const [estoques, setEstoques] = useState<EstoqueItem[]>([]);
  const [movimentacoes, setMovimentacoes] = useState<Movimentacao[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'estoque' | 'historico'>('estoque');
  const [searchTerm, setSearchTerm] = useState('');

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    setLoading(true);
    try {
      await Promise.all([fetchEstoques(), fetchMovimentacoes()]);
    } catch (error) {
      console.error('Erro ao carregar dados:', error);
    } finally {
      setLoading(false);
    }
  };

  const fetchEstoques = async () => {
    const { data: estoquesData, error: estoquesError } = await supabase
      .from('estoque_pontos')
      .select(`
        parceiro_id,
        programa_id,
        saldo_atual,
        custo_medio,
        parceiros!estoque_pontos_parceiro_id_fkey (
          nome_parceiro
        ),
        programas_fidelidade!estoque_pontos_programa_id_fkey (
          nome
        )
      `)
      .order('saldo_atual', { ascending: false });

    if (estoquesError) throw estoquesError;

    const estoquesComCPFs = await Promise.all(
      (estoquesData || []).map(async (estoque: any) => {
        const { count } = await supabase
          .from('programas_clubes')
          .select('*', { count: 'exact', head: true })
          .eq('programa_id', estoque.programa_id)
          .not('parceiro_id', 'is', null);

        const cpfsDisponiveis = count || 0;
        const vendaConsignada = 0;
        const saldoFinal = estoque.saldo_atual - vendaConsignada;
        const emissaoIdeal = cpfsDisponiveis > 0 ? saldoFinal / cpfsDisponiveis : 0;

        return {
          parceiro_id: estoque.parceiro_id,
          parceiro_nome: estoque.parceiros?.nome_parceiro || 'N/A',
          programa_id: estoque.programa_id,
          programa_nome: estoque.programas_fidelidade?.nome || 'N/A',
          estoque_atual: estoque.saldo_atual,
          venda_consignada: vendaConsignada,
          saldo_final: saldoFinal,
          cpfs_disponiveis: cpfsDisponiveis,
          emissao_ideal: emissaoIdeal,
          custo_medio: estoque.custo_medio,
        };
      })
    );

    setEstoques(estoquesComCPFs);
  };

  const fetchMovimentacoes = async () => {
    const movimentacoesArray: Movimentacao[] = [];

    const { data: comprasData } = await supabase
      .from('compras')
      .select(`
        id,
        data_compra,
        tipo,
        pontos_milhas,
        bonus,
        valor_total,
        parceiros!compras_parceiro_id_fkey (nome_parceiro),
        programas_fidelidade!compras_programa_id_fkey (nome)
      `)
      .order('data_compra', { ascending: false })
      .limit(50);

    if (comprasData) {
      comprasData.forEach((compra: any) => {
        movimentacoesArray.push({
          id: compra.id,
          data: compra.data_compra,
          tipo: compra.tipo,
          parceiro_nome: compra.parceiros?.nome_parceiro || 'N/A',
          programa_nome: compra.programas_fidelidade?.nome || 'N/A',
          quantidade: (compra.pontos_milhas || 0) + (compra.bonus || 0),
          valor_total: compra.valor_total,
        });
      });
    }

    const { data: transferenciasData } = await supabase
      .from('transferencia_pontos')
      .select(`
        id,
        data_transferencia,
        quantidade,
        parceiro_origem:parceiros!transferencia_pontos_parceiro_origem_id_fkey (nome_parceiro),
        parceiro_destino:parceiros!transferencia_pontos_parceiro_destino_id_fkey (nome_parceiro),
        programas_fidelidade!transferencia_pontos_programa_id_fkey (nome)
      `)
      .order('data_transferencia', { ascending: false })
      .limit(50);

    if (transferenciasData) {
      transferenciasData.forEach((transf: any) => {
        movimentacoesArray.push({
          id: transf.id,
          data: transf.data_transferencia,
          tipo: 'Transferência',
          parceiro_nome: `${transf.parceiro_origem?.nome_parceiro || 'N/A'} → ${transf.parceiro_destino?.nome_parceiro || 'N/A'}`,
          programa_nome: transf.programas_fidelidade?.nome || 'N/A',
          quantidade: transf.quantidade,
          origem: transf.parceiro_origem?.nome_parceiro,
          destino: transf.parceiro_destino?.nome_parceiro,
        });
      });
    }

    const { data: creditosData } = await supabase
      .from('creditos_recorrentes_log')
      .select(`
        id,
        data_credito,
        quantidade_total,
        programas_clubes!creditos_recorrentes_log_programa_clube_id_fkey (
          nome_parceiro,
          programas_fidelidade!programas_clubes_programa_id_fkey (nome)
        )
      `)
      .order('data_credito', { ascending: false })
      .limit(50);

    if (creditosData) {
      creditosData.forEach((credito: any) => {
        movimentacoesArray.push({
          id: credito.id,
          data: credito.data_credito,
          tipo: 'Crédito Recorrente',
          parceiro_nome: credito.programas_clubes?.nome_parceiro || 'N/A',
          programa_nome: credito.programas_clubes?.programas_fidelidade?.nome || 'N/A',
          quantidade: credito.quantidade_total,
        });
      });
    }

    movimentacoesArray.sort((a, b) => new Date(b.data).getTime() - new Date(a.data).getTime());
    setMovimentacoes(movimentacoesArray);
  };

  const estoquesFiltrados = estoques.filter(item => {
    const termo = searchTerm.toLowerCase();
    return (
      item.parceiro_nome.toLowerCase().includes(termo) ||
      item.programa_nome.toLowerCase().includes(termo)
    );
  });

  const movimentacoesFiltradas = movimentacoes.filter(item => {
    const termo = searchTerm.toLowerCase();
    return (
      item.parceiro_nome.toLowerCase().includes(termo) ||
      item.programa_nome.toLowerCase().includes(termo) ||
      item.tipo.toLowerCase().includes(termo)
    );
  });

  const totalEstoque = estoques.reduce((sum, item) => sum + item.estoque_atual, 0);
  const totalSaldoFinal = estoques.reduce((sum, item) => sum + item.saldo_final, 0);
  const totalCPFs = estoques.reduce((sum, item) => sum + item.cpfs_disponiveis, 0);

  if (loading) {
    return <div className="flex justify-center items-center h-64">Carregando...</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h1 className="text-2xl font-bold text-slate-800">Dashboard de Estoque</h1>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="bg-white rounded-lg shadow p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-slate-600">Estoque Total</p>
              <p className="text-2xl font-bold text-slate-800 mt-1">
                {totalEstoque.toLocaleString('pt-BR')}
              </p>
            </div>
            <div className="bg-blue-100 p-3 rounded-lg">
              <Package className="w-6 h-6 text-blue-600" />
            </div>
          </div>
        </div>

        <div className="bg-white rounded-lg shadow p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-slate-600">Saldo Final</p>
              <p className="text-2xl font-bold text-slate-800 mt-1">
                {totalSaldoFinal.toLocaleString('pt-BR')}
              </p>
            </div>
            <div className="bg-green-100 p-3 rounded-lg">
              <TrendingUp className="w-6 h-6 text-green-600" />
            </div>
          </div>
        </div>

        <div className="bg-white rounded-lg shadow p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-slate-600">CPFs Disponíveis</p>
              <p className="text-2xl font-bold text-slate-800 mt-1">
                {totalCPFs}
              </p>
            </div>
            <div className="bg-purple-100 p-3 rounded-lg">
              <TrendingDown className="w-6 h-6 text-purple-600" />
            </div>
          </div>
        </div>

        <div className="bg-white rounded-lg shadow p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-slate-600">Parceiros Ativos</p>
              <p className="text-2xl font-bold text-slate-800 mt-1">
                {estoques.length}
              </p>
            </div>
            <div className="bg-orange-100 p-3 rounded-lg">
              <History className="w-6 h-6 text-orange-600" />
            </div>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-lg shadow">
        <div className="border-b border-slate-200">
          <div className="flex">
            <button
              onClick={() => setActiveTab('estoque')}
              className={`px-6 py-3 font-medium transition-colors ${
                activeTab === 'estoque'
                  ? 'text-blue-600 border-b-2 border-blue-600'
                  : 'text-slate-600 hover:text-slate-800'
              }`}
            >
              Estoque
            </button>
            <button
              onClick={() => setActiveTab('historico')}
              className={`px-6 py-3 font-medium transition-colors ${
                activeTab === 'historico'
                  ? 'text-blue-600 border-b-2 border-blue-600'
                  : 'text-slate-600 hover:text-slate-800'
              }`}
            >
              Histórico de Movimentações
            </button>
          </div>
        </div>

        <div className="p-4">
          <input
            type="text"
            placeholder="Buscar..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
          />
        </div>

        {activeTab === 'estoque' ? (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-slate-50 border-y border-slate-200">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-medium text-slate-700 uppercase tracking-wider">
                    Parceiro
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-slate-700 uppercase tracking-wider">
                    Programa
                  </th>
                  <th className="px-4 py-3 text-right text-xs font-medium text-slate-700 uppercase tracking-wider">
                    Estoque Atual
                  </th>
                  <th className="px-4 py-3 text-right text-xs font-medium text-slate-700 uppercase tracking-wider">
                    Venda Consignada
                  </th>
                  <th className="px-4 py-3 text-right text-xs font-medium text-slate-700 uppercase tracking-wider">
                    Saldo Final
                  </th>
                  <th className="px-4 py-3 text-right text-xs font-medium text-slate-700 uppercase tracking-wider">
                    CPFs Disponíveis
                  </th>
                  <th className="px-4 py-3 text-right text-xs font-medium text-slate-700 uppercase tracking-wider">
                    Emissão Ideal
                  </th>
                  <th className="px-4 py-3 text-right text-xs font-medium text-slate-700 uppercase tracking-wider">
                    Custo Médio (mil)
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-slate-200">
                {estoquesFiltrados.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-8 text-center text-slate-500">
                      Nenhum estoque encontrado
                    </td>
                  </tr>
                ) : (
                  estoquesFiltrados.map((item, index) => (
                    <tr key={index} className="hover:bg-slate-50">
                      <td className="px-4 py-3 whitespace-nowrap text-sm text-slate-900">
                        {item.parceiro_nome}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-sm text-slate-900">
                        {item.programa_nome}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-sm text-right text-slate-900 font-medium">
                        {item.estoque_atual.toLocaleString('pt-BR')}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-sm text-right text-slate-600">
                        {item.venda_consignada.toLocaleString('pt-BR')}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-sm text-right font-semibold text-green-600">
                        {item.saldo_final.toLocaleString('pt-BR')}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-sm text-right text-slate-900">
                        {item.cpfs_disponiveis}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-sm text-right text-blue-600 font-medium">
                        {item.emissao_ideal.toLocaleString('pt-BR', {
                          maximumFractionDigits: 0,
                        })}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-sm text-right text-slate-600">
                        {formatCurrency(item.custo_medio)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-slate-50 border-y border-slate-200">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-medium text-slate-700 uppercase tracking-wider">
                    Data
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-slate-700 uppercase tracking-wider">
                    Tipo
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-slate-700 uppercase tracking-wider">
                    Parceiro
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-slate-700 uppercase tracking-wider">
                    Programa
                  </th>
                  <th className="px-4 py-3 text-right text-xs font-medium text-slate-700 uppercase tracking-wider">
                    Quantidade
                  </th>
                  <th className="px-4 py-3 text-right text-xs font-medium text-slate-700 uppercase tracking-wider">
                    Valor Total
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-slate-200">
                {movimentacoesFiltradas.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                      Nenhuma movimentação encontrada
                    </td>
                  </tr>
                ) : (
                  movimentacoesFiltradas.map((mov) => (
                    <tr key={mov.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 whitespace-nowrap text-sm text-slate-900">
                        {new Date(mov.data).toLocaleDateString('pt-BR')}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-sm">
                        <span
                          className={`px-2 py-1 rounded-full text-xs font-medium ${
                            mov.tipo === 'Entrada' || mov.tipo === 'Crédito Recorrente'
                              ? 'bg-green-100 text-green-700'
                              : mov.tipo === 'Saída'
                              ? 'bg-red-100 text-red-700'
                              : mov.tipo === 'Transferência'
                              ? 'bg-blue-100 text-blue-700'
                              : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {mov.tipo}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-sm text-slate-900">
                        {mov.parceiro_nome}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-sm text-slate-900">
                        {mov.programa_nome}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-sm text-right font-medium text-slate-900">
                        {mov.tipo === 'Entrada' || mov.tipo === 'Crédito Recorrente' ? '+' : mov.tipo === 'Saída' ? '-' : ''}
                        {mov.quantidade.toLocaleString('pt-BR')}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-sm text-right text-slate-900">
                        {mov.valor_total ? formatCurrency(mov.valor_total) : '-'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
