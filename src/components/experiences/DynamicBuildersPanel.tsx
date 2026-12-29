import React, { useState } from 'react';
import { ArrowDown, ArrowUp, Check, Eye, EyeOff, Plus, ShieldAlert } from 'lucide-react';
import { useI18n } from '../../context/I18nContext';
import { Badge, Button, Card, SegmentedTabs } from '../ui';

export function DynamicBuildersPanel() {
  const { t } = useI18n();
  const [tab, setTab] = useState<'nav' | 'form' | 'shift'>('nav');

  const [navNodes, setNavNodes] = useState([
    { id: 'n1', label: 'Dashboard', routeKey: '/app/dashboard', visible: true, entitlement: 'core.dashboard' },
    { id: 'n2', label: 'POS & Orders', routeKey: '/app/pos', visible: true, entitlement: 'pos.cashier' },
    { id: 'n3', label: 'Inventory & Warehouse', routeKey: '/app/inventory', visible: true, entitlement: 'inventory.ledger' },
    { id: 'n4', label: 'KOJI R&D Studio', routeKey: '/rnd', visible: true, entitlement: 'rnd.product_development' },
    { id: 'n5', label: 'Finance & Accounting', routeKey: '/app/finance', visible: false, entitlement: 'finance.ledger' },
  ]);

  const [formFields, setFormFields] = useState([
    { id: 'f1', label: 'Opening Cash Balance', type: 'currency', required: true },
    { id: 'f2', label: 'Espresso Machine Bar Photo', type: 'photo', required: true },
    { id: 'f3', label: 'Shift Handover Notes', type: 'textarea', required: false },
  ]);

  const moveNav = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= navNodes.length) return;
    const copy = [...navNodes];
    [copy[idx], copy[target]] = [copy[target], copy[idx]];
    setNavNodes(copy);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#17181B]">
            {t('Dynamic Navigation, Form & Shift Builders', 'Dynamic Navigation, Form & Shift Builders')}
          </h1>
          <p className="text-sm text-[#64676D]">
            {t(
              'Configure tenant navigation, operational forms, and 1–4+ shift workflows within registered entitlement guardrails.',
              'Atur navigasi tenant, form operasional, dan alur 1–4+ shift dalam batasan hak fitur terdaftar.'
            )}
          </p>
        </div>
        <SegmentedTabs
          activeId={tab}
          onChange={(v) => setTab(v as 'nav' | 'form' | 'shift')}
          items={[
            { id: 'nav', label: t('Navigation Builder', 'Builder Navigasi') },
            { id: 'form', label: t('Form Builder', 'Builder Form') },
            { id: 'shift', label: t('Shift & Workflow', 'Shift & Alur Kerja') },
          ]}
        />
      </div>

      {tab === 'nav' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <Card className="lg:col-span-8 space-y-3">
            <div className="flex items-center justify-between pb-3 border-b border-[#EDF0F4]">
              <strong className="text-sm">{t('Registered Page Registry Order', 'Urutan Halaman Terdaftar')}</strong>
              <Badge tone="orange">Draft v2.1</Badge>
            </div>
            {navNodes.map((n, idx) => (
              <div key={n.id} className="p-3 rounded-xl border border-[#E3E5E8] bg-[#F5F6F8] flex items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-semibold text-[#17181B]">{n.label}</div>
                  <div className="text-[11px] font-mono text-[#64676D]">{n.routeKey} · {n.entitlement}</div>
                </div>
                <div className="flex items-center gap-1.5">
                  <Button variant="secondary" size="compact" onClick={() => moveNav(idx, -1)} aria-label="Move up">
                    <ArrowUp className="w-3.5 h-3.5" />
                  </Button>
                  <Button variant="secondary" size="compact" onClick={() => moveNav(idx, 1)} aria-label="Move down">
                    <ArrowDown className="w-3.5 h-3.5" />
                  </Button>
                  <Button
                    variant="secondary"
                    size="compact"
                    onClick={() =>
                      setNavNodes((prev) => prev.map((x) => (x.id === n.id ? { ...x, visible: !x.visible } : x)))
                    }
                  >
                    {n.visible ? <Eye className="w-3.5 h-3.5 text-[#16834A]" /> : <EyeOff className="w-3.5 h-3.5 text-[#858992]" />}
                  </Button>
                </div>
              </div>
            ))}
          </Card>

          <Card className="lg:col-span-4 space-y-4">
            <strong className="text-sm block">{t('Guardrail Validation', 'Validasi Guardrail')}</strong>
            <div className="p-3.5 rounded-xl bg-[#ECFDF3] border border-[#B7EACD] text-xs text-[#16834A] flex items-start gap-2">
              <Check className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{t('All visible items match granted tenant entitlements.', 'Semua item terlihat sesuai hak fitur tenant.')}</span>
            </div>
            <div className="p-3.5 rounded-xl bg-[#FFF8EB] border border-[#F5D799] text-xs text-[#A96500] flex items-start gap-2">
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{t('Separated from F&B Product Menu catalog.', 'Terpisah dari katalog Menu Produk F&B.')}</span>
            </div>
            <Button className="w-full">{t('Publish Navigation v2.1', 'Publikasikan Navigasi v2.1')}</Button>
          </Card>
        </div>
      )}

      {tab === 'form' && (
        <Card className="space-y-4">
          <div className="flex items-center justify-between">
            <strong className="text-sm">{t('Daily Outlet Report Schema', 'Skema Laporan Harian Outlet')}</strong>
            <Button
              size="compact"
              leftIcon={<Plus className="w-3.5 h-3.5" />}
              onClick={() =>
                setFormFields((prev) => [
                  ...prev,
                  { id: `f${prev.length + 1}`, label: `Custom Check #${prev.length + 1}`, type: 'text', required: false },
                ])
              }
            >
              {t('Add Field', 'Tambah Field')}
            </Button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {formFields.map((f) => (
              <div key={f.id} className="p-4 rounded-xl border border-[#E3E5E8] bg-[#F5F6F8]">
                <div className="text-sm font-semibold">{f.label}</div>
                <div className="text-xs font-mono text-[#64676D] mt-1">
                  type: {f.type} · {f.required ? 'required' : 'optional'}
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {tab === 'shift' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[
            { name: 'Shift 1 · Opening', time: '07:00 – 13:00', tasks: ['Bar Calibration', 'Pastry Display', 'Opening Cash'] },
            { name: 'Shift 2 · Peak Mid', time: '12:00 – 18:00', tasks: ['Prep Restock', 'Mid-Day Stock Check', 'Queue Expo'] },
            { name: 'Shift 3 · Closing', time: '17:00 – 22:30', tasks: ['Daily Stock Opname', 'Cashier 2x Closing', 'Sanitation Photo'] },
          ].map((s) => (
            <Card key={s.name} className="space-y-3">
              <div className="flex items-center justify-between">
                <strong className="text-sm">{s.name}</strong>
                <Badge tone="orange">{s.time}</Badge>
              </div>
              <div className="space-y-2">
                {s.tasks.map((tk) => (
                  <div key={tk} className="p-2.5 rounded-lg bg-[#F5F6F8] border border-[#E3E5E8] text-xs font-medium">
                    {tk}
                  </div>
                ))}
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
