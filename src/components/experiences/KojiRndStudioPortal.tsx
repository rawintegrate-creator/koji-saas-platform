import React, { useState } from 'react';
import {
  CheckCircle2,
  FlaskConical,
  GitCompare,
  Layers,
  Plus,
  Rocket,
  Sparkles,
} from 'lucide-react';
import { useI18n } from '../../context/I18nContext';
import { KojiAppShell, NavItem } from '../shell/KojiAppShell';
import { Badge, Button, Card, KpiTile } from '../ui';

const RND_PROJECTS = [
  { id: 'RND-101', name: 'Matcha Cream Latte v3', stage: 'Approval', hpp: 9450, targetPrice: 35000, sensory: '4.8 / 5.0', allergen: 'Dairy' },
  { id: 'RND-102', name: 'Spicy Truffle Pasta', stage: 'Trial Batch', hpp: 19800, targetPrice: 58000, sensory: '4.6 / 5.0', allergen: 'Gluten, Dairy' },
  { id: 'RND-103', name: 'Mango Yuzu Fizz', stage: 'Evaluation', hpp: 7200, targetPrice: 32000, sensory: '4.5 / 5.0', allergen: 'None' },
  { id: 'RND-104', name: 'Signature Beef Bowl', stage: 'Released', hpp: 22400, targetPrice: 64000, sensory: '4.9 / 5.0', allergen: 'Soy, Sesame' },
];

