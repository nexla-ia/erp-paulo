import { useState } from 'react';
import { Bell, CheckCircle, AlertCircle, Info } from 'lucide-react';

interface Notificacao {
  id: string;
  tipo: 'info' | 'alerta' | 'sucesso';
  titulo: string;
  mensagem: string;
  data: string;
  lida: boolean;
}

export default function Atividades() {
  const [notificacoes] = useState<Notificacao[]>([]);
  const [filtro, setFiltro] = useState<'todas' | 'nao_lidas' | 'lidas'>('todas');

  const notificacoesFiltradas = notificacoes.filter(notif => {
    if (filtro === 'nao_lidas') return !notif.lida;
    if (filtro === 'lidas') return notif.lida;
    return true;
  });

  const getIconeNotificacao = (tipo: string) => {
    switch (tipo) {
      case 'sucesso':
        return <CheckCircle className="w-5 h-5 text-green-500" />;
      case 'alerta':
        return <AlertCircle className="w-5 h-5 text-amber-500" />;
      default:
        return <Info className="w-5 h-5 text-blue-500" />;
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h1 className="text-2xl font-bold text-slate-800">Atividades e Notificações</h1>
        <div className="flex items-center gap-2">
          <Bell className="w-5 h-5 text-slate-600" />
          <span className="text-sm font-medium text-slate-600">
            {notificacoes.filter(n => !n.lida).length} não lidas
          </span>
        </div>
      </div>

      <div className="bg-white rounded-lg shadow p-4">
        <div className="flex gap-2 mb-4">
          <button
            onClick={() => setFiltro('todas')}
            className={`px-4 py-2 rounded-lg transition-colors ${
              filtro === 'todas'
                ? 'bg-blue-600 text-white'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            Todas
          </button>
          <button
            onClick={() => setFiltro('nao_lidas')}
            className={`px-4 py-2 rounded-lg transition-colors ${
              filtro === 'nao_lidas'
                ? 'bg-blue-600 text-white'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            Não Lidas
          </button>
          <button
            onClick={() => setFiltro('lidas')}
            className={`px-4 py-2 rounded-lg transition-colors ${
              filtro === 'lidas'
                ? 'bg-blue-600 text-white'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            Lidas
          </button>
        </div>

        {notificacoesFiltradas.length === 0 ? (
          <div className="text-center py-12">
            <Bell className="w-16 h-16 text-slate-300 mx-auto mb-4" />
            <p className="text-slate-500 text-lg">Nenhuma notificação encontrada</p>
            <p className="text-slate-400 text-sm mt-2">
              As notificações aparecerão aqui quando houver atividades no sistema
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {notificacoesFiltradas.map((notificacao) => (
              <div
                key={notificacao.id}
                className={`p-4 rounded-lg border transition-colors ${
                  notificacao.lida
                    ? 'bg-slate-50 border-slate-200'
                    : 'bg-blue-50 border-blue-200'
                }`}
              >
                <div className="flex items-start gap-3">
                  <div className="mt-0.5">
                    {getIconeNotificacao(notificacao.tipo)}
                  </div>
                  <div className="flex-1">
                    <div className="flex items-start justify-between">
                      <h3 className="font-medium text-slate-800">
                        {notificacao.titulo}
                      </h3>
                      <span className="text-xs text-slate-500">
                        {notificacao.data}
                      </span>
                    </div>
                    <p className="text-sm text-slate-600 mt-1">
                      {notificacao.mensagem}
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
