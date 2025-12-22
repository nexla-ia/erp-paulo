import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { Users, Award, Store, CreditCard, TrendingUp, Package } from 'lucide-react';

type Stats = {
  clientes: number;
  programas: number;
  lojas: number;
  cartoes: number;
  produtos: number;
  usuarios: number;
};

export default function Dashboard() {
  const [stats, setStats] = useState<Stats>({
    clientes: 0,
    programas: 0,
    lojas: 0,
    cartoes: 0,
    produtos: 0,
    usuarios: 0
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadStats();
  }, []);

  const loadStats = async () => {
    try {
      const [clientes, programas, lojas, cartoes, produtos, usuarios] = await Promise.all([
        supabase.from('clientes').select('id', { count: 'exact', head: true }),
        supabase.from('programas_fidelidade').select('id', { count: 'exact', head: true }),
        supabase.from('lojas').select('id', { count: 'exact', head: true }),
        supabase.from('cartoes_credito').select('id', { count: 'exact', head: true }),
        supabase.from('produtos').select('id', { count: 'exact', head: true }),
        supabase.from('usuarios').select('id', { count: 'exact', head: true })
      ]);

      setStats({
        clientes: clientes.count || 0,
        programas: programas.count || 0,
        lojas: lojas.count || 0,
        cartoes: cartoes.count || 0,
        produtos: produtos.count || 0,
        usuarios: usuarios.count || 0
      });
    } catch (error) {
      console.error('Error loading stats:', error);
    } finally {
      setLoading(false);
    }
  };

  const cards = [
    {
      title: 'Clientes',
      value: stats.clientes,
      icon: Users,
      color: 'from-blue-500 to-blue-600',
      bgColor: 'bg-blue-50',
      textColor: 'text-blue-600'
    },
    {
      title: 'Programas de Fidelidade',
      value: stats.programas,
      icon: Award,
      color: 'from-green-500 to-green-600',
      bgColor: 'bg-green-50',
      textColor: 'text-green-600'
    },
    {
      title: 'Lojas',
      value: stats.lojas,
      icon: Store,
      color: 'from-orange-500 to-orange-600',
      bgColor: 'bg-orange-50',
      textColor: 'text-orange-600'
    },
    {
      title: 'Cartões de Crédito',
      value: stats.cartoes,
      icon: CreditCard,
      color: 'from-cyan-500 to-cyan-600',
      bgColor: 'bg-cyan-50',
      textColor: 'text-cyan-600'
    },
    {
      title: 'Produtos',
      value: stats.produtos,
      icon: Package,
      color: 'from-pink-500 to-pink-600',
      bgColor: 'bg-pink-50',
      textColor: 'text-pink-600'
    },
    {
      title: 'Usuários',
      value: stats.usuarios,
      icon: TrendingUp,
      color: 'from-slate-500 to-slate-600',
      bgColor: 'bg-slate-50',
      textColor: 'text-slate-600'
    }
  ];

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  return (
    <div>
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-slate-800 mb-2">Dashboard</h1>
        <p className="text-slate-600">Visão geral do sistema MSA Milhas e Turismo</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {cards.map((card) => (
          <div
            key={card.title}
            className="bg-white rounded-xl shadow-sm border border-slate-200 p-6 hover:shadow-md transition-shadow"
          >
            <div className="flex items-start justify-between mb-4">
              <div className={`${card.bgColor} p-3 rounded-lg`}>
                <card.icon className={`w-6 h-6 ${card.textColor}`} />
              </div>
            </div>
            <h3 className="text-slate-600 text-sm font-medium mb-1">{card.title}</h3>
            <p className="text-3xl font-bold text-slate-800">{card.value}</p>
          </div>
        ))}
      </div>

      <div className="mt-8 bg-white rounded-xl shadow-sm border border-slate-200 p-6">
        <h2 className="text-xl font-bold text-slate-800 mb-4">Bem-vindo ao MSA Milhas ERP</h2>
        <p className="text-slate-600 leading-relaxed">
          Este é o sistema de gestão empresarial da MSA Milhas e Turismo. Use o menu lateral para
          acessar os diferentes módulos de cadastro e gerenciar todas as informações da empresa.
        </p>
      </div>
    </div>
  );
}
