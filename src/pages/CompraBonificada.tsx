import { useState, useEffect } from 'react';
import { Gift, Plus, Pencil, Trash2, X } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import Modal from '../components/Modal';
import ConfirmDialog from '../components/ConfirmDialog';
import { formatCurrency, formatDate, formatDecimalInput, parseDecimalInput, formatNumberInput, parseNumberInput } from '../lib/formatters';

interface Parceiro {
  id: string;
  nome_parceiro: string;
}

interface Programa {
  id: string;
  nome: string;
}

interface Loja {
  id: string;
  nome: string;
}

interface CompraBonificada {
  id: string;
  parceiro_id: string;
  programa_id: string;
  data_compra: string;
  recebimento_produto?: string;
  recebimento_pontos: string;
  produto: string;
  loja?: string;
  loja_id?: string;
  pontos_real?: number;
  tipo_pontos_real?: string;
  destino: string;
  valor_produto: number;
  frete?: number;
  seguro_protecao?: number;
  valor_venda?: number;
  custo_total: number;
  forma_pagamento?: string;
  conta?: string;
  parcelas: number;
  quantidade_pontos: number;
  valor_milheiro?: number;
  observacao?: string;
}

const DESTINOS = ['Uso próprio', 'Venda', 'Transferência', 'Doação'];

const FORMAS_PAGAMENTO = [
  'Não contabilizar no fluxo de caixa',
  'Dinheiro',
  'PIX',
  'Débito',
  'Crédito',
  'Transferência'
];

const CONTAS = ['Principal', 'Secundária', 'Poupança', 'Investimento'];

