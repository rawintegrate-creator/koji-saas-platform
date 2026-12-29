import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useAutoAnimate } from '@formkit/auto-animate/react';
import type { ColumnDef } from '@tanstack/react-table';
import {
  Bar,
  BarChart,
  CartesianGrid,
  PolarAngleAxis,
  PolarGrid,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertCircle,
  CheckCircle2,
  FlaskConical,
  GitCompare,
  Plus,
  Rocket,
  Scale,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { RndIngredientSchema } from '../../../shared/schemas/kojiSchemas';
import { KojiDataGrid } from '../../components/ui/KojiDataGrid';
import {
  KojiDialog,
  KojiTabsContent,
  KojiTabsList,
  KojiTabsRoot,
  KojiTabsTrigger,
} from '../../components/ui/KojiPrimitives';
import { SpotlightCard } from '../../components/ui/adopted/SpotlightCard';
import { CountUpNumber } from '../../components/ui/adopted/CountUpNumber';
import { AnimatedList } from '../../components/ui/adopted/AnimatedList';
import {
  AnimatedBeamStep,
  BorderBeam,
  ShimmerButton,
} from '../../components/ui/adopted/MagicUiPrimitives';
import { KojiPageTransition } from '../../design-system/motion';
import {
  createRndProject,
  fetchRndProjects,
  releaseRndProject,
} from '../../services/platformService';
import {
  createFormulaVersion,
  createRndEvaluation,
  createRndIngredient,
  createRndTrial,
  fetchFormulaDiff,
  fetchFormulaVersions,
  fetchRndApprovals,
  fetchRndEvaluations,
  fetchRndIngredients,
  fetchRndTrials,
  submitRndApproval,
  type RndFormulaLine,
  type RndIngredient,
} from '../../services/ecosystemService';

const PIPELINE_STEPS = [
  { key: 'concept', label: 'Concept' },
  { key: 'formula', label: 'Formula' },
  { key: 'trial', label: 'Trial Batch' },
  { key: 'evaluation', label: 'Sensory' },
  { key: 'approval', label: 'Approval' },
  { key: 'released', label: 'Production Release' },
];

export function KojiRndStudioWorkspace({
  tenantId,
  effectiveRole,
}: {
  tenantId: string;
  effectiveRole: string;
}) {
  const qc = useQueryClient();
  const [selectedProjectId, setSelectedProjectId] = useState<string>('rnd-001');
  const [activeTab, setActiveTab] = useState('portfolio');
  const [scaleMultiplier, setScaleMultiplier] = useState<number>(1);
  const [diffFromId, setDiffFromId] = useState<string>('');
  const [diffToId, setDiffToId] = useState<string>('');
  const [ingredientDialogOpen, setIngredientDialogOpen] = useState(false);
  const [banner, setBanner] = useState<{ tone: 'success' | 'error'; msg: string } | null>(null);
  const [linesParent] = useAutoAnimate();

  // New project form
  const [projCode, setProjCode] = useState('');
  const [projName, setProjName] = useState('');
  const [projHpp, setProjHpp] = useState('9500');
  const [projPrice, setProjPrice] = useState('35000');

  // Formula builder state
  const [verLabel, setVerLabel] = useState('3.3');
  const [verReason, setVerReason] = useState('');
  const [verYield, setVerYield] = useState(1);
  const [verPkgCost, setVerPkgCost] = useState(1400);
  const [formulaLines, setFormulaLines] = useState<RndFormulaLine[]>([]);

  // Trial & Sensory & Approval form states
  const [trialBatchCode, setTrialBatchCode] = useState('TB-2026-015');
  const [trialPlanned, setTrialPlanned] = useState(10);
  const [trialActual, setTrialActual] = useState(9.7);
  const [trialWaste, setTrialWaste] = useState(0.3);
  const [trialNotes, setTrialNotes] = useState('');

  const [sensoryTaste, setSensoryTaste] = useState(5);
  const [sensoryAroma, setSensoryAroma] = useState(4);
  const [sensoryTexture, setSensoryTexture] = useState(5);
  const [sensoryAppearance, setSensoryAppearance] = useState(5);
  const [sensoryNotes, setSensoryNotes] = useState('');

  const [approvalDecision, setApprovalDecision] = useState<'approved' | 'revision_requested' | 'rejected'>('approved');
  const [approvalReason, setApprovalReason] = useState('');
  const [shelfLifeDays, setShelfLifeDays] = useState(3);
  const [packagingSpec, setPackagingSpec] = useState('PET 350ml Cold Cup + Tamper Seal');

  // React Hook Form + Zod for Ingredient Creation
  const ingForm = useForm({
    resolver: zodResolver(RndIngredientSchema),
    defaultValues: {
      code: '',
      name: '',
      supplier: '',
      unit: 'g' as const,
      unitCostIdr: 0,
      allergens: [] as string[],
      caloriesPer100: 0,
      provenanceStatus: 'supplier_spec' as const,
    },
  });

  // TanStack Queries
  const projectsQ = useQuery({
    queryKey: ['rnd-projects', tenantId],
    queryFn: () => fetchRndProjects(tenantId),
  });
  const ingredientsQ = useQuery({
    queryKey: ['rnd-ingredients', tenantId],
    queryFn: () => fetchRndIngredients(tenantId),
  });

  const projects = projectsQ.data?.projects || [];
  const activeProject = projects.find((p) => p.id === selectedProjectId) || projects[0] || null;
  const activeProjId = activeProject?.id || 'rnd-001';

  const versionsQ = useQuery({
    queryKey: ['rnd-versions', tenantId, activeProjId],
    queryFn: () => fetchFormulaVersions(activeProjId, tenantId),
    enabled: Boolean(activeProjId),
  });
  const trialsQ = useQuery({
    queryKey: ['rnd-trials', tenantId, activeProjId],
    queryFn: () => fetchRndTrials(activeProjId, tenantId),
    enabled: Boolean(activeProjId),
  });
  const evalsQ = useQuery({
    queryKey: ['rnd-evals', tenantId, activeProjId],
    queryFn: () => fetchRndEvaluations(activeProjId, tenantId),
    enabled: Boolean(activeProjId),
  });
  const approvalsQ = useQuery({
    queryKey: ['rnd-approvals', tenantId, activeProjId],
    queryFn: () => fetchRndApprovals(activeProjId, tenantId),
    enabled: Boolean(activeProjId),
  });

  const versions = versionsQ.data?.versions || [];
  const resolvedFrom = diffFromId || versions[0]?.id || '';
  const resolvedTo = diffToId || versions[versions.length - 1]?.id || '';

  const diffQ = useQuery({
    queryKey: ['rnd-diff', tenantId, activeProjId, resolvedFrom, resolvedTo],
    queryFn: () => fetchFormulaDiff(activeProjId, resolvedFrom, resolvedTo, tenantId),
    enabled: Boolean(resolvedFrom && resolvedTo && versions.length >= 2),
  });

  // Mutations
  const createProjM = useMutation({
    mutationFn: () =>
      createRndProject({
        tenantId,
        code: projCode.trim(),
        name: projName.trim(),
        estimatedHppIdr: Number(projHpp) || 0,
        targetPriceIdr: Number(projPrice) || 0,
        allergens: [],
      }),
    onSuccess: (res) => {
      setProjCode('');
      setProjName('');
      setSelectedProjectId(res.project.id);
      setBanner({ tone: 'success', msg: `Created R&D project ${res.project.code} (zero stock impact).` });
      qc.invalidateQueries({ queryKey: ['rnd-projects', tenantId] });
    },
    onError: (err: Error) => setBanner({ tone: 'error', msg: err.message }),
  });

  const createIngM = useMutation({
    mutationFn: (data: Record<string, unknown>) => createRndIngredient(data, tenantId),
    onSuccess: () => {
      ingForm.reset();
      setIngredientDialogOpen(false);
      setBanner({ tone: 'success', msg: 'Ingredient specification saved to R&D library.' });
      qc.invalidateQueries({ queryKey: ['rnd-ingredients', tenantId] });
    },
    onError: (err: Error) => setBanner({ tone: 'error', msg: err.message }),
  });

  const createVerM = useMutation({
    mutationFn: () =>
      createFormulaVersion(
        activeProjId,
        {
          versionLabel: verLabel,
          changeReason: verReason,
          baseBatchYield: verYield,
          yieldUnit: 'portions',
          packagingCostPerUnitIdr: verPkgCost,
          lines: formulaLines,
        },
        tenantId
      ),
    onSuccess: (res) => {
      setVerReason('');
      setBanner({
        tone: 'success',
        msg: `Saved immutable formula v${res.version.versionLabel} (HPP Rp ${res.version.calculatedHppPerUnitIdr.toLocaleString('id-ID')}/unit).`,
      });
      qc.invalidateQueries({ queryKey: ['rnd-versions', tenantId, activeProjId] });
    },
    onError: (err: Error) => setBanner({ tone: 'error', msg: err.message }),
  });

  const createTrialM = useMutation({
    mutationFn: () =>
      createRndTrial(
        activeProjId,
        {
          versionId: versions[versions.length - 1]?.id || 'ver-rnd-101-v2',
          batchCode: trialBatchCode,
          plannedQty: trialPlanned,
          actualQty: trialActual,
          wasteQty: trialWaste,
          notes: trialNotes,
          status: 'passed',
        },
        tenantId
      ),
    onSuccess: () => {
      setTrialNotes('');
      setBanner({ tone: 'success', msg: 'Trial batch logged (live production inventory untouched).' });
      qc.invalidateQueries({ queryKey: ['rnd-trials', tenantId, activeProjId] });
    },
    onError: (err: Error) => setBanner({ tone: 'error', msg: err.message }),
  });

  const createEvalM = useMutation({
    mutationFn: () =>
      createRndEvaluation(
        activeProjId,
        {
          trialBatchId: trialsQ.data?.trials[0]?.id || 'trial-1',
          taste: sensoryTaste,
          aroma: sensoryAroma,
          texture: sensoryTexture,
          appearance: sensoryAppearance,
          notes: sensoryNotes,
        },
        tenantId
      ),
    onSuccess: () => {
      setSensoryNotes('');
      setBanner({ tone: 'success', msg: 'Sensory scorecard recorded.' });
      qc.invalidateQueries({ queryKey: ['rnd-evals', tenantId, activeProjId] });
    },
    onError: (err: Error) => setBanner({ tone: 'error', msg: err.message }),
  });

  const approveM = useMutation({
    mutationFn: () =>
      submitRndApproval(
        activeProjId,
        {
          versionId: versions[versions.length - 1]?.id || 'ver-rnd-101-v2',
          decision: approvalDecision,
          reason: approvalReason,
          shelfLifeDays,
          packagingSpec,
        },
        tenantId
      ),
    onSuccess: () => {
      setApprovalReason('');
      setBanner({ tone: 'success', msg: `Approval decision (${approvalDecision}) recorded & audited.` });
      qc.invalidateQueries({ queryKey: ['rnd-approvals', tenantId, activeProjId] });
    },
    onError: (err: Error) => setBanner({ tone: 'error', msg: err.message }),
  });

  const releaseM = useMutation({
    mutationFn: () => releaseRndProject(activeProjId, tenantId),
    onSuccess: () => {
      setBanner({
        tone: 'success',
        msg: 'Controlled Production Release published as immutable Recipe & Costing snapshot.',
      });
      qc.invalidateQueries({ queryKey: ['rnd-projects', tenantId] });
    },
    onError: (err: Error) => setBanner({ tone: 'error', msg: err.message }),
  });

  const ingredients = ingredientsQ.data?.ingredients || [];
  const evals = evalsQ.data?.evaluations || [];
  const trials = trialsQ.data?.trials || [];
  const approvals = approvalsQ.data?.approvals || [];

  const sensoryRadarData = useMemo(() => {
    if (evals.length === 0) return [];
    const avg = (fn: (e: (typeof evals)[number]) => number) =>
      Number((evals.reduce((acc, e) => acc + fn(e), 0) / evals.length).toFixed(2));
    return [
      { metric: 'Taste', score: avg((e) => e.taste) },
      { metric: 'Aroma', score: avg((e) => e.aroma) },
      { metric: 'Texture', score: avg((e) => e.texture) },
      { metric: 'Appearance', score: avg((e) => e.appearance) },
    ];
  }, [evals]);

  const ingredientCols = useMemo<ColumnDef<RndIngredient, unknown>[]>(
    () => [
      { accessorKey: 'code', header: 'Code', cell: (i) => <span className="font-mono text-xs">{String(i.getValue())}</span> },
      { accessorKey: 'name', header: 'Ingredient', cell: (i) => <span className="font-semibold text-[#181B1D]">{String(i.getValue())}</span> },
      { accessorKey: 'supplier', header: 'Supplier' },
      {
        accessorKey: 'unitCostIdr',
        header: 'Unit Cost',
        cell: ({ row }) => (
          <span className="tabular-nums font-semibold">
            Rp {row.original.unitCostIdr.toLocaleString('id-ID')} / {row.original.unit}
          </span>
        ),
      },
      {
        accessorKey: 'provenanceStatus',
        header: 'Provenance',
        cell: (i) => (
          <span className="px-2 py-0.5 rounded-full bg-[#F5F6F8] border border-[#E3E5E8] text-[10px] font-semibold uppercase">
            {String(i.getValue()).replace('_', ' ')}
          </span>
        ),
      },
      {
        id: 'allergens',
        header: 'Allergens',
        cell: ({ row }) =>
          row.original.allergens.length > 0 ? (
            <span className="text-xs font-semibold text-[#A9360C]">{row.original.allergens.join(', ')}</span>
          ) : (
            <span className="text-xs text-[#64676D]">None declared</span>
          ),
      },
    ],
    []
  );

  const stageIndex = Math.max(
    0,
    PIPELINE_STEPS.findIndex((s) => s.key === (activeProject?.stage || 'concept'))
  );

  const liveSimulatedBatchCost = Math.round(
    formulaLines.reduce((acc, l) => acc + l.quantity * scaleMultiplier * l.unitCostIdr, 0)
  );
  const liveSimulatedUnitHpp = Math.round(
    liveSimulatedBatchCost / Math.max(0.0001, verYield * scaleMultiplier) + verPkgCost
  );

  return (
    <div className="space-y-6">
      {/* Header + Critical Invariant Badge */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#FFF1E8] text-[#CE480F] text-[11px] font-bold uppercase tracking-wider">
            <FlaskConical className="w-3.5 h-3.5" /> KOJI R&amp;D — Product Development Studio
          </div>
          <h1 className="text-2xl font-extrabold text-[#181B1D] mt-1.5">
            {activeProject ? `${activeProject.code} · ${activeProject.name}` : 'R&D Project Portfolio'}
          </h1>
          <p className="text-xs text-[#52585D] mt-0.5">
            Trade-secret workspace · Experiments &amp; trial batches never auto-deduct live production inventory.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Select R&D Project"
            value={activeProjId}
            onChange={(e) => setSelectedProjectId(e.target.value)}
            className="h-10 px-3 rounded-xl border border-[#DFE3DB] bg-white text-xs font-semibold"
          >
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.code} · {p.name} ({p.stage})
              </option>
            ))}
          </select>
          {effectiveRole === 'owner' && activeProject && activeProject.stage !== 'released' && (
            <ShimmerButton
              type="button"
              onClick={() => releaseM.mutate()}
              disabled={releaseM.isPending}
              className="h-10 px-4 text-xs"
            >
              <Rocket className="w-3.5 h-3.5" />
              <span>{releaseM.isPending ? 'Releasing...' : 'Controlled Production Release'}</span>
            </ShimmerButton>
          )}
        </div>
      </div>

      {/* Animated Magic UI Pipeline Stepper */}
      <div className="relative rounded-2xl bg-white border border-[#DFE3DB] p-4">
        <BorderBeam active={activeProject?.stage === 'released'} />
        <AnimatedBeamStep steps={PIPELINE_STEPS} activeIndex={stageIndex} />
      </div>

      {banner && (
        <div
          className={`p-3.5 rounded-2xl border text-xs font-semibold flex items-center justify-between ${
            banner.tone === 'success'
              ? 'bg-[#ECFDF3] border-[#16834A]/30 text-[#16834A]'
              : 'bg-red-50 border-red-200 text-red-700'
          }`}
        >
          <span className="flex items-center gap-2">
            {banner.tone === 'success' ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
            {banner.msg}
          </span>
          <button type="button" onClick={() => setBanner(null)} className="underline text-[11px] cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      {/* Spotlight KPI Strip (React Bits SpotlightCard + CountUpNumber) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <SpotlightCard className="p-4">
          <p className="text-[11px] font-semibold text-[#64676D]">Formula Versions</p>
          <p className="text-2xl font-extrabold text-[#181B1D] mt-1">
            <CountUpNumber value={versions.length} />
          </p>
          <p className="text-[11px] text-[#64676D]">Immutable versioned history</p>
        </SpotlightCard>
        <SpotlightCard className="p-4">
          <p className="text-[11px] font-semibold text-[#64676D]">Trial Batches</p>
          <p className="text-2xl font-extrabold text-[#181B1D] mt-1">
            <CountUpNumber value={trials.length} />
          </p>
          <p className="text-[11px] text-[#16834A] font-semibold">0 live stock deductions</p>
        </SpotlightCard>
        <SpotlightCard className="p-4">
          <p className="text-[11px] font-semibold text-[#64676D]">Sensory Average</p>
          <p className="text-2xl font-extrabold text-[#E85B19] mt-1">
            <CountUpNumber
              value={evals.length ? evals.reduce((a, b) => a + b.overallScore, 0) / evals.length : 0}
              decimals={2}
              suffix=" / 5"
            />
          </p>
          <p className="text-[11px] text-[#64676D]">{evals.length} evaluator scorecards</p>
        </SpotlightCard>
        <SpotlightCard className="p-4">
          <p className="text-[11px] font-semibold text-[#64676D]">Ingredients Catalog</p>
          <p className="text-2xl font-extrabold text-[#181B1D] mt-1">
            <CountUpNumber value={ingredients.length} />
          </p>
          <p className="text-[11px] text-[#64676D]">Tracked supplier &amp; allergen specs</p>
        </SpotlightCard>
      </div>

      {/* Radix UI Accessible Tabs across full R&D lifecycle */}
      <KojiTabsRoot value={activeTab} onValueChange={setActiveTab} className="space-y-5">
        <KojiTabsList>
          <KojiTabsTrigger value="portfolio">Portfolio &amp; Economics</KojiTabsTrigger>
          <KojiTabsTrigger value="ingredients">Ingredient Database</KojiTabsTrigger>
          <KojiTabsTrigger value="formula">Formula Builder &amp; Scaling</KojiTabsTrigger>
          <KojiTabsTrigger value="diff">Version Diff</KojiTabsTrigger>
          <KojiTabsTrigger value="trials">Trials &amp; Sensory</KojiTabsTrigger>
          <KojiTabsTrigger value="approvals">Compliance &amp; Approvals</KojiTabsTrigger>
        </KojiTabsList>

        <KojiPageTransition transitionKey={activeTab}>
          {/* TAB 1: PORTFOLIO & ECONOMICS */}
          <KojiTabsContent value="portfolio" className="space-y-5">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-7 bg-white border border-[#DFE3DB] rounded-2xl p-5">
                <h2 className="text-sm font-bold text-[#181B1D] mb-3">
                  HPP vs Target Selling Price (Thousands IDR)
                </h2>
                <div className="h-[220px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={projects.map((p) => ({
                        code: p.code,
                        HPP: Math.round(p.estimatedHppIdr / 1000),
                        Target: Math.round(p.targetPriceIdr / 1000),
                      }))}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#EDF0F4" />
                      <XAxis dataKey="code" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Bar dataKey="HPP" fill="#E85B19" radius={[6, 6, 0, 0]} />
                      <Bar dataKey="Target" fill="#3478C6" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (projCode.trim() && projName.trim()) createProjM.mutate();
                }}
                className="lg:col-span-5 bg-white border border-[#DFE3DB] rounded-2xl p-5 space-y-3"
              >
                <h2 className="text-sm font-bold text-[#181B1D]">Create New R&amp;D Project Brief</h2>
                <input required value={projCode} onChange={(e) => setProjCode(e.target.value)} placeholder="Project Code (e.g. RND-205)" className="w-full h-10 px-3 rounded-xl border border-[#DFE3DB] text-xs" />
                <input required value={projName} onChange={(e) => setProjName(e.target.value)} placeholder="Product Concept Name" className="w-full h-10 px-3 rounded-xl border border-[#DFE3DB] text-xs" />
                <div className="grid grid-cols-2 gap-2">
                  <input type="number" value={projHpp} onChange={(e) => setProjHpp(e.target.value)} placeholder="Est. HPP (IDR)" className="h-10 px-3 rounded-xl border border-[#DFE3DB] text-xs tabular-nums" />
                  <input type="number" value={projPrice} onChange={(e) => setProjPrice(e.target.value)} placeholder="Target Price (IDR)" className="h-10 px-3 rounded-xl border border-[#DFE3DB] text-xs tabular-nums" />
                </div>
                <button type="submit" disabled={createProjM.isPending} className="w-full h-10 rounded-xl bg-[#E85B19] hover:bg-[#CE480F] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer">
                  <Plus className="w-4 h-4" /> Create Isolated Concept
                </button>
              </form>
            </div>
          </KojiTabsContent>

          {/* TAB 2: INGREDIENT DATABASE (TanStack Table + Radix Dialog + React Hook Form + Zod) */}
          <KojiTabsContent value="ingredients" className="space-y-4">
            <div className="flex justify-end">
              <KojiDialog
                open={ingredientDialogOpen}
                onOpenChange={setIngredientDialogOpen}
                title="Add R&D Ingredient Specification"
                description="Validated with shared Zod schema. Provenance and allergens remain tenant-isolated."
                trigger={
                  <button type="button" className="px-4 h-10 rounded-xl bg-[#E85B19] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer">
                    <Plus className="w-4 h-4" /> Add Ingredient Spec
                  </button>
                }
              >
                <form
                  onSubmit={ingForm.handleSubmit((vals) => createIngM.mutate(vals))}
                  className="space-y-3"
                >
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="text-[11px] font-bold">Code</label>
                      <input {...ingForm.register('code')} placeholder="ING-YZU" className="w-full h-10 px-3 rounded-xl border border-[#DFE3DB] text-xs mt-1" />
                      {ingForm.formState.errors.code && <p className="text-[10px] text-red-600 mt-0.5">{ingForm.formState.errors.code.message}</p>}
                    </div>
                    <div>
                      <label className="text-[11px] font-bold">Unit</label>
                      <select {...ingForm.register('unit')} className="w-full h-10 px-3 rounded-xl border border-[#DFE3DB] text-xs mt-1">
                        <option value="g">g</option>
                        <option value="kg">kg</option>
                        <option value="ml">ml</option>
                        <option value="l">l</option>
                        <option value="pcs">pcs</option>
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className="text-[11px] font-bold">Ingredient Name</label>
                    <input {...ingForm.register('name')} placeholder="Cold-Pressed Yuzu Puree" className="w-full h-10 px-3 rounded-xl border border-[#DFE3DB] text-xs mt-1" />
                    {ingForm.formState.errors.name && <p className="text-[10px] text-red-600 mt-0.5">{ingForm.formState.errors.name.message}</p>}
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="text-[11px] font-bold">Supplier</label>
                      <input {...ingForm.register('supplier')} placeholder="Kochi Citrus Co." className="w-full h-10 px-3 rounded-xl border border-[#DFE3DB] text-xs mt-1" />
                    </div>
                    <div>
                      <label className="text-[11px] font-bold">Unit Cost (IDR)</label>
                      <input type="number" {...ingForm.register('unitCostIdr')} className="w-full h-10 px-3 rounded-xl border border-[#DFE3DB] text-xs mt-1 tabular-nums" />
                    </div>
                  </div>
                  <div>
                    <label className="text-[11px] font-bold">Provenance Verification</label>
                    <select {...ingForm.register('provenanceStatus')} className="w-full h-10 px-3 rounded-xl border border-[#DFE3DB] text-xs mt-1">
                      <option value="supplier_spec">Supplier Specification</option>
                      <option value="lab_verified">Lab Verified</option>
                      <option value="user_provided">User Provided (Unverified)</option>
                    </select>
                  </div>
                  <button type="submit" disabled={createIngM.isPending} className="w-full h-10 rounded-xl bg-[#E85B19] text-white text-xs font-semibold cursor-pointer">
                    Save Ingredient Spec
                  </button>
                </form>
              </KojiDialog>
            </div>
            <KojiDataGrid
              title={`R&D Ingredient Library (${ingredients.length})`}
              data={ingredients}
              columns={ingredientCols}
              searchPlaceholder="Search ingredients, suppliers, or provenance..."
            />
          </KojiTabsContent>

          {/* TAB 3: FORMULA BUILDER & DETERMINISTIC BATCH SCALING (@formkit/auto-animate) */}
          <KojiTabsContent value="formula" className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-7 bg-white border border-[#DFE3DB] rounded-2xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-bold flex items-center gap-2">
                  <Scale className="w-4 h-4 text-[#E85B19]" /> Formula Composition &amp; Batch Scaling
                </h2>
                <div className="flex items-center gap-1.5 text-xs">
                  <span className="text-[#64676D]">Batch Scale:</span>
                  {[1, 5, 10, 25].map((mult) => (
                    <button
                      key={mult}
                      type="button"
                      onClick={() => setScaleMultiplier(mult)}
                      className={`px-2.5 py-1 rounded-lg font-bold cursor-pointer ${
                        scaleMultiplier === mult ? 'bg-[#E85B19] text-white' : 'bg-[#F5F6F8] text-[#52585D]'
                      }`}
                    >
                      {mult}x
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {ingredients.map((ing) => (
                  <button
                    key={ing.id}
                    type="button"
                    onClick={() =>
                      setFormulaLines((prev) => [
                        ...prev,
                        {
                          ingredientId: ing.id,
                          ingredientName: ing.name,
                          quantity: 10,
                          unit: ing.unit,
                          unitCostIdr: ing.unitCostIdr,
                          isSubRecipe: false,
                        },
                      ])
                    }
                    className="px-2.5 py-1.5 rounded-xl bg-[#F7F6F2] border border-[#DFE3DB] hover:border-[#E85B19] text-[11px] font-semibold cursor-pointer"
                  >
                    + {ing.name}
                  </button>
                ))}
              </div>

              <div ref={linesParent} className="space-y-2">
                {formulaLines.map((line, idx) => (
                  <div key={`${line.ingredientId}-${idx}`} className="p-3 rounded-xl bg-[#F7F6F2] border border-[#DFE3DB] flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <p className="font-bold text-[#181B1D] truncate">{line.ingredientName}</p>
                      <p className="text-[11px] text-[#64676D] tabular-nums">
                        Scaled ({scaleMultiplier}x): <strong>{(line.quantity * scaleMultiplier).toFixed(1)} {line.unit}</strong> · Rp {Math.round(line.quantity * scaleMultiplier * line.unitCostIdr).toLocaleString('id-ID')}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <input
                        type="number"
                        step="0.5"
                        value={line.quantity}
                        onChange={(e) => {
                          const qty = Math.max(0.1, Number(e.target.value) || 0.1);
                          setFormulaLines((prev) => prev.map((x, i) => (i === idx ? { ...x, quantity: qty } : x)));
                        }}
                        className="w-20 h-8 px-2 rounded-lg border border-[#DFE3DB] bg-white text-xs tabular-nums"
                      />
                      <button
                        type="button"
                        onClick={() => setFormulaLines((prev) => prev.filter((_, i) => i !== idx))}
                        className="p-1.5 rounded-lg text-red-600 hover:bg-red-50 cursor-pointer"
                        aria-label="Remove line"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
                {formulaLines.length === 0 && (
                  <p className="text-xs text-[#64676D] py-6 text-center border border-dashed border-[#DFE3DB] rounded-xl">
                    Click ingredients above to compose a new immutable formula version.
                  </p>
                )}
              </div>
            </div>

            <div className="lg:col-span-5 bg-white border border-[#DFE3DB] rounded-2xl p-5 space-y-3">
              <h2 className="text-sm font-bold">HPP &amp; Margin Simulation + Save Version</h2>
              <div className="p-3.5 rounded-xl bg-[#FFF1E8] border border-[#E85B19]/30 space-y-1 text-xs tabular-nums">
                <div className="flex justify-between"><span>Scaled Batch Cost ({scaleMultiplier}x)</span><strong>Rp {liveSimulatedBatchCost.toLocaleString('id-ID')}</strong></div>
                <div className="flex justify-between"><span>Packaging / Unit</span><strong>Rp {verPkgCost.toLocaleString('id-ID')}</strong></div>
                <div className="flex justify-between text-[#CE480F] text-sm pt-1 border-t border-[#E85B19]/20">
                  <span>Simulated HPP / Unit</span><strong>Rp {liveSimulatedUnitHpp.toLocaleString('id-ID')}</strong>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input value={verLabel} onChange={(e) => setVerLabel(e.target.value)} placeholder="Version (e.g. 3.3)" className="h-10 px-3 rounded-xl border border-[#DFE3DB] text-xs" />
                <input type="number" value={verYield} onChange={(e) => setVerYield(Math.max(1, Number(e.target.value) || 1))} placeholder="Base yield" className="h-10 px-3 rounded-xl border border-[#DFE3DB] text-xs tabular-nums" />
              </div>
              <input type="number" value={verPkgCost} onChange={(e) => setVerPkgCost(Math.max(0, Number(e.target.value) || 0))} placeholder="Packaging cost / unit (IDR)" className="w-full h-10 px-3 rounded-xl border border-[#DFE3DB] text-xs tabular-nums" />
              <input value={verReason} onChange={(e) => setVerReason(e.target.value)} placeholder="Mandatory reason for formula change..." className="w-full h-10 px-3 rounded-xl border border-[#DFE3DB] text-xs" />
              <button
                type="button"
                disabled={formulaLines.length === 0 || !verReason.trim() || createVerM.isPending}
                onClick={() => createVerM.mutate()}
                className="w-full h-10 rounded-xl bg-[#E85B19] hover:bg-[#CE480F] text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
              >
                Save Immutable Formula Version
              </button>
            </div>
          </KojiTabsContent>

          {/* TAB 4: SIDE-BY-SIDE VERSION DIFF */}
          <KojiTabsContent value="diff" className="bg-white border border-[#DFE3DB] rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-sm font-bold flex items-center gap-2">
                <GitCompare className="w-4 h-4 text-[#E85B19]" /> Formula Version Comparison
              </h2>
              <div className="flex items-center gap-2 text-xs">
                <select value={resolvedFrom} onChange={(e) => setDiffFromId(e.target.value)} className="h-9 px-3 rounded-xl border border-[#DFE3DB]">
                  {versions.map((v) => <option key={v.id} value={v.id}>From v{v.versionLabel}</option>)}
                </select>
                <span>→</span>
                <select value={resolvedTo} onChange={(e) => setDiffToId(e.target.value)} className="h-9 px-3 rounded-xl border border-[#DFE3DB]">
                  {versions.map((v) => <option key={v.id} value={v.id}>To v{v.versionLabel}</option>)}
                </select>
              </div>
            </div>

            {diffQ.data?.diff ? (
              <div className="space-y-3">
                <div className="p-3.5 rounded-xl bg-[#F7F6F2] border border-[#DFE3DB] flex flex-wrap gap-6 text-xs tabular-nums">
                  <span>v{diffQ.data.diff.fromVersion} HPP: <strong>Rp {diffQ.data.diff.fromHppIdr.toLocaleString('id-ID')}</strong></span>
                  <span>v{diffQ.data.diff.toVersion} HPP: <strong>Rp {diffQ.data.diff.toHppIdr.toLocaleString('id-ID')}</strong></span>
                  <span className={diffQ.data.diff.hppDeltaIdr <= 0 ? 'text-[#16834A] font-bold' : 'text-[#C73535] font-bold'}>
                    Delta: {diffQ.data.diff.hppDeltaIdr > 0 ? '+' : ''}Rp {diffQ.data.diff.hppDeltaIdr.toLocaleString('id-ID')}
                  </span>
                </div>
                <div className="divide-y divide-[#EDF0F4] border border-[#DFE3DB] rounded-xl overflow-hidden text-xs">
                  {diffQ.data.diff.lineDiffs.map((row) => (
                    <div key={row.ingredientId} className="px-4 py-2.5 flex items-center justify-between gap-2 bg-white">
                      <span className="font-semibold text-[#181B1D]">{row.ingredientName}</span>
                      <div className="flex items-center gap-3 tabular-nums">
                        <span className="text-[#64676D]">{row.fromQty} → {row.toQty} {row.unit}</span>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                          row.status === 'added' ? 'bg-[#ECFDF3] text-[#16834A]' :
                          row.status === 'removed' ? 'bg-red-50 text-red-700' :
                          row.status === 'changed' ? 'bg-[#FFF1E8] text-[#CE480F]' : 'bg-[#F5F6F8] text-[#64676D]'
                        }`}>{row.status}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <p className="text-xs text-[#64676D] py-6 text-center">Create at least two versions to inspect side-by-side diffs.</p>
            )}
          </KojiTabsContent>

          {/* TAB 5: TRIAL BATCHES & SENSORY SCORECARD (Recharts RadarChart) */}
          <KojiTabsContent value="trials" className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-6 bg-white border border-[#DFE3DB] rounded-2xl p-5 space-y-4">
              <h2 className="text-sm font-bold">Record Trial Batch (Zero Stock Deduction)</h2>
              <div className="grid grid-cols-2 gap-2">
                <input value={trialBatchCode} onChange={(e) => setTrialBatchCode(e.target.value)} placeholder="Batch Code" className="h-9 px-3 rounded-xl border border-[#DFE3DB] text-xs" />
                <input type="number" value={trialPlanned} onChange={(e) => setTrialPlanned(Number(e.target.value))} placeholder="Planned Qty" className="h-9 px-3 rounded-xl border border-[#DFE3DB] text-xs tabular-nums" />
                <input type="number" step="0.1" value={trialActual} onChange={(e) => setTrialActual(Number(e.target.value))} placeholder="Actual Qty" className="h-9 px-3 rounded-xl border border-[#DFE3DB] text-xs tabular-nums" />
                <input type="number" step="0.1" value={trialWaste} onChange={(e) => setTrialWaste(Number(e.target.value))} placeholder="Waste Qty" className="h-9 px-3 rounded-xl border border-[#DFE3DB] text-xs tabular-nums" />
              </div>
              <input value={trialNotes} onChange={(e) => setTrialNotes(e.target.value)} placeholder="Process temperature, equipment & yield observations..." className="w-full h-9 px-3 rounded-xl border border-[#DFE3DB] text-xs" />
              <button type="button" onClick={() => createTrialM.mutate()} className="px-4 h-9 rounded-xl bg-[#E85B19] text-white text-xs font-semibold cursor-pointer">
                Log Trial Batch
              </button>

              <AnimatedList
                items={trials}
                getKey={(t) => t.id}
                renderItem={(t) => (
                  <div className="p-3 rounded-xl bg-[#F7F6F2] border border-[#DFE3DB] text-xs">
                    <div className="flex justify-between font-bold">
                      <span>{t.batchCode}</span>
                      <span className="text-[#16834A] tabular-nums">Yield {t.yieldPct}% · Stock Deducted: No</span>
                    </div>
                    <p className="text-[11px] text-[#52585D] mt-0.5">{t.notes}</p>
                  </div>
                )}
              />
            </div>

            <div className="lg:col-span-6 bg-white border border-[#DFE3DB] rounded-2xl p-5 space-y-4">
              <h2 className="text-sm font-bold flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#E85B19]" /> Multi-Evaluator Sensory Scorecard
              </h2>
              {sensoryRadarData.length > 0 && (
                <div className="h-[190px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <RadarChart data={sensoryRadarData}>
                      <PolarGrid stroke="#DFE3DB" />
                      <PolarAngleAxis dataKey="metric" tick={{ fontSize: 11 }} />
                      <Radar dataKey="score" stroke="#E85B19" fill="#E85B19" fillOpacity={0.35} />
                      <Tooltip />
                    </RadarChart>
                  </ResponsiveContainer>
                </div>
              )}
              <div className="grid grid-cols-4 gap-2 text-xs">
                {[
                  { l: 'Taste', v: sensoryTaste, s: setSensoryTaste },
                  { l: 'Aroma', v: sensoryAroma, s: setSensoryAroma },
                  { l: 'Texture', v: sensoryTexture, s: setSensoryTexture },
                  { l: 'Look', v: sensoryAppearance, s: setSensoryAppearance },
                ].map((x) => (
                  <label key={x.l} className="space-y-1">
                    <span className="text-[10px] font-bold text-[#64676D] block">{x.l} (1-5)</span>
                    <input type="number" min={1} max={5} value={x.v} onChange={(e) => x.s(Math.min(5, Math.max(1, Number(e.target.value) || 1)))} className="w-full h-9 px-2 rounded-lg border border-[#DFE3DB] tabular-nums" />
                  </label>
                ))}
              </div>
              <input value={sensoryNotes} onChange={(e) => setSensoryNotes(e.target.value)} placeholder="Evaluator sensory notes..." className="w-full h-9 px-3 rounded-xl border border-[#DFE3DB] text-xs" />
              <button type="button" onClick={() => createEvalM.mutate()} className="px-4 h-9 rounded-xl bg-[#181B1D] text-white text-xs font-semibold cursor-pointer">
                Submit Sensory Score
              </button>
            </div>
          </KojiTabsContent>

          {/* TAB 6: COMPLIANCE & SEPARATION-OF-DUTIES APPROVALS */}
          <KojiTabsContent value="approvals" className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-6 bg-white border border-[#DFE3DB] rounded-2xl p-5 space-y-3">
              <h2 className="text-sm font-bold flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#E85B19]" /> Compliance &amp; Approval Gate
              </h2>
              <p className="text-xs text-[#52585D]">
                Shelf-life &amp; packaging metadata are attached to the immutable version review. Non-owner authors cannot self-approve their own formula.
              </p>
              <div className="grid grid-cols-2 gap-2">
                <select value={approvalDecision} onChange={(e) => setApprovalDecision(e.target.value as typeof approvalDecision)} className="h-10 px-3 rounded-xl border border-[#DFE3DB] text-xs">
                  <option value="approved">Approve for Release</option>
                  <option value="revision_requested">Request Revision</option>
                  <option value="rejected">Reject Formula</option>
                </select>
                <input type="number" value={shelfLifeDays} onChange={(e) => setShelfLifeDays(Number(e.target.value))} placeholder="Shelf-life (days)" className="h-10 px-3 rounded-xl border border-[#DFE3DB] text-xs tabular-nums" />
              </div>
              <input value={packagingSpec} onChange={(e) => setPackagingSpec(e.target.value)} placeholder="Packaging specification..." className="w-full h-10 px-3 rounded-xl border border-[#DFE3DB] text-xs" />
              <textarea rows={2} value={approvalReason} onChange={(e) => setApprovalReason(e.target.value)} placeholder="Mandatory QA / Cost approval rationale..." className="w-full p-3 rounded-xl border border-[#DFE3DB] text-xs" />
              <button type="button" disabled={!approvalReason.trim() || approveM.isPending} onClick={() => approveM.mutate()} className="px-4 h-10 rounded-xl bg-[#E85B19] text-white text-xs font-semibold disabled:opacity-50 cursor-pointer">
                Record Approval Decision
              </button>
            </div>

            <div className="lg:col-span-6 bg-white border border-[#DFE3DB] rounded-2xl p-5 space-y-3">
              <h2 className="text-sm font-bold">Approval &amp; Release History ({approvals.length})</h2>
              <AnimatedList
                items={approvals}
                getKey={(a) => a.id}
                emptyState={<p className="text-xs text-[#64676D] py-6 text-center">No formal approval decisions logged yet.</p>}
                renderItem={(a) => (
                  <div className="p-3 rounded-xl bg-[#F7F6F2] border border-[#DFE3DB] text-xs space-y-1">
                    <div className="flex justify-between font-bold">
                      <span className="uppercase text-[#CE480F]">{a.decision.replace('_', ' ')}</span>
                      <span className="text-[#64676D]">{a.reviewerEmail}</span>
                    </div>
                    <p className="text-[#52585D]">{a.reason}</p>
                    {a.packagingSpec && <p className="text-[11px] text-[#64676D]">Shelf-life: {a.shelfLifeDays}d · {a.packagingSpec}</p>}
                  </div>
                )}
              />
            </div>
          </KojiTabsContent>
        </KojiPageTransition>
      </KojiTabsRoot>
    </div>
  );
}
