import React, { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  ChefHat,
  CircleAlert,
  Clock,
  CreditCard,
  Layers,
  Package,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Utensils,
} from 'lucide-react';
import { formatIdrCompact, type SaasApiClient } from '../../services/saasApi';

interface TransactionEngineStudioProps {
  api: SaasApiClient;
  tenantSlug: string;
  activeBranchId?: string | null;
}

type TxTab = 'kds' | 'bom' | 'outbox' | 'split_pos';

const KDS_NEXT_STATUS: Record<string, { next: string; label: string } | undefined> = {
  queued: { next: 'accepted', label: 'Accept Ticket' },
  accepted: { next: 'preparing', label: 'Start Preparing' },
  preparing: { next: 'ready', label: 'Mark Ready' },
  ready: { next: 'fulfilled', label: 'Complete / Serve' },
};

export function TransactionEngineStudio({ api, tenantSlug, activeBranchId }: TransactionEngineStudioProps) {
  const [tab, setTab] = useState<TxTab>('kds');
  const [tickets, setTickets] = useState<any[]>([]);
  const [ingredients, setIngredients] = useState<any[]>([]);
  const [lowStock, setLowStock] = useState<any[]>([]);
  const [recipes, setRecipes] = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);
  const [outbox, setOutbox] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [ingForm, setIngForm] = useState({
    sku: '',
    name: '',
    baseUnit: 'g',
    stockQty: 1000,
    minStockQty: 200,
    unitCostIdr: 150,
  });

  const [recipeForm, setRecipeForm] = useState({
    productId: '',
    yieldQty: 1,
    wastagePercent: 5,
    ingredientId: '',
    qtyPerUnit: 18,
    unit: 'g',
  });

  const [posForm, setPosForm] = useState({
    productId: '',
    quantity: 1,
    cashAmount: 20000,
    qrisAmount: 15000,
    discountIdr: 0,
    taxIdr: 0,
  });

  const load = async (target: TxTab = tab) => {
    setLoading(true);
    setError(null);
    try {
      const [tk, ing, low, rec, prd, ob] = await Promise.all([
        api.kdsTickets(),
        api.bomIngredients(),
        api.lowStockIngredients(),
        api.recipeVersions(),
        api.commerceProducts(),
        api.txOutbox(),
      ]);
      setTickets(tk.tickets || []);
      setIngredients(ing.ingredients || []);
      setLowStock(low.ingredients || []);
      setRecipes(rec.recipes || []);
      const prodList = prd.products || [];
      setProducts(prodList);
      setOutbox(ob.events || []);

      if (!recipeForm.productId && prodList.length > 0) {
        setRecipeForm((f) => ({ ...f, productId: prodList[0].id }));
      }
      if (!recipeForm.ingredientId && (ing.ingredients || []).length > 0) {
        setRecipeForm((f) => ({ ...f, ingredientId: ing.ingredients[0].id }));
      }
      if (!posForm.productId && prodList.length > 0) {
        const p0 = prodList[0];
        const half = Math.floor(Number(p0.price_idr || 35000) / 2);
        setPosForm((f) => ({
          ...f,
          productId: p0.id,
          cashAmount: half,
          qrisAmount: Number(p0.price_idr || 35000) - half,
        }));
      }
      void target;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load transaction engine state.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load(tab);
  }, [tenantSlug, tab]);

  const handleAdvanceKds = async (ticketId: string, nextStatus: string) => {
    setError(null);
    setNotice(null);
    try {
      await api.kdsUpdateStatus(ticketId, nextStatus);
      setNotice(`KDS ticket advanced to ${nextStatus.toUpperCase()}.`);
      await load('kds');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update KDS ticket.');
    }
  };

  const handleCreateIngredient = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      await api.createBomIngredient({
        sku: ingForm.sku || `ING-${Date.now().toString(36).toUpperCase()}`,
        name: ingForm.name,
        baseUnit: ingForm.baseUnit,
        stockQty: Number(ingForm.stockQty),
        minStockQty: Number(ingForm.minStockQty),
        unitCostIdr: Number(ingForm.unitCostIdr),
        branchId: activeBranchId || undefined,
      });
      setIngForm({ sku: '', name: '', baseUnit: 'g', stockQty: 1000, minStockQty: 200, unitCostIdr: 150 });
      setNotice('Raw ingredient created in BOM inventory.');
      await load('bom');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create ingredient.');
    }
  };

  const handleCreateRecipe = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      const res = await api.createRecipeVersion({
        productId: recipeForm.productId,
        yieldQty: Number(recipeForm.yieldQty),
        wastagePercent: Number(recipeForm.wastagePercent),
        components: [
          {
            ingredientId: recipeForm.ingredientId,
            qty: Number(recipeForm.qtyPerUnit),
            unit: recipeForm.unit,
          },
        ],
      });
      setNotice(`Recipe version v${res.versionNumber || 1} saved and activated for BOM auto-deduction.`);
      await load('bom');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save recipe version.');
    }
  };

  const handleReplayOutbox = async (eventId: string) => {
    setError(null);
    setNotice(null);
    try {
      const res = await api.txReplayOutbox(eventId);
      setNotice(`Outbox event ${eventId} processed: ${res.status || 'delivered'}.`);
      await load('outbox');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Outbox replay failed.');
    }
  };

  const handleSplitPosOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      const prod = products.find((p) => p.id === posForm.productId);
      if (!prod) throw new Error('Select a product from KOJI Commerce first.');
      const unitPrice = Number(prod.price_idr || 0);
      const qty = Math.max(1, Number(posForm.quantity || 1));
      const subtotalIdr = unitPrice * qty;
      const discountIdr = Math.max(0, Number(posForm.discountIdr || 0));
      const taxIdr = Math.max(0, Number(posForm.taxIdr || 0));
      const totalIdr = Math.max(0, subtotalIdr - discountIdr + taxIdr);
      const tenders: Array<{ method: string; amountIdr: number }> = [];
      if (Number(posForm.cashAmount) > 0) tenders.push({ method: 'cash', amountIdr: Number(posForm.cashAmount) });
      if (Number(posForm.qrisAmount) > 0) tenders.push({ method: 'qris', amountIdr: Number(posForm.qrisAmount) });

      const res = await api.posSplitComplete({
        branchId: activeBranchId || undefined,
        items: [{ productId: prod.id, title: prod.title, quantity: qty, unitPriceIdr: unitPrice }],
        subtotalIdr,
        discountIdr,
        taxIdr,
        totalIdr,
        tenders,
      });
      setNotice(
        `POS order ${res.orderNumber} completed! Balanced Finance Journal posted, KDS ticket queued & Recipe BOM deducted.`
      );
      await load('split_pos');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Split-tender POS checkout failed.');
    }
  };

  const activeKdsCount = tickets.filter((t) => !['fulfilled', 'cancelled'].includes(String(t.status))).length;
  const failedOutboxCount = outbox.filter((e) => ['failed', 'dead_letter'].includes(String(e.status))).length;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <span className="koji-saas-badge bg-[#26382B] text-white">TRANSACTION ENGINE</span>
            <span className="koji-saas-badge bg-[#596B42]/12 text-[#26382B] border-[#596B42]/25">
              Outbox · Unified KDS · Versioned BOM · Split-Tender GL
            </span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#252A25] mt-1">
            Live Operations &amp; Transaction Orchestrator
          </h1>
          <p className="text-xs sm:text-sm text-[#5E685C]">
            Real-time Commerce → KDS tickets, ERPNext-style versioned recipe BOM deductions, Trigger.dev transactional outbox, and balanced double-entry POS settlement.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void load(tab)}
          className="koji-saas-btn-secondary px-3 py-2 text-xs inline-flex items-center gap-1.5 w-fit"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {error && (
        <div className="koji-saas-card p-3 border-red-200 bg-red-50 text-red-700 text-xs flex items-center gap-2">
          <CircleAlert className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {notice && (
        <div className="koji-saas-card p-3 border-emerald-200 bg-emerald-50 text-emerald-800 text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="koji-saas-card p-4">
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[#5E685C]">
            <span>Active KDS Tickets</span>
            <ChefHat className="w-4 h-4 text-[#596B42]" />
          </div>
          <div className="text-2xl font-bold text-[#26382B] mt-1.5">{activeKdsCount}</div>
          <p className="text-[11px] text-[#5E685C] mt-0.5">{tickets.length} total recorded</p>
        </div>
        <div className="koji-saas-card p-4">
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[#5E685C]">
            <span>BOM Ingredients</span>
            <Package className="w-4 h-4 text-[#596B42]" />
          </div>
          <div className="text-2xl font-bold text-[#26382B] mt-1.5">{ingredients.length}</div>
          <p className={`text-[11px] mt-0.5 ${lowStock.length > 0 ? 'text-amber-700 font-semibold' : 'text-[#5E685C]'}`}>
            {lowStock.length} low-stock alerts
          </p>
        </div>
        <div className="koji-saas-card p-4">
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[#5E685C]">
            <span>Recipe Versions</span>
            <Utensils className="w-4 h-4 text-[#596B42]" />
          </div>
          <div className="text-2xl font-bold text-[#26382B] mt-1.5">{recipes.length}</div>
          <p className="text-[11px] text-[#5E685C] mt-0.5">Auto-deducted on paid order</p>
        </div>
        <div className="koji-saas-card p-4">
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[#5E685C]">
            <span>Outbox Events</span>
            <Activity className="w-4 h-4 text-[#596B42]" />
          </div>
          <div className="text-2xl font-bold text-[#26382B] mt-1.5">{outbox.length}</div>
          <p className={`text-[11px] mt-0.5 ${failedOutboxCount > 0 ? 'text-red-600 font-semibold' : 'text-emerald-700'}`}>
            {failedOutboxCount === 0 ? 'All healthy / idempotent' : `${failedOutboxCount} need retry`}
          </p>
        </div>
      </div>

      {/* Sub-navigation */}
      <div className="flex flex-wrap gap-1.5 border-b border-[#DCE0DC] pb-2">
        {[
          { id: 'kds', label: 'Unified KDS Queue', icon: ChefHat },
          { id: 'bom', label: 'Recipe BOM & Ingredients', icon: Layers },
          { id: 'outbox', label: 'Outbox Event Monitor', icon: Activity },
          { id: 'split_pos', label: 'Split-Tender POS → GL', icon: CreditCard },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id as TxTab)}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
              tab === t.id
                ? 'bg-[#34432D] text-white shadow-xs'
                : 'bg-white/70 text-[#34432D] border border-[#DCE0DC] hover:bg-white'
            }`}
          >
            <t.icon className="w-3.5 h-3.5" />
            {t.label}
          </button>
        ))}
      </div>

      {/* TAB 1: UNIFIED KDS */}
      {tab === 'kds' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {tickets.length === 0 ? (
            <div className="koji-saas-card p-8 col-span-full text-center text-sm text-[#5E685C]">
              No KDS tickets yet. Paid Web Commerce orders and Split-Tender POS orders automatically spawn live KDS tickets here.
            </div>
          ) : (
            tickets.map((t) => {
              const items = Array.isArray(t.items) ? t.items : [];
              const nextAction = KDS_NEXT_STATUS[String(t.status)];
              const ageMin = Math.max(0, Math.floor((Date.now() - Number(t.created_at || Date.now())) / 60000));
              return (
                <div key={t.id} className="koji-saas-card p-4 flex flex-col justify-between gap-3">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-bold text-[#26382B]">{t.order_number || t.id}</span>
                      <span className="koji-saas-badge bg-[#596B42]/12 text-[#26382B] border-[#596B42]/25">
                        {String(t.source_channel || 'commerce').toUpperCase()}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 mt-1.5 text-[11px] text-[#5E685C]">
                      <Clock className="w-3 h-3" />
                      <span>{ageMin}m ago</span>
                      <span>·</span>
                      <span className="font-semibold uppercase text-[#34432D]">{t.status}</span>
                    </div>
                    <ul className="mt-3 space-y-1.5 border-t border-[#DCE0DC] pt-2.5 text-xs">
                      {items.map((it: any, idx: number) => (
                        <li key={idx} className="flex justify-between gap-2">
                          <span className="font-medium text-[#252A25]">
                            {it.quantity}× {it.title}
                          </span>
                          {it.variantLabel && <span className="text-[#5E685C]">{it.variantLabel}</span>}
                        </li>
                      ))}
                    </ul>
                  </div>
                  {nextAction && (
                    <button
                      type="button"
                      onClick={() => void handleAdvanceKds(t.id, nextAction.next)}
                      className="koji-saas-btn-primary w-full py-2 text-xs inline-flex items-center justify-center gap-1.5"
                    >
                      <Play className="w-3.5 h-3.5" />
                      {nextAction.label}
                    </button>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* TAB 2: VERSIONED RECIPE BOM & INGREDIENTS */}
      {tab === 'bom' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="space-y-4">
            <form onSubmit={handleCreateIngredient} className="koji-saas-card p-4 space-y-3">
              <div className="flex items-center gap-2 text-sm font-bold text-[#26382B]">
                <Plus className="w-4 h-4 text-[#596B42]" />
                Add Raw Ingredient (with Unit &amp; Min-Stock Alert)
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <input
                  required
                  className="koji-saas-input text-xs"
                  placeholder="Ingredient name (e.g. Espresso Beans)"
                  value={ingForm.name}
                  onChange={(e) => setIngForm({ ...ingForm, name: e.target.value })}
                />
                <input
                  className="koji-saas-input text-xs"
                  placeholder="SKU (optional)"
                  value={ingForm.sku}
                  onChange={(e) => setIngForm({ ...ingForm, sku: e.target.value })}
                />
                <select
                  className="koji-saas-input text-xs"
                  value={ingForm.baseUnit}
                  onChange={(e) => setIngForm({ ...ingForm, baseUnit: e.target.value })}
                >
                  <option value="g">Gram (g)</option>
                  <option value="kg">Kilogram (kg)</option>
                  <option value="ml">Milliliter (ml)</option>
                  <option value="l">Liter (l)</option>
                  <option value="pcs">Pieces (pcs)</option>
                </select>
                <input
                  type="number"
                  className="koji-saas-input text-xs"
                  placeholder="Stock Qty"
                  value={ingForm.stockQty}
                  onChange={(e) => setIngForm({ ...ingForm, stockQty: Number(e.target.value) })}
                />
                <input
                  type="number"
                  className="koji-saas-input text-xs"
                  placeholder="Min Stock Alert"
                  value={ingForm.minStockQty}
                  onChange={(e) => setIngForm({ ...ingForm, minStockQty: Number(e.target.value) })}
                />
                <input
                  type="number"
                  className="koji-saas-input text-xs"
                  placeholder="Unit Cost (IDR)"
                  value={ingForm.unitCostIdr}
                  onChange={(e) => setIngForm({ ...ingForm, unitCostIdr: Number(e.target.value) })}
                />
              </div>
              <button type="submit" className="koji-saas-btn-primary px-4 py-2 text-xs">
                Save Ingredient
              </button>
            </form>

            <div className="koji-saas-card overflow-x-auto">
              <div className="px-4 py-3 border-b border-[#DCE0DC] font-semibold text-xs text-[#26382B]">
                Ingredient Stock Ledger ({ingredients.length})
              </div>
              <table className="koji-saas-table">
                <thead>
                  <tr>
                    <th>Ingredient</th>
                    <th>Stock</th>
                    <th>Unit Cost</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {ingredients.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="text-center py-6 text-[#5E685C]">
                        No ingredients defined yet.
                      </td>
                    </tr>
                  ) : (
                    ingredients.map((i) => {
                      const isLow = Number(i.stock_qty) <= Number(i.min_stock_qty);
                      return (
                        <tr key={i.id}>
                          <td>
                            <div className="font-semibold text-[#252A25]">{i.name}</div>
                            <div className="font-mono text-[10px] text-[#5E685C]">{i.sku}</div>
                          </td>
                          <td className="font-mono text-xs">
                            {Number(i.stock_qty).toFixed(1)} {i.base_unit}
                          </td>
                          <td className="text-xs">{formatIdrCompact(Number(i.unit_cost_idr || 0))}</td>
                          <td>
                            {isLow ? (
                              <span className="koji-saas-badge bg-amber-50 text-amber-800 border-amber-200">
                                <AlertTriangle className="w-3 h-3" /> Low
                              </span>
                            ) : (
                              <span className="koji-saas-badge bg-emerald-50 text-emerald-700 border-emerald-200">OK</span>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="space-y-4">
            <form onSubmit={handleCreateRecipe} className="koji-saas-card p-4 space-y-3">
              <div className="flex items-center gap-2 text-sm font-bold text-[#26382B]">
                <Utensils className="w-4 h-4 text-[#596B42]" />
                Create Versioned Recipe BOM (Auto-Deducts on Paid Order)
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <select
                  required
                  className="koji-saas-input text-xs col-span-2"
                  value={recipeForm.productId}
                  onChange={(e) => setRecipeForm({ ...recipeForm, productId: e.target.value })}
                >
                  <option value="">-- Select Commerce Product --</option>
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title} ({p.sku})
                    </option>
                  ))}
                </select>
                <select
                  required
                  className="koji-saas-input text-xs col-span-2"
                  value={recipeForm.ingredientId}
                  onChange={(e) => setRecipeForm({ ...recipeForm, ingredientId: e.target.value })}
                >
                  <option value="">-- Select Raw Ingredient --</option>
                  {ingredients.map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.name} ({i.base_unit})
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  step="0.1"
                  className="koji-saas-input text-xs"
                  placeholder="Qty per serving"
                  value={recipeForm.qtyPerUnit}
                  onChange={(e) => setRecipeForm({ ...recipeForm, qtyPerUnit: Number(e.target.value) })}
                />
                <select
                  className="koji-saas-input text-xs"
                  value={recipeForm.unit}
                  onChange={(e) => setRecipeForm({ ...recipeForm, unit: e.target.value })}
                >
                  <option value="g">g</option>
                  <option value="kg">kg</option>
                  <option value="ml">ml</option>
                  <option value="l">l</option>
                  <option value="pcs">pcs</option>
                </select>
                <input
                  type="number"
                  className="koji-saas-input text-xs"
                  placeholder="Wastage %"
                  value={recipeForm.wastagePercent}
                  onChange={(e) => setRecipeForm({ ...recipeForm, wastagePercent: Number(e.target.value) })}
                />
                <input
                  type="number"
                  className="koji-saas-input text-xs"
                  placeholder="Yield qty"
                  value={recipeForm.yieldQty}
                  onChange={(e) => setRecipeForm({ ...recipeForm, yieldQty: Number(e.target.value) })}
                />
              </div>
              <button
                type="submit"
                disabled={!recipeForm.productId || !recipeForm.ingredientId}
                className="koji-saas-btn-primary px-4 py-2 text-xs"
              >
                Publish Recipe Version
              </button>
            </form>

            <div className="koji-saas-card overflow-x-auto">
              <div className="px-4 py-3 border-b border-[#DCE0DC] font-semibold text-xs text-[#26382B]">
                Active Recipe Versions ({recipes.length})
              </div>
              <table className="koji-saas-table">
                <thead>
                  <tr>
                    <th>Product</th>
                    <th>Version</th>
                    <th>Wastage</th>
                    <th>Components</th>
                  </tr>
                </thead>
                <tbody>
                  {recipes.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="text-center py-6 text-[#5E685C]">
                        No recipes published yet.
                      </td>
                    </tr>
                  ) : (
                    recipes.map((r) => (
                      <tr key={r.id}>
                        <td className="font-mono text-xs">{r.product_id}</td>
                        <td>
                          <span className="koji-saas-badge bg-[#596B42]/12 text-[#26382B]">v{r.version_number}</span>
                        </td>
                        <td className="text-xs">{r.wastage_percent}%</td>
                        <td className="text-xs text-[#5E685C]">{(r.components || []).length} ingredient(s)</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: TRANSACTIONAL OUTBOX MONITOR */}
      {tab === 'outbox' && (
        <div className="koji-saas-card overflow-x-auto">
          <div className="px-4 py-3 border-b border-[#DCE0DC] flex items-center justify-between">
            <span className="text-xs font-bold text-[#26382B]">
              Transactional Outbox Events (Idempotent Delivery &amp; Replay)
            </span>
            <span className="text-[11px] text-[#5E685C]">Backed by unique (tenant_id, idempotency_key)</span>
          </div>
          <table className="koji-saas-table">
            <thead>
              <tr>
                <th>Event Type</th>
                <th>Aggregate</th>
                <th>Status</th>
                <th>Attempts</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {outbox.length === 0 ? (
                <tr>
                  <td colSpan={5} className="text-center py-6 text-[#5E685C]">
                    No domain outbox events emitted yet.
                  </td>
                </tr>
              ) : (
                outbox.map((ev) => (
                  <tr key={ev.event_id}>
                    <td>
                      <div className="font-semibold text-[#252A25]">{ev.event_type}</div>
                      <div className="font-mono text-[10px] text-[#5E685C]">{ev.idempotency_key}</div>
                    </td>
                    <td className="font-mono text-xs">{ev.aggregate_id}</td>
                    <td>
                      <span
                        className={`koji-saas-badge ${
                          ev.status === 'delivered'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : ev.status === 'dead_letter' || ev.status === 'failed'
                            ? 'bg-red-50 text-red-700 border-red-200'
                            : 'bg-amber-50 text-amber-800 border-amber-200'
                        }`}
                      >
                        {ev.status}
                      </span>
                    </td>
                    <td className="font-mono text-xs">
                      {ev.attempts}/{ev.max_attempts}
                    </td>
                    <td>
                      <button
                        type="button"
                        onClick={() => void handleReplayOutbox(ev.event_id)}
                        className="koji-saas-btn-secondary px-2.5 py-1 text-[11px] inline-flex items-center gap-1"
                      >
                        <RotateCcw className="w-3 h-3" />
                        Replay
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* TAB 4: SPLIT-TENDER POS -> DOUBLE-ENTRY GL */}
      {tab === 'split_pos' && (
        <form onSubmit={handleSplitPosOrder} className="koji-saas-card p-5 max-w-xl space-y-4">
          <div>
            <h2 className="text-sm font-bold text-[#26382B]">Split-Tender POS Settlement → Double-Entry Finance &amp; BOM</h2>
            <p className="text-xs text-[#5E685C] mt-0.5">
              Validates exact tender sum (`cash + qris === total`), posts a balanced Finance Journal (`debit === credit`), queues KDS, and deducts BOM ingredients atomically.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="col-span-2">
              <label className="text-[11px] font-semibold text-[#34432D] block mb-1">Product (from KOJI Commerce)</label>
              <select
                required
                className="koji-saas-input text-xs"
                value={posForm.productId}
                onChange={(e) => {
                  const p = products.find((x) => x.id === e.target.value);
                  const total = Number(p?.price_idr || 0) * Number(posForm.quantity || 1);
                  const half = Math.floor(total / 2);
                  setPosForm({ ...posForm, productId: e.target.value, cashAmount: half, qrisAmount: total - half });
                }}
              >
                <option value="">-- Select Product --</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title} — {formatIdrCompact(Number(p.price_idr || 0))}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-[11px] font-semibold text-[#34432D] block mb-1">Quantity</label>
              <input
                type="number"
                min={1}
                className="koji-saas-input text-xs"
                value={posForm.quantity}
                onChange={(e) => {
                  const q = Math.max(1, Number(e.target.value));
                  const p = products.find((x) => x.id === posForm.productId);
                  const total = Number(p?.price_idr || 0) * q;
                  const half = Math.floor(total / 2);
                  setPosForm({ ...posForm, quantity: q, cashAmount: half, qrisAmount: total - half });
                }}
              />
            </div>
            <div>
              <label className="text-[11px] font-semibold text-[#34432D] block mb-1">Cash Tender (IDR)</label>
              <input
                type="number"
                className="koji-saas-input text-xs"
                value={posForm.cashAmount}
                onChange={(e) => setPosForm({ ...posForm, cashAmount: Number(e.target.value) })}
              />
            </div>
            <div>
              <label className="text-[11px] font-semibold text-[#34432D] block mb-1">QRIS Tender (IDR)</label>
              <input
                type="number"
                className="koji-saas-input text-xs"
                value={posForm.qrisAmount}
                onChange={(e) => setPosForm({ ...posForm, qrisAmount: Number(e.target.value) })}
              />
            </div>
          </div>
          <button type="submit" disabled={!posForm.productId} className="koji-saas-btn-primary px-5 py-2.5 text-xs">
            Complete Split-Tender POS &amp; Post Balanced Journal
          </button>
        </form>
      )}
    </div>
  );
}