export default function CompraBonificada() {
  const { usuario } = useAuth();
  const [compras, setCompras] = useState<CompraBonificada[]>([]);
  const [parceiros, setParceiros] = useState<Parceiro[]>([]);
  const [programas, setProgramas] = useState<Programa[]>([]);
  const [lojas, setLojas] = useState<Loja[]>([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<CompraBonificada | null>(null);
  const [saldoAtual, setSaldoAtual] = useState<number | null>(null);
  const [custoMedio, setCustoMedio] = useState<number | null>(null);
  const [formData, setFormData] = useState<Partial<CompraBonificada>>({
    data_compra: new Date().toISOString().split('T')[0],
    recebimento_pontos: new Date().toISOString().split('T')[0],
    destino: 'Uso próprio',
    tipo_pontos_real: 'Pontos',
    valor_produto: 0,
    frete: 0,
    seguro_protecao: 0,
    valor_venda: 0,
    custo_total: 0,
    parcelas: 1,
    quantidade_pontos: 0,
  });

  const [dialogConfig, setDialogConfig] = useState<{
    isOpen: boolean;
    type: 'info' | 'warning' | 'error' | 'success' | 'confirm';
    title: string;
    message: string;
    onConfirm?: () => void;
  }>({
    isOpen: false,
    type: 'info',
    title: '',
    message: ''
  });

  useEffect(() => {
    fetchData();
  }, []);

  useEffect(() => {
    calcularCustoTotal();
  }, [formData.valor_produto, formData.frete, formData.seguro_protecao, formData.valor_venda]);

  useEffect(() => {
    calcularValorMilheiro();
  }, [formData.custo_total, formData.quantidade_pontos]);

  useEffect(() => {
    if (formData.parceiro_id && formData.programa_id) {
      buscarSaldoECusto(formData.parceiro_id, formData.programa_id);
    }
  }, [formData.parceiro_id, formData.programa_id]);

  const fetchData = async () => {
    try {
      setLoading(true);
      const [comprasRes, parceirosRes, programasRes, lojasRes] = await Promise.all([
        supabase.from('compra_bonificada').select('*').order('data_compra', { ascending: false }),
        supabase.from('parceiros').select('id, nome_parceiro').order('nome_parceiro'),
        supabase.from('programas_fidelidade').select('id, nome').order('nome'),
        supabase.from('lojas').select('id, nome').order('nome')
      ]);

      if (comprasRes.data) setCompras(comprasRes.data);
      if (parceirosRes.data) setParceiros(parceirosRes.data);
      if (programasRes.data) setProgramas(programasRes.data);
      if (lojasRes.data) setLojas(lojasRes.data);
    } catch (error) {
      console.error('Erro ao buscar dados:', error);
    } finally {
      setLoading(false);
    }
  };

  const buscarSaldoECusto = async (parceiroId: string, programaId: string) => {
    try {
      const { data, error } = await supabase
        .rpc('calcular_saldo_parceiro_programa', {
          p_parceiro_id: parceiroId,
          p_programa_id: programaId
        });

      if (error) {
        console.error('Erro ao calcular saldo:', error);
        setSaldoAtual(null);
        setCustoMedio(null);
        return;
      }

      if (data && data.length > 0) {
        setSaldoAtual(Number(data[0].saldo) || 0);
        setCustoMedio(Number(data[0].custo_medio) || 0);
      } else {
        setSaldoAtual(0);
        setCustoMedio(0);
      }
    } catch (error) {
      console.error('Erro ao buscar saldo:', error);
      setSaldoAtual(null);
      setCustoMedio(null);
    }
  };

  const calcularCustoTotal = () => {
    const valorProduto = Number(formData.valor_produto) || 0;
    const frete = Number(formData.frete) || 0;
    const seguroProtecao = Number(formData.seguro_protecao) || 0;
    const valorVenda = Number(formData.valor_venda) || 0;

    const custoTotal = valorProduto + frete - seguroProtecao - valorVenda;
    setFormData(prev => ({ ...prev, custo_total: Number(custoTotal.toFixed(2)) }));
  };

  const calcularValorMilheiro = () => {
    const custoTotal = Number(formData.custo_total) || 0;
    const quantidadePontos = Number(formData.quantidade_pontos) || 0;

    if (quantidadePontos > 0) {
      const valorMilheiro = (custoTotal / quantidadePontos) * 1000;
      setFormData(prev => ({ ...prev, valor_milheiro: Number(valorMilheiro.toFixed(4)) }));
    } else {
      setFormData(prev => ({ ...prev, valor_milheiro: 0 }));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!formData.parceiro_id || !formData.programa_id || !formData.produto || !formData.quantidade_pontos) {
      setDialogConfig({
        isOpen: true,
        type: 'warning',
        title: 'Campos Obrigatórios',
        message: 'Por favor, preencha todos os campos obrigatórios.'
      });
      return;
    }

    try {
      const dataToSave = {
        ...formData,
        updated_at: new Date().toISOString()
      };

      if (editingItem) {
        const { error } = await supabase
          .from('compra_bonificada')
          .update(dataToSave)
          .eq('id', editingItem.id);
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from('compra_bonificada')
          .insert([dataToSave]);
        if (error) throw error;
      }

      setIsModalOpen(false);
      setEditingItem(null);
      setFormData({
        data_compra: new Date().toISOString().split('T')[0],
        recebimento_pontos: new Date().toISOString().split('T')[0],
        destino: 'Uso próprio',
        tipo_pontos_real: 'Pontos',
        valor_produto: 0,
        frete: 0,
        seguro_protecao: 0,
        valor_venda: 0,
        custo_total: 0,
        parcelas: 1,
        quantidade_pontos: 0,
      });
      setSaldoAtual(null);
      setCustoMedio(null);
      fetchData();
    } catch (error: any) {
      console.error('Erro ao salvar:', error);
      setDialogConfig({
        isOpen: true,
        type: 'error',
        title: 'Erro ao Salvar',
        message: error.message || 'Ocorreu um erro ao salvar o registro.'
      });
    }
  };

  const handleEdit = (item: CompraBonificada) => {
    setEditingItem(item);
    setFormData(item);
    setIsModalOpen(true);
  };

  const handleDelete = async (id: string) => {
    setDialogConfig({
      isOpen: true,
      type: 'warning',
      title: 'Confirmar Exclusão',
      message: 'Tem certeza que deseja excluir este registro?\n\nEsta ação não pode ser desfeita.',
      onConfirm: async () => {
        try {
          const { error } = await supabase
            .from('compra_bonificada')
            .delete()
            .eq('id', id);

          if (error) throw error;
          fetchData();
        } catch (error: any) {
          setDialogConfig({
            isOpen: true,
            type: 'error',
            title: 'Erro ao Excluir',
            message: error.message || 'Ocorreu um erro ao excluir o registro.'
          });
        }
      }
    });
  };

  const getParceiroNome = (id: string) => {
    return parceiros.find(p => p.id === id)?.nome_parceiro || '-';
  };

  const getProgramaNome = (id: string) => {
    return programas.find(p => p.id === id)?.nome || '-';
  };

  const getLojaNome = (id?: string) => {
    if (!id) return '-';
    return lojas.find(l => l.id === id)?.nome || '-';
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-green-600"></div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-green-100 rounded-lg">
            <Gift className="w-6 h-6 text-green-600" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-slate-800">Compra Bonificada</h1>
            <p className="text-sm text-slate-600">Gerencie as compras com bonificação de pontos</p>
          </div>
        </div>
        <button
          onClick={() => {
            setEditingItem(null);
            setFormData({
              data_compra: new Date().toISOString().split('T')[0],
              recebimento_pontos: new Date().toISOString().split('T')[0],
              destino: 'Uso próprio',
              tipo_pontos_real: 'Pontos',
              valor_produto: 0,
              frete: 0,
              seguro_protecao: 0,
              valor_venda: 0,
              custo_total: 0,
              parcelas: 1,
              quantidade_pontos: 0,
            });
            setSaldoAtual(null);
            setCustoMedio(null);
            setIsModalOpen(true);
          }}
          className="flex items-center gap-2 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors"
        >
          <Plus className="w-5 h-5" />
          Nova Compra Bonificada
        </button>
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto max-w-full">
          <table className="w-full min-w-[1200px]">
            <thead className="bg-slate-50 border-b border-slate-200">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider whitespace-nowrap">Parceiro</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider whitespace-nowrap">Programa</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider whitespace-nowrap">Data Compra</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider whitespace-nowrap">Produto</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider whitespace-nowrap">Pontos</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider whitespace-nowrap">Custo Total</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider whitespace-nowrap">Valor Milheiro</th>
                <th className="px-6 py-3 text-right text-xs font-medium text-slate-500 uppercase tracking-wider whitespace-nowrap">Ações</th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-slate-200">
              {compras.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-6 py-12 text-center text-slate-500">
                    <Gift className="w-12 h-12 mx-auto mb-3 text-slate-300" />
                    <p className="text-sm">Nenhuma compra bonificada cadastrada</p>
                  </td>
                </tr>
              ) : (
                compras.map((compra) => (
                  <tr key={compra.id} className="hover:bg-slate-50">
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-900">{getParceiroNome(compra.parceiro_id)}</td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-900">{getProgramaNome(compra.programa_id)}</td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-900">{formatDate(compra.data_compra)}</td>
                    <td className="px-6 py-4 text-sm text-slate-900">{compra.produto}</td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-900">{compra.quantidade_pontos?.toLocaleString('pt-BR')}</td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-900">{formatCurrency(compra.custo_total)}</td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-900">{formatCurrency(compra.valor_milheiro || 0)}</td>
                    <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                      <button
                        onClick={() => handleEdit(compra)}
                        className="text-blue-600 hover:text-blue-900 mr-3"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => handleDelete(compra.id)}
                        className="text-red-600 hover:text-red-900"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Modal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} title={editingItem ? 'Editar Compra Bonificada' : 'Nova Compra Bonificada'}>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Parceiro <span className="text-red-500">*</span>
              </label>
              <select
                required
                value={formData.parceiro_id || ''}
                onChange={(e) => setFormData({ ...formData, parceiro_id: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-green-500"
              >
                <option value="">Selecione</option>
                {parceiros.map((p) => (
                  <option key={p.id} value={p.id}>{p.nome_parceiro}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Programa <span className="text-red-500">*</span>
              </label>
              <select
                required
                value={formData.programa_id || ''}
                onChange={(e) => setFormData({ ...formData, programa_id: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-green-500"
              >
                <option value="">Selecione</option>
                {programas.map((p) => (
                  <option key={p.id} value={p.id}>{p.nome}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Saldo Atual</label>
              <input
                type="text"
                value={saldoAtual !== null ? saldoAtual.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : ''}
                disabled
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-slate-50"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Custo Médio</label>
              <div className="relative">
                <span className="absolute left-3 top-2 text-slate-500">R$</span>
                <input
                  type="text"
                  value={custoMedio !== null ? custoMedio.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : ''}
                  disabled
                  className="w-full pl-10 pr-3 py-2 border border-slate-300 rounded-lg bg-slate-50"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Data Compra <span className="text-red-500">*</span>
              </label>
              <input
                type="date"
                required
                value={formData.data_compra || ''}
                onChange={(e) => setFormData({ ...formData, data_compra: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-green-500"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Recebimento Produto</label>
              <input
                type="date"
                value={formData.recebimento_produto || ''}
                onChange={(e) => setFormData({ ...formData, recebimento_produto: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-green-500"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Recebimento Pontos <span className="text-red-500">*</span>
              </label>
              <input
                type="date"
                required
                value={formData.recebimento_pontos || ''}
                onChange={(e) => setFormData({ ...formData, recebimento_pontos: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-green-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Produto <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                required
                value={formData.produto || ''}
                onChange={(e) => setFormData({ ...formData, produto: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-green-500"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Loja</label>
              <select
                value={formData.loja_id || ''}
                onChange={(e) => setFormData({ ...formData, loja_id: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-green-500"
              >
                <option value="">Selecione</option>
                {lojas.map((loja) => (
                  <option key={loja.id} value={loja.id}>{loja.nome}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Tipo</label>
              <select
                value={formData.tipo_pontos_real || 'Pontos'}
                onChange={(e) => setFormData({ ...formData, tipo_pontos_real: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-green-500"
              >
                <option value="Pontos">Pontos</option>
                <option value="Moeda Real">Moeda Real</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Pontos/Real</label>
              <input
                type="text"
                value={formData.pontos_real ? formatDecimalInput(String(formData.pontos_real * 100), 2) : ''}
                onChange={(e) => {
                  const value = parseDecimalInput(e.target.value, 2);
                  setFormData({ ...formData, pontos_real: value });
                }}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-green-500"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Destino <span className="text-red-500">*</span>
              </label>
              <select
                required
                value={formData.destino || 'Uso próprio'}
                onChange={(e) => setFormData({ ...formData, destino: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-green-500"
              >
                {DESTINOS.map((destino) => (
                  <option key={destino} value={destino}>{destino}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="bg-red-50 border-2 border-red-200 rounded-lg p-4">
            <h3 className="text-lg font-semibold text-red-700 mb-4">Pagamento</h3>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Valor Produto (-) <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-2 text-slate-500">R$</span>
                  <input
                    type="text"
                    required
                    value={formData.valor_produto ? formatDecimalInput(String(formData.valor_produto * 100), 2) : ''}
                    onChange={(e) => {
                      const value = parseDecimalInput(e.target.value, 2);
                      setFormData({ ...formData, valor_produto: value });
                    }}
                    className="w-full pl-10 pr-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-green-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Frete (-)</label>
                <div className="relative">
                  <span className="absolute left-3 top-2 text-slate-500">R$</span>
                  <input
                    type="text"
                    value={formData.frete ? formatDecimalInput(String(formData.frete * 100), 2) : '0,00'}
                    onChange={(e) => {
                      const value = parseDecimalInput(e.target.value, 2);
                      setFormData({ ...formData, frete: value });
                    }}
                    className="w-full pl-10 pr-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-green-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Seguro Proteção Preço (+)</label>
                <div className="relative">
                  <span className="absolute left-3 top-2 text-slate-500">R$</span>
                  <input
                    type="text"
                    value={formData.seguro_protecao ? formatDecimalInput(String(formData.seguro_protecao * 100), 2) : '0,00'}
                    onChange={(e) => {
                      const value = parseDecimalInput(e.target.value, 2);
                      setFormData({ ...formData, seguro_protecao: value });
                    }}
                    className="w-full pl-10 pr-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-green-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Valor Venda (+)</label>
                <div className="relative">
                  <span className="absolute left-3 top-2 text-slate-500">R$</span>
                  <input
                    type="text"
                    value={formData.valor_venda ? formatDecimalInput(String(formData.valor_venda * 100), 2) : '0,00'}
                    onChange={(e) => {
                      const value = parseDecimalInput(e.target.value, 2);
                      setFormData({ ...formData, valor_venda: value });
                    }}
                    className="w-full pl-10 pr-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-green-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Custo Total <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-2 text-slate-500">R$</span>
                  <input
                    type="text"
                    value={formData.custo_total ? formatDecimalInput(String(formData.custo_total * 100), 2) : '0,00'}
                    disabled
                    className="w-full pl-10 pr-3 py-2 border border-slate-300 rounded-lg bg-slate-50"
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Forma de Pagamento</label>
                <select
                  value={formData.forma_pagamento || ''}
                  onChange={(e) => setFormData({ ...formData, forma_pagamento: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-green-500"
                >
                  <option value="">Selecione</option>
                  {FORMAS_PAGAMENTO.map((forma) => (
                    <option key={forma} value={forma}>{forma}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Conta</label>
                <select
                  value={formData.conta || ''}
                  onChange={(e) => setFormData({ ...formData, conta: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-green-500"
                >
                  <option value="">Selecione</option>
                  {CONTAS.map((conta) => (
                    <option key={conta} value={conta}>{conta}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Parcelas</label>
                <input
                  type="number"
                  min="1"
                  value={formData.parcelas || 1}
                  onChange={(e) => setFormData({ ...formData, parcelas: Number(e.target.value) })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-green-500"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Quantidade Pontos/Milhas <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                required
                value={formData.quantidade_pontos ? formatDecimalInput(String(formData.quantidade_pontos * 100), 2) : ''}
                onChange={(e) => {
                  const value = parseDecimalInput(e.target.value, 2);
                  setFormData({ ...formData, quantidade_pontos: value });
                }}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-green-500"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Valor Milheiro</label>
              <div className="relative">
                <span className="absolute left-3 top-2 text-slate-500">R$</span>
                <input
                  type="text"
                  value={formData.valor_milheiro ? formatDecimalInput(String(formData.valor_milheiro * 10000), 4) : '0,0000'}
                  disabled
                  className="w-full pl-10 pr-3 py-2 border border-slate-300 rounded-lg bg-slate-50"
                />
              </div>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Observação</label>
            <textarea
              value={formData.observacao || ''}
              onChange={(e) => setFormData({ ...formData, observacao: e.target.value })}
              rows={3}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-green-500"
            />
          </div>

          <div className="flex justify-end gap-3 pt-4">
            <button
              type="button"
              onClick={() => setIsModalOpen(false)}
              className="px-4 py-2 text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors"
            >
              Salvar
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={dialogConfig.isOpen}
        onClose={() => setDialogConfig({ ...dialogConfig, isOpen: false })}
        onConfirm={dialogConfig.onConfirm}
        type={dialogConfig.type}
        title={dialogConfig.title}
        message={dialogConfig.message}
      />
    </div>
  );
}
