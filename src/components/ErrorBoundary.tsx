import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
  details?: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    let message = 'Terjadi gangguan pada aplikasi saat memproses data.';
    let details = error.message;
    try {
      const parsed = JSON.parse(error.message) as {
        error?: string;
        operationType?: string;
        path?: string;
      };
      if (parsed.error) {
        if (parsed.error.includes('permission') || parsed.error.includes('Missing or insufficient')) {
          message = 'Akses ditolak oleh aturan keamanan database. Pastikan peran akun Anda memiliki izin untuk tindakan ini.';
        } else if (parsed.error.includes('Quota exceeded')) {
          message = 'Kuota harian database Firestore telah tercapai. Kuota akan direset esok hari.';
        }
        details = `${parsed.operationType?.toUpperCase() || 'OP'} pada ${parsed.path || 'database'}: ${parsed.error}`;
      }
    } catch {
      // keep raw message
    }
    return { hasError: true, message, details };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-lg bg-red-50 text-red-700 shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h2 className="text-base font-semibold text-slate-900">Gangguan Akses Data</h2>
                <p className="text-sm text-slate-600 leading-relaxed">{this.state.message}</p>
              </div>
            </div>
            {this.state.details && (
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 text-xs font-mono text-slate-600 break-words">
                {this.state.details}
              </div>
            )}
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#0B1F3A] hover:bg-[#13325C] rounded-lg transition-colors whitespace-nowrap"
              >
                <RefreshCw className="w-4 h-4" />
                Muat Ulang Aplikasi
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
