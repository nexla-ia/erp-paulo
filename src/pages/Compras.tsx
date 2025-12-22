import { useState, useEffect } from 'react';
import { Plus, Pencil, Trash2, ShoppingCart, Info } from 'lucide-react';
import { supabase } from '../lib/supabase';
import Modal from '../components/Modal';
import ConfirmDialog from '../components/ConfirmDialog';
import { useAuth } from '../contexts/AuthContext';
import { formatCurrency, formatDate } from '../lib/formatters';

interface Parceiro {
  id: string;
  nome_parceiro: string;
}

interface Programa {
  id: string;
  nome: string;
}

interface ClassificacaoContabil {
  id: string;
  classificacao: string;
  descricao: string;
}

interface TipoCompra {
  id: string;
  nome: string;
  ativo: boolean;
}

interface Cartao {
  id: string;
  cartao: string;
  banco_emissor: string;
}

interface BancoEmissor {
  id: string;
  nome_banco: string;
}

interface Compra {
  id: string;
  parceiro_id?: string;
  programa_id?: string;
  tipo: string;
  data_entrada: string;
  pontos_milhas: number;
  bonus?: number;
  total_pontos?: number;
  valor_total?: number;
  valor_milheiro?: number;
  tipo_valor?: 'VT' | 'VM';
  saldo_atual?: number;
  custo_medio?: number;
  data_limite_bonus?: string;
  status?: string;
  forma_pagamento?: string;
  cartao_id?: string;
  conta_bancaria_id?: string;
  quantidade_parcelas?: number;
  classificacao_contabil_id?: string;
  observacao?: string;
  agendar_entrada: boolean;
  agendamento_recorrente: boolean;
  periodicidade?: string;
  quantidade_recorrencia?: number;
  created_at: string;
}

const TIPOS_ENTRADA = [
  'Compra de Pontos/Milhas',
  'Compra Bonificada',
  'Transferência entre Contas',
  'Assinatura de Clube',
  'Intermediação',
  'Bônus Cartão',
  'Ajuste de Saldo'
];

const PERIODICIDADES = [
  'Semanal',
  'Quinzenal',
  'Mensal',
  'Bimestral',
  'Trimestral',
  'Semestral',
  'Anual'
];