export function KojiRndStudioPortal({ onSwitchPortal }: { onSwitchPortal: (p: string) => void }) {
  const { t } = useI18n();
  const [activeNav, setActiveNav] = useState('portfolio');
  const [projects, setProjects] = useState(RND_PROJECTS);
  const [batchScale, setBatchScale] = useState(10);

  const navItems: NavItem[] = [
    { id: 'portfolio', label: t('R&D Portfolio', 'Portofolio R&D'), group: 'KOJI R&D', icon: <FlaskConical className="w-4 h-4" />, badge: projects.length },
    { id: 'formula', label: t('Formula & HPP Simulator', 'Formula & Simulator HPP'), group: 'KOJI R&D', icon: <GitCompare className="w-4 h-4" /> },
    { id: 'ingredients', label: t('Ingredient Library', 'Pustaka Bahan'), group: 'KOJI R&D', icon: <Layers className="w-4 h-4" /> },
    { id: 'release', label: t('Approval & Release Gate', 'Persetujuan & Rilis'), group: 'KOJI R&D', icon: <Rocket className="w-4 h-4" /> },
  ];

  const releaseProject = (id: string) => {
    setProjects((prev) => prev.map((p) => (p.id === id ? { ...p, stage: 'Released' } : p)));
  };

  return (
    <KojiAppShell
      portalLabel="KOJI R&D · PRODUCT DEVELOPMENT STUDIO"
      navItems={navItems}
      activeNavId={activeNav}
      onSelectNav={setActiveNav}
      userName="Head of Culinary R&D"
      userRole="KOJI SPACE Lab"
      headerActions={
        <Button variant="secondary" size="compact" onClick={() => onSwitchPortal('backoffice')}>
          {t('Back Office', 'Back Office')}
        </Button>
      }
    >
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-[#17181B]">
              {t('KOJI R&D — Product Development Studio', 'KOJI R&D — Studio Pengembangan Produk')}
            </h1>
            <p className="text-sm text-[#64676D]">
              {t(
                'Isolated from production stock ledgers until formal approval and controlled release.',
                'Terisolasi dari buku besar stok produksi sampai persetujuan resmi dan rilis terkontrol.'
              )}
            </p>
          </div>
          <Button leftIcon={<Plus className="w-4 h-4" />} onClick={() => setActiveNav('formula')}>
            {t('New Experiment', 'Eksperimen Baru')}
          </Button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <KpiTile label={t('Active Projects', 'Proyek Aktif')} value="18" delta="4 in trial" icon={<FlaskConical className="w-4 h-4" />} />
          <KpiTile label={t('In Testing', 'Dalam Pengujian')} value="7" delta="Sensory & shelf-life" icon={<Sparkles className="w-4 h-4" />} />
          <KpiTile label={t('Pending Approval', 'Menunggu Persetujuan')} value="3" delta="Ready for release" icon={<CheckCircle2 className="w-4 h-4" />} />
          <KpiTile label={t('Released to Prod', 'Dirilis ke Produksi')} value="8" delta="Immutable snapshots" icon={<Rocket className="w-4 h-4" />} />
        </div>

        {activeNav === 'formula' ? (
          <Card className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#EDF0F4]">
              <div>
                <h2 className="text-base font-semibold">Matcha Cream Latte · v3.2 vs v3.1</h2>
                <p className="text-xs text-[#64676D]">
                  {t('Batch scaling & margin simulator (does not mutate live POS menu price).', 'Simulator skala batch & margin (tidak mengubah harga menu POS aktif).')}
                </p>
              </div>
              <div className="flex items-center gap-2 text-xs font-semibold">
                <span>{t('Batch Portions:', 'Porsi Batch:')}</span>
                <input
                  type="number"
                  min={1}
                  max={500}
                  value={batchScale}
                  onChange={(e) => setBatchScale(Number(e.target.value) || 1)}
                  className="w-20 h-8 px-2 rounded-lg border border-[#E3E5E8] text-center tabular-nums"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 tabular-nums">
              <div className="p-4 rounded-xl bg-[#F5F6F8] border border-[#E3E5E8]">
                <div className="text-xs text-[#64676D]">{t('Simulated Unit HPP', 'Simulasi HPP / Porsi')}</div>
                <div className="text-2xl font-bold mt-1">Rp 9.450</div>
              </div>
              <div className="p-4 rounded-xl bg-[#FFF1E8] border border-[#FFDCC8]">
                <div className="text-xs text-[#A9360C]">{t('Projected Gross Margin', 'Proyeksi Margin Kotor')}</div>
                <div className="text-2xl font-bold text-[#CE480F] mt-1">73.0%</div>
              </div>
              <div className="p-4 rounded-xl bg-[#F5F6F8] border border-[#E3E5E8]">
                <div className="text-xs text-[#64676D]">{t('Total Batch Cost', 'Total Biaya Batch')} ({batchScale}×)</div>
                <div className="text-2xl font-bold mt-1">Rp {(9450 * batchScale).toLocaleString('id-ID')}</div>
              </div>
            </div>
          </Card>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {projects.map((p) => {
              const margin = Math.round(((p.targetPrice - p.hpp) / p.targetPrice) * 100);
              return (
                <Card key={p.id} className="flex flex-col justify-between gap-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <span className="font-mono text-[11px] text-[#858992]">{p.id}</span>
                      <h3 className="text-base font-bold text-[#17181B]">{p.name}</h3>
                    </div>
                    <Badge tone={p.stage === 'Released' ? 'success' : p.stage === 'Approval' ? 'orange' : 'info'} dot>
                      {p.stage}
                    </Badge>
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-xs tabular-nums bg-[#F5F6F8] p-3 rounded-xl">
                    <div>
                      <span className="text-[#64676D] block">HPP</span>
                      <strong>Rp {p.hpp.toLocaleString('id-ID')}</strong>
                    </div>
                    <div>
                      <span className="text-[#64676D] block">{t('Margin', 'Margin')}</span>
                      <strong className="text-[#16834A]">{margin}%</strong>
                    </div>
                    <div>
                      <span className="text-[#64676D] block">{t('Sensory', 'Sensori')}</span>
                      <strong>{p.sensory}</strong>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-[#EDF0F4] text-xs">
                    <span className="text-[#64676D]">{t('Allergens:', 'Alergen:')} <strong>{p.allergen}</strong></span>
                    {p.stage !== 'Released' && (
                      <Button size="compact" onClick={() => releaseProject(p.id)}>
                        {t('Approve & Release', 'Setujui & Rilis')}
                      </Button>
                    )}
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </div>
    </KojiAppShell>
  );
}
