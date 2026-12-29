import React, { useCallback, useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { FlaskConical, Plus, RefreshCw, Rocket } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useI18n } from '../../context/I18nContext';
import {
  createRndProject,
  fetchRndProjects,
  releaseRndProject,
  type RndProjectDto,
} from '../../services/platformService';

export function KojiRndStudioTab({
  effectiveRole,
  resolveBearer,
  onToast,
}: {
  effectiveRole: string;
  resolveBearer: () => Promise<string | null>;
  onToast: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}) {
  const { t } = useI18n();
  const [projects, setProjects] = useState<RndProjectDto[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [targetPrice, setTargetPrice] = useState('35000');
  const [estimatedHpp, setEstimatedHpp] = useState('9500');
  const [allergens, setAllergens] = useState('Dairy');

  const loadProjects = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchRndProjects('tenant-koji-space', resolveBearer);
      setProjects(res.projects);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [resolveBearer]);

  useEffect(() => {
    loadProjects();
  }, [loadProjects]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim() || !name.trim()) return;
    try {
      await createRndProject(
        {
          code: code.trim(),
          name: name.trim(),
          targetPriceIdr: Number(targetPrice) || 0,
          estimatedHppIdr: Number(estimatedHpp) || 0,
          allergens: allergens.split(',').map((s) => s.trim()).filter(Boolean),
        },
        resolveBearer
      );
      setCode('');
      setName('');
      onToast(
        t('R&D experiment created (isolated from production stock).', 'Eksperimen R&D dibuat (terisolasi dari stok produksi).'),
        'success'
      );
      await loadProjects();
    } catch (err) {
      onToast((err as Error).message, 'error');
    }
  };

  const handleRelease = async (id: string) => {
    try {
      await releaseRndProject(id, 'tenant-koji-space', resolveBearer);
      onToast(
        t('Released immutable recipe snapshot to production.', 'Snapshot resep dirilis ke produksi.'),
        'success'
      );
      await loadProjects();
    } catch (err) {
      onToast((err as Error).message, 'error');
    }
  };

  const chartData = projects.map((p) => ({
    name: p.code,
    HPP: Math.round(p.estimatedHppIdr / 1000),
    TargetPrice: Math.round(p.targetPriceIdr / 1000),
  }));

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18 }}
      className="space-y-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#17181B] flex items-center gap-2">
            <FlaskConical className="w-5 h-5 text-[#E85B19]" />
            {t('KOJI R&D — Product Development Studio', 'KOJI R&D — Studio Pengembangan Produk')}
          </h2>
          <p className="text-xs text-[#64676D]">
            {t(
              'Connected to /api/rnd/projects (entitlement-gated). Experiments never deduct production stock.',
              'Terhubung ke /api/rnd/projects (terbatas entitlement). Eksperimen tidak memotong stok produksi.'
            )}
          </p>
        </div>
        <button
          type="button"
          onClick={loadProjects}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E3E5E8] bg-white text-xs font-semibold hover:bg-[#F5F6F8] cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          {t('Refresh', 'Muat Ulang')}
        </button>
      </div>

      {error && (
        <div className="p-3 rounded-xl border border-red-200 bg-red-50 text-xs text-red-700 font-medium">
          {error}
        </div>
      )}

      {/* Tremor-style Economics Comparison Chart */}
      {chartData.length > 0 && (
        <div className="bg-white border border-[#E3E5E8] rounded-xl p-4">
          <div className="flex items-center justify-between mb-3">
            <div>
              <div className="text-xs font-bold text-[#17181B]">
                {t('HPP vs Target Price (in thousands IDR)', 'Perbandingan HPP vs Harga Target (ribuan IDR)')}
              </div>
              <div className="text-[11px] text-[#64676D]">
                {t('Orange: Estimated HPP · Blue: Target Selling Price', 'Oranye: Estimasi HPP · Biru: Harga Jual Target')}
              </div>
            </div>
          </div>
          <div className="h-[190px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#EDF0F4" />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64676D' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: '#64676D' }} axisLine={false} tickLine={false} />
                <Tooltip />
                <Bar dataKey="HPP" fill="#E85B19" radius={[6, 6, 0, 0]} />
                <Bar dataKey="TargetPrice" fill="#3478C6" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {(effectiveRole === 'owner' || effectiveRole === 'manager') && (
        <form onSubmit={handleCreate} className="bg-white border border-[#E3E5E8] rounded-xl p-4 grid grid-cols-1 md:grid-cols-6 gap-2.5">
          <input
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder={t('Code (RND-102)', 'Kode (RND-102)')}
            className="h-9 px-3 rounded-lg border border-[#E3E5E8] text-xs"
            required
          />
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={t('Formula name…', 'Nama formula…')}
            className="h-9 px-3 rounded-lg border border-[#E3E5E8] text-xs md:col-span-2"
            required
          />
          <input
            type="number"
            value={estimatedHpp}
            onChange={(e) => setEstimatedHpp(e.target.value)}
            placeholder="Est. HPP"
            className="h-9 px-3 rounded-lg border border-[#E3E5E8] text-xs tabular-nums"
          />
          <input
            type="number"
            value={targetPrice}
            onChange={(e) => setTargetPrice(e.target.value)}
            placeholder={t('Target Price', 'Harga Target')}
            className="h-9 px-3 rounded-lg border border-[#E3E5E8] text-xs tabular-nums"
          />
          <button
            type="submit"
            className="h-9 px-3 rounded-lg bg-[#E85B19] hover:bg-[#CE480F] text-white text-xs font-semibold inline-flex items-center justify-center gap-1 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> {t('New Experiment', 'Eksperimen Baru')}
          </button>
          <input
            value={allergens}
            onChange={(e) => setAllergens(e.target.value)}
            placeholder={t('Allergens (comma-separated, e.g. Dairy, Gluten)', 'Alergen (pisah koma, mis. Susu, Gluten)')}
            className="h-9 px-3 rounded-lg border border-[#E3E5E8] text-xs md:col-span-6"
          />
        </form>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {projects.map((p) => {
          const margin =
            p.targetPriceIdr > 0
              ? Math.round(((p.targetPriceIdr - p.estimatedHppIdr) / p.targetPriceIdr) * 100)
              : 0;
          return (
            <div key={p.id} className="bg-white border border-[#E3E5E8] rounded-xl p-4 flex flex-col justify-between gap-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="font-mono text-[11px] text-[#64676D]">{p.code} · v{p.version}</div>
                  <div className="text-sm font-bold text-[#17181B]">{p.name}</div>
                </div>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                    p.stage === 'released'
                      ? 'bg-[#ECFDF3] text-[#16834A]'
                      : 'bg-[#FFF1E8] text-[#A9360C]'
                  }`}
                >
                  {p.stage}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2 text-xs bg-[#F5F6F8] rounded-lg p-3 tabular-nums">
                <div>
                  <span className="text-[#64676D] block text-[10px]">Est. HPP</span>
                  <strong>Rp {p.estimatedHppIdr.toLocaleString('id-ID')}</strong>
                </div>
                <div>
                  <span className="text-[#64676D] block text-[10px]">{t('Target Price', 'Harga Target')}</span>
                  <strong>Rp {p.targetPriceIdr.toLocaleString('id-ID')}</strong>
                </div>
                <div>
                  <span className="text-[#64676D] block text-[10px]">Margin</span>
                  <strong className="text-[#16834A]">{margin}%</strong>
                </div>
              </div>

              <div className="flex items-center justify-between text-xs pt-2 border-t border-[#EDF0F4]">
                <span className="text-[#64676D]">
                  {t('Allergens:', 'Alergen:')}{' '}
                  <strong className="text-[#17181B]">{p.allergens.join(', ') || t('None', 'Tidak ada')}</strong>
                </span>
                {p.stage !== 'released' && effectiveRole === 'owner' && (
                  <button
                    type="button"
                    onClick={() => handleRelease(p.id)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#E85B19] hover:bg-[#CE480F] text-white text-xs font-semibold cursor-pointer"
                  >
                    <Rocket className="w-3.5 h-3.5" /> {t('Release Snapshot', 'Rilis Snapshot')}
                  </button>
                )}
              </div>
            </div>
          );
        })}
        {!loading && projects.length === 0 && !error && (
          <div className="col-span-full p-8 text-center text-xs text-[#64676D] bg-white border border-[#E3E5E8] rounded-xl">
            {t('No R&D projects found for this tenant yet.', 'Belum ada proyek R&D untuk tenant ini.')}
          </div>
        )}
      </div>
    </motion.div>
  );
}