export default function Compras() {
  const { usuario } = useAuth();
  const [compras, setCompras] = useState<Compra[]>([]);
  const [parceiros, setParceiros] = useState<Parceiro[]>([]);
  const [programas, setProgramas] = useState<Programa[]>([]);
  const [tiposCompra, setTiposCompra] = useState<TipoCompra[]>([]);
  const [cartoes, setCartoes] = useState<Cartao[]>([]);
  const [bancosEmissores, setBancosEmissores] = useState<BancoEmissor[]>([]);
  const [classificacoesContabeis, setClassificacoesContabeis] = useState<ClassificacaoContabil[]>([]);
  const [classificacaoSearch, setClassificacaoSearch] = useState('');
  const [showClassificacaoDropdown, setShowClassificacaoDropdown] = useState(false);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<Compra | null>(null);
  const [formData, setFormData] = useState<Partial<Compra>>({
    agendar_entrada: false,
    agendamento_recorrente: false,
    tipo_valor: 'VT',
    tipo: 'Compra de Pontos/Milhas',
    data_entrada: new Date().toISOString().split('T')[0],
    pontos_milhas: 0,
    bonus: 0,
    valor_total: 0,
    valor_milheiro: 0,
    quantidade_recorrencia: 1,
    quantidade_parcelas: 1,
    status: 'Pendente',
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
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as HTMLElement;
      if (!target.closest('.classificacao-autocomplete')) {
        setShowClassificacaoDropdown(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    calcularSaldoECusto(formData.parceiro_id, formData.programa_id);
  }, [formData.parceiro_id, formData.programa_id]);

  useEffect(() => {
    if (formData.tipo_valor === 'VT' && formData.valor_total && formData.pontos_milhas && formData.pontos_milhas > 0) {
      const valorMilheiro = (formData.valor_total / formData.pontos_milhas) * 1000;
      setFormData(prev => ({ ...prev, valor_milheiro: Number(valorMilheiro.toFixed(2)) }));
    } else if (formData.tipo_valor === 'VM' && formData.valor_milheiro && formData.pontos_milhas && formData.pontos_milhas > 0) {
      const valorTotal = (formData.valor_milheiro * formData.pontos_milhas) / 1000;
      setFormData(prev => ({ ...prev, valor_total: Number(valorTotal.toFixed(2)) }));
    }
  }, [formData.valor_total, formData.valor_milheiro, formData.pontos_milhas, formData.tipo_valor]);

  const fetchData = async () => {
    try {
      setLoading(true);

      const [comprasRes, parceirosRes, programasRes, tiposCompraRes, cartoesRes, bancosRes, classificacoesRes] = await Promise.all([
        supabase.from('compras').select('*').order('data_entrada', { ascending: false }),
        supabase.from('parceiros').select('id, nome_parceiro').order('nome_parceiro'),
        supabase.from('programas_fidelidade').select('id, nome').order('nome'),
        supabase.from('tipos_compra').select('id, nome, ativo').eq('ativo', true).order('nome'),
        supabase.from('cartoes_credito').select('id, cartao, banco_emissor').order('cartao'),
        supabase.from('contas_bancarias').select('id, nome_banco').order('nome_banco'),
        supabase.from('classificacao_contabil').select('id, classificacao, descricao').order('classificacao')
      ]);

      if (comprasRes.data) setCompras(comprasRes.data);
      if (parceirosRes.data) setParceiros(parceirosRes.data);
      if (programasRes.data) setProgramas(programasRes.data);
      if (tiposCompraRes.data) setTiposCompra(tiposCompraRes.data);
      if (cartoesRes.data) setCartoes(cartoesRes.data as any);
      if (bancosRes.data) setBancosEmissores(bancosRes.data);
      if (classificacoesRes.data) setClassificacoesContabeis(classificacoesRes.data);
    } catch (error) {
      console.error('Erro ao buscar dados:', error);
    } finally {
      setLoading(false);
    }
  };

  const calcularSaldoECusto = async (parceiroId?: string, programaId?: string) => {
    if (!parceiroId || !programaId) {
      setFormData(prev => ({ ...prev, saldo_atual: 0, custo_medio: 0 }));
      return;
    }

    try {
      const { data } = await supabase
        .from('estoque_pontos')
        .select('saldo_atual, custo_medio')
        .eq('parceiro_id', parceiroId)
        .eq('programa_id', programaId)
        .maybeSingle();

      if (data) {
        setFormData(prev => ({
          ...prev,
          saldo_atual: Number(data.saldo_atual) || 0,
          custo_medio: Number(data.custo_medio) || 0
        }));
      } else {
        setFormData(prev => ({ ...prev, saldo_atual: 0, custo_medio: 0 }));
      }
    } catch (error) {
      console.error('Erro ao calcular saldo e custo:', error);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    try {
      const dataToSave = {
        ...formData,
        created_by: usuario?.id,
        updated_at: new Date().toISOString()
      };

      if (editingItem) {
        const { error } = await supabase
          .from('compras')
          .update(dataToSave)
          .eq('id', editingItem.id);
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from('compras')
          .insert([dataToSave]);
        if (error) throw error;
      }

      setIsModalOpen(false);
      setEditingItem(null);
      setFormData({
        agendar_entrada: false,
        agendamento_recorrente: false,
        tipo_valor: 'VT',
        tipo: 'Compra de Pontos/Milhas',
        data_entrada: new Date().toISOString().split('T')[0],
        pontos_milhas: 0,
        bonus: 0,
        valor_total: 0,
        valor_milheiro: 0,
        quantidade_recorrencia: 1,
        quantidade_parcelas: 1,
        status: 'Pendente',
      });
      setClassificacaoSearch('');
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

  const handleEdit = (item: Compra) => {
    setEditingItem(item);
    setFormData(item);
    if (item.classificacao_contabil_id) {
      const classificacao = classificacoesContabeis.find(c => c.id === item.classificacao_contabil_id);
      if (classificacao) {
        setClassificacaoSearch(`${classificacao.classificacao} - ${classificacao.descricao || ''}`);
      }
    }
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
            .from('compras')
            .delete()
            .eq('id', id);

          if (error) throw error;

          setDialogConfig({
            isOpen: true,
            type: 'success',
            title: 'Sucesso',
            message: 'Registro excluído com sucesso!'
          });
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

  const getProgramaNome = (id?: string) => {
    return programas.find(p => p.id === id)?.nome || '-';
  };

  const getParceiroNome = (id?: string) => {
    return parceiros.find(p => p.id === id)?.nome_parceiro || '-';
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-blue-100 rounded-lg">
            <ShoppingCart className="w-6 h-6 text-blue-600" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-slate-800">Compras (Entradas)</h1>
            <p className="text-sm text-slate-600">Gerencie as compras e entradas de pontos/milhas</p>
          </div>
        </div>
        <button
          onClick={() => {
            setEditingItem(null);
            setFormData({
              agendar_entrada: false,
              agendamento_recorrente: false,
              tipo_valor: 'VT',
              tipo: 'Compra de Pontos/Milhas',
              data_entrada: new Date().toISOString().split('T')[0],
              pontos_milhas: 0,
              bonus: 0,
              valor_total: 0,
              valor_milheiro: 0,
              quantidade_recorrencia: 1,
              quantidade_parcelas: 1,
              status: 'Pendente',
            });
            setClassificacaoSearch('');
            setIsModalOpen(true);
          }}
          className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
        >
          <Plus className="w-5 h-5" />
          Nova Compra
        </button>
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-slate-200">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-slate-50 border-b border-slate-200">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">Data</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">Parceiro</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">Programa</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">Tipo</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">Pontos/Milhas</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">Bônus</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">Total Pontos</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">Valor Total</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">Valor Milheiro</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">Status</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">Ações</th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-slate-200">
              {compras.length === 0 ? (
                <tr>
                  <td colSpan={11} className="px-6 py-12 text-center text-slate-500">
                    Nenhum registro encontrado
                  </td>
                </tr>
              ) : (
                compras.map((compra) => (
                  <tr key={compra.id} className="hover:bg-slate-50">
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-900">
                      {formatDate(compra.data_entrada)}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-900">
                      {getParceiroNome(compra.parceiro_id)}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-900">
                      {getProgramaNome(compra.programa_id)}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-900">
                      {compra.tipo}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-900">
                      {compra.pontos_milhas?.toLocaleString('pt-BR')}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-900">
                      {compra.bonus?.toLocaleString('pt-BR') || '0'}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm font-semibold text-slate-900">
                      {compra.total_pontos?.toLocaleString('pt-BR') || '0'}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-900">
                      {formatCurrency(compra.valor_total)}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-900">
                      {formatCurrency(compra.valor_milheiro)}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm">
                      <span className={`px-2 py-1 rounded-full text-xs font-medium ${
                        compra.status === 'Concluído'
                          ? 'bg-green-100 text-green-800'
                          : 'bg-yellow-100 text-yellow-800'
                      }`}>
                        {compra.status || 'Pendente'}
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm font-medium">
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => handleEdit(compra)}
                          className="text-blue-600 hover:text-blue-900"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleDelete(compra.id)}
                          className="text-red-600 hover:text-red-900"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Modal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} title={editingItem ? 'Editar Compra' : 'Nova Compra (Entrada)'}>
        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="md:col-span-1">
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Parceiro <span className="text-red-500">*</span>
              </label>
              <select
                value={formData.parceiro_id || ''}
                onChange={(e) => setFormData({ ...formData, parceiro_id: e.target.value })}
                required
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500"
              >
                <option value="">Selecione um parceiro</option>
                {parceiros.map((p) => (
                  <option key={p.id} value={p.id}>{p.nome_parceiro}</option>
                ))}
              </select>
            </div>

            <div className="md:col-span-1">
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Programa <span className="text-red-500">*</span>
              </label>
              <select
                value={formData.programa_id || ''}
                onChange={(e) => setFormData({ ...formData, programa_id: e.target.value })}
                required
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500"
              >
                <option value="">Selecione</option>
                {programas.map((p) => (
                  <option key={p.id} value={p.id}>{p.nome}</option>
                ))}
              </select>
            </div>

            <div className="md:col-span-1">
              <label className="block text-sm font-medium text-slate-700 mb-1">Saldo Atual</label>
              <input
                type="text"
                value={formData.saldo_atual?.toLocaleString('pt-BR') || '0'}
                disabled
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-slate-100 text-slate-600 cursor-not-allowed"
              />
            </div>

            <div className="md:col-span-1">
              <label className="block text-sm font-medium text-slate-700 mb-1">Custo Médio</label>
              <div className="relative">
                <span className="absolute left-3 top-2 text-slate-500">R$</span>
                <input
                  type="text"
                  value={formData.custo_medio ? formatCurrency(formData.custo_medio).replace('R$', '').trim() : '0,00'}
                  disabled
                  className="w-full pl-10 pr-3 py-2 border border-slate-300 rounded-lg bg-slate-100 text-slate-600 cursor-not-allowed"
                />
              </div>
            </div>
          </div>

          <div className="border-t pt-4">
            <label className="flex items-center gap-2 text-sm font-medium text-slate-700 mb-4 cursor-pointer">
              <input
                type="checkbox"
                checked={formData.agendar_entrada}
                onChange={(e) => setFormData({ ...formData, agendar_entrada: e.target.checked })}
                className="w-5 h-5 text-blue-600 rounded focus:ring-2 focus:ring-blue-500"
              />
              Agendar entrada dos pontos
            </label>

            {formData.agendar_entrada && (
              <div className="ml-7 space-y-4 bg-blue-50 p-4 rounded-lg">
                <label className="flex items-center gap-2 text-sm font-medium text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formData.agendamento_recorrente}
                    onChange={(e) => setFormData({ ...formData, agendamento_recorrente: e.target.checked })}
                    className="w-5 h-5 text-blue-600 rounded focus:ring-2 focus:ring-blue-500"
                  />
                  <span>Agendamento recorrente</span>
                  <Info className="w-4 h-4 text-slate-400" />
                </label>

                {formData.agendamento_recorrente && (
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-1">Periodicidade</label>
                      <select
                        value={formData.periodicidade || ''}
                        onChange={(e) => setFormData({ ...formData, periodicidade: e.target.value })}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                      >
                        <option value="">Selecione</option>
                        {PERIODICIDADES.map((p) => (
                          <option key={p} value={p}>{p}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-1">Quantidade</label>
                      <input
                        type="number"
                        min="1"
                        value={formData.quantidade_recorrencia || 1}
                        onChange={(e) => setFormData({ ...formData, quantidade_recorrencia: Number(e.target.value) })}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                      />
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Tipo <span className="text-red-500">*</span>
              </label>
              <select
                value={formData.tipo || ''}
                onChange={(e) => setFormData({ ...formData, tipo: e.target.value })}
                required
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500"
              >
                <option value="">Selecione</option>
                {tiposCompra.map((tipo) => (
                  <option key={tipo.id} value={tipo.nome}>{tipo.nome}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Entrada <span className="text-red-500">*</span>
              </label>
              <input
                type="date"
                value={formData.data_entrada || ''}
                onChange={(e) => setFormData({ ...formData, data_entrada: e.target.value })}
                required
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Pontos/Milhas <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={formData.pontos_milhas?.toLocaleString('pt-BR') || ''}
                onChange={(e) => {
                  const val = e.target.value.replace(/\D/g, '');
                  setFormData({ ...formData, pontos_milhas: Number(val) });
                }}
                required
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Bônus</label>
              <input
                type="text"
                value={formData.bonus?.toLocaleString('pt-BR') || ''}
                onChange={(e) => {
                  const val = e.target.value.replace(/\D/g, '');
                  setFormData({ ...formData, bonus: Number(val) });
                }}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Total de Pontos</label>
              <input
                type="text"
                value={((formData.pontos_milhas || 0) + (formData.bonus || 0)).toLocaleString('pt-BR')}
                disabled
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-slate-100 text-slate-600 cursor-not-allowed font-semibold"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Data Limite Bônus</label>
              <input
                type="date"
                value={formData.data_limite_bonus || ''}
                onChange={(e) => setFormData({ ...formData, data_limite_bonus: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Status <span className="text-red-500">*</span>
              </label>
              <select
                value={formData.status || 'Pendente'}
                onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                required
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500"
              >
                <option value="Pendente">Pendente</option>
                <option value="Concluído">Concluído</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Forma de Pagamento</label>
              <select
                value={formData.forma_pagamento || ''}
                onChange={(e) => setFormData({
                  ...formData,
                  forma_pagamento: e.target.value,
                  cartao_id: e.target.value !== 'Cartão' ? undefined : formData.cartao_id,
                  conta_bancaria_id: e.target.value !== 'Pix' ? undefined : formData.conta_bancaria_id
                })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500"
              >
                <option value="">Selecione</option>
                <option value="Cartão">Cartão</option>
                <option value="Pix">Pix</option>
              </select>
            </div>

            {formData.forma_pagamento === 'Cartão' && (
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Cartão <span className="text-red-500">*</span>
                </label>
                <select
                  value={formData.cartao_id || ''}
                  onChange={(e) => setFormData({ ...formData, cartao_id: e.target.value })}
                  required={formData.forma_pagamento === 'Cartão'}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                >
                  <option value="">Selecione um cartão</option>
                  {cartoes.map((cartao) => (
                    <option key={cartao.id} value={cartao.id}>
                      {cartao.cartao} - {cartao.banco_emissor}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {formData.forma_pagamento === 'Pix' && (
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Banco Emissor <span className="text-red-500">*</span>
                </label>
                <select
                  value={formData.conta_bancaria_id || ''}
                  onChange={(e) => setFormData({ ...formData, conta_bancaria_id: e.target.value })}
                  required={formData.forma_pagamento === 'Pix'}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                >
                  <option value="">Selecione um banco</option>
                  {bancosEmissores.map((banco) => (
                    <option key={banco.id} value={banco.id}>
                      {banco.nome_banco}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Quantidade de Parcelas</label>
              <input
                type="number"
                min="1"
                value={formData.quantidade_parcelas || 1}
                onChange={(e) => setFormData({ ...formData, quantidade_parcelas: Number(e.target.value) })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4">
            <div className="relative classificacao-autocomplete">
              <label className="block text-sm font-medium text-slate-700 mb-1">Classificação Contábil</label>
              <input
                type="text"
                value={classificacaoSearch}
                onChange={(e) => {
                  setClassificacaoSearch(e.target.value);
                  setShowClassificacaoDropdown(true);
                }}
                onFocus={() => setShowClassificacaoDropdown(true)}
                placeholder="Digite para buscar..."
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500"
              />
              {showClassificacaoDropdown && (
                <div className="absolute z-50 w-full mt-1 bg-white border border-slate-300 rounded-lg shadow-lg max-h-60 overflow-y-auto">
                  {classificacoesContabeis
                    .filter((c) => {
                      const search = classificacaoSearch.toLowerCase();
                      return (
                        c.classificacao.toLowerCase().includes(search) ||
                        (c.descricao && c.descricao.toLowerCase().includes(search))
                      );
                    })
                    .map((c) => (
                      <div
                        key={c.id}
                        onClick={() => {
                          setFormData({ ...formData, classificacao_contabil_id: c.id });
                          setClassificacaoSearch(`${c.classificacao} - ${c.descricao || ''}`);
                          setShowClassificacaoDropdown(false);
                        }}
                        className="px-3 py-2 hover:bg-blue-50 cursor-pointer border-b border-slate-100 last:border-b-0"
                      >
                        <div className="font-medium text-slate-900">{c.classificacao}</div>
                        {c.descricao && <div className="text-sm text-slate-600">{c.descricao}</div>}
                      </div>
                    ))}
                  {classificacoesContabeis.filter((c) => {
                    const search = classificacaoSearch.toLowerCase();
                    return (
                      c.classificacao.toLowerCase().includes(search) ||
                      (c.descricao && c.descricao.toLowerCase().includes(search))
                    );
                  }).length === 0 && (
                    <div className="px-3 py-2 text-slate-500 text-center">Nenhuma classificação encontrada</div>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Valor Total <span className="text-red-500">*</span>
              </label>
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <span className="absolute left-3 top-2 text-slate-500">R$</span>
                  <input
                    type="text"
                    value={formData.valor_total ? formatCurrency(formData.valor_total).replace('R$', '').trim() : ''}
                    onChange={(e) => {
                      const val = e.target.value.replace(/\D/g, '');
                      setFormData({ ...formData, valor_total: Number(val) / 100 });
                    }}
                    disabled={formData.tipo_valor === 'VM'}
                    required
                    className="w-full pl-10 pr-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 disabled:bg-slate-100"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setFormData({ ...formData, tipo_valor: 'VT' })}
                  className={`px-4 py-2 rounded-lg font-medium transition-colors ${
                    formData.tipo_valor === 'VT'
                      ? 'bg-blue-600 text-white'
                      : 'bg-slate-200 text-slate-600 hover:bg-slate-300'
                  }`}
                >
                  VT
                </button>
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Valor Milheiro <span className="text-red-500">*</span>
              </label>
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <span className="absolute left-3 top-2 text-slate-500">R$</span>
                  <input
                    type="text"
                    value={formData.valor_milheiro ? formatCurrency(formData.valor_milheiro).replace('R$', '').trim() : ''}
                    onChange={(e) => {
                      const val = e.target.value.replace(/\D/g, '');
                      setFormData({ ...formData, valor_milheiro: Number(val) / 100 });
                    }}
                    disabled={formData.tipo_valor === 'VT'}
                    required
                    className="w-full pl-10 pr-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 disabled:bg-slate-100"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setFormData({ ...formData, tipo_valor: 'VM' })}
                  className={`px-4 py-2 rounded-lg font-medium transition-colors ${
                    formData.tipo_valor === 'VM'
                      ? 'bg-blue-600 text-white'
                      : 'bg-slate-200 text-slate-600 hover:bg-slate-300'
                  }`}
                >
                  VM
                </button>
              </div>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Observação</label>
            <textarea
              value={formData.observacao || ''}
              onChange={(e) => setFormData({ ...formData, observacao: e.target.value })}
              rows={3}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div className="flex justify-end gap-3 pt-4 border-t">
            <button
              type="button"
              onClick={() => setIsModalOpen(false)}
              className="px-4 py-2 border border-slate-300 rounded-lg text-slate-700 hover:bg-slate-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
            >
              Salvar
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={dialogConfig.isOpen}
        onClose={() => setDialogConfig({ ...dialogConfig, isOpen: false })}
        onConfirm={() => {
          if (dialogConfig.onConfirm) {
            dialogConfig.onConfirm();
          }
          setDialogConfig({ ...dialogConfig, isOpen: false });
        }}
        type={dialogConfig.type}
        title={dialogConfig.title}
        message={dialogConfig.message}
      />
    </div>
  );
}
