import React, { useEffect, useState } from 'react';
import { Check, CircleAlert, RefreshCw, Sparkles, X } from 'lucide-react';
import { formatIdrCompact, type SaasApiClient } from '../../services/saasApi';

export function KojiAiStudio({ api, tenantSlug }: { api: SaasApiClient; tenantSlug: string }) {
  const [data, setData] = useState<any>(null);
  const [prompt, setPrompt] = useState('');
  const [assistantType, setAssistantType] = useState('business');
  const [aiError, setAiError] = useState<string | null>(null);
  const [approvalForm, setApprovalForm] = useState({ actionType: 'refund', summary: '' });
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      setData(await api.aiOverview());
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [tenantSlug]);

  const provider = data?.provider || { configured: false, status: 'not_configured', message: '' };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-zinc-900">KOJI AI & Approval Center</h1>
          <p className="text-sm text-zinc-500">
            Tenant-isolated AI assistants, cost monitoring, and mandatory human approval for consequential actions (refunds, discounts, cancellations).
          </p>
        </div>
        <button type="button" onClick={() => void load()} className="koji-saas-btn-secondary px-3 py-2 text-xs inline-flex items-center gap-1.5 w-fit">
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />Refresh
        </button>
      </div>

      <div className={`koji-saas-card p-4 text-xs flex items-start gap-2.5 ${provider.configured ? 'border-emerald-200 bg-emerald-50 text-emerald-900' : 'border-amber-200 bg-amber-50 text-amber-900'}`}>
        <CircleAlert className="w-4 h-4 shrink-0 mt-0.5" />
        <div>
          <div className="font-semibold">Provider Status: {provider.status?.toUpperCase()}</div>
          <div className="mt-0.5">{provider.message}</div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="koji-saas-card p-5 lg:col-span-2 space-y-3">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#596B42]" />
            <h2 className="text-sm font-semibold text-zinc-900">Ask KOJI Assistant</h2>
          </div>
          <select className="koji-saas-input text-xs max-w-xs" value={assistantType} onChange={(e) => setAssistantType(e.target.value)}>
            <option value="business">Business & Executive Assistant</option>
            <option value="sales">Sales Analysis</option>
            <option value="inventory">Inventory & Procurement</option>
            <option value="finance">Finance & Margins</option>
            <option value="hr">HR & Scheduling</option>
            <option value="marketing">Marketing & Retention</option>
            <option value="support">Customer Support</option>
          </select>
          <textarea
            className="koji-saas-input text-xs"
            rows={3}
            placeholder="Describe what you want KOJI AI to analyze using this tenant's knowledge base..."
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
          />
          {aiError && <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs">{aiError}</div>}
          <button
            type="button"
            onClick={async () => {
              setAiError(null);
              try {
                await api.aiAssist(prompt, assistantType);
              } catch (err) {
                setAiError(err instanceof Error ? err.message : 'AI provider unavailable.');
              }
            }}
            className="koji-saas-btn-primary px-4 py-2 text-xs"
          >
            Run Assistant
          </button>
        </div>

        <div className="koji-saas-card p-5 space-y-2">
          <h2 className="text-sm font-semibold text-zinc-900">Usage & Cost Meter</h2>
          <div className="text-2xl font-bold text-zinc-900">{formatIdrCompact(data?.usage?.totalCostIdr || 0)}</div>
          <div className="text-xs text-zinc-500">{data?.usage?.calls || 0} recorded AI calls for this tenant.</div>
        </div>
      </div>

      {/* Human Approval Center */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await api.aiCreateApproval(approvalForm.actionType, approvalForm.summary);
            setApprovalForm({ actionType: 'refund', summary: '' });
            await load();
          }}
          className="koji-saas-card p-4 space-y-3 h-fit text-xs"
        >
          <h3 className="text-sm font-semibold text-zinc-900">Submit Action for Approval</h3>
          <select className="koji-saas-input" value={approvalForm.actionType} onChange={(e) => setApprovalForm({ ...approvalForm, actionType: e.target.value })}>
            <option value="refund">Order Refund</option>
            <option value="discount">Custom Discount Override</option>
            <option value="cancellation">Order Cancellation</option>
            <option value="stock_adjustment">Inventory Stock Adjustment</option>
          </select>
          <textarea required className="koji-saas-input" rows={2} placeholder="Summarize action and justification..." value={approvalForm.summary} onChange={(e) => setApprovalForm({ ...approvalForm, summary: e.target.value })} />
          <button type="submit" className="koji-saas-btn-primary w-full py-2">Request Approval</button>
        </form>

        <div className="koji-saas-card koji-table-wrap lg:col-span-2">
          <div className="px-4 py-3 border-b border-zinc-200 font-semibold text-sm">Approval Queue</div>
          <table className="koji-saas-table">
            <thead><tr><th>Action</th><th>Summary</th><th>Status</th><th>Decision</th></tr></thead>
            <tbody>
              {(data?.approvals || []).length === 0 ? (
                <tr><td colSpan={4} className="text-center py-8 text-zinc-400">No approval requests pending.</td></tr>
              ) : (data.approvals as any[]).map((a) => (
                <tr key={a.id}>
                  <td><span className="koji-saas-badge bg-zinc-100 text-zinc-800">{a.action_type}</span></td>
                  <td className="text-xs"><div>{a.summary}</div><div className="text-[10px] text-zinc-400">by {a.requested_by}</div></td>
                  <td><span className={`koji-saas-badge ${a.status === 'approved' ? 'bg-emerald-50 text-emerald-700' : a.status === 'rejected' ? 'bg-red-50 text-red-700' : 'bg-amber-50 text-amber-700'}`}>{a.status}</span></td>
                  <td>
                    {a.status === 'pending' ? (
                      <div className="flex gap-1">
                        <button type="button" onClick={async () => { await api.aiReviewApproval(a.id, 'approved'); await load(); }} className="p-1.5 rounded border border-emerald-200 text-emerald-700 hover:bg-emerald-50"><Check className="w-3.5 h-3.5" /></button>
                        <button type="button" onClick={async () => { await api.aiReviewApproval(a.id, 'rejected'); await load(); }} className="p-1.5 rounded border border-red-200 text-red-700 hover:bg-red-50"><X className="w-3.5 h-3.5" /></button>
                      </div>
                    ) : <span className="text-[11px] text-zinc-400">{a.reviewed_by}</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
