import React, { useEffect, useState } from 'react';
import { Building2, CheckCircle2, CircleAlert, Copy, CreditCard, Globe, KeyRound, Link2, Lock, RefreshCw, ShieldCheck, TicketCheck, Users } from 'lucide-react';
import QRCode from 'qrcode';
import { formatIdrCompact, type SaasApiClient } from '../../services/saasApi';

export function SubscriptionBillingPanel({ api, tenantSlug }: { api: SaasApiClient; tenantSlug: string }) {
  const [data, setData] = useState<any>(null);

  useEffect(() => {
    void api.getBilling().then(setData).catch(() => undefined);
  }, [tenantSlug]);

  const sub = data?.subscription;
  const usage = data?.usage || {};

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-zinc-900">Subscription & Billing</h1>
        <p className="text-sm text-zinc-500">Current plan, entitlements, usage limits, and verified invoice history.</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="koji-saas-card p-5 lg:col-span-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2"><CreditCard className="w-4 h-4 text-[#596B42]" /><h2 className="text-sm font-semibold">Current Plan</h2></div>
            <span className="koji-saas-badge bg-amber-50 text-amber-700 border-amber-200">{sub?.status || 'none'}</span>
          </div>
          <div className="text-2xl font-bold text-zinc-900 mt-2">{sub?.plan_name || 'No active plan'}</div>
          <div className="text-xs text-zinc-500 mt-1">
            {sub ? `${formatIdrCompact(sub.price_idr)} / ${sub.billing_cycle} · Provider: ${sub.provider}` : 'Contact RAW DIGITAL TECH to assign a plan.'}
          </div>
          <div className="grid grid-cols-3 gap-3 mt-4 pt-4 border-t border-zinc-100 text-xs">
            <div><div className="text-zinc-500">Branches</div><div className="font-bold text-zinc-900 text-sm">{usage.branches ?? 0} / {sub?.max_branches ?? '—'}</div></div>
            <div><div className="text-zinc-500">Active Staff</div><div className="font-bold text-zinc-900 text-sm">{usage.staff ?? 0} / {sub?.max_staff ?? '—'}</div></div>
            <div><div className="text-zinc-500">Products</div><div className="font-bold text-zinc-900 text-sm">{usage.products ?? 0} / {sub?.max_products ?? '—'}</div></div>
          </div>
        </div>
        <div className="koji-saas-card p-5 space-y-2">
          <h3 className="text-sm font-semibold text-zinc-900">AI Budget Meter</h3>
          <div className="text-xl font-bold text-zinc-900">{formatIdrCompact(usage.aiCostIdr || 0)}</div>
          <p className="text-xs text-zinc-500">Cumulative recorded AI cost for this tenant.</p>
        </div>
      </div>

      <div className="koji-saas-card koji-table-wrap">
        <div className="px-4 py-3 border-b border-zinc-200 font-semibold text-sm">Invoices</div>
        <table className="koji-saas-table">
          <thead><tr><th>Invoice #</th><th>Amount</th><th>Status</th><th>Due Date</th></tr></thead>
          <tbody>
            {(data?.invoices || []).length === 0 ? <tr><td colSpan={4} className="text-center py-8 text-zinc-400">No invoices yet.</td></tr> : (data.invoices as any[]).map((inv) => (
              <tr key={inv.id}>
                <td className="font-mono text-xs">{inv.invoice_number}</td>
                <td className="font-semibold">{formatIdrCompact(inv.amount_idr)}</td>
                <td><span className="koji-saas-badge bg-amber-50 text-amber-700">{inv.status}</span></td>
                <td className="text-xs text-zinc-500">{new Date(inv.due_date).toLocaleDateString()}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function SettingsSecurityPanel({ api, tenantSlug }: { api: SaasApiClient; tenantSlug: string }) {
  const [branches, setBranches] = useState<any[]>([]);
  const [members, setMembers] = useState<any[]>([]);
  const [invitations, setInvitations] = useState<any[]>([]);
  const [domains, setDomains] = useState<any[]>([]);
  const [logs, setLogs] = useState<any[]>([]);
  const [branchForm, setBranchForm] = useState({ name: '', code: '', address: '' });
  const [inviteForm, setInviteForm] = useState({
    email: '',
    name: '',
    role: 'kasir',
    branchScope: 'all' as 'all' | 'restricted',
    branchIds: [] as string[],
  });
  const [generatedInviteLink, setGeneratedInviteLink] = useState<string | null>(null);
  const [copyNotice, setCopyNotice] = useState<string | null>(null);
  const [inviteErr, setInviteErr] = useState<string | null>(null);
  const [domainHost, setDomainHost] = useState('');
  const [mfaStatus, setMfaStatus] = useState<{ enabled: boolean; verifiedAt: number | null; recoveryCodesRemaining: number } | null>(null);
  const [mfaEnrollData, setMfaEnrollData] = useState<{ secret: string; otpauthUri: string; qrDataUrl: string; recoveryCodesOnce: string[] } | null>(null);
  const [mfaCode, setMfaCode] = useState('');
  const [mfaMessage, setMfaMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [rotatedCodes, setRotatedCodes] = useState<string[] | null>(null);

  const tenantLoginUrl = `${typeof window !== 'undefined' ? window.location.origin : ''}/t/${tenantSlug}/login`;

  const load = async () => {
    const [b, m, inv, d, l, mfa] = await Promise.all([
      api.getBranches(),
      api.getMembers(),
      api.getInvitations().catch(() => ({ invitations: [] })),
      api.getDomains(),
      api.getAuditLogs(),
      api.mfaStatus().catch(() => null),
    ]);
    setBranches(b.branches || []);
    setMembers(m.members || []);
    setInvitations(inv.invitations || []);
    setDomains(d.domains || []);
    setLogs(l.logs || []);
    if (mfa) setMfaStatus(mfa);
  };

  const handleEnrollMfa = async () => {
    setMfaMessage(null);
    setRotatedCodes(null);
    try {
      const res = await api.mfaEnroll();
      const qrDataUrl = await QRCode.toDataURL(res.otpauthUri, { width: 180, margin: 1 });
      setMfaEnrollData({ ...res, qrDataUrl });
      setMfaMessage({ type: 'ok', text: 'Scan QR in Google Authenticator / 1Password, save your 8 recovery codes, then enter the 6-digit code below.' });
    } catch (err) {
      setMfaMessage({ type: 'err', text: err instanceof Error ? err.message : 'Unable to start MFA enrollment.' });
    }
  };

  const handleVerifyMfa = async (e: React.FormEvent) => {
    e.preventDefault();
    setMfaMessage(null);
    try {
      await api.mfaVerify(mfaCode);
      setMfaCode('');
      setMfaEnrollData(null);
      setMfaMessage({ type: 'ok', text: 'TOTP MFA verified and enabled with replay protection.' });
      await load();
    } catch (err) {
      setMfaMessage({ type: 'err', text: err instanceof Error ? err.message : 'Invalid TOTP code.' });
    }
  };

  const handleRotateRecovery = async () => {
    setMfaMessage(null);
    try {
      const res = await api.mfaRotateRecovery(mfaCode);
      setRotatedCodes(res.recoveryCodesOnce);
      setMfaCode('');
      setMfaMessage({ type: 'ok', text: 'Generated 8 fresh single-use recovery codes. Save them now (shown once).' });
      await load();
    } catch (err) {
      setMfaMessage({ type: 'err', text: err instanceof Error ? err.message : 'Enter current 6-digit TOTP code to rotate.' });
    }
  };

  const handleDisableMfa = async () => {
    setMfaMessage(null);
    try {
      await api.mfaDisable(mfaCode);
      setMfaCode('');
      setRotatedCodes(null);
      setMfaMessage({ type: 'ok', text: 'TOTP MFA disabled for this account.' });
      await load();
    } catch (err) {
      setMfaMessage({ type: 'err', text: err instanceof Error ? err.message : 'Enter current 6-digit TOTP code to disable.' });
    }
  };

  useEffect(() => {
    void load().catch(() => undefined);
  }, [tenantSlug]);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-zinc-900">Branches, Team, Domains & Security</h1>
        <p className="text-sm text-zinc-500">Multi-branch access control, custom domain verification records, and immutable audit trail.</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="koji-saas-card p-4 space-y-3">
          <div className="flex items-center gap-2"><Building2 className="w-4 h-4 text-[#596B42]" /><h2 className="text-sm font-semibold">Branches ({branches.length})</h2></div>
          <form onSubmit={async (e) => { e.preventDefault(); await api.createBranch(branchForm); setBranchForm({ name: '', code: '', address: '' }); await load(); }} className="flex gap-2">
            <input required className="koji-saas-input text-xs" placeholder="Branch name" value={branchForm.name} onChange={(e) => setBranchForm({ ...branchForm, name: e.target.value })} />
            <input required className="koji-saas-input text-xs w-28 uppercase" placeholder="CODE" value={branchForm.code} onChange={(e) => setBranchForm({ ...branchForm, code: e.target.value.toUpperCase() })} />
            <button type="submit" className="koji-saas-btn-primary px-3 text-xs shrink-0">Add</button>
          </form>
          <div className="space-y-1.5 text-xs">
            {branches.map((b) => (
              <div key={b.id} className="p-2.5 rounded-lg border border-zinc-200 flex justify-between">
                <div><strong>{b.name}</strong> <span className="text-zinc-400">({b.code})</span></div>
                {b.is_primary ? <span className="koji-saas-badge bg-zinc-900 text-white">Primary</span> : <span className="text-zinc-500">{b.status}</span>}
              </div>
            ))}
          </div>
        </div>

        <div className="koji-saas-card p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-[#596B42]" />
              <h2 className="text-sm font-semibold">Team &amp; Staff Invitations ({members.length})</h2>
            </div>
          </div>

          {/* Dedicated Per-Tenant Branded Login URL */}
          <div className="p-3 rounded-2xl bg-[#EEF2EC]/90 border border-white flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#596B42] inline-flex items-center gap-1">
                <Link2 className="w-3 h-3" /> Link Login Khusus Tenant Anda
              </div>
              <div className="font-mono text-xs font-bold text-[#16281B] truncate">{tenantLoginUrl}</div>
            </div>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(tenantLoginUrl);
                setCopyNotice('Link login khusus tenant disalin!');
              }}
              className="koji-saas-btn-secondary px-3 py-1.5 text-[11px] inline-flex items-center gap-1 shrink-0"
            >
              <Copy className="w-3 h-3" /> Copy Login URL
            </button>
          </div>

          {copyNotice && (
            <div className="text-[11px] text-emerald-800 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-xl">
              {copyNotice}
            </div>
          )}
          {inviteErr && (
            <div className="text-[11px] text-red-700 bg-red-50 border border-red-200 px-3 py-1.5 rounded-xl">
              {inviteErr}
            </div>
          )}

          {/* Create Single-Use Tenant-Scoped Staff Invite */}
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setInviteErr(null);
              setGeneratedInviteLink(null);
              try {
                const res = await api.createInvitation(inviteForm);
                const link = `${window.location.origin}/invite?token=${encodeURIComponent(res.inviteTokenOnce)}`;
                setGeneratedInviteLink(link);
                setInviteForm({ email: '', name: '', role: 'kasir', branchScope: 'all', branchIds: [] });
                await load();
              } catch (err) {
                setInviteErr(err instanceof Error ? err.message : 'Gagal membuat undangan staf.');
              }
            }}
            className="space-y-2 p-3 rounded-2xl bg-white/65 border border-white"
          >
            <div className="text-xs font-bold text-[#16281B] inline-flex items-center gap-1.5">
              <TicketCheck className="w-3.5 h-3.5 text-[#596B42]" />
              Undang Staf Baru ke Tenant Ini (Token Sekali Pakai)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                required
                type="email"
                className="koji-saas-input text-xs"
                placeholder="email.staf@brand.com"
                value={inviteForm.email}
                onChange={(e) => setInviteForm({ ...inviteForm, email: e.target.value })}
              />
              <input
                className="koji-saas-input text-xs"
                placeholder="Nama staf (opsional)"
                value={inviteForm.name}
                onChange={(e) => setInviteForm({ ...inviteForm, name: e.target.value })}
              />
              <select
                className="koji-saas-input text-xs"
                value={inviteForm.role}
                onChange={(e) => setInviteForm({ ...inviteForm, role: e.target.value })}
              >
                <option value="manager">Manager</option>
                <option value="admin">Admin</option>
                <option value="kasir">Kasir / POS</option>
                <option value="barista">Barista / Kitchen</option>
                <option value="finance">Finance / Accounting</option>
                <option value="hr">HR &amp; Payroll</option>
                <option value="support">Customer Support</option>
              </select>
              <select
                className="koji-saas-input text-xs"
                value={inviteForm.branchScope}
                onChange={(e) => setInviteForm({ ...inviteForm, branchScope: e.target.value as 'all' | 'restricted' })}
              >
                <option value="all">Akses Semua Cabang</option>
                <option value="restricted">Batasi Cabang Tertentu</option>
              </select>
            </div>
            {inviteForm.branchScope === 'restricted' && branches.length > 0 && (
              <div className="flex flex-wrap gap-2 pt-1">
                {branches.map((b) => {
                  const checked = inviteForm.branchIds.includes(b.id);
                  return (
                    <label key={b.id} className="inline-flex items-center gap-1.5 text-[11px] bg-white px-2.5 py-1 rounded-full border border-[#DCE0DC]">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setInviteForm((prev) => ({
                            ...prev,
                            branchIds: checked ? prev.branchIds.filter((x) => x !== b.id) : [...prev.branchIds, b.id],
                          }))
                        }
                      />
                      <span>{b.name}</span>
                    </label>
                  );
                })}
              </div>
            )}
            <button type="submit" className="koji-saas-btn-primary px-4 py-2 text-xs">
              Buat Link Undangan Staf
            </button>
          </form>

          {generatedInviteLink && (
            <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200 space-y-1.5">
              <div className="text-[11px] font-bold text-emerald-900">
                Link Undangan Siap Kirim (berlaku 72 jam, 1x pakai):
              </div>
              <div className="flex items-center gap-2">
                <input readOnly className="koji-saas-input text-[11px] font-mono flex-1" value={generatedInviteLink} />
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(generatedInviteLink);
                    setCopyNotice('Link undangan staf disalin! Kirim ke WhatsApp/Email karyawan.');
                  }}
                  className="koji-saas-btn-primary px-3 py-1.5 text-[11px] shrink-0"
                >
                  Copy
                </button>
              </div>
            </div>
          )}

          <div className="space-y-1.5 text-xs">
            {members.map((m) => (
              <div key={m.id} className="p-2.5 rounded-xl bg-white/70 border border-white flex justify-between items-center">
                <span className="font-medium text-[#16281B]">{m.user_email}</span>
                <span className="koji-saas-badge bg-[#EEF2EC] text-[#2E3F30]">{m.role} · {m.branch_scope}</span>
              </div>
            ))}
          </div>

          {invitations.length > 0 && (
            <div className="pt-2 border-t border-[#DCE0DC] space-y-1">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#5A6A5C]">
                Riwayat Undangan ({invitations.length})
              </div>
              {invitations.slice(0, 5).map((inv) => (
                <div key={inv.id} className="flex items-center justify-between text-[11px] text-[#2E3F30] py-1">
                  <span className="truncate">{inv.email} ({inv.role})</span>
                  <span className={`koji-saas-badge text-[10px] ${inv.accepted_at ? 'bg-emerald-50 text-emerald-800' : 'bg-amber-50 text-amber-800'}`}>
                    {inv.accepted_at ? 'Diterima' : 'Menunggu'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="koji-saas-card p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Lock className="w-4 h-4 text-[#596B42]" />
            <h2 className="text-sm font-semibold">Two-Factor Authentication (RFC 6238 TOTP MFA)</h2>
          </div>
          <span
            className={`koji-saas-badge ${
              mfaStatus?.enabled
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                : 'bg-amber-50 text-amber-800 border-amber-200'
            }`}
          >
            {mfaStatus?.enabled ? `ENABLED · ${mfaStatus.recoveryCodesRemaining} recovery codes left` : 'NOT ENROLLED'}
          </span>
        </div>
        <p className="text-xs text-[#5E685C]">
          Protects Super Admin and Owner accounts with 30-second TOTP codes, same-window replay blocking, and 8 SHA-256 single-use recovery codes.
        </p>

        {mfaMessage && (
          <div
            className={`p-2.5 rounded-xl text-xs flex items-center gap-2 border ${
              mfaMessage.type === 'ok'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-red-50 border-red-200 text-red-700'
            }`}
          >
            {mfaMessage.type === 'ok' ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <CircleAlert className="w-4 h-4 shrink-0" />}
            <span>{mfaMessage.text}</span>
          </div>
        )}

        {!mfaStatus?.enabled && !mfaEnrollData && (
          <button type="button" onClick={() => void handleEnrollMfa()} className="koji-saas-btn-primary px-4 py-2 text-xs inline-flex items-center gap-1.5">
            <KeyRound className="w-3.5 h-3.5" />
            Enroll TOTP Authenticator
          </button>
        )}

        {mfaEnrollData && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-4 rounded-2xl bg-[#F3F5F0] border border-[#DCE0DC]">
            <div className="flex flex-col items-center justify-center gap-2">
              <img src={mfaEnrollData.qrDataUrl} alt="TOTP MFA QR Code" className="w-44 h-44 rounded-xl border border-[#DCE0DC] bg-white p-2" />
              <div className="text-[11px] font-mono text-[#34432D] break-all text-center">Secret: {mfaEnrollData.secret}</div>
            </div>
            <div className="space-y-3">
              <div>
                <div className="text-xs font-bold text-[#26382B]">Recovery Codes (save once)</div>
                <div className="grid grid-cols-2 gap-1.5 mt-1.5">
                  {mfaEnrollData.recoveryCodesOnce.map((rc) => (
                    <code key={rc} className="text-[11px] bg-white border border-[#DCE0DC] rounded px-2 py-1 text-center font-mono">
                      {rc}
                    </code>
                  ))}
                </div>
              </div>
              <form onSubmit={handleVerifyMfa} className="flex gap-2">
                <input
                  required
                  className="koji-saas-input text-xs font-mono"
                  placeholder="Enter 6-digit TOTP code"
                  value={mfaCode}
                  onChange={(e) => setMfaCode(e.target.value)}
                />
                <button type="submit" className="koji-saas-btn-primary px-3.5 text-xs shrink-0">
                  Verify &amp; Activate
                </button>
              </form>
            </div>
          </div>
        )}

        {mfaStatus?.enabled && (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-2 items-center max-w-xl">
              <input
                className="koji-saas-input text-xs font-mono flex-1 min-w-0 w-full sm:w-auto"
                placeholder="Current 6-digit TOTP code"
                value={mfaCode}
                onChange={(e) => setMfaCode(e.target.value)}
              />
              <button
                type="button"
                disabled={!mfaCode.trim()}
                onClick={() => void handleRotateRecovery()}
                className="koji-saas-btn-secondary px-3 py-2 text-xs inline-flex items-center gap-1"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Rotate Codes
              </button>
              <button
                type="button"
                disabled={!mfaCode.trim()}
                onClick={() => void handleDisableMfa()}
                className="px-3 py-2 rounded-xl border border-red-200 bg-red-50 text-red-700 text-xs font-semibold hover:bg-red-100 disabled:opacity-50"
              >
                Disable MFA
              </button>
            </div>
            {rotatedCodes && (
              <div className="p-3 rounded-xl bg-[#F3F5F0] border border-[#DCE0DC]">
                <div className="text-xs font-bold text-[#26382B] mb-1.5">New Recovery Codes (shown once)</div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                  {rotatedCodes.map((rc) => (
                    <code key={rc} className="text-[11px] bg-white border border-[#DCE0DC] rounded px-2 py-1 text-center font-mono">
                      {rc}
                    </code>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      <div className="koji-saas-card p-4 space-y-3">
        <div className="flex items-center gap-2"><Globe className="w-4 h-4 text-[#596B42]" /><h2 className="text-sm font-semibold">Custom Domains</h2></div>
        <form onSubmit={async (e) => { e.preventDefault(); await api.addDomain(domainHost); setDomainHost(''); await load(); }} className="flex gap-2 max-w-lg">
          <input required className="koji-saas-input text-xs" placeholder="order.yourbrand.com" value={domainHost} onChange={(e) => setDomainHost(e.target.value)} />
          <button type="submit" className="koji-saas-btn-primary px-3 text-xs shrink-0">Register Domain</button>
        </form>
        <div className="space-y-1.5 text-xs">
          {domains.length === 0 ? <p className="text-zinc-400">No custom domains registered. Default URL is <code>/t/{tenantSlug}</code>.</p> : domains.map((d) => (
            <div key={d.id} className="p-2.5 rounded-lg border border-zinc-200 flex flex-wrap justify-between gap-2">
              <div><strong>{d.hostname}</strong> · TXT: <code>{d.verification_token}</code></div>
              <span className="koji-saas-badge bg-amber-50 text-amber-700">{d.verification_status}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="koji-saas-card koji-table-wrap">
        <div className="px-4 py-3 border-b border-zinc-200 flex items-center gap-2 font-semibold text-sm"><ShieldCheck className="w-4 h-4 text-[#596B42]" />Tenant Audit Log</div>
        <table className="koji-saas-table">
          <thead><tr><th>Time</th><th>Actor</th><th>Action</th><th>Target</th></tr></thead>
          <tbody>
            {logs.length === 0 ? <tr><td colSpan={4} className="text-center py-6 text-zinc-400">No audit events recorded yet.</td></tr> : logs.map((l) => (
              <tr key={l.id}>
                <td className="text-xs text-zinc-500 whitespace-nowrap">{new Date(l.created_at).toLocaleString()}</td>
                <td className="font-medium text-zinc-900">{l.actor_email}</td>
                <td><span className="koji-saas-badge bg-zinc-100 text-zinc-700">{l.action}</span></td>
                <td className="text-xs text-zinc-500">{l.target_type} {l.target_id || ''}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
