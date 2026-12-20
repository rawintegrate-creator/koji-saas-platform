import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || 'Terjadi kesalahan aplikasi.' };
  }

  render() {
    if (this.state.hasError) {
      let friendly = this.state.message;
      try {
        const parsed = JSON.parse(this.state.message);
        if (parsed?.error) {
          friendly = `${parsed.error} (${parsed.operationType || ''} ${parsed.path || ''})`;
        }
      } catch {
        // plain string error
      }
      return (
        <div className="min-h-screen bg-[#14261C] text-[#F7F6F2] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-[#14261C] border border-[#F7F6F2]/15 rounded-2xl p-6 space-y-4 shadow-[0_24px_60px_rgba(20,38,28,0.35)]">
            <h2 className="text-xl font-bold tracking-tight">Koji Space — Gangguan Sistem</h2>
            <p className="text-sm text-[#F7F6F2]/80 break-words">{friendly}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 rounded-full bg-[#EA580C] text-white text-sm font-semibold cursor-pointer hover:bg-[#C2410C]"
            >
              Muat Ulang Halaman
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
