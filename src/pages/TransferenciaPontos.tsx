import { useState, useEffect } from 'react';
import { ArrowRightLeft, Plus, Pencil, Trash2, Info } from 'lucide-react';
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

interface ProgramaClube {
  id: string;
  parceiro_id: string;
  programa_id: string;
  quantidade_pontos: number;
  programas_fidelidade?: {
    nome: string;
  };
}

interface Transferencia {
  id: string;
  parceiro_id: string;
  data_transferencia: string;
  origem_programa_id: string;
  origem_quantidade: number;
  origem_paridade: number;
  realizar_compra_carrinho: boolean;
  realizar_retorno_bumerangue: boolean;
  compra_quantidade?: number;
  compra_valor_total?: number;
  compra_valor_milheiro?: number;
  compra_forma_pagamento?: string;
  compra_conta?: string;
  compra_parcelas?: number;
  bumerangue_bonus_percentual?: number;
  bumerangue_quantidade_bonus?: number;
  bumerangue_data_recebimento?: string;
  destino_programa_id: string;
  destino_quantidade: number;
  destino_data_recebimento: string;
  destino_bonus_percentual?: number;
  destino_quantidade_bonus?: number;
  destino_data_recebimento_bonus?: string;
  observacao?: string;
  created_at: string;
}

const FORMAS_PAGAMENTO = [
  'Não contabilizar no fluxo de caixa',
  'Dinheiro',
  'Cartão de Crédito',
  'Cartão de Débito',
  'PIX',
  'Transferência Bancária',
  'Boleto'
];

