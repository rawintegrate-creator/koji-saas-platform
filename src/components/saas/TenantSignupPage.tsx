import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  CheckCircle2,
  CircleAlert,
  Globe,
  Layers,
  Lock,
  Sparkles,
} from 'lucide-react';
import { STANDARD_WEBSITE_TEMPLATES } from '../../data/websiteTemplates';
import { loginWithStaffEmail } from '../../services/staffPortalAuthService';

interface TenantSignupPageProps {
  onBackToLanding: () => void;
  onGoToLogin: () => void;
  onRegisteredAndLoggedIn: () => void;
}

function toSlug(val: string): string {
  return val
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

export function TenantSignupPage({
  onBackToLanding,
  onGoToLogin,
  onRegisteredAndLoggedIn,
}: TenantSignupPageProps) {
  const [form, setForm] = useState({
    businessName: '',
    slug: '',
    ownerName: '',
    ownerEmail: '',
    password: '',
    phone: '',
    address: '',
    businessType: 'cafe',
    templateId: 'cafe',
    planCode: 'starter',
  });
  const [slugTouched, setSlugTouched] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successInfo, setSuccessInfo] = useState<{ tenantName: string; slug: string } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const regRes = await fetch('/api/public/tenants/register', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(form),
      });
      const regData = await regRes.json().catch(() => ({}));
      if (!regRes.ok) {
        throw new Error(regData.error || `Pendaftaran gagal (${regRes.status}).`);
      }

      // Auto-login immediately (sets HttpOnly session cookie) into the newly provisioned tenant Back Office
      try {
        await loginWithStaffEmail(form.ownerEmail.trim().toLowerCase(), form.password);
        setSuccessInfo({ tenantName: regData.tenant?.name || form.businessName, slug: regData.tenant?.slug || form.slug });
        setTimeout(() => {
          onRegisteredAndLoggedIn();
        }, 700);
        return;
      } catch {
        setSuccessInfo({ tenantName: regData.tenant?.name || form.businessName, slug: regData.tenant?.slug || form.slug });
        setTimeout(() => onGoToLogin(), 900);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mendaftarkan tenant.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="koji-saas-root min-h-[100dvh] w-full flex flex-col justify-center p-4 sm:p-8"
      style={{ backgroundSize: 'cover', backgroundPosition: 'center' }}
    >
      <div className="mx-auto w-full max-w-5xl">
        <div className="mb-4 flex items-center justify-between">
          <button
            type="button"
            onClick={onBackToLanding}
            className="koji-saas-btn-secondary px-3.5 py-2 text-xs inline-flex items-center gap-1.5"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Kembali ke KOJI SaaS
          </button>
          <button
            type="button"
            onClick={onGoToLogin}
            className="text-xs font-semibold text-[#26382B] hover:underline"
          >
            Sudah punya akun? Masuk Back Office →
          </button>
        </div>

        <div className="koji-glass-panel grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
          {/* Left Luxury Glass Info Panel */}
          <div className="lg:col-span-5 bg-gradient-to-br from-[#1C3524] via-[#2F4632] to-[#596B42] p-7 sm:p-8 text-white flex flex-col justify-between gap-6">
            <div className="space-y-4">
              <div className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-[11px] font-semibold backdrop-blur-md">
                <Sparkles className="w-3.5 h-3.5 text-[#DCE0DC]" />
                <span>Trial 14 Hari · Langsung Aktif</span>
              </div>
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-white/15 border border-white/25 flex items-center justify-center">
                  <Layers className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-lg font-extrabold leading-none">KOJI SaaS</div>
                  <div className="text-[11px] text-white/75 mt-0.5">by RAW DIGITAL TECH</div>
                </div>
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold leading-tight">
                Daftarkan bisnis F&amp;B Anda dalam 60 detik.
              </h1>
              <p className="text-xs sm:text-sm text-white/80 leading-relaxed">
                Begitu selesai daftar, workspace terisolasi Anda langsung siap digunakan: Back Office, POS, Kitchen Display,
                Inventory &amp; Recipe BOM, Native Commerce, Double-Entry Finance, dan Website Builder non-3D.
              </p>
            </div>

            <div className="space-y-2.5 text-xs text-white/85">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#A6B392] shrink-0" />
                <span>Isolasi data penuh per tenant &amp; multi-cabang</span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#A6B392] shrink-0" />
                <span>Storefront langsung siap di <code>/t/{form.slug || 'bisnis-anda'}</code></span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#A6B392] shrink-0" />
                <span>Chart of Accounts, POS, KDS &amp; CRM langsung aktif</span>
              </div>
            </div>
          </div>

          {/* Right Registration Form */}
          <form onSubmit={handleSubmit} className="lg:col-span-7 p-6 sm:p-8 space-y-5 bg-white/70 backdrop-blur-xl">
            <div>
              <h2 className="text-lg font-extrabold text-[#1E3323]">Buat Akun Bisnis (Tenant Baru)</h2>
              <p className="text-xs text-[#5E685C] mt-0.5">
                Lengkapi profil bisnis dan akun Owner Anda di bawah ini.
              </p>
            </div>

            {error && (
              <div className="p-3 rounded-2xl border border-red-200 bg-red-50 text-red-700 text-xs flex items-center gap-2">
                <CircleAlert className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {successInfo && (
              <div className="p-4 rounded-2xl border border-emerald-200 bg-emerald-50 text-emerald-800 text-xs flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>
                  Workspace <strong>{successInfo.tenantName}</strong> (<code>/t/{successInfo.slug}</code>) berhasil dibuat! Mengarahkan ke Back Office...
                </span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="sm:col-span-2">
                <label className="text-[11px] font-semibold text-[#26382B] block mb-1">Nama Bisnis / Brand *</label>
                <div className="relative">
                  <Building2 className="w-4 h-4 text-[#596B42] absolute left-3 top-2.5" />
                  <input
                    required
                    className="koji-saas-input pl-9 text-sm"
                    placeholder="Contoh: Marwa Coffee & Bistro"
                    value={form.businessName}
                    onChange={(e) => {
                      const val = e.target.value;
                      setForm((f) => ({
                        ...f,
                        businessName: val,
                        slug: slugTouched ? f.slug : toSlug(val),
                      }));
                    }}
                  />
                </div>
              </div>

              <div>
                <label className="text-[11px] font-semibold text-[#26382B] block mb-1">URL Storefront *</label>
                <div className="flex items-center rounded-xl border border-[#C6CDC5] bg-white overflow-hidden">
                  <span className="px-2.5 py-2 text-xs text-[#5E685C] bg-[#F3F5F0] border-r border-[#DCE0DC] font-mono">/t/</span>
                  <input
                    required
                    className="flex-1 px-2.5 py-2 text-xs font-mono outline-none bg-white"
                    placeholder="marwa-bistro"
                    value={form.slug}
                    onChange={(e) => {
                      setSlugTouched(true);
                      setForm({ ...form, slug: toSlug(e.target.value) });
                    }}
                  />
                </div>
              </div>

              <div>
                <label className="text-[11px] font-semibold text-[#26382B] block mb-1">Template Website</label>
                <div className="relative">
                  <Globe className="w-3.5 h-3.5 text-[#596B42] absolute left-3 top-2.5" />
                  <select
                    className="koji-saas-input pl-8 text-xs"
                    value={form.templateId}
                    onChange={(e) => setForm({ ...form, templateId: e.target.value, businessType: e.target.value })}
                  >
                    {STANDARD_WEBSITE_TEMPLATES.map((tpl) => (
                      <option key={tpl.id} value={tpl.id}>
                        {tpl.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="text-[11px] font-semibold text-[#26382B] block mb-1">Nama Owner *</label>
                <input
                  required
                  className="koji-saas-input text-xs"
                  placeholder="Nama lengkap Anda"
                  value={form.ownerName}
                  onChange={(e) => setForm({ ...form, ownerName: e.target.value })}
                />
              </div>

              <div>
                <label className="text-[11px] font-semibold text-[#26382B] block mb-1">Email Login Owner *</label>
                <input
                  required
                  type="email"
                  className="koji-saas-input text-xs"
                  placeholder="owner@bisnisanda.com"
                  value={form.ownerEmail}
                  onChange={(e) => setForm({ ...form, ownerEmail: e.target.value })}
                />
              </div>

              <div>
                <label className="text-[11px] font-semibold text-[#26382B] block mb-1">Password (min. 8 karakter) *</label>
                <div className="relative">
                  <Lock className="w-3.5 h-3.5 text-[#596B42] absolute left-3 top-2.5" />
                  <input
                    required
                    minLength={8}
                    type="password"
                    className="koji-saas-input pl-8 text-xs"
                    placeholder="••••••••"
                    value={form.password}
                    onChange={(e) => setForm({ ...form, password: e.target.value })}
                  />
                </div>
              </div>

              <div>
                <label className="text-[11px] font-semibold text-[#26382B] block mb-1">Paket Trial 14 Hari</label>
                <select
                  className="koji-saas-input text-xs"
                  value={form.planCode}
                  onChange={(e) => setForm({ ...form, planCode: e.target.value })}
                >
                  <option value="starter">Starter — Rp 299.000/bln (1 cabang)</option>
                  <option value="growth">Growth — Rp 799.000/bln (Multi-cabang)</option>
                  <option value="enterprise">Enterprise — Custom</option>
                </select>
              </div>

              <div>
                <label className="text-[11px] font-semibold text-[#26382B] block mb-1">No. WhatsApp / Telepon</label>
                <input
                  className="koji-saas-input text-xs"
                  placeholder="+62 812..."
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                />
              </div>

              <div>
                <label className="text-[11px] font-semibold text-[#26382B] block mb-1">Alamat Outlet Utama</label>
                <input
                  className="koji-saas-input text-xs"
                  placeholder="Kota & alamat bisnis"
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting || Boolean(successInfo)}
              className="koji-saas-btn-primary w-full py-3 text-sm inline-flex items-center justify-center gap-2 rounded-2xl"
            >
              <span>{submitting ? 'Menyiapkan Workspace Anda...' : 'Daftar & Buka Back Office Sekarang'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
