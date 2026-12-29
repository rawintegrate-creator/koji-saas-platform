import React, { useState } from 'react';
import { ArrowLeft, Lock, ShieldCheck } from 'lucide-react';
import { useI18n } from '../../context/I18nContext';
import { KojiHorizontalWordmark, KojiLogoMark } from '../shared/KojiBrand';
import { Badge, Button, Input, LanguageToggle } from '../ui';

export function KojiAuthScreen({
  onBack,
  onContinueWorkspace,
  onContinueLegacyAuth,
}: {
  onBack: () => void;
  onContinueWorkspace: (role: 'superadmin' | 'backoffice' | 'staff' | 'rnd') => void;
  onContinueLegacyAuth?: () => void;
}) {
  const { t } = useI18n();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  return (
    <div className="min-h-screen bg-[#F5F6F8] flex flex-col lg:flex-row">
      {/* Left Brand Panel */}
      <div className="lg:w-[46%] bg-[#181B1D] text-white p-8 sm:p-12 flex flex-col justify-between">
        <div className="flex items-center justify-between gap-4">
          <KojiHorizontalWordmark dark heightPx={26} />
          <Button variant="tertiary" size="compact" onClick={onBack} className="text-[#B8BFBC] hover:text-white hover:bg-white/10" leftIcon={<ArrowLeft className="w-4 h-4" />}>
            {t('Back', 'Kembali')}
          </Button>
        </div>

        <div className="my-12 space-y-6 max-w-md">
          <Badge tone="orange">KOJI IDENTITY &amp; ACCESS</Badge>
          <h1 className="text-3xl sm:text-4xl font-bold tracking-[-0.025em] leading-tight">
            {t('Enterprise access with strict tenant isolation.', 'Akses enterprise dengan isolasi tenant yang ketat.')}
          </h1>
          <p className="text-sm text-[#B8BFBC] leading-relaxed">
            {t(
              'Sign in to access Platform Superadmin, Tenant Back Office, Staff POS/KDS, or KOJI R&D Studio according to your verified role and outlet scope.',
              'Masuk untuk mengakses Platform Superadmin, Back Office Tenant, POS/KDS Staf, atau Studio R&D KOJI sesuai peran dan cakupan outlet Anda.'
            )}
          </p>
          <div className="grid grid-cols-2 gap-3 pt-2">
            <div className="rounded-xl bg-[#25292B] border border-[#343A3D] p-3.5">
              <ShieldCheck className="w-4 h-4 text-[#F99560] mb-1.5" />
              <div className="text-xs font-semibold">RBAC &amp; Entitlements</div>
              <div className="text-[11px] text-[#858D90] mt-0.5">{t('Server-enforced permissions', 'Izin divalidasi server')}</div>
            </div>
            <div className="rounded-xl bg-[#25292B] border border-[#343A3D] p-3.5">
              <Lock className="w-4 h-4 text-[#F99560] mb-1.5" />
              <div className="text-xs font-semibold">MFA &amp; Audit Trail</div>
              <div className="text-[11px] text-[#858D90] mt-0.5">{t('Full session visibility', 'Visibilitas sesi penuh')}</div>
            </div>
          </div>
        </div>

        <div className="text-xs text-[#858D90]">
          RAW DIGITAL TECH · Blk. K Jl. Griyashanta No.360, Malang
        </div>
      </div>

      {/* Right Auth Form */}
      <div className="flex-1 flex flex-col justify-between p-6 sm:p-12">
        <div className="flex justify-end">
          <LanguageToggle />
        </div>

        <div className="w-full max-w-md mx-auto my-8 koji-surface p-6 sm:p-8 space-y-6">
          <div className="flex items-center gap-3">
            <KojiLogoMark variant="amber-tile" heightPx={40} />
            <div>
              <h2 className="text-xl font-bold text-[#17181B]">
                {mode === 'login' ? t('Sign in to KOJI', 'Masuk ke KOJI') : t('Create Organization', 'Buat Organisasi')}
              </h2>
              <p className="text-xs text-[#64676D]">
                {mode === 'login'
                  ? t('Enter your work credentials to continue', 'Masukkan kredensial kerja Anda untuk melanjutkan')
                  : t('Start your multi-outlet F&B workspace', 'Mulai workspace F&B multi-outlet Anda')}
              </p>
            </div>
          </div>

          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              onContinueWorkspace('backoffice');
            }}
          >
            <Input
              label={t('Work Email', 'Email Kerja')}
              type="email"
              placeholder="name@company.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <Input
              label={t('Password', 'Kata Sandi')}
              type="password"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <Button type="submit" size="touch" className="w-full">
              {mode === 'login' ? t('Sign In to Workspace', 'Masuk ke Workspace') : t('Create Account', 'Buat Akun')}
            </Button>
          </form>

          {onContinueLegacyAuth && (
            <Button variant="secondary" className="w-full" onClick={onContinueLegacyAuth}>
              {t('Continue with Google / Member Auth', 'Lanjut dengan Google / Autentikasi Member')}
            </Button>
          )}

          <div className="pt-4 border-t border-[#EDF0F4]">
            <div className="text-[11px] font-semibold text-[#64676D] uppercase tracking-wider mb-2.5">
              {t('Quick Experience Preview', 'Pratinjau Cepat Experience')}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Button variant="secondary" size="compact" onClick={() => onContinueWorkspace('superadmin')}>
                Superadmin
              </Button>
              <Button variant="secondary" size="compact" onClick={() => onContinueWorkspace('backoffice')}>
                Back Office
              </Button>
              <Button variant="secondary" size="compact" onClick={() => onContinueWorkspace('staff')}>
                Staff POS / KDS
              </Button>
              <Button variant="secondary" size="compact" onClick={() => onContinueWorkspace('rnd')}>
                KOJI R&amp;D Studio
              </Button>
            </div>
          </div>

          <div className="text-center text-xs text-[#64676D]">
            {mode === 'login' ? (
              <button type="button" onClick={() => setMode('register')} className="text-[#CE480F] font-semibold hover:underline cursor-pointer">
                {t('Need an organization account? Register', 'Belum punya akun organisasi? Daftar')}
              </button>
            ) : (
              <button type="button" onClick={() => setMode('login')} className="text-[#CE480F] font-semibold hover:underline cursor-pointer">
                {t('Already have an account? Sign in', 'Sudah punya akun? Masuk')}
              </button>
            )}
          </div>
        </div>

        <div className="text-center text-[11px] text-[#858992]">
          KOJI Platform v3.0 · Clean Orange Modern Glass
        </div>
      </div>
    </div>
  );
}