export default function TransferenciaPontos() {
  const { usuario } = useAuth();
  const [transferencias, setTransferencias] = useState<Transferencia[]>([]);
  const [parceiros, setParceiros] = useState<Parceiro[]>([]);
  const [programas, setProgramas] = useState<Programa[]>([]);
  const [programasOrigem, setProgramasOrigem] = useState<ProgramaClube[]>([]);
  const [programasDestino, setProgramasDestino] = useState<ProgramaClube[]>([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<Transferencia | null>(null);

  const [origemSaldo, setOrigemSaldo] = useState<number | null>(null);
  const [origemCustoMedio, setOrigemCustoMedio] = useState<number | null>(null);
  const [destinoCustoMedio, setDestinoCustoMedio] = useState<number | null>(null);
  const [origemProgramaClubeId, setOrigemProgramaClubeId] = useState<string | null>(null);
  const [destinoProgramaClubeId, setDestinoProgramaClubeId] = useState<string | null>(null);

  const [formData, setFormData] = useState<Partial<Transferencia>>({
    data_transferencia: new Date().toISOString().split('T')[0],
    origem_paridade: 1,
    realizar_compra_carrinho: false,
    realizar_retorno_bumerangue: false,
    compra_parcelas: 1,
    destino_data_recebimento: new Date().toISOString().split('T')[0],
    destino_bonus_percentual: 0,
    bumerangue_bonus_percentual: 0,
    origem_quantidade: 0,
    destino_quantidade: 0,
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
    if (formData.parceiro_id) {
      buscarProgramasParceiro(formData.parceiro_id);
    } else {
      setProgramasOrigem([]);
      setProgramasDestino([]);
      setOrigemSaldo(null);
      setOrigemCustoMedio(null);
      setDestinoCustoMedio(null);
    }
  }, [formData.parceiro_id]);

  useEffect(() => {
    if (formData.origem_programa_id && formData.parceiro_id) {
      buscarSaldoOrigem(formData.parceiro_id, formData.origem_programa_id);
    }
  }, [formData.origem_programa_id, formData.parceiro_id]);

  useEffect(() => {
    if (formData.destino_programa_id && formData.parceiro_id) {
      buscarCustoMedioDestino(formData.parceiro_id, formData.destino_programa_id);
    }
  }, [formData.destino_programa_id, formData.parceiro_id]);

  useEffect(() => {
    calcularDestinoQuantidade();
  }, [formData.origem_quantidade, formData.origem_paridade]);

  useEffect(() => {
    if (formData.realizar_compra_carrinho) {
      calcularCustoMedioFinal();
    }
  }, [formData.compra_quantidade, formData.compra_valor_total, origemSaldo, origemCustoMedio]);

  useEffect(() => {
    if (formData.destino_bonus_percentual) {
      calcularDestinoBonus();
    }
  }, [formData.destino_quantidade, formData.destino_bonus_percentual]);

  useEffect(() => {
    if (formData.bumerangue_bonus_percentual) {
      calcularBumerangueBonus();
    }
  }, [formData.origem_quantidade, formData.bumerangue_bonus_percentual]);

  const fetchData = async () => {
    try {
      setLoading(true);

      const [transferenciasRes, parceirosRes, programasRes] = await Promise.all([
        supabase
          .from('transferencia_pontos')
          .select('*')
          .order('data_transferencia', { ascending: false }),
        supabase
          .from('parceiros')
          .select('id, nome_parceiro')
          .order('nome_parceiro'),
        supabase
          .from('programas_fidelidade')
          .select('id, nome')
          .order('nome')
      ]);

      if (transferenciasRes.data) setTransferencias(transferenciasRes.data);
      if (parceirosRes.data) setParceiros(parceirosRes.data);
      if (programasRes.data) setProgramas(programasRes.data);
    } catch (error) {
      console.error('Erro ao carregar dados:', error);
    } finally {
      setLoading(false);
    }
  };

  const buscarProgramasParceiro = async (parceiroId: string) => {
    try {
      const { data } = await supabase
        .from('programas_clubes')
        .select(`
          id,
          parceiro_id,
          programa_id,
          quantidade_pontos,
          programas_fidelidade:programa_id (
            nome
          )
        `)
        .eq('parceiro_id', parceiroId);

      if (data) {
        setProgramasOrigem(data as any);
        setProgramasDestino(data as any);
      } else {
        setProgramasOrigem([]);
        setProgramasDestino([]);
      }
    } catch (error) {
      console.error('Erro ao buscar programas do parceiro:', error);
      setProgramasOrigem([]);
      setProgramasDestino([]);
    }
  };

  const buscarSaldoOrigem = async (parceiroId: string, programaId: string) => {
    try {
      const [estoqueData, programaClubeData] = await Promise.all([
        supabase
          .from('estoque_pontos')
          .select('saldo_atual, custo_medio')
          .eq('parceiro_id', parceiroId)
          .eq('programa_id', programaId)
          .maybeSingle(),
        supabase
          .from('programas_clubes')
          .select('id')
          .eq('parceiro_id', parceiroId)
          .eq('programa_id', programaId)
          .maybeSingle()
      ]);

      if (estoqueData.data) {
        setOrigemSaldo(Number(estoqueData.data.saldo_atual) || 0);
        setOrigemCustoMedio(Number(estoqueData.data.custo_medio) || 0);
      } else {
        setOrigemSaldo(0);
        setOrigemCustoMedio(0);
      }

      if (programaClubeData.data) {
        setOrigemProgramaClubeId(programaClubeData.data.id);
      } else {
        setOrigemProgramaClubeId(null);
      }
    } catch (error) {
      console.error('Erro ao buscar saldo:', error);
      setOrigemSaldo(0);
      setOrigemProgramaClubeId(null);
      setOrigemCustoMedio(0);
    }
  };

  const buscarCustoMedioDestino = async (parceiroId: string, programaId: string) => {
    try {
      const [estoqueData, programaClubeData] = await Promise.all([
        supabase
          .from('estoque_pontos')
          .select('custo_medio')
          .eq('parceiro_id', parceiroId)
          .eq('programa_id', programaId)
          .maybeSingle(),
        supabase
          .from('programas_clubes')
          .select('id')
          .eq('parceiro_id', parceiroId)
          .eq('programa_id', programaId)
          .maybeSingle()
      ]);

      if (estoqueData.data) {
        setDestinoCustoMedio(Number(estoqueData.data.custo_medio) || 0);
      } else {
        setDestinoCustoMedio(0);
      }

      if (programaClubeData.data) {
        setDestinoProgramaClubeId(programaClubeData.data.id);
      } else {
        setDestinoProgramaClubeId(null);
      }
    } catch (error) {
      console.error('Erro ao buscar custo médio destino:', error);
      setDestinoCustoMedio(0);
      setDestinoProgramaClubeId(null);
    }
  };

  const calcularDestinoQuantidade = () => {
    const quantidade = Number(formData.origem_quantidade) || 0;
    const paridade = Number(formData.origem_paridade) || 1;
    const destinoQtd = quantidade / paridade;
    setFormData(prev => ({ ...prev, destino_quantidade: Number(destinoQtd.toFixed(2)) }));
  };

  const calcularCustoMedioFinal = () => {
    const compraQtd = Number(formData.compra_quantidade) || 0;
    const compraValor = Number(formData.compra_valor_total) || 0;
    const saldoAtual = origemSaldo || 0;
    const custoMedioAtual = origemCustoMedio || 0;

    if (compraQtd > 0) {
      const valorMilheiro = (compraValor / compraQtd) * 1000;
      setFormData(prev => ({ ...prev, compra_valor_milheiro: Number(valorMilheiro.toFixed(4)) }));

      const custoTotalAcumulado = (saldoAtual * custoMedioAtual / 1000) + compraValor;
      const saldoTotal = saldoAtual + compraQtd;
      const custoMedioFinal = saldoTotal > 0 ? (custoTotalAcumulado / saldoTotal) * 1000 : 0;

      // Store in a temp variable for display only - não salva no formData
    }
  };

  const calcularDestinoBonus = () => {
    const destinoQtd = Number(formData.destino_quantidade) || 0;
    const bonusPerc = Number(formData.destino_bonus_percentual) || 0;
    const bonusQtd = (destinoQtd * bonusPerc) / 100;
    setFormData(prev => ({ ...prev, destino_quantidade_bonus: Number(bonusQtd.toFixed(2)) }));
  };

  const calcularBumerangueBonus = () => {
    const origemQtd = Number(formData.origem_quantidade) || 0;
    const bonusPerc = Number(formData.bumerangue_bonus_percentual) || 0;
    const bonusQtd = (origemQtd * bonusPerc) / 100;
    setFormData(prev => ({ ...prev, bumerangue_quantidade_bonus: Number(bonusQtd.toFixed(2)) }));
  };

  const formatDecimalInput = (value: string, decimals: number = 2): string => {
    const numValue = parseFloat(value) / Math.pow(10, decimals);
    return numValue.toLocaleString('pt-BR', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
  };

  const parseDecimalInput = (value: string, decimals: number = 2): number => {
    const cleanValue = value.replace(/\./g, '').replace(',', '.');
    const numValue = parseFloat(cleanValue) || 0;
    return numValue;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!formData.parceiro_id || !formData.origem_programa_id || !formData.destino_programa_id) {
      setDialogConfig({
        isOpen: true,
        type: 'warning',
        title: 'Campos Obrigatórios',
        message: 'Por favor, preencha todos os campos obrigatórios.'
      });
      return;
    }

    if (!origemProgramaClubeId || !destinoProgramaClubeId) {
      setDialogConfig({
        isOpen: true,
        type: 'error',
        title: 'Erro',
        message: 'Parceiro não está vinculado aos programas selecionados.'
      });
      return;
    }

    const quantidadeOrigem = Number(formData.origem_quantidade) || 0;
    const saldoOrigem = origemSaldo || 0;

    if (quantidadeOrigem > saldoOrigem) {
      setDialogConfig({
        isOpen: true,
        type: 'error',
        title: 'Saldo Insuficiente',
        message: `Saldo insuficiente no programa de origem. Disponível: ${saldoOrigem.toLocaleString('pt-BR')}`
      });
      return;
    }

    try {
      const dataToSave = {
        ...formData,
        created_by: usuario?.id,
        updated_at: new Date().toISOString()
      };

      if (editingItem) {
        const { error } = await supabase
          .from('transferencia_pontos')
          .update(dataToSave)
          .eq('id', editingItem.id);
        if (error) throw error;
      } else {
        const { error: insertError } = await supabase
          .from('transferencia_pontos')
          .insert([dataToSave]);
        if (insertError) throw insertError;

        const quantidadeDestino = Number(formData.destino_quantidade) || 0;
        const quantidadeBonusDestino = Number(formData.destino_quantidade_bonus) || 0;
        const totalDestino = quantidadeDestino + quantidadeBonusDestino;

        const { data: origemAtual } = await supabase
          .from('estoque_pontos')
          .select('saldo_atual')
          .eq('parceiro_id', formData.parceiro_id)
          .eq('programa_id', formData.origem_programa_id)
          .maybeSingle();

        const novoSaldoOrigem = (Number(origemAtual?.saldo_atual) || 0) - quantidadeOrigem;

        const { error: updateOrigemError } = await supabase
          .from('estoque_pontos')
          .update({
            saldo_atual: novoSaldoOrigem,
            updated_at: new Date().toISOString()
          })
          .eq('parceiro_id', formData.parceiro_id)
          .eq('programa_id', formData.origem_programa_id);

        if (updateOrigemError) throw updateOrigemError;

        const { data: destinoAtual } = await supabase
          .from('estoque_pontos')
          .select('saldo_atual')
          .eq('parceiro_id', formData.parceiro_id)
          .eq('programa_id', formData.destino_programa_id)
          .maybeSingle();

        const novoSaldoDestino = (Number(destinoAtual?.saldo_atual) || 0) + totalDestino;

        const { error: updateDestinoError } = await supabase
          .from('estoque_pontos')
          .update({
            saldo_atual: novoSaldoDestino,
            updated_at: new Date().toISOString()
          })
          .eq('parceiro_id', formData.parceiro_id)
          .eq('programa_id', formData.destino_programa_id);

        if (updateDestinoError) throw updateDestinoError;
      }

      setIsModalOpen(false);
      setEditingItem(null);
      setFormData({
        data_transferencia: new Date().toISOString().split('T')[0],
        origem_paridade: 1,
        realizar_compra_carrinho: false,
        realizar_retorno_bumerangue: false,
        compra_parcelas: 1,
        destino_data_recebimento: new Date().toISOString().split('T')[0],
        destino_bonus_percentual: 0,
        bumerangue_bonus_percentual: 0,
        origem_quantidade: 0,
        destino_quantidade: 0,
      });
      setOrigemSaldo(null);
      setOrigemCustoMedio(null);
      setDestinoCustoMedio(null);
      setOrigemProgramaClubeId(null);
      setDestinoProgramaClubeId(null);
      setProgramasOrigem([]);
      setProgramasDestino([]);
      fetchData();

      setDialogConfig({
        isOpen: true,
        type: 'success',
        title: 'Sucesso',
        message: editingItem ? 'Transferência atualizada com sucesso!' : 'Transferência criada com sucesso!'
      });
    } catch (error: any) {
      console.error('Erro ao salvar:', error);
      setDialogConfig({
        isOpen: true,
        type: 'error',
        title: 'Erro',
        message: error.message || 'Erro ao salvar transferência.'
      });
    }
  };

  const handleEdit = (item: Transferencia) => {
    setEditingItem(item);
    setFormData(item);
    setIsModalOpen(true);
  };

  const handleDelete = async (id: string) => {
    setDialogConfig({
      isOpen: true,
      type: 'confirm',
      title: 'Confirmar Exclusão',
      message: 'Tem certeza que deseja excluir esta transferência?',
      onConfirm: async () => {
        try {
          const { error } = await supabase
            .from('transferencia_pontos')
            .delete()
            .eq('id', id);

          if (error) throw error;

          fetchData();
          setDialogConfig({
            isOpen: true,
            type: 'success',
            title: 'Sucesso',
            message: 'Transferência excluída com sucesso!'
          });
        } catch (error: any) {
          console.error('Erro ao excluir:', error);
          setDialogConfig({
            isOpen: true,
            type: 'error',
            title: 'Erro',
            message: error.message || 'Erro ao excluir transferência.'
          });
        }
      }
    });
  };

  const getParceiroNome = (id?: string) => {
    return parceiros.find(p => p.id === id)?.nome_parceiro || '-';
  };

  const getProgramaNome = (id?: string) => {
    return programas.find(p => p.id === id)?.nome || '-';
  };

  const calcularQuantidadeTotal = () => {
    const destinoQtd = Number(formData.destino_quantidade) || 0;
    const bonusQtd = Number(formData.destino_quantidade_bonus) || 0;
    return destinoQtd + bonusQtd;
  };

  const getCustoMedioFinalCalculado = () => {
    const compraQtd = Number(formData.compra_quantidade) || 0;
    const compraValor = Number(formData.compra_valor_total) || 0;
    const saldoAtual = origemSaldo || 0;
    const custoMedioAtual = origemCustoMedio || 0;

    if (compraQtd > 0) {
      const custoTotalAcumulado = (saldoAtual * custoMedioAtual / 1000) + compraValor;
      const saldoTotal = saldoAtual + compraQtd;
      return saldoTotal > 0 ? (custoTotalAcumulado / saldoTotal) * 1000 : 0;
    }
    return 0;
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-slate-600">Carregando...</div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-amber-100 rounded-lg">
            <ArrowRightLeft className="w-6 h-6 text-amber-600" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-slate-800">Transferência de Pontos/Milhas</h1>
            <p className="text-sm text-slate-600">Gerencie as transferências de pontos e milhas</p>
          </div>
        </div>
        <button
          onClick={() => {
            setEditingItem(null);
            setFormData({
              data_transferencia: new Date().toISOString().split('T')[0],
              origem_paridade: 1,
              realizar_compra_carrinho: false,
              realizar_retorno_bumerangue: false,
              compra_parcelas: 1,
              destino_data_recebimento: new Date().toISOString().split('T')[0],
              destino_bonus_percentual: 0,
              bumerangue_bonus_percentual: 0,
              origem_quantidade: 0,
              destino_quantidade: 0,
            });
            setOrigemSaldo(null);
            setOrigemCustoMedio(null);
            setDestinoCustoMedio(null);
            setOrigemProgramaClubeId(null);
            setDestinoProgramaClubeId(null);
            setProgramasOrigem([]);
            setProgramasDestino([]);
            setIsModalOpen(true);
          }}
          className="flex items-center gap-2 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors"
        >
          <Plus className="w-5 h-5" />
          Nova Transferência
        </button>
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto max-w-full">
          <table className="w-full min-w-[1400px]">
            <thead className="bg-slate-50 border-b border-slate-200">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider whitespace-nowrap">Parceiro</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider whitespace-nowrap">Data</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider whitespace-nowrap">Origem</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider whitespace-nowrap">Qtd Origem</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider whitespace-nowrap">Destino</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider whitespace-nowrap">Qtd Destino</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider whitespace-nowrap">Paridade</th>
                <th className="px-6 py-3 text-right text-xs font-medium text-slate-500 uppercase tracking-wider whitespace-nowrap">Ações</th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-slate-200">
              {transferencias.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-6 py-12 text-center text-slate-500">
                    <ArrowRightLeft className="w-12 h-12 mx-auto mb-3 text-slate-300" />
                    <p className="text-sm">Nenhuma transferência cadastrada</p>
                  </td>
                </tr>
              ) : (
                transferencias.map((trans) => (
                  <tr key={trans.id} className="hover:bg-slate-50">
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-900">{getParceiroNome(trans.parceiro_id)}</td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-900">{formatDate(trans.data_transferencia)}</td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-900">{getProgramaNome(trans.origem_programa_id)}</td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-900">{trans.origem_quantidade?.toLocaleString('pt-BR')}</td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-900">{getProgramaNome(trans.destino_programa_id)}</td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-900">{trans.destino_quantidade?.toLocaleString('pt-BR')}</td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-900">1:{trans.origem_paridade}</td>
                    <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                      <button
                        onClick={() => handleEdit(trans)}
                        className="text-blue-600 hover:text-blue-900 mr-3"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => handleDelete(trans.id)}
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

      <Modal
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false);
          setEditingItem(null);
        }}
        title={
          <div className="flex items-center gap-2">
            <Info className="w-5 h-5 text-blue-600" />
            {editingItem ? 'Editar Transferência' : 'Nova Transferência'}
          </div>
        }
        size="large"
      >
        <form onSubmit={handleSubmit} className="space-y-8">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Parceiro <span className="text-red-500">*</span>
              </label>
              <select
                required
                value={formData.parceiro_id || ''}
                onChange={(e) => setFormData({ ...formData, parceiro_id: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="">Selecione</option>
                {parceiros.map((p) => (
                  <option key={p.id} value={p.id}>{p.nome_parceiro}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Data <span className="text-red-500">*</span>
              </label>
              <input
                type="date"
                required
                value={formData.data_transferencia || ''}
                onChange={(e) => setFormData({ ...formData, data_transferencia: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          {/* ORIGEM */}
          <div className="bg-red-50 border border-red-200 rounded-lg p-4">
            <h3 className="text-lg font-semibold text-red-700 mb-4">Origem</h3>

            <div className="grid grid-cols-1 md:grid-cols-5 gap-4 mb-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Programa <span className="text-red-500">*</span>
                </label>
                <select
                  required
                  value={formData.origem_programa_id || ''}
                  onChange={(e) => setFormData({ ...formData, origem_programa_id: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  disabled={!formData.parceiro_id || programasOrigem.length === 0}
                >
                  <option value="">Selecione</option>
                  {programasOrigem.map((pc) => (
                    <option key={pc.programa_id} value={pc.programa_id}>
                      {pc.programas_fidelidade?.nome || 'N/A'}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Quantidade <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={formData.origem_quantidade ? formData.origem_quantidade.toLocaleString('pt-BR') : '0'}
                  onChange={(e) => {
                    const value = parseDecimalInput(e.target.value, 0);
                    setFormData({ ...formData, origem_quantidade: value });
                  }}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Paridade <span className="text-red-500">*</span>
                </label>
                <div className="flex items-center gap-2">
                  <span className="text-sm text-slate-600">1 :</span>
                  <input
                    type="text"
                    required
                    value={formData.origem_paridade ? formData.origem_paridade.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) : '1'}
                    onChange={(e) => {
                      const value = parseDecimalInput(e.target.value, 1);
                      setFormData({ ...formData, origem_paridade: value });
                    }}
                    className="flex-1 px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Saldo Atual</label>
                <input
                  type="text"
                  value={origemSaldo !== null ? origemSaldo.toLocaleString('pt-BR') : '0'}
                  disabled
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-slate-100 text-slate-600"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Custo Médio</label>
                <div className="relative">
                  <span className="absolute left-3 top-2 text-slate-500">R$</span>
                  <input
                    type="text"
                    value={origemCustoMedio !== null ? formatCurrency(origemCustoMedio / 1000) : formatCurrency(0)}
                    disabled
                    className="w-full pl-10 pr-3 py-2 border border-slate-300 rounded-lg bg-slate-100 text-slate-600"
                  />
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-3">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={formData.realizar_compra_carrinho || false}
                  onChange={(e) => setFormData({ ...formData, realizar_compra_carrinho: e.target.checked })}
                  className="w-5 h-5 text-blue-600 rounded focus:ring-2 focus:ring-blue-500"
                />
                <span className="text-sm text-slate-700">Realizar compra no carrinho</span>
              </label>

              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={formData.realizar_retorno_bumerangue || false}
                  onChange={(e) => setFormData({ ...formData, realizar_retorno_bumerangue: e.target.checked })}
                  className="w-5 h-5 text-blue-600 rounded focus:ring-2 focus:ring-blue-500"
                />
                <span className="text-sm text-slate-700">Realizar retorno de pontos para conta origem (Bumerangue)</span>
              </label>
            </div>
          </div>

          {/* COMPRA NO CARRINHO */}
          {formData.realizar_compra_carrinho && (
            <div className="bg-red-50 border border-red-200 rounded-lg p-4">
              <h3 className="text-lg font-semibold text-red-700 mb-4">Pagamento Compra no Carrinho</h3>

              <div className="bg-yellow-100 border border-yellow-300 rounded-lg p-3 mb-4 flex items-start gap-2">
                <Info className="w-5 h-5 text-yellow-700 flex-shrink-0 mt-0.5" />
                <p className="text-sm text-yellow-800">
                  <strong>Atenção:</strong> As milhas compradas no carrinho serão primeiramente adicionadas em sua conta, recalculando seu custo médio, para depois serem transferidas já com o novo custo médio.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Quantidade <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={formData.compra_quantidade ? formData.compra_quantidade.toLocaleString('pt-BR') : '0'}
                    onChange={(e) => {
                      const value = parseDecimalInput(e.target.value, 0);
                      setFormData({ ...formData, compra_quantidade: value });
                    }}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Valor Total <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <span className="absolute left-3 top-2 text-slate-500">R$</span>
                    <input
                      type="text"
                      value={formData.compra_valor_total ? formatDecimalInput(String(formData.compra_valor_total * 100), 2) : '0,00'}
                      onChange={(e) => {
                        const value = parseDecimalInput(e.target.value, 2);
                        setFormData({ ...formData, compra_valor_total: value });
                      }}
                      className="w-full pl-10 pr-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Valor Milheiro
                  </label>
                  <div className="relative">
                    <span className="absolute left-3 top-2 text-slate-500">R$</span>
                    <input
                      type="text"
                      value={formData.compra_valor_milheiro ? formatCurrency(formData.compra_valor_milheiro / 1000) : formatCurrency(0)}
                      disabled
                      className="w-full pl-10 pr-3 py-2 border border-slate-300 rounded-lg bg-slate-100 text-slate-600"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Custo Médio Final
                  </label>
                  <div className="relative">
                    <span className="absolute left-3 top-2 text-slate-500">R$</span>
                    <input
                      type="text"
                      value={formatCurrency(getCustoMedioFinalCalculado() / 1000)}
                      disabled
                      className="w-full pl-10 pr-3 py-2 border border-slate-300 rounded-lg bg-slate-100 text-slate-600"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Forma de Pagamento</label>
                  <select
                    value={formData.compra_forma_pagamento || ''}
                    onChange={(e) => setFormData({ ...formData, compra_forma_pagamento: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="">Selecione</option>
                    {FORMAS_PAGAMENTO.map((forma) => (
                      <option key={forma} value={forma}>{forma}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Conta</label>
                  <input
                    type="text"
                    value={formData.compra_conta || ''}
                    onChange={(e) => setFormData({ ...formData, compra_conta: e.target.value })}
                    placeholder="Principal"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Parcelas</label>
                  <input
                    type="number"
                    min="1"
                    value={formData.compra_parcelas || 1}
                    onChange={(e) => setFormData({ ...formData, compra_parcelas: parseInt(e.target.value) })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>
            </div>
          )}

          {/* RETORNO BUMERANGUE */}
          {formData.realizar_retorno_bumerangue && (
            <div className="bg-slate-50 border border-slate-200 rounded-lg p-4">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Bônus</label>
                  <div className="relative">
                    <span className="absolute left-3 top-2 text-slate-500">%</span>
                    <input
                      type="text"
                      value={formData.bumerangue_bonus_percentual ? formData.bumerangue_bonus_percentual.toLocaleString('pt-BR') : '0'}
                      onChange={(e) => {
                        const value = parseDecimalInput(e.target.value, 0);
                        setFormData({ ...formData, bumerangue_bonus_percentual: value });
                      }}
                      className="w-full pl-10 pr-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Quantidade Bônus</label>
                  <input
                    type="text"
                    value={formData.bumerangue_quantidade_bonus ? formData.bumerangue_quantidade_bonus.toLocaleString('pt-BR') : '0'}
                    disabled
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-slate-100 text-slate-600"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Recebimento Bônus</label>
                  <input
                    type="date"
                    value={formData.bumerangue_data_recebimento || ''}
                    onChange={(e) => setFormData({ ...formData, bumerangue_data_recebimento: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>
            </div>
          )}

          {/* DESTINO */}
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
            <h3 className="text-lg font-semibold text-blue-700 mb-4">Destino</h3>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Programa <span className="text-red-500">*</span>
                </label>
                <select
                  required
                  value={formData.destino_programa_id || ''}
                  onChange={(e) => setFormData({ ...formData, destino_programa_id: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  disabled={!formData.parceiro_id || programasDestino.length === 0}
                >
                  <option value="">Selecione</option>
                  {programasDestino.map((pc) => (
                    <option key={pc.programa_id} value={pc.programa_id}>
                      {pc.programas_fidelidade?.nome || 'N/A'}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Quantidade</label>
                <input
                  type="text"
                  value={formData.destino_quantidade ? formData.destino_quantidade.toLocaleString('pt-BR') : '0'}
                  disabled
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-slate-100 text-slate-600"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Recebimento Milhas <span className="text-red-500">*</span>
                </label>
                <input
                  type="date"
                  required
                  value={formData.destino_data_recebimento || ''}
                  onChange={(e) => setFormData({ ...formData, destino_data_recebimento: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Bônus</label>
                <div className="relative">
                  <span className="absolute left-3 top-2 text-slate-500">%</span>
                  <input
                    type="text"
                    value={formData.destino_bonus_percentual ? formData.destino_bonus_percentual.toLocaleString('pt-BR') : '0'}
                    onChange={(e) => {
                      const value = parseDecimalInput(e.target.value, 0);
                      setFormData({ ...formData, destino_bonus_percentual: value });
                    }}
                    className="w-full pl-10 pr-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Quantidade Bônus</label>
                <input
                  type="text"
                  value={formData.destino_quantidade_bonus ? formData.destino_quantidade_bonus.toLocaleString('pt-BR') : '0'}
                  disabled
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-slate-100 text-slate-600"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Recebimento Bônus</label>
                <input
                  type="date"
                  value={formData.destino_data_recebimento_bonus || ''}
                  onChange={(e) => setFormData({ ...formData, destino_data_recebimento_bonus: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Quantidade Total</label>
                <input
                  type="text"
                  value={calcularQuantidadeTotal().toLocaleString('pt-BR')}
                  disabled
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-slate-100 text-slate-600"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Custo Médio</label>
                <div className="relative">
                  <span className="absolute left-3 top-2 text-slate-500">R$</span>
                  <input
                    type="text"
                    value={destinoCustoMedio !== null ? formatCurrency(destinoCustoMedio / 1000) : formatCurrency(0)}
                    disabled
                    className="w-full pl-10 pr-3 py-2 border border-slate-300 rounded-lg bg-slate-100 text-slate-600"
                  />
                </div>
              </div>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Observação</label>
            <textarea
              rows={3}
              value={formData.observacao || ''}
              onChange={(e) => setFormData({ ...formData, observacao: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div className="flex gap-3 justify-end">
            <button
              type="button"
              onClick={() => {
                setIsModalOpen(false);
                setEditingItem(null);
              }}
              className="px-4 py-2 text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
            >
              Transferir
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
