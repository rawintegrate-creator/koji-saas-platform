import React, { useCallback, useEffect, useState } from 'react';
import { FlaskConical, Plus, RefreshCw, Rocket } from 'lucide-react';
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
      onToast('R&D experiment created (isolated from production stock).', 'success');
      await loadProjects();
    } catch (err) {
      onToast((err as Error).message, 'error');
    }
  };

  const handleRelease = async (id: string) => {
    try {
      await releaseRndProject(id, 'tenant-koji-space', resolveBearer);
      onToast('Released immutable recipe snapshot to production.', 'success');
      await loadProjects();
    } catch (err) {
      onToast((err as Error).message, 'error');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#17181B] flex items-center gap-2">
            <FlaskConical className="w-5 h-5 text-[#E85B19]" />
            KOJI R&amp;D — Product Development Studio
          </h2>
          <p className="text-xs text-[#64676D]">
            Connected to <code>/api/rnd/projects</code> (entitlement-gated by <code>rnd.product_development</code>). Experiments never deduct production stock.
          </p>
        </div>
        <button
          type="button"
          onClick={loadProjects}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-200 bg-white text-xs font-semibold hover:bg-neutral-50 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {error && (
        <div className="p-3 rounded-xl border border-red-200 bg-red-50 text-xs text-red-700 font-medium">
          {error}
        </div>
      )}

      {(effectiveRole === 'owner' || effectiveRole === 'manager') && (
        <form onSubmit={handleCreate} className="bg-white border border-neutral-200 rounded-xl p-4 grid grid-cols-1 md:grid-cols-6 gap-2.5">
          <input
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="Code (RND-102)"
            className="h-9 px-3 rounded-lg border border-neutral-200 text-xs"
            required
          />
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Formula name…"
            className="h-9 px-3 rounded-lg border border-neutral-200 text-xs md:col-span-2"
            required
          />
          <input
            type="number"
            value={estimatedHpp}
            onChange={(e) => setEstimatedHpp(e.target.value)}
            placeholder="Est. HPP"
            className="h-9 px-3 rounded-lg border border-neutral-200 text-xs tabular-nums"
          />
          <input
            type="number"
            value={targetPrice}
            onChange={(e) => setTargetPrice(e.target.value)}
            placeholder="Target Price"
            className="h-9 px-3 rounded-lg border border-neutral-200 text-xs tabular-nums"
          />
          <button
            type="submit"
            className="h-9 px-3 rounded-lg bg-[#E85B19] text-white text-xs font-semibold inline-flex items-center justify-center gap-1 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> New Experiment
          </button>
          <input
            value={allergens}
            onChange={(e) => setAllergens(e.target.value)}
            placeholder="Allergens (comma-separated, e.g. Dairy, Gluten)"
            className="h-9 px-3 rounded-lg border border-neutral-200 text-xs md:col-span-6"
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
            <div key={p.id} className="bg-white border border-neutral-200 rounded-xl p-4 flex flex-col justify-between gap-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="font-mono text-[11px] text-neutral-500">{p.code} · v{p.version}</div>
                  <div className="text-sm font-bold text-neutral-900">{p.name}</div>
                </div>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                    p.stage === 'released'
                      ? 'bg-emerald-50 text-emerald-700'
                      : 'bg-orange-50 text-orange-700'
                  }`}
                >
                  {p.stage}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2 text-xs bg-neutral-50 rounded-lg p-3 tabular-nums">
                <div>
                  <span className="text-neutral-500 block text-[10px]">Est. HPP</span>
                  <strong>Rp {p.estimatedHppIdr.toLocaleString('id-ID')}</strong>
                </div>
                <div>
                  <span className="text-neutral-500 block text-[10px]">Target Price</span>
                  <strong>Rp {p.targetPriceIdr.toLocaleString('id-ID')}</strong>
                </div>
                <div>
                  <span className="text-neutral-500 block text-[10px]">Margin</span>
                  <strong className="text-emerald-700">{margin}%</strong>
                </div>
              </div>

              <div className="flex items-center justify-between text-xs pt-2 border-t border-neutral-100">
                <span className="text-neutral-500">
                  Allergens: <strong className="text-neutral-800">{p.allergens.join(', ') || 'None'}</strong>
                </span>
                {p.stage !== 'released' && effectiveRole === 'owner' && (
                  <button
                    type="button"
                    onClick={() => handleRelease(p.id)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#E85B19] text-white text-xs font-semibold cursor-pointer"
                  >
                    <Rocket className="w-3.5 h-3.5" /> Release Snapshot
                  </button>
                )}
              </div>
            </div>
          );
        })}
        {!loading && projects.length === 0 && !error && (
          <div className="col-span-full p-8 text-center text-xs text-neutral-500 bg-white border border-neutral-200 rounded-xl">
            No R&amp;D projects found for this tenant yet.
          </div>
        )}
      </div>
    </div>
  );
}
