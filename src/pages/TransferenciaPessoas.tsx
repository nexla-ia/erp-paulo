import { useState } from 'react';
import { Users } from 'lucide-react';

export default function TransferenciaPessoas() {
  const [loading, setLoading] = useState(false);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-sky-100 rounded-lg">
            <Users className="w-6 h-6 text-sky-600" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-slate-800">Transferência entre Pessoas</h1>
            <p className="text-sm text-slate-600">Gerencie as transferências entre pessoas</p>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-8">
        <div className="flex flex-col items-center justify-center py-12">
          <Users className="w-16 h-16 text-slate-300 mb-4" />
          <h3 className="text-lg font-medium text-slate-900 mb-2">
            Página em Desenvolvimento
          </h3>
          <p className="text-slate-600 text-center max-w-md">
            Esta funcionalidade está sendo desenvolvida e em breve estará disponível.
          </p>
        </div>
      </div>
    </div>
  );
}
