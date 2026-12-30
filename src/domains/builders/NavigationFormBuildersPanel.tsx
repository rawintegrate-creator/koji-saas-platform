import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  FileText,
  History,
  Layers,
  Plus,
  RotateCcw,
  Save,
  ShieldAlert,
  Trash2,
} from 'lucide-react';

interface NavNode {
  id: string;
  label: string;
  routeKey: string;
  icon: string;
  featureKey: string;
  visibleRoles: string[];
  sortOrder: number;
  visible: boolean;
  children?: NavNode[];
}

interface NavVersion {
  versionNumber: number;
  status: string;
  items: NavNode[];
  publishedBy: string;
  publishedAt: string;
  impactSummary: { itemCount: number; groupCount: number; disabledCount: number };
}

interface FormField {
  id: string;
  key: string;
  label: string;
  fieldType: string;
  required: boolean;
  computedExpression?: string;
}

interface DynamicFormDef {
  id: string;
  name: string;
  extensionPoint: string;
  piiSensitivity: string;
  allowNihil: boolean;
  activeVersionId: string | null;
  draftFields: FormField[];
  versions: Array<{ id: string; versionNumber: number; status: string; publishedAt: string | null }>;
}

export function NavigationBuilderPanel({ tenantId }: { tenantId: string }) {
  const [draft, setDraft] = useState<NavNode[]>([]);
  const [versions, setVersions] = useState<NavVersion[]>([]);
  const [pageRegistry, setPageRegistry] = useState<Array<{ routeKey: string; label: string; featureKey: string }>>([]);
  const [iconRegistry, setIconRegistry] = useState<string[]>([]);
  const [previewRole, setPreviewRole] = useState('owner');
  const [previewItems, setPreviewItems] = useState<NavNode[]>([]);
  const [newLabel, setNewLabel] = useState('');
  const [newRouteKey, setNewRouteKey] = useState('overview');
  const [newIcon, setNewIcon] = useState('LayoutDashboard');
  const [msg, setMsg] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  const headers = {
    'Content-Type': 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
    'X-Koji-Tenant-Id': tenantId,
  };

  const loadNav = useCallback(async () => {
    const res = await fetch(`/api/backoffice-v3/navigation?tenantId=${encodeURIComponent(tenantId)}`, { headers });
    if (res.ok) {
      const b = await res.json();
      setDraft(Array.isArray(b.draft) ? b.draft : []);
      setVersions(Array.isArray(b.versions) ? b.versions : []);
      setPageRegistry(Array.isArray(b.pageRegistry) ? b.pageRegistry : []);
      setIconRegistry(Array.isArray(b.iconRegistry) ? b.iconRegistry : []);
    }
  }, [tenantId]);

  const loadPreview = useCallback(async (role: string) => {
    const res = await fetch(`/api/backoffice-v3/navigation/preview?tenantId=${encodeURIComponent(tenantId)}&role=${encodeURIComponent(role)}`, { headers });
    if (res.ok) {
      const b = await res.json();
      setPreviewItems(Array.isArray(b.items) ? b.items : []);
    }
  }, [tenantId]);

  useEffect(() => {
    void loadNav();
  }, [loadNav]);

  useEffect(() => {
    void loadPreview(previewRole);
  }, [previewRole, loadPreview, draft]);

  const moveItem = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= draft.length) return;
    const next = [...draft];
    const [removed] = next.splice(idx, 1);
    next.splice(target, 0, removed);
    setDraft(next.map((n, i) => ({ ...n, sortOrder: i + 1 })));
  };

  const handleAdd = () => {
    if (!newLabel.trim()) return;
    const reg = pageRegistry.find((p) => p.routeKey === newRouteKey);
    const node: NavNode = {
      id: `nav-${Date.now().toString(36)}`,
      label: newLabel.trim(),
      routeKey: newRouteKey,
      icon: newIcon,
      featureKey: reg?.featureKey || 'portal.owner',
      visibleRoles: ['owner', 'manager'],
      sortOrder: draft.length + 1,
      visible: true,
    };
    setDraft((prev) => [...prev, node]);
    setNewLabel('');
  };

  const handleSaveDraft = async () => {
    setMsg(null);
    const res = await fetch(`/api/backoffice-v3/navigation/draft?tenantId=${encodeURIComponent(tenantId)}`, {
      method: 'PUT',
      headers,
      body: JSON.stringify({ tenantId, items: draft }),
    });
    const b = await res.json().catch(() => null);
    if (res.ok) setMsg({ tone: 'ok', text: 'Navigation draft saved and validated against PAGE_REGISTRY & ICON_REGISTRY.' });
    else setMsg({ tone: 'err', text: b?.error || 'Failed to save draft.' });
  };

  const handlePublish = async () => {
    setMsg(null);
    await handleSaveDraft();
    const res = await fetch(`/api/backoffice-v3/navigation/publish?tenantId=${encodeURIComponent(tenantId)}`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ tenantId }),
    });
    const b = await res.json().catch(() => null);
    if (res.ok) {
      setMsg({ tone: 'ok', text: `Published immutable navigation v${b.published.versionNumber}.` });
      void loadNav();
    } else {
      setMsg({ tone: 'err', text: b?.error || 'Publish denied.' });
    }
  };

  const handleRestore = async (ver: number) => {
    const res = await fetch(`/api/backoffice-v3/navigation/restore/${ver}?tenantId=${encodeURIComponent(tenantId)}`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ tenantId }),
    });
    if (res.ok) {
      setMsg({ tone: 'ok', text: `Restored version v${ver}.` });
      void loadNav();
    }
  };

  return (
    <div className="space-y-5">
      {msg && (
        <div className={`p-3 rounded-xl border text-xs font-semibold flex items-center gap-2 ${
          msg.tone === 'ok' ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-red-50 border-red-200 text-red-700'
        }`}>
          {msg.tone === 'ok' ? <CheckCircle2 className="w-4 h-4" /> : <ShieldAlert className="w-4 h-4" />}
          {msg.text}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 bg-white border border-[#DFE3DB] rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-extrabold flex items-center gap-1.5">
                <Layers className="w-4 h-4 text-[#E85B19]" /> Dynamic Navigation Builder (NB-001–NB-020)
              </h3>
              <p className="text-[11px] text-[#64676D]">Separated from F&amp;B Menu. Allowlisted route_key &amp; icon_registry only.</p>
            </div>
            <div className="flex gap-2">
              <button type="button" onClick={() => void handleSaveDraft()} className="px-3 h-9 rounded-xl border border-[#DFE3DB] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer">
                <Save className="w-3.5 h-3.5" /> Save Draft
              </button>
              <button type="button" onClick={() => void handlePublish()} className="px-3.5 h-9 rounded-xl bg-[#E85B19] text-white text-xs font-bold cursor-pointer">
                Publish Version
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
            <input value={newLabel} onChange={(e) => setNewLabel(e.target.value)} placeholder="Menu label..." className="sm:col-span-2 h-9 px-3 rounded-xl border border-[#DFE3DB] text-xs" />
            <select value={newRouteKey} onChange={(e) => setNewRouteKey(e.target.value)} className="h-9 px-2 rounded-xl border border-[#DFE3DB] text-xs bg-white">
              {pageRegistry.map((p) => <option key={p.routeKey} value={p.routeKey}>{p.label}</option>)}
            </select>
            <button type="button" onClick={handleAdd} className="h-9 rounded-xl bg-[#181B1D] text-white text-xs font-bold inline-flex items-center justify-center gap-1 cursor-pointer">
              <Plus className="w-3.5 h-3.5" /> Add
            </button>
          </div>
          <div className="flex items-center gap-2 text-[11px] text-[#64676D]">
            <span>Icon:</span>
            <select value={newIcon} onChange={(e) => setNewIcon(e.target.value)} className="h-8 px-2 rounded-lg border border-[#DFE3DB] text-xs bg-white">
              {iconRegistry.map((ic) => <option key={ic} value={ic}>{ic}</option>)}
            </select>
          </div>

          <div className="divide-y divide-[#F0F1F3] border border-[#DFE3DB] rounded-xl">
            {draft.map((node, idx) => (
              <div key={node.id} className="p-3 flex items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <p className="font-bold truncate">{node.label}</p>
                  <p className="text-[11px] text-[#64676D] font-mono">route_key: {node.routeKey} · icon: {node.icon}</p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button type="button" onClick={() => moveItem(idx, -1)} className="p-1.5 rounded-lg border border-[#DFE3DB] cursor-pointer" aria-label="Move up"><ArrowUp className="w-3 h-3" /></button>
                  <button type="button" onClick={() => moveItem(idx, 1)} className="p-1.5 rounded-lg border border-[#DFE3DB] cursor-pointer" aria-label="Move down"><ArrowDown className="w-3 h-3" /></button>
                  <button type="button" onClick={() => setDraft((prev) => prev.filter((x) => x.id !== node.id))} className="p-1.5 rounded-lg border border-red-200 text-red-600 cursor-pointer" aria-label="Delete"><Trash2 className="w-3 h-3" /></button>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-5 space-y-4">
          <div className="bg-white border border-[#DFE3DB] rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-[#64676D]">Role Visibility Preview</h4>
              <select value={previewRole} onChange={(e) => setPreviewRole(e.target.value)} className="h-8 px-2 rounded-lg border border-[#DFE3DB] text-xs bg-white">
                <option value="owner">owner</option>
                <option value="manager">manager</option>
                <option value="kasir">kasir</option>
                <option value="barista">barista</option>
              </select>
            </div>
            <div className="space-y-1.5">
              {previewItems.map((it) => (
                <div key={it.id} className="px-3 py-2 rounded-xl bg-[#F7F6F2] text-xs font-semibold">
                  {it.label} <span className="text-[10px] font-mono text-[#64676D]">({it.routeKey})</span>
                </div>
              ))}
              {previewItems.length === 0 && <p className="text-xs text-[#64676D]">No items visible for this role.</p>}
            </div>
          </div>

          <div className="bg-white border border-[#DFE3DB] rounded-2xl p-5 space-y-3">
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-[#64676D] flex items-center gap-1.5">
              <History className="w-3.5 h-3.5" /> Immutable Version History ({versions.length})
            </h4>
            <div className="space-y-2">
              {versions.map((v) => (
                <div key={v.versionNumber} className="p-2.5 rounded-xl border border-[#DFE3DB] flex items-center justify-between text-xs">
                  <div>
                    <p className="font-bold">v{v.versionNumber} · <span className="uppercase text-[10px] text-[#E85B19]">{v.status}</span></p>
                    <p className="text-[10px] text-[#64676D]">{v.impactSummary.itemCount} items · {v.publishedBy}</p>
                  </div>
                  {v.status !== 'published' && (
                    <button type="button" onClick={() => void handleRestore(v.versionNumber)} className="px-2.5 h-7 rounded-lg border border-[#DFE3DB] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer">
                      <RotateCcw className="w-3 h-3" /> Restore
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function FormBuilderPanel({ tenantId }: { tenantId: string }) {
  const [forms, setForms] = useState<DynamicFormDef[]>([]);
  const [submissions, setSubmissions] = useState<any[]>([]);
  const [extensionPoints, setExtensionPoints] = useState<string[]>([]);
  const [fieldTypes, setFieldTypes] = useState<string[]>([]);
  const [name, setName] = useState('');
  const [extPoint, setExtPoint] = useState('outlet_report');
  const [allowNihil, setAllowNihil] = useState(true);
  const [fieldLabel, setFieldLabel] = useState('Opening Temperature (°C)');
  const [fieldType, setFieldType] = useState('number');
  const [computedExpr, setComputedExpr] = useState('');
  const [msg, setMsg] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  const headers = {
    'Content-Type': 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
    'X-Koji-Tenant-Id': tenantId,
  };

  const loadForms = useCallback(async () => {
    const res = await fetch(`/api/backoffice-v3/forms?tenantId=${encodeURIComponent(tenantId)}`, { headers });
    if (res.ok) {
      const b = await res.json();
      setForms(Array.isArray(b.forms) ? b.forms : []);
      setSubmissions(Array.isArray(b.submissions) ? b.submissions : []);
      setExtensionPoints(Array.isArray(b.extensionPoints) ? b.extensionPoints : []);
      setFieldTypes(Array.isArray(b.fieldTypes) ? b.fieldTypes : []);
    }
  }, [tenantId]);

  useEffect(() => {
    void loadForms();
  }, [loadForms]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    const key = fieldLabel.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'field_1';
    const res = await fetch(`/api/backoffice-v3/forms?tenantId=${encodeURIComponent(tenantId)}`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        tenantId,
        name: name.trim(),
        extensionPoint: extPoint,
        allowNihil,
        fields: [
          {
            id: `fld-${Date.now().toString(36)}`,
            key,
            label: fieldLabel.trim(),
            fieldType,
            required: fieldType !== 'computed',
            ...(fieldType === 'computed' ? { computedExpression: computedExpr } : {}),
          },
        ],
      }),
    });
    const b = await res.json().catch(() => null);
    if (res.ok) {
      setName('');
      setMsg({ tone: 'ok', text: `Created draft form "${b.form.name}".` });
      void loadForms();
    } else {
      setMsg({ tone: 'err', text: b?.error || 'Could not create form.' });
    }
  };

  const handlePublish = async (formId: string) => {
    const res = await fetch(`/api/backoffice-v3/forms/${encodeURIComponent(formId)}/publish?tenantId=${encodeURIComponent(tenantId)}`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ tenantId }),
    });
    const b = await res.json().catch(() => null);
    if (res.ok) {
      setMsg({ tone: 'ok', text: `Published immutable form v${b.version.versionNumber}.` });
      void loadForms();
    } else {
      setMsg({ tone: 'err', text: b?.error || 'Failed to publish.' });
    }
  };

  return (
    <div className="space-y-5">
      {msg && (
        <div className={`p-3 rounded-xl border text-xs font-semibold flex items-center gap-2 ${
          msg.tone === 'ok' ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-red-50 border-red-200 text-red-700'
        }`}>
          {msg.tone === 'ok' ? <CheckCircle2 className="w-4 h-4" /> : <ShieldAlert className="w-4 h-4" />}
          {msg.text}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <form onSubmit={handleCreate} className="lg:col-span-5 bg-white border border-[#DFE3DB] rounded-2xl p-5 space-y-3">
          <h3 className="text-sm font-extrabold flex items-center gap-1.5">
            <FileText className="w-4 h-4 text-[#E85B19]" /> Dynamic Form Builder (FB-001–FB-022)
          </h3>
          <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Form name (e.g. Chiller Inspection)" className="w-full h-9 px-3 rounded-xl border border-[#DFE3DB] text-xs" />
          <div className="grid grid-cols-2 gap-2">
            <select value={extPoint} onChange={(e) => setExtPoint(e.target.value)} className="h-9 px-2 rounded-xl border border-[#DFE3DB] text-xs bg-white">
              {extensionPoints.map((ep) => <option key={ep} value={ep}>{ep}</option>)}
            </select>
            <select value={fieldType} onChange={(e) => setFieldType(e.target.value)} className="h-9 px-2 rounded-xl border border-[#DFE3DB] text-xs bg-white">
              {fieldTypes.map((ft) => <option key={ft} value={ft}>{ft}</option>)}
            </select>
          </div>
          <input required value={fieldLabel} onChange={(e) => setFieldLabel(e.target.value)} placeholder="Initial field label..." className="w-full h-9 px-3 rounded-xl border border-[#DFE3DB] text-xs" />
          {fieldType === 'computed' && (
            <input value={computedExpr} onChange={(e) => setComputedExpr(e.target.value)} placeholder="Safe DSL e.g. field.qty * field.unit_price" className="w-full h-9 px-3 rounded-xl border border-[#DFE3DB] text-xs font-mono" />
          )}
          <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
            <input type="checkbox" checked={allowNihil} onChange={(e) => setAllowNihil(e.target.checked)} className="accent-[#E85B19]" />
            Allow Nihil Submission
          </label>
          <button type="submit" className="w-full h-10 rounded-xl bg-[#E85B19] text-white text-xs font-bold cursor-pointer">
            Create Draft Form
          </button>
        </form>

        <div className="lg:col-span-7 bg-white border border-[#DFE3DB] rounded-2xl p-5 space-y-3">
          <h4 className="text-xs font-extrabold uppercase tracking-wider text-[#64676D]">Forms ({forms.length}) &amp; Submissions ({submissions.length})</h4>
          {forms.length === 0 ? (
            <p className="text-xs text-[#64676D] py-6 text-center">No custom forms created for this tenant yet.</p>
          ) : (
            <div className="space-y-2.5">
              {forms.map((f) => (
                <div key={f.id} className="p-3.5 rounded-xl border border-[#DFE3DB] flex items-center justify-between gap-3 text-xs">
                  <div>
                    <p className="font-bold">{f.name} <span className="text-[10px] font-mono text-[#64676D]">({f.extensionPoint})</span></p>
                    <p className="text-[11px] text-[#64676D]">Versions: {f.versions.length} · Allow Nihil: {f.allowNihil ? 'Yes' : 'No'} · PII: {f.piiSensitivity}</p>
                  </div>
                  <button type="button" onClick={() => void handlePublish(f.id)} className="px-3 h-8 rounded-lg bg-[#181B1D] text-white text-[11px] font-bold cursor-pointer">
                    Publish v{f.versions.length + 1}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
