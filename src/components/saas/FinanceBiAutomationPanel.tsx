import React, { useEffect, useState } from 'react';
import {
  BarChart3,
  CheckCircle2,
  CircleAlert,
  Download,
  Landmark,
  Play,
  Plus,
  RefreshCw,
  Trash2,
  Zap,
} from 'lucide-react';
import { formatIdrCompact, type SaasApiClient } from '../../services/saasApi';

export function FinanceLedgerStudio({ api, tenantSlug }: { api: SaasApiClient; tenantSlug: string }) {
  const [accounts, setAccounts] = useState<any[]>([]);
  const [pnl, setPnl] = useState<any>(null);
  const [tb, setTb] = useState<any>(null);
  const [movements, setMovements] = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [journalForm, setJournalForm] = useState({
    memo: '',
    debitCode: '1000',
    creditCode: '4000',
    amount: 100000,
  });

  const [stkForm, setStkForm] = useState({
    productId: '',
    movementType: 'in',
    qtyDelta: 10,
    note: '',
  });

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const [c, p, t, l, pr] = await Promise.all([
        api.financeCoa(),
        api.financePnl(),
        api.financeTrialBalance(),
        api.inventoryLedger(),
        api.commerceProducts(),
      ]);
      setAccounts(c.accounts || []);
      setPnl(p);
      setTb(t);
      setMovements(l.movements || []);
      setProducts(pr.products || []);
      if (!stkForm.productId && pr.products?.length) {
        setStkForm((s) => ({ ...s, productId: pr.products[0].id }));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load finance & stock ledger.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [tenantSlug]);

  const handlePostJournal = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      const res = await api.postJournal({
        memo: journalForm.memo || 'Manual journal entry',
        lines: [
          { accountCode: journalForm.debitCode, debitIdr: Number(journalForm.amount), creditIdr: 0 },
          { accountCode: journalForm.creditCode, debitIdr: 0, creditIdr: Number(journalForm.amount) },
        ],
      });
      setNotice(`Posted balanced journal ${res.entryNumber} (${formatIdrCompact(res.totalDebit)}).`);
      setJournalForm((f) => ({ ...f, memo: '' }));
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to post journal entry.');
    }
  };

  const handleStockMovement = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      const res = await api.recordStockMovement({
        productId: stkForm.productId,
        movementType: stkForm.movementType,
        qtyDelta: Number(stkForm.qtyDelta),
        note: stkForm.note,
      });
      setNotice(`Stock movement recorded. New balance: ${res.balanceAfter}.`);
      setStkForm((s) => ({ ...s, note: '' }));
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to record stock movement.');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Landmark className="w-4 h-4 text-[#596B42]" />
            <span className="koji-saas-badge bg-[#596B42]/10 text-[#26382B] border-[#596B42]/25">Double-Entry Accounting</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-zinc-900 mt-1">
            Finance & Immutable Stock Ledger
          </h1>
          <p className="text-sm text-zinc-500">
            Real SQL Profit & Loss, Trial Balance, balanced journal entries, and atomic stock movement audit trail.
          </p>
        </div>
        <button type="button" onClick={() => void load()} className="koji-saas-btn-secondary px-3 py-2 text-xs inline-flex items-center gap-1.5 w-fit">
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {error && <div className="koji-saas-card p-3 border-red-200 bg-red-50 text-red-700 text-xs flex items-center gap-2"><CircleAlert className="w-4 h-4" />{error}</div>}
      {notice && <div className="koji-saas-card p-3 border-emerald-200 bg-emerald-50 text-emerald-800 text-xs flex items-center gap-2"><CheckCircle2 className="w-4 h-4" />{notice}</div>}

      {/* P&L and Trial Balance Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { label: 'Revenue (GL)', value: formatIdrCompact(pnl?.revenueIdr || 0) },
          { label: 'Gross Profit', value: formatIdrCompact(pnl?.grossProfitIdr || 0) },
          { label: 'Net Profit', value: formatIdrCompact(pnl?.netProfitIdr || 0) },
          {
            label: 'Trial Balance',
            value: tb?.balanced ? 'BALANCED' : 'UNBALANCED',
            hint: `${formatIdrCompact(tb?.totalDebitIdr || 0)} Dr / ${formatIdrCompact(tb?.totalCreditIdr || 0)} Cr`,
          },
        ].map((k) => (
          <div key={k.label} className="koji-saas-card p-4">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">{k.label}</div>
            <div className="text-lg sm:text-xl font-bold text-zinc-900 mt-1.5">{k.value}</div>
            {k.hint && <div className="text-[11px] text-zinc-500 mt-0.5">{k.hint}</div>}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <form onSubmit={handlePostJournal} className="koji-saas-card p-4 space-y-3 h-fit text-xs">
          <h2 className="text-sm font-semibold text-zinc-900">Post Balanced Journal Entry</h2>
          <div>
            <label className="font-medium text-zinc-700 block mb-1">Debit Account</label>
            <select className="koji-saas-input" value={journalForm.debitCode} onChange={(e) => setJournalForm({ ...journalForm, debitCode: e.target.value })}>
              {accounts.map((a) => <option key={a.code} value={a.code}>{a.code} — {a.name}</option>)}
            </select>
          </div>
          <div>
            <label className="font-medium text-zinc-700 block mb-1">Credit Account</label>
            <select className="koji-saas-input" value={journalForm.creditCode} onChange={(e) => setJournalForm({ ...journalForm, creditCode: e.target.value })}>
              {accounts.map((a) => <option key={a.code} value={a.code}>{a.code} — {a.name}</option>)}
            </select>
          </div>
          <div>
            <label className="font-medium text-zinc-700 block mb-1">Amount (IDR)</label>
            <input required min={1} type="number" className="koji-saas-input" value={journalForm.amount} onChange={(e) => setJournalForm({ ...journalForm, amount: Number(e.target.value) })} />
          </div>
          <input className="koji-saas-input" placeholder="Memo / reference note" value={journalForm.memo} onChange={(e) => setJournalForm({ ...journalForm, memo: e.target.value })} />
          <button type="submit" className="koji-saas-btn-primary w-full py-2">Post Journal</button>
        </form>

        <div className="koji-saas-card koji-table-wrap lg:col-span-2">
          <div className="px-4 py-3 border-b border-zinc-200 font-semibold text-sm">Chart of Accounts</div>
          <table className="koji-saas-table">
            <thead><tr><th>Code</th><th>Account</th><th>Type</th><th>Debit</th><th>Credit</th></tr></thead>
            <tbody>
              {accounts.map((a) => (
                <tr key={a.id}>
                  <td className="font-mono text-xs font-semibold">{a.code}</td>
                  <td className="font-medium text-zinc-900">{a.name}</td>
                  <td><span className="koji-saas-badge bg-zinc-100 text-zinc-700">{a.account_type}</span></td>
                  <td className="text-xs">{formatIdrCompact(a.total_debit_idr)}</td>
                  <td className="text-xs">{formatIdrCompact(a.total_credit_idr)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Stock Movement Ledger */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <form onSubmit={handleStockMovement} className="koji-saas-card p-4 space-y-3 h-fit text-xs">
          <h2 className="text-sm font-semibold text-zinc-900">Record Stock Movement</h2>
          <select required className="koji-saas-input" value={stkForm.productId} onChange={(e) => setStkForm({ ...stkForm, productId: e.target.value })}>
            <option value="">Select product...</option>
            {products.map((p) => <option key={p.id} value={p.id}>{p.title} (qty: {p.stock_qty})</option>)}
          </select>
          <select className="koji-saas-input" value={stkForm.movementType} onChange={(e) => setStkForm({ ...stkForm, movementType: e.target.value })}>
            <option value="in">Stock In (+)</option>
            <option value="out">Stock Out (−)</option>
            <option value="adjustment">Adjustment</option>
            <option value="waste">Waste (−)</option>
            <option value="return">Customer Return (+)</option>
          </select>
          <input required type="number" className="koji-saas-input" placeholder="Qty delta (e.g. 10 or -2)" value={stkForm.qtyDelta} onChange={(e) => setStkForm({ ...stkForm, qtyDelta: Number(e.target.value) })} />
          <input className="koji-saas-input" placeholder="Reason / note" value={stkForm.note} onChange={(e) => setStkForm({ ...stkForm, note: e.target.value })} />
          <button type="submit" disabled={!stkForm.productId} className="koji-saas-btn-primary w-full py-2">Append Ledger Entry</button>
        </form>

        <div className="koji-saas-card koji-table-wrap lg:col-span-2">
          <div className="px-4 py-3 border-b border-zinc-200 font-semibold text-sm">Immutable Stock Movement Ledger</div>
          <table className="koji-saas-table">
            <thead><tr><th>Time</th><th>Product</th><th>Type</th><th>Delta</th><th>Balance</th><th>Note</th></tr></thead>
            <tbody>
              {movements.length === 0 ? (
                <tr><td colSpan={6} className="text-center py-8 text-zinc-400">No stock movements recorded yet.</td></tr>
              ) : movements.map((m) => (
                <tr key={m.id}>
                  <td className="text-xs text-zinc-500 whitespace-nowrap">{new Date(m.created_at).toLocaleString()}</td>
                  <td className="font-medium text-zinc-900">{m.product_title || m.product_id}</td>
                  <td><span className="koji-saas-badge bg-zinc-100 text-zinc-700">{m.movement_type}</span></td>
                  <td className={`font-semibold ${Number(m.qty_delta) >= 0 ? 'text-emerald-700' : 'text-red-700'}`}>{m.qty_delta > 0 ? `+${m.qty_delta}` : m.qty_delta}</td>
                  <td className="text-xs">{m.balance_after}</td>
                  <td className="text-xs text-zinc-500">{m.note || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export function BiCrmAutomationStudio({ api, tenantSlug }: { api: SaasApiClient; tenantSlug: string }) {
  const [bi, setBi] = useState<any>(null);
  const [crm, setCrm] = useState<any>(null);
  const [sla, setSla] = useState<any>(null);
  const [replies, setReplies] = useState<any[]>([]);
  const [rules, setRules] = useState<any[]>([]);
  const [runs, setRuns] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [replyForm, setReplyForm] = useState({ shortcode: '', title: '', content: '' });
  const [ruleForm, setRuleForm] = useState({ name: '', triggerEvent: 'order.created', actionType: 'create_inbox_thread' });

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const [b, c, s, sr, ar, runRes] = await Promise.all([
        api.biAnalytics(),
        api.crmSegments(),
        api.inboxAnalytics(),
        api.inboxSavedReplies(),
        api.automationRules(),
        api.automationRuns(),
      ]);
      setBi(b.metrics);
      setCrm(c);
      setSla(s);
      setReplies(sr.replies || []);
      setRules(ar.rules || []);
      setRuns(runRes.runs || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load BI, CRM & Automations.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [tenantSlug]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-[#596B42]" />
            <span className="koji-saas-badge bg-[#596B42]/10 text-[#26382B] border-[#596B42]/25">SQL BI · CRM · Durable Automations</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-zinc-900 mt-1">
            BI Analytics, CRM & Automations
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => void load()} className="koji-saas-btn-secondary px-3 py-2 text-xs inline-flex items-center gap-1.5">
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <a href="/api/analytics/bi/export.csv" className="koji-saas-btn-primary px-3.5 py-2 text-xs inline-flex items-center gap-1.5">
            <Download className="w-3.5 h-3.5" />
            Export BI CSV
          </a>
        </div>
      </div>

      {error && <div className="koji-saas-card p-3 border-red-200 bg-red-50 text-red-700 text-xs">{error}</div>}
      {notice && <div className="koji-saas-card p-3 border-emerald-200 bg-emerald-50 text-emerald-800 text-xs">{notice}</div>}

      {/* Unified BI KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { label: 'Commerce Net Sales', value: formatIdrCompact(bi?.commerceNetSalesIdr || 0), sub: `${bi?.commerceOrders ?? 0} orders` },
          { label: 'GL Net Profit', value: formatIdrCompact(bi?.glNetProfitIdr || 0), sub: `Rev ${formatIdrCompact(bi?.glRevenueIdr || 0)}` },
          { label: 'CRM Total CLV', value: formatIdrCompact(crm?.totalClvIdr || 0), sub: `${crm?.vipCount ?? 0} VIP · ${crm?.consentedCount ?? 0} opted-in` },
          { label: 'Inbox SLA Breached', value: String(sla?.slaBreached ?? 0), sub: `${sla?.open ?? 0} open · ${bi?.lowStockCount ?? 0} low stock` },
        ].map((k) => (
          <div key={k.label} className="koji-saas-card p-4">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">{k.label}</div>
            <div className="text-lg sm:text-xl font-bold text-zinc-900 mt-1.5">{k.value}</div>
            <div className="text-[11px] text-zinc-500 mt-0.5">{k.sub}</div>
          </div>
        ))}
      </div>

      {/* CRM Segments & Saved Replies */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="koji-saas-card p-4 space-y-3">
          <h2 className="text-sm font-semibold text-zinc-900">CRM RFM / Lifecycle Segments</h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center text-xs">
            {[
              ['VIP', crm?.vipCount ?? 0],
              ['Repeat', crm?.repeatCount ?? 0],
              ['One-Time', crm?.oneTimeCount ?? 0],
              ['Prospect', crm?.prospectCount ?? 0],
            ].map(([lbl, val]) => (
              <div key={String(lbl)} className="p-3 rounded-lg bg-[#F3F5F0] border border-[#DCE0DC]">
                <div className="text-lg font-bold text-zinc-900">{val}</div>
                <div className="text-[11px] text-zinc-500">{lbl}</div>
              </div>
            ))}
          </div>
        </div>

        <div className="koji-saas-card p-4 space-y-3">
          <h2 className="text-sm font-semibold text-zinc-900">Inbox Saved Replies (Canned Responses)</h2>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await api.createSavedReply(replyForm);
              setReplyForm({ shortcode: '', title: '', content: '' });
              setNotice('Saved reply created.');
              await load();
            }}
            className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs"
          >
            <input required className="koji-saas-input" placeholder="/shortcode" value={replyForm.shortcode} onChange={(e) => setReplyForm({ ...replyForm, shortcode: e.target.value })} />
            <input required className="koji-saas-input" placeholder="Title" value={replyForm.title} onChange={(e) => setReplyForm({ ...replyForm, title: e.target.value })} />
            <button type="submit" className="koji-saas-btn-primary px-3 py-1.5 inline-flex items-center justify-center gap-1"><Plus className="w-3.5 h-3.5" />Add</button>
            <input required className="koji-saas-input sm:col-span-3" placeholder="Reply template message..." value={replyForm.content} onChange={(e) => setReplyForm({ ...replyForm, content: e.target.value })} />
          </form>
          <div className="space-y-1.5 text-xs">
            {replies.length === 0 ? <p className="text-zinc-400">No saved replies yet.</p> : replies.map((r) => (
              <div key={r.id} className="p-2 rounded-lg border border-zinc-200 flex items-center justify-between gap-2">
                <div><code className="font-semibold text-[#596B42]">/{r.shortcode}</code> · <strong>{r.title}</strong><div className="text-[11px] text-zinc-500">{r.content}</div></div>
                <button type="button" onClick={async () => { await api.deleteSavedReply(r.id); await load(); }} className="text-zinc-400 hover:text-red-600"><Trash2 className="w-3.5 h-3.5" /></button>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Durable Idempotent Automations */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await api.createAutomationRule(ruleForm);
            setRuleForm({ name: '', triggerEvent: 'order.created', actionType: 'create_inbox_thread' });
            setNotice('Automation rule created.');
            await load();
          }}
          className="koji-saas-card p-4 space-y-3 h-fit text-xs"
        >
          <div className="flex items-center gap-1.5 font-semibold text-sm text-zinc-900"><Zap className="w-4 h-4 text-[#596B42]" />New Automation Rule</div>
          <input required className="koji-saas-input" placeholder="Rule name (e.g., Welcome Follow-up)" value={ruleForm.name} onChange={(e) => setRuleForm({ ...ruleForm, name: e.target.value })} />
          <input required className="koji-saas-input" placeholder="Trigger event (e.g., order.created)" value={ruleForm.triggerEvent} onChange={(e) => setRuleForm({ ...ruleForm, triggerEvent: e.target.value })} />
          <select className="koji-saas-input" value={ruleForm.actionType} onChange={(e) => setRuleForm({ ...ruleForm, actionType: e.target.value })}>
            <option value="create_inbox_thread">Create Inbox Thread</option>
            <option value="create_ai_approval">Create AI Approval Request</option>
            <option value="tag_high_value_customer">Tag VIP Customer</option>
          </select>
          <button type="submit" className="koji-saas-btn-primary w-full py-2">Create Rule</button>
          <button
            type="button"
            onClick={async () => {
              const res = await api.triggerAutomation({ triggerEvent: ruleForm.triggerEvent, payload: { summary: 'Manual test trigger' } });
              setNotice(`Triggered "${ruleForm.triggerEvent}": ${res.executed} rule(s) evaluated.`);
              await load();
            }}
            className="koji-saas-btn-secondary w-full py-2 inline-flex items-center justify-center gap-1.5"
          >
            <Play className="w-3.5 h-3.5" />Test Trigger
          </button>
        </form>

        <div className="koji-saas-card koji-table-wrap lg:col-span-2">
          <div className="px-4 py-3 border-b border-zinc-200 font-semibold text-sm">Automation Rules ({rules.length}) & Recent Runs ({runs.length})</div>
          <table className="koji-saas-table">
            <thead><tr><th>Rule / Event</th><th>Action / Status</th><th>Time</th></tr></thead>
            <tbody>
              {rules.length === 0 && runs.length === 0 ? (
                <tr><td colSpan={3} className="text-center py-8 text-zinc-400">No automation rules or runs yet.</td></tr>
              ) : (
                <>
                  {rules.map((r) => (
                    <tr key={r.id}>
                      <td className="font-medium text-zinc-900">{r.name}<div className="text-[11px] text-zinc-500">{r.trigger_event}</div></td>
                      <td><span className="koji-saas-badge bg-[#596B42]/10 text-[#26382B]">{r.action_type}</span></td>
                      <td className="text-xs text-zinc-500">{r.active ? 'active' : 'paused'}</td>
                    </tr>
                  ))}
                  {runs.slice(0, 8).map((rn) => (
                    <tr key={rn.id}>
                      <td className="text-xs font-mono">{rn.idempotency_key}</td>
                      <td><span className="koji-saas-badge bg-emerald-50 text-emerald-700">{rn.status}</span></td>
                      <td className="text-xs text-zinc-500">{new Date(rn.created_at).toLocaleString()}</td>
                    </tr>
                  ))}
                </>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
