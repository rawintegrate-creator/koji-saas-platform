import React, { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  ExternalLink,
  Eye,
  Globe,
  History,
  LayoutTemplate,
  Monitor,
  Palette,
  RotateCcw,
  Save,
  Smartphone,
  Sparkles,
  Tablet,
  Trash2,
} from 'lucide-react';
import {
  buildDefaultWebsiteConfig,
  STANDARD_WEBSITE_TEMPLATES,
  type WebsiteConfigDocument,
  type WebsiteTemplateId,
} from '../../data/websiteTemplates';
import type { SaasApiClient } from '../../services/saasApi';
import { TenantPublicSite } from '../storefront/TenantPublicSite';

interface WebsiteBuilderStudioProps {
  api: SaasApiClient;
  tenantName: string;
  tenantSlug: string;
  websiteType: 'flagship_3d' | 'standard_builder';
  /** Existing KOJI SPACE CMS editor preserved intact for the flagship tenant */
  flagshipCmsNode?: React.ReactNode;
}

export function WebsiteBuilderStudio({
  api,
  tenantName,
  tenantSlug,
  websiteType,
  flagshipCmsNode,
}: WebsiteBuilderStudioProps) {
  const [tab, setTab] = useState<'sections' | 'templates' | 'brand' | 'content' | 'history'>('sections');
  const [draft, setDraft] = useState<WebsiteConfigDocument | null>(null);
  const [revisions, setRevisions] = useState<any[]>([]);
  const [faqs, setFaqs] = useState<any[]>([]);
  const [blogPosts, setBlogPosts] = useState<any[]>([]);
  const [publishedVersion, setPublishedVersion] = useState(0);
  const [device, setDevice] = useState<'desktop' | 'tablet' | 'mobile'>('desktop');
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [faqForm, setFaqForm] = useState({ q: '', a: '' });
  const [blogForm, setBlogForm] = useState({ title: '', excerpt: '', status: 'published' });
  const [showFlagshipCms, setShowFlagshipCms] = useState(false);
  const [dragIndex, setDragIndex] = useState<number | null>(null);

  const load = async () => {
    if (websiteType === 'flagship_3d') return;
    try {
      const res = await api.getWebsiteConfig();
      if (res.config?.draft) {
        setDraft(res.config.draft);
      } else {
        setDraft(buildDefaultWebsiteConfig('cafe', tenantName));
      }
      setPublishedVersion(res.config?.publishedVersion || 0);
      setRevisions(res.revisions || []);
      setFaqs(res.faqs || []);
      setBlogPosts(res.blogPosts || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load website configuration.');
    }
  };

  useEffect(() => {
    void load();
  }, [tenantSlug, websiteType]);

  // Flagship 3D Tenant Preservation Card + Existing CMS
  if (websiteType === 'flagship_3d') {
    return (
      <div className="space-y-5">
        <div className="koji-saas-card p-6 flex flex-col md:flex-row md:items-center justify-between gap-4 border-zinc-900/15">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <span className="koji-saas-badge bg-zinc-900 text-white">FLAGSHIP 3D EXPERIENCE</span>
              <span className="koji-saas-badge bg-emerald-50 text-emerald-700 border-emerald-200">Protected</span>
            </div>
            <h1 className="text-xl font-bold text-zinc-900">KOJI SPACE Special 3D Public Website</h1>
            <p className="text-sm text-zinc-600 max-w-2xl">
              KOJI SPACE preserves its custom Three.js 3D showcase (`KojiFrontLanding.tsx` + `koji3d/*`) separately from the standard non-3D Website Builder used by other tenants.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <a href="/" target="_blank" rel="noreferrer" className="koji-saas-btn-primary px-4 py-2 text-xs inline-flex items-center gap-1.5">
              <ExternalLink className="w-3.5 h-3.5" />Open 3D Site
            </a>
            {flagshipCmsNode && (
              <button
                type="button"
                onClick={() => setShowFlagshipCms((v) => !v)}
                className="koji-saas-btn-secondary px-4 py-2 text-xs"
              >
                {showFlagshipCms ? 'Hide CMS' : 'Open KOJI SPACE CMS'}
              </button>
            )}
          </div>
        </div>
        {showFlagshipCms && flagshipCmsNode && (
          <div className="koji-saas-card p-4">{flagshipCmsNode}</div>
        )}
      </div>
    );
  }

  if (!draft) {
    return <div className="koji-saas-card p-10 text-center text-sm text-zinc-500">Loading Website Builder...</div>;
  }

  const moveSection = (from: number, to: number) => {
    if (to < 0 || to >= draft.sections.length || from === to) return;
    const next = [...draft.sections];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    setDraft({ ...draft, sections: next });
  };

  const handleSaveDraft = async () => {
    setError(null);
    await api.saveWebsiteDraft(draft, draft.templateId);
    setNotice('Draft saved safely. Changes are NOT visible publicly until you click Publish.');
  };

  const handlePublish = async () => {
    setError(null);
    await api.saveWebsiteDraft(draft, draft.templateId);
    const res = await api.publishWebsite(`Published from Website Studio (${draft.templateId})`);
    setNotice(`Website published live as v${res.publishedVersion}!`);
    await load();
  };

  const handleSwitchTemplate = (templateId: WebsiteTemplateId) => {
    const fresh = buildDefaultWebsiteConfig(templateId, draft.brand.siteName || tenantName, {
      address: draft.contact.address,
      phone: draft.contact.phone,
      email: draft.contact.email,
      logoUrl: draft.brand.logoUrl,
    });
    setDraft(fresh);
    setNotice(`Switched draft to "${templateId}" template. Save & Publish when ready.`);
  };

  const previewWidthClass =
    device === 'mobile' ? 'max-w-[390px]' : device === 'tablet' ? 'max-w-[768px]' : 'w-full';

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="koji-saas-badge bg-zinc-100 text-zinc-700 border-zinc-200">Standard Website Builder</span>
            <span className="koji-saas-badge bg-emerald-50 text-emerald-700 border-emerald-200">
              {publishedVersion > 0 ? `Live v${publishedVersion}` : 'Unpublished Draft'}
            </span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-zinc-900 mt-1">{tenantName} Website Studio</h1>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <a href={`/t/${tenantSlug}`} target="_blank" rel="noreferrer" className="koji-saas-btn-secondary px-3 py-2 text-xs inline-flex items-center gap-1.5">
            <Globe className="w-3.5 h-3.5" />Live URL
          </a>
          <button type="button" onClick={() => void handleSaveDraft()} className="koji-saas-btn-secondary px-3.5 py-2 text-xs inline-flex items-center gap-1.5">
            <Save className="w-3.5 h-3.5" />Save Draft
          </button>
          <button type="button" onClick={() => void handlePublish()} className="koji-saas-btn-primary px-4 py-2 text-xs inline-flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5" />Publish Live
          </button>
        </div>
      </div>

      {notice && <div className="koji-saas-card p-3 border-emerald-200 bg-emerald-50 text-emerald-800 text-xs flex items-center gap-2"><CheckCircle2 className="w-4 h-4" />{notice}</div>}
      {error && <div className="koji-saas-card p-3 border-red-200 bg-red-50 text-red-700 text-xs">{error}</div>}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        {/* Editor Panel */}
        <div className="xl:col-span-5 koji-saas-card overflow-hidden">
          <div className="flex items-center border-b border-zinc-200 overflow-x-auto bg-zinc-50 px-2 pt-1.5 gap-1">
            {([
              ['sections', 'Sections', Eye],
              ['templates', 'Templates', LayoutTemplate],
              ['brand', 'Brand & SEO', Palette],
              ['content', 'Blog & FAQ', Globe],
              ['history', 'Revisions', History],
            ] as const).map(([id, label, Icon]) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`px-2.5 py-2 text-xs font-medium inline-flex items-center gap-1 border-b-2 whitespace-nowrap ${
                  tab === id ? 'border-[#596B42] text-zinc-900' : 'border-transparent text-zinc-500'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />{label}
              </button>
            ))}
          </div>

          <div className="p-4 max-h-[680px] overflow-y-auto space-y-3 text-xs">
            {tab === 'sections' && draft.sections.map((sec, idx) => (
              <div
                key={sec.id}
                draggable
                onDragStart={() => setDragIndex(idx)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => {
                  if (dragIndex !== null) moveSection(dragIndex, idx);
                  setDragIndex(null);
                }}
                className="p-3 rounded-lg border border-zinc-200 bg-white space-y-2 cursor-move"
              >
                <div className="flex items-center justify-between gap-2">
                  <label className="inline-flex items-center gap-2 font-semibold text-zinc-900">
                    <input
                      type="checkbox"
                      checked={sec.enabled}
                      onChange={(e) => setDraft({ ...draft, sections: draft.sections.map((s) => (s.id === sec.id ? { ...s, enabled: e.target.checked } : s)) })}
                    />
                    <span className="uppercase text-[11px]">{sec.type.replace(/_/g, ' ')}</span>
                  </label>
                  <div className="flex items-center gap-1">
                    <button type="button" onClick={() => moveSection(idx, idx - 1)} className="p-1 hover:bg-zinc-100 rounded"><ArrowUp className="w-3.5 h-3.5" /></button>
                    <button type="button" onClick={() => moveSection(idx, idx + 1)} className="p-1 hover:bg-zinc-100 rounded"><ArrowDown className="w-3.5 h-3.5" /></button>
                  </div>
                </div>
                <input
                  className="koji-saas-input text-xs py-1.5"
                  value={sec.heading}
                  onChange={(e) => setDraft({ ...draft, sections: draft.sections.map((s) => (s.id === sec.id ? { ...s, heading: e.target.value } : s)) })}
                />
                <input
                  className="koji-saas-input text-xs py-1.5"
                  placeholder="Subtitle"
                  value={sec.subheading}
                  onChange={(e) => setDraft({ ...draft, sections: draft.sections.map((s) => (s.id === sec.id ? { ...s, subheading: e.target.value } : s)) })}
                />
              </div>
            ))}

            {tab === 'templates' && (
              <div className="grid grid-cols-1 gap-2.5">
                {STANDARD_WEBSITE_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => handleSwitchTemplate(tpl.id)}
                    className={`p-3 rounded-lg border text-left transition-colors ${draft.templateId === tpl.id ? 'border-[#596B42] bg-[#596B42]/10' : 'border-zinc-200 hover:bg-zinc-50'}`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-zinc-900">{tpl.name}</span>
                      <span className="w-4 h-4 rounded-full border border-zinc-200" style={{ backgroundColor: tpl.accentColor }} />
                    </div>
                    <p className="text-[11px] text-zinc-500 mt-0.5">{tpl.description}</p>
                  </button>
                ))}
              </div>
            )}

            {tab === 'brand' && (
              <div className="space-y-3">
                <div><label className="font-medium block mb-1">Site Name</label><input className="koji-saas-input" value={draft.brand.siteName} onChange={(e) => setDraft({ ...draft, brand: { ...draft.brand, siteName: e.target.value } })} /></div>
                <div><label className="font-medium block mb-1">Logo URL</label><input className="koji-saas-input" value={draft.brand.logoUrl} onChange={(e) => setDraft({ ...draft, brand: { ...draft.brand, logoUrl: e.target.value } })} placeholder="https://..." /></div>
                <div className="grid grid-cols-2 gap-2">
                  <div><label className="font-medium block mb-1">Primary Color</label><input type="color" className="koji-saas-input h-9 p-1" value={draft.brand.primaryColor} onChange={(e) => setDraft({ ...draft, brand: { ...draft.brand, primaryColor: e.target.value } })} /></div>
                  <div><label className="font-medium block mb-1">Background</label><input type="color" className="koji-saas-input h-9 p-1" value={draft.brand.backgroundColor} onChange={(e) => setDraft({ ...draft, brand: { ...draft.brand, backgroundColor: e.target.value } })} /></div>
                </div>
                <div><label className="font-medium block mb-1">Address</label><input className="koji-saas-input" value={draft.contact.address} onChange={(e) => setDraft({ ...draft, contact: { ...draft.contact, address: e.target.value } })} /></div>
                <div><label className="font-medium block mb-1">Operating Hours</label><input className="koji-saas-input" value={draft.contact.openingHours} onChange={(e) => setDraft({ ...draft, contact: { ...draft.contact, openingHours: e.target.value } })} /></div>
                <div><label className="font-medium block mb-1">SEO Title</label><input className="koji-saas-input" value={draft.seo.metaTitle} onChange={(e) => setDraft({ ...draft, seo: { ...draft.seo, metaTitle: e.target.value } })} /></div>
                <div><label className="font-medium block mb-1">SEO Description</label><textarea className="koji-saas-input" rows={2} value={draft.seo.metaDescription} onChange={(e) => setDraft({ ...draft, seo: { ...draft.seo, metaDescription: e.target.value } })} /></div>
              </div>
            )}

            {tab === 'content' && (
              <div className="space-y-4">
                <form onSubmit={async (e) => { e.preventDefault(); await api.createBlogPost(blogForm); setBlogForm({ title: '', excerpt: '', status: 'published' }); await load(); }} className="space-y-2 border-b border-zinc-100 pb-4">
                  <div className="font-semibold">Add Blog Article</div>
                  <input required className="koji-saas-input" placeholder="Article title" value={blogForm.title} onChange={(e) => setBlogForm({ ...blogForm, title: e.target.value })} />
                  <textarea className="koji-saas-input" rows={2} placeholder="Short excerpt" value={blogForm.excerpt} onChange={(e) => setBlogForm({ ...blogForm, excerpt: e.target.value })} />
                  <button type="submit" className="koji-saas-btn-primary px-3 py-1.5">Publish Article</button>
                </form>
                <form onSubmit={async (e) => { e.preventDefault(); await api.createFaq(faqForm.q, faqForm.a); setFaqForm({ q: '', a: '' }); await load(); }} className="space-y-2">
                  <div className="font-semibold">Add FAQ Item</div>
                  <input required className="koji-saas-input" placeholder="Question" value={faqForm.q} onChange={(e) => setFaqForm({ ...faqForm, q: e.target.value })} />
                  <input required className="koji-saas-input" placeholder="Answer" value={faqForm.a} onChange={(e) => setFaqForm({ ...faqForm, a: e.target.value })} />
                  <button type="submit" className="koji-saas-btn-primary px-3 py-1.5">Add FAQ</button>
                </form>
                <div className="space-y-1.5">
                  {faqs.map((f) => (
                    <div key={f.id} className="p-2 rounded border border-zinc-200 flex justify-between gap-2">
                      <div><strong>{f.question}</strong><div className="text-zinc-500">{f.answer}</div></div>
                      <button type="button" onClick={async () => { await api.deleteFaq(f.id); await load(); }} className="text-zinc-400 hover:text-red-600"><Trash2 className="w-3.5 h-3.5" /></button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {tab === 'history' && (
              <div className="space-y-2">
                {revisions.length === 0 ? <p className="text-zinc-400 text-center py-6">No published revisions yet.</p> : revisions.map((r) => (
                  <div key={r.id} className="p-3 rounded-lg border border-zinc-200 flex items-center justify-between gap-2">
                    <div>
                      <div className="font-semibold">v{r.version} · {r.template_id}</div>
                      <div className="text-[11px] text-zinc-500">{r.note} · {new Date(r.created_at).toLocaleString()}</div>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await api.rollbackWebsite(r.version);
                        if (res.config) setDraft(res.config);
                        setNotice(`Safely rolled back live website to v${r.version}.`);
                        await load();
                      }}
                      className="koji-saas-btn-secondary px-2.5 py-1 inline-flex items-center gap-1"
                    >
                      <RotateCcw className="w-3 h-3" />Rollback
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Live Responsive Preview */}
        <div className="xl:col-span-7 koji-saas-card overflow-hidden">
          <div className="px-4 py-2.5 border-b border-zinc-200 bg-zinc-50 flex items-center justify-between">
            <span className="text-xs font-semibold text-zinc-700">Live Preview ({device})</span>
            <div className="flex items-center gap-1">
              {([['desktop', Monitor], ['tablet', Tablet], ['mobile', Smartphone]] as const).map(([id, Icon]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setDevice(id)}
                  className={`p-1.5 rounded ${device === id ? 'bg-zinc-900 text-white' : 'text-zinc-500 hover:bg-zinc-200'}`}
                >
                  <Icon className="w-3.5 h-3.5" />
                </button>
              ))}
            </div>
          </div>
          <div className="p-3 bg-zinc-100/80 max-h-[680px] overflow-y-auto flex justify-center">
            <div className={`${previewWidthClass} w-full border border-zinc-200 rounded-xl overflow-hidden shadow-sm bg-white transition-all`}>
              <TenantPublicSite
                slug={tenantSlug}
                previewConfig={draft}
                previewFaqs={faqs}
                previewBlogPosts={blogPosts}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
