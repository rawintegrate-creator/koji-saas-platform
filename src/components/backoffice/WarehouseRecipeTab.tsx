import React, { useMemo, useState } from 'react';
import {
  deleteDoc,
  doc,
  serverTimestamp,
  setDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  AlertTriangle,
  ArrowDownUp,
  BookOpen,
  Boxes,
  History,
  Plus,
  Printer,
  RefreshCw,
  Search,
  ShoppingCart,
  Trash2,
  X,
} from 'lucide-react';
import {
  INITIAL_WAREHOUSE_ITEMS,
  InventoryLog,
  InventoryLogType,
  KojiProduct,
  ProductRecipe,
  RecipeIngredient,
  WAREHOUSE_CATEGORIES,
  WarehouseCategory,
  WarehouseItem,
  WarehouseUnit,
  buildInitialRecipes,
  formatIDR,
  formatKojiDateTime,
} from '../../data/kojiOpsData';
import { db } from '../../firebase';
import { describeFirestoreFailure } from '../../utils/firestoreFailure';
import { computeProductCost } from '../../utils/warehouseInventory';
import { erpApi } from '../../services/erpService';
import { printReorderListPdf } from '../../utils/thermalPrint';

interface WarehouseRecipeTabProps {
  staffEmail: string;
  isManagerOrOwner: boolean;
  products: KojiProduct[];
  warehouseItems: WarehouseItem[];
  recipes: ProductRecipe[];
  inventoryLogs: InventoryLog[];
  storeName?: string;
  resolveBearer?: () => Promise<string | null>;
  onRefreshErp?: () => void;
  onToast: (msg: string) => void;
}

export function WarehouseRecipeTab({
  staffEmail,
  isManagerOrOwner,
  products,
  warehouseItems,
  recipes,
  inventoryLogs,
  storeName = 'Koji Space',
  resolveBearer,
  onRefreshErp,
  onToast,
}: WarehouseRecipeTabProps) {
  const [subTab, setSubTab] = useState<'stock' | 'reorder' | 'recipes' | 'logs'>('stock');
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState<'all' | WarehouseCategory>('all');
  const [syncing, setSyncing] = useState(false);
  const [minMarginTarget, setMinMarginTarget] = useState(60);
  const [reorderQtys, setReorderQtys] = useState<Record<string, number>>({});
  const [creatingPoSup, setCreatingPoSup] = useState<string | null>(null);

  // Item Add/Edit Modal
  const [editingItem, setEditingItem] = useState<WarehouseItem | null>(null);
  const [isNewItem, setIsNewItem] = useState(false);

  // Restock / Opname Modal
  const [adjustTarget, setAdjustTarget] = useState<WarehouseItem | null>(null);
  const [adjustType, setAdjustType] = useState<'in' | 'out' | 'adjustment'>('in');
  const [adjustQty, setAdjustQty] = useState<number>(0);
  const [adjustNote, setAdjustNote] = useState('');

  // Recipe BOM Editor Modal
  const [editingRecipeProduct, setEditingRecipeProduct] = useState<KojiProduct | null>(null);
  const [recipeDraft, setRecipeDraft] = useState<RecipeIngredient[]>([]);
  const [newIngWhId, setNewIngWhId] = useState('');
  const [newIngQty, setNewIngQty] = useState<number>(10);

  const lowStockItems = useMemo(
    () => warehouseItems.filter((w) => w.currentStock <= w.minStock),
    [warehouseItems]
  );

  const reorderRows = useMemo(
    () =>
      lowStockItems.map((w) => {
        const suggested = Math.max(w.minStock * 3 - w.currentStock, w.minStock || 1);
        const orderQty = reorderQtys[w.id] !== undefined ? reorderQtys[w.id] : suggested;
        return {
          ...w,
          supplierName: w.supplier || 'Supplier Umum',
          orderQty: Math.max(1, orderQty),
        };
      }),
    [lowStockItems, reorderQtys]
  );

  const reorderBySupplier = useMemo(() => {
    const map = new Map<string, typeof reorderRows>();
    for (const r of reorderRows) {
      const list = map.get(r.supplierName) || [];
      list.push(r);
      map.set(r.supplierName, list);
    }
    return Array.from(map.entries());
  }, [reorderRows]);

  const handleCreateDraftPo = async (supplierName: string, rows: typeof reorderRows) => {
    if (!resolveBearer || creatingPoSup) return;
    setCreatingPoSup(supplierName);
    try {
      await erpApi.createPO(
        {
          supplierId: '',
          supplierName,
          note: 'Draft PO otomatis dari Alert Stok Minimum',
          items: rows.map((r) => ({
            itemId: r.id,
            itemName: r.name,
            unit: r.unit,
            qty: r.orderQty,
            unitPrice: r.costPerUnit,
          })),
        },
        await resolveBearer()
      );
      onToast(`Draft PO untuk ${supplierName} (${rows.length} bahan) berhasil dibuat.`);
      onRefreshErp?.();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal membuat Draft PO.');
    } finally {
      setCreatingPoSup(null);
    }
  };

  const totalAssetValue = useMemo(
    () => warehouseItems.reduce((s, w) => s + w.currentStock * w.costPerUnit, 0),
    [warehouseItems]
  );

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return warehouseItems.filter((w) => {
      if (catFilter !== 'all' && w.category !== catFilter) return false;
      if (!q) return true;
      return (
        w.name.toLowerCase().includes(q) ||
        w.sku.toLowerCase().includes(q) ||
        w.supplier.toLowerCase().includes(q)
      );
    });
  }, [warehouseItems, search, catFilter]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter(
      (p) =>
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
    );
  }, [products, search]);

  const handleSeedWarehouseAndRecipes = async () => {
    if (!isManagerOrOwner || syncing) return;
    setSyncing(true);
    try {
      const batch = writeBatch(db);
      for (const item of INITIAL_WAREHOUSE_ITEMS) {
        batch.set(doc(db, 'warehouseItems', item.id), {
          ...item,
          updatedAt: serverTimestamp(),
        });
      }
      const generatedRecipes = buildInitialRecipes(products);
      for (const rec of generatedRecipes) {
        batch.set(doc(db, 'recipes', rec.id), {
          id: rec.id,
          productName: rec.productName,
          ingredients: rec.ingredients,
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      onToast(
        `${INITIAL_WAREHOUSE_ITEMS.length} bahan gudang & ${generatedRecipes.length} resep BOM berhasil disinkronkan.`
      );
    } catch (err) {
      console.error('warehouse write failed', err);
      onToast(`Gagal menyinkronkan gudang: ${describeFirestoreFailure(err).message}`);
    } finally {
      setSyncing(false);
    }
  };

  const handleSaveWarehouseItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingItem || !isManagerOrOwner) return;
    const cleanId =
      isNewItem && !editingItem.id
        ? `wh-${editingItem.name
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .slice(0, 36)}-${Date.now().toString(36).slice(-4)}`
        : editingItem.id;

    try {
      await setDoc(doc(db, 'warehouseItems', cleanId), {
        id: cleanId,
        sku: editingItem.sku.trim().toUpperCase().slice(0, 32),
        name: editingItem.name.trim().slice(0, 80),
        category: editingItem.category,
        unit: editingItem.unit,
        currentStock: Math.max(0, Number(editingItem.currentStock) || 0),
        minStock: Math.max(0, Number(editingItem.minStock) || 0),
        costPerUnit: Math.max(0, Number(editingItem.costPerUnit) || 0),
        supplier: editingItem.supplier.trim().slice(0, 80),
        updatedAt: serverTimestamp(),
      });
      setEditingItem(null);
      onToast(`Bahan baku "${editingItem.name}" tersimpan.`);
    } catch (err) {
      console.error('warehouse write failed', err);
      onToast(`Gagal menyimpan bahan: ${describeFirestoreFailure(err).message}`);
    }
  };

  const handleDeleteWarehouseItem = async (id: string) => {
    if (!isManagerOrOwner) return;
    try {
      await deleteDoc(doc(db, 'warehouseItems', id));
      onToast('Bahan baku dihapus dari gudang.');
    } catch (err) {
      console.error('warehouse write failed', err);
      onToast(`Gagal menghapus bahan: ${describeFirestoreFailure(err).message}`);
    }
  };

  const handleSubmitAdjustment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustTarget || !isManagerOrOwner) return;
    const prevStock = adjustTarget.currentStock;
    const qtyVal = Math.max(0, Number(adjustQty) || 0);

    let nextStock = prevStock;
    if (adjustType === 'in') nextStock = prevStock + qtyVal;
    else if (adjustType === 'out') nextStock = Math.max(0, prevStock - qtyVal);
    else nextStock = qtyVal;

    nextStock = Number(nextStock.toFixed(2));
    const delta = Number((nextStock - prevStock).toFixed(2));
    const logId = `log-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'warehouseItems', adjustTarget.id), {
        currentStock: nextStock,
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'inventoryLogs', logId), {
        id: logId,
        warehouseItemId: adjustTarget.id,
        itemName: adjustTarget.name,
        type: adjustType as InventoryLogType,
        qtyDelta: delta,
        previousStock: prevStock,
        newStock: nextStock,
        unit: adjustTarget.unit,
        note: adjustNote.trim().slice(0, 200) || `Mutasi ${adjustType} manual`,
        orderId: '',
        staffEmail: staffEmail.slice(0, 120),
        createdAt: serverTimestamp(),
      });
      await batch.commit();
      setAdjustTarget(null);
      setAdjustQty(0);
      setAdjustNote('');
      onToast(`Stok ${adjustTarget.name} diperbarui (${prevStock} → ${nextStock} ${adjustTarget.unit}).`);
    } catch (err) {
      console.error('warehouse write failed', err);
      onToast(`Gagal menyesuaikan stok: ${describeFirestoreFailure(err).message}`);
    }
  };

  const openRecipeEditor = (prod: KojiProduct) => {
    const existing = recipes.find((r) => r.id === prod.id);
    setEditingRecipeProduct(prod);
    setRecipeDraft(existing ? [...existing.ingredients] : []);
    setNewIngWhId(warehouseItems[0]?.id || '');
    setNewIngQty(15);
  };

  const handleSaveRecipe = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRecipeProduct || !isManagerOrOwner) return;
    try {
      await setDoc(doc(db, 'recipes', editingRecipeProduct.id), {
        id: editingRecipeProduct.id,
        productName: editingRecipeProduct.name,
        ingredients: recipeDraft,
        updatedAt: serverTimestamp(),
      });
      setEditingRecipeProduct(null);
      onToast(`Resep BOM "${editingRecipeProduct.name}" tersimpan.`);
    } catch (err) {
      console.error('warehouse write failed', err);
      onToast(`Gagal menyimpan resep: ${describeFirestoreFailure(err).message}`);
    }
  };

  return (
    <div className="space-y-5">
      {/* KPI Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-neutral-200 rounded-xl p-4 space-y-1">
          <div className="text-[11px] font-mono uppercase text-neutral-500">Item Bahan Gudang</div>
          <div className="text-2xl font-bold text-[#14261C] tabular-nums">{warehouseItems.length}</div>
          <div className="text-xs text-neutral-500">{recipes.length} resep menu terhubung</div>
        </div>
        <div className="bg-white border border-neutral-200 rounded-xl p-4 space-y-1">
          <div className="text-[11px] font-mono uppercase text-neutral-500">Alert Stok Menipis</div>
          <div className="text-2xl font-bold text-[#DC2626] tabular-nums">{lowStockItems.length}</div>
          <div className="text-xs text-neutral-500">
            {lowStockItems.length > 0
              ? lowStockItems.slice(0, 2).map((i) => i.name).join(', ')
              : 'Semua stok bahan aman ✓'}
          </div>
        </div>
        <div className="bg-white border border-neutral-200 rounded-xl p-4 space-y-1">
          <div className="text-[11px] font-mono uppercase text-neutral-500">Nilai Aset Persediaan</div>
          <div className="text-2xl font-bold text-[#EA580C] tabular-nums">
            {formatIDR(Math.round(totalAssetValue))}
          </div>
          <div className="text-xs text-neutral-500">Valuasi berdasarkan cost per unit</div>
        </div>
      </div>

      {/* Sub-navigation & Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl bg-white border border-neutral-200 p-1 gap-1">
          <button
            type="button"
            onClick={() => setSubTab('stock')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
              subTab === 'stock' ? 'bg-[#14261C] text-[#F7F6F2]' : 'text-neutral-700 hover:bg-neutral-100'
            }`}
          >
            <Boxes className="w-3.5 h-3.5" /> Stok Gudang
          </button>
          <button
            type="button"
            onClick={() => setSubTab('reorder')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
              subTab === 'reorder' ? 'bg-[#EA580C] text-white' : lowStockItems.length > 0 ? 'text-[#C2410C] hover:bg-orange-50' : 'text-neutral-700 hover:bg-neutral-100'
            }`}
          >
            <ShoppingCart className="w-3.5 h-3.5" /> Reorder ({lowStockItems.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('recipes')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
              subTab === 'recipes' ? 'bg-[#14261C] text-[#F7F6F2]' : 'text-neutral-700 hover:bg-neutral-100'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" /> Resep &amp; HPP ({recipes.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('logs')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
              subTab === 'logs' ? 'bg-[#14261C] text-[#F7F6F2]' : 'text-neutral-700 hover:bg-neutral-100'
            }`}
          >
            <History className="w-3.5 h-3.5" /> Log Mutasi ({inventoryLogs.length})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={subTab === 'recipes' ? 'Cari resep menu...' : 'Cari bahan baku / SKU...'}
              className="pl-8 pr-3 py-2 rounded-lg border border-neutral-200 bg-white text-xs w-52"
            />
          </div>

          {isManagerOrOwner && (
            <>
              <button
                type="button"
                disabled={syncing}
                onClick={handleSeedWarehouseAndRecipes}
                className="px-3 py-2 rounded-lg border border-neutral-300 bg-white hover:bg-neutral-50 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
                Sinkronkan Bahan &amp; Resep Default
              </button>
              {subTab === 'stock' && (
                <button
                  type="button"
                  onClick={() => {
                    setIsNewItem(true);
                    setEditingItem({
                      id: '',
                      sku: '',
                      name: '',
                      category: 'Coffee Beans',
                      unit: 'gr',
                      currentStock: 1000,
                      minStock: 200,
                      costPerUnit: 200,
                      supplier: 'Koji Supplier',
                    });
                  }}
                  className="px-3.5 py-2 rounded-lg bg-[#14261C] text-[#F7F6F2] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> Tambah Bahan Baku
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {/* ================= STOCK TABLE ================= */}
      {subTab === 'stock' && (
        <div className="space-y-3">
          <div className="flex gap-1.5 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setCatFilter('all')}
              className={`px-3 py-1 rounded-full text-xs font-semibold cursor-pointer ${
                catFilter === 'all' ? 'bg-[#14261C] text-[#F7F6F2]' : 'bg-white border border-neutral-200'
              }`}
            >
              Semua Kategori
            </button>
            {WAREHOUSE_CATEGORIES.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setCatFilter(c)}
                className={`px-3 py-1 rounded-full text-xs font-semibold whitespace-nowrap cursor-pointer ${
                  catFilter === c ? 'bg-[#14261C] text-[#F7F6F2]' : 'bg-white border border-neutral-200'
                }`}
              >
                {c}
              </button>
            ))}
          </div>

          <div className="bg-white border border-neutral-200 rounded-xl overflow-x-auto">
            <table className="w-full min-w-[780px] text-left text-sm border-collapse">
              <thead>
                <tr className="border-b border-neutral-200 bg-neutral-50 text-xs font-mono uppercase text-neutral-500">
                  <th className="py-3 px-4">Bahan Baku &amp; SKU</th>
                  <th className="py-3 px-4">Kategori</th>
                  <th className="py-3 px-4">Stok Saat Ini</th>
                  <th className="py-3 px-4">Min. Alert</th>
                  <th className="py-3 px-4">Harga / Unit</th>
                  <th className="py-3 px-4">Supplier</th>
                  {isManagerOrOwner && <th className="py-3 px-4 text-right">Aksi</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200">
                {filteredItems.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-xs text-neutral-500">
                      Belum ada data bahan gudang. Klik &ldquo;Sinkronkan Bahan &amp; Resep Default&rdquo; untuk mengisi data awal.
                    </td>
                  </tr>
                ) : (
                  filteredItems.map((w) => {
                    const isLow = w.currentStock <= w.minStock;
                    return (
                      <tr key={w.id} className={isLow ? 'bg-red-50/40' : 'hover:bg-neutral-50/70'}>
                        <td className="py-3 px-4">
                          <div className="font-semibold text-xs text-[#14261C] flex items-center gap-1.5">
                            {isLow && <AlertTriangle className="w-3.5 h-3.5 text-[#DC2626]" />}
                            <span>{w.name}</span>
                          </div>
                          <div className="text-[11px] font-mono text-neutral-500">{w.sku}</div>
                        </td>
                        <td className="py-3 px-4 text-xs">{w.category}</td>
                        <td className="py-3 px-4 font-mono text-xs font-bold tabular-nums">
                          <span className={isLow ? 'text-[#DC2626]' : 'text-[#14261C]'}>
                            {w.currentStock.toLocaleString('id-ID')} {w.unit}
                          </span>
                        </td>
                        <td className="py-3 px-4 font-mono text-xs text-neutral-500">
                          {w.minStock.toLocaleString('id-ID')} {w.unit}
                        </td>
                        <td className="py-3 px-4 font-mono text-xs">
                          {formatIDR(w.costPerUnit)}/{w.unit}
                        </td>
                        <td className="py-3 px-4 text-xs text-neutral-600">{w.supplier || '—'}</td>
                        {isManagerOrOwner && (
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setAdjustTarget(w);
                                  setAdjustType('in');
                                  setAdjustQty(0);
                                  setAdjustNote('');
                                }}
                                className="px-2.5 py-1 rounded bg-[#14261C] text-[#F7F6F2] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <ArrowDownUp className="w-3 h-3" /> Opname / Restock
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setIsNewItem(false);
                                  setEditingItem({ ...w });
                                }}
                                className="px-2.5 py-1 rounded border border-neutral-200 text-[11px] font-medium hover:bg-neutral-100 cursor-pointer"
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteWarehouseItem(w.id)}
                                className="p-1.5 rounded text-red-700 hover:bg-red-50 cursor-pointer"
                                aria-label="Hapus bahan"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ================= REORDER & DRAFT PO TAB ================= */}
      {subTab === 'reorder' && (
        <div className="space-y-4">
          <div className="bg-white border border-neutral-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="font-bold text-sm text-[#14261C]">Daftar Belanja Stok Minimum</div>
              <div className="text-xs text-neutral-500">
                Bahan dengan stok ≤ minimum dikelompokkan per supplier agar bisa langsung dijadikan Draft PO.
              </div>
            </div>
            {reorderRows.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  const ok = printReorderListPdf(
                    storeName,
                    reorderRows.map((r) => ({
                      name: r.name,
                      supplier: r.supplierName,
                      currentStock: r.currentStock,
                      minStock: r.minStock,
                      orderQty: r.orderQty,
                      unit: r.unit,
                      unitCost: r.costPerUnit,
                    }))
                  );
                  onToast(ok ? 'Daftar belanja siap dicetak / simpan PDF.' : 'Gagal membuka pratinjau cetak.');
                }}
                className="min-h-[38px] px-3.5 py-2 rounded-lg border border-neutral-300 bg-white hover:bg-neutral-50 text-xs font-semibold text-[#14261C] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" /> Cetak Daftar Belanja
              </button>
            )}
          </div>

          {reorderBySupplier.length === 0 ? (
            <div className="bg-white border border-neutral-200 rounded-xl p-10 text-center text-xs text-neutral-500">
              Semua stok bahan saat ini berada di atas batas minimum. Tidak ada rekomendasi reorder.
            </div>
          ) : (
            reorderBySupplier.map(([supName, rows]) => {
              const estTotal = rows.reduce((s, r) => s + r.orderQty * r.costPerUnit, 0);
              return (
                <div key={supName} className="bg-white border border-neutral-200 rounded-xl overflow-hidden">
                  <div className="px-4 py-3 bg-[#F7F6F2] border-b border-neutral-200 flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs">
                      <span className="font-bold text-[#14261C]">{supName}</span>
                      <span className="text-neutral-500"> · {rows.length} bahan · Est. {formatIDR(estTotal)}</span>
                    </div>
                    {isManagerOrOwner && resolveBearer && (
                      <button
                        type="button"
                        disabled={creatingPoSup === supName}
                        onClick={() => void handleCreateDraftPo(supName, rows)}
                        className="px-3.5 py-1.5 rounded-lg bg-[#14261C] hover:bg-[#233D2B] disabled:opacity-50 text-[#F7F6F2] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <ShoppingCart className="w-3.5 h-3.5" />
                        <span>{creatingPoSup === supName ? 'Membuat...' : 'Buat Draft PO'}</span>
                      </button>
                    )}
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead className="bg-neutral-50 text-neutral-500 text-[11px] uppercase">
                        <tr>
                          <th className="text-left px-4 py-2">Bahan</th>
                          <th className="text-right px-4 py-2">Stok / Min</th>
                          <th className="text-right px-4 py-2">Jumlah Pesan</th>
                          <th className="text-right px-4 py-2">Est. Biaya</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-neutral-200">
                        {rows.map((r) => (
                          <tr key={r.id}>
                            <td className="px-4 py-2.5 font-semibold text-[#14261C]">{r.name}</td>
                            <td className="px-4 py-2.5 text-right font-mono tabular-nums text-red-700">
                              {r.currentStock} / {r.minStock} {r.unit}
                            </td>
                            <td className="px-4 py-2.5 text-right">
                              <input
                                type="number"
                                min={1}
                                value={r.orderQty}
                                onChange={(e) =>
                                  setReorderQtys((p) => ({
                                    ...p,
                                    [r.id]: Math.max(1, Number(e.target.value) || 1),
                                  }))
                                }
                                className="w-24 px-2 py-1 rounded border border-neutral-300 text-right font-mono tabular-nums text-xs"
                              />
                              <span className="ml-1 text-neutral-500">{r.unit}</span>
                            </td>
                            <td className="px-4 py-2.5 text-right font-mono tabular-nums font-semibold text-[#14261C]">
                              {formatIDR(r.orderQty * r.costPerUnit)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* ================= RECIPES & BOM TAB ================= */}
      {subTab === 'recipes' && (
        <div className="space-y-4">
          <div className="bg-white border border-neutral-200 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="text-neutral-600">
              Peringatan otomatis untuk resep dengan margin di bawah target.
            </div>
            <label className="inline-flex items-center gap-2 font-semibold text-[#14261C]">
              Target Margin Minimum:
              <input
                type="number"
                min={10}
                max={95}
                value={minMarginTarget}
                onChange={(e) => setMinMarginTarget(Math.min(95, Math.max(10, Number(e.target.value) || 60)))}
                className="w-16 px-2 py-1 rounded border border-neutral-300 text-right font-mono tabular-nums"
              />
              <span>%</span>
            </label>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredProducts.map((p) => {
              const recipe = recipes.find((r) => r.id === p.id);
              const estHpp = computeProductCost(p.id, recipes, warehouseItems);
              const margin = p.price - estHpp;
              const marginPct = p.price > 0 ? Math.round((margin / p.price) * 100) : 0;
              const belowTarget = estHpp > 0 && marginPct < minMarginTarget;
              const suggestedPrice = belowTarget && minMarginTarget < 100
                ? Math.ceil(estHpp / (1 - minMarginTarget / 100) / 1000) * 1000
                : 0;

              return (
                <div
                  key={p.id}
                  className={`bg-white border rounded-xl p-4 flex flex-col justify-between gap-3 ${
                    belowTarget ? 'border-amber-300' : 'border-neutral-200'
                  }`}
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-bold text-sm text-[#14261C]">{p.name}</div>
                        <div className="text-[11px] text-neutral-500">
                          {p.category} · Jual {formatIDR(p.price)}
                        </div>
                      </div>
                      <span
                        className={`font-mono tabular-nums text-[11px] font-bold whitespace-nowrap ${
                          belowTarget ? 'text-amber-700' : 'text-emerald-700'
                        }`}
                      >
                        Margin {marginPct}%
                      </span>
                    </div>
                    {belowTarget && (
                      <div className="text-[11px] text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
                        Di bawah target {minMarginTarget}% · Saran harga: <b>{formatIDR(suggestedPrice)}</b>
                      </div>
                    )}

                    {!recipe || recipe.ingredients.length === 0 ? (
                    <div className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg p-2.5">
                      Belum ada resep bahan gudang terhubung.
                    </div>
                  ) : (
                    <div className="space-y-1 border-t border-neutral-100 pt-2">
                      {recipe.ingredients.map((ing, idx) => (
                        <div key={idx} className="flex justify-between text-xs text-neutral-700">
                          <span className="truncate pr-2">{ing.itemName}</span>
                          <span className="font-mono font-semibold shrink-0">
                            {ing.qty} {ing.unit}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="pt-2 border-t border-neutral-200 flex items-center justify-between gap-2">
                  <div className="text-[11px] font-mono">
                    HPP: <strong>{formatIDR(estHpp)}</strong>
                  </div>
                  {isManagerOrOwner && (
                    <button
                      type="button"
                      onClick={() => openRecipeEditor(p)}
                      className="px-3 py-1.5 rounded-lg bg-[#14261C] text-[#F7F6F2] text-[11px] font-semibold cursor-pointer"
                    >
                      Atur Resep BOM
                    </button>
                  )}
                </div>
              </div>
            );
          })}
          </div>
        </div>
      )}

      {/* ================= INVENTORY LOGS TAB ================= */}
      {subTab === 'logs' && (
        <div className="bg-white border border-neutral-200 rounded-xl overflow-x-auto">
          <table className="w-full min-w-[740px] text-left text-sm border-collapse">
            <thead>
              <tr className="border-b border-neutral-200 bg-neutral-50 text-xs font-mono uppercase text-neutral-500">
                <th className="py-3 px-4">Waktu</th>
                <th className="py-3 px-4">Bahan Baku</th>
                <th className="py-3 px-4">Tipe Mutasi</th>
                <th className="py-3 px-4">Perubahan</th>
                <th className="py-3 px-4">Stok Akhir</th>
                <th className="py-3 px-4">Keterangan &amp; Staff</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-200">
              {inventoryLogs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-xs text-neutral-500">
                    Belum ada riwayat mutasi stok gudang.
                  </td>
                </tr>
              ) : (
                inventoryLogs.slice(0, 80).map((lg) => (
                  <tr key={lg.id} className="hover:bg-neutral-50/70">
                    <td className="py-2.5 px-4 font-mono text-[11px] text-neutral-500 whitespace-nowrap">
                      {formatKojiDateTime(lg.createdAt)}
                    </td>
                    <td className="py-2.5 px-4 text-xs font-semibold">{lg.itemName}</td>
                    <td className="py-2.5 px-4">
                      <span
                        className={`text-[11px] font-mono uppercase px-2 py-0.5 rounded font-bold ${
                          lg.type === 'in'
                            ? 'bg-emerald-100 text-emerald-800'
                            : lg.type === 'order_deduct'
                            ? 'bg-amber-100 text-amber-900'
                            : 'bg-neutral-100 text-neutral-800'
                        }`}
                      >
                        {lg.type}
                      </span>
                    </td>
                    <td
                      className={`py-2.5 px-4 font-mono text-xs font-bold ${
                        lg.qtyDelta >= 0 ? 'text-emerald-700' : 'text-[#DC2626]'
                      }`}
                    >
                      {lg.qtyDelta >= 0 ? `+${lg.qtyDelta}` : lg.qtyDelta} {lg.unit}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-xs">
                      {lg.newStock} {lg.unit}
                    </td>
                    <td className="py-2.5 px-4 text-xs text-neutral-600">
                      <div>{lg.note}</div>
                      <div className="text-[11px] font-mono text-neutral-400">{lg.staffEmail}</div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* ================= EDIT WAREHOUSE ITEM MODAL ================= */}
      {editingItem && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-black/55">
          <form
            onSubmit={handleSaveWarehouseItem}
            className="bg-white rounded-2xl border border-neutral-200 w-full max-w-md p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-neutral-200 pb-3">
              <h3 className="font-bold text-base m-0">
                {isNewItem ? 'Tambah Bahan Gudang' : `Edit ${editingItem.name}`}
              </h3>
              <button
                type="button"
                onClick={() => setEditingItem(null)}
                className="p-1.5 rounded-lg hover:bg-neutral-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2">
                <label className="block text-xs font-semibold mb-1">Nama Bahan Baku *</label>
                <input
                  type="text"
                  required
                  value={editingItem.name}
                  onChange={(e) => setEditingItem({ ...editingItem, name: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">SKU *</label>
                <input
                  type="text"
                  required
                  value={editingItem.sku}
                  onChange={(e) => setEditingItem({ ...editingItem, sku: e.target.value })}
                  placeholder="BHN-ESP-01"
                  className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Kategori</label>
                <select
                  value={editingItem.category}
                  onChange={(e) =>
                    setEditingItem({ ...editingItem, category: e.target.value as WarehouseCategory })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-sm"
                >
                  {WAREHOUSE_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Satuan</label>
                <select
                  value={editingItem.unit}
                  onChange={(e) =>
                    setEditingItem({ ...editingItem, unit: e.target.value as WarehouseUnit })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-sm"
                >
                  <option value="gr">Gram (gr)</option>
                  <option value="ml">Mililiter (ml)</option>
                  <option value="pcs">Pcs / Botol</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Stok Awal / Saat Ini</label>
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={editingItem.currentStock}
                  onChange={(e) =>
                    setEditingItem({ ...editingItem, currentStock: Number(e.target.value) || 0 })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Minimum Alert</label>
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={editingItem.minStock}
                  onChange={(e) =>
                    setEditingItem({ ...editingItem, minStock: Number(e.target.value) || 0 })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Harga Modal / Unit (IDR)</label>
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={editingItem.costPerUnit}
                  onChange={(e) =>
                    setEditingItem({ ...editingItem, costPerUnit: Number(e.target.value) || 0 })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-sm font-mono"
                />
              </div>
              <div className="col-span-2">
                <label className="block text-xs font-semibold mb-1">Supplier</label>
                <input
                  type="text"
                  value={editingItem.supplier}
                  onChange={(e) => setEditingItem({ ...editingItem, supplier: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-sm"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-neutral-200">
              <button
                type="button"
                onClick={() => setEditingItem(null)}
                className="px-4 py-2 rounded-lg border border-neutral-200 text-xs font-semibold cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-lg bg-[#14261C] text-[#F7F6F2] text-xs font-semibold cursor-pointer"
              >
                Simpan Bahan
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ================= RESTOCK / OPNAME MODAL ================= */}
      {adjustTarget && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-black/55">
          <form
            onSubmit={handleSubmitAdjustment}
            className="bg-white rounded-2xl border border-neutral-200 w-full max-w-md p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-neutral-200 pb-3">
              <div>
                <h3 className="font-bold text-base m-0">Mutasi Stok · {adjustTarget.name}</h3>
                <div className="text-xs font-mono text-neutral-500">
                  Stok sekarang: {adjustTarget.currentStock} {adjustTarget.unit}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setAdjustTarget(null)}
                className="p-1.5 rounded-lg hover:bg-neutral-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'in', label: '+ Stok Masuk' },
                  { id: 'out', label: '- Barang Keluar' },
                  { id: 'adjustment', label: '= Set Opname' },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setAdjustType(t.id)}
                  className={`py-2 px-2 rounded-lg border text-xs font-semibold cursor-pointer ${
                    adjustType === t.id
                      ? 'bg-[#14261C] text-[#F7F6F2] border-[#14261C]'
                      : 'bg-neutral-50 border-neutral-200'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">
                {adjustType === 'adjustment'
                  ? `Stok Fisik Aktual (${adjustTarget.unit})`
                  : `Jumlah (${adjustTarget.unit})`}
              </label>
              <input
                type="number"
                required
                min={0}
                step="any"
                value={adjustQty}
                onChange={(e) => setAdjustQty(Number(e.target.value) || 0)}
                className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-sm font-mono font-bold"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Catatan Mutasi</label>
              <input
                type="text"
                value={adjustNote}
                onChange={(e) => setAdjustNote(e.target.value)}
                placeholder="Restock mingguan / tumpah / opname shift..."
                className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-sm"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-neutral-200">
              <button
                type="button"
                onClick={() => setAdjustTarget(null)}
                className="px-4 py-2 rounded-lg border border-neutral-200 text-xs font-semibold cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-lg bg-[#14261C] text-[#F7F6F2] text-xs font-semibold cursor-pointer"
              >
                Simpan Mutasi
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ================= RECIPE BOM EDITOR MODAL ================= */}
      {editingRecipeProduct && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-black/55">
          <form
            onSubmit={handleSaveRecipe}
            className="bg-white rounded-2xl border border-neutral-200 w-full max-w-lg max-h-[90vh] overflow-y-auto p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-neutral-200 pb-3">
              <div>
                <h3 className="font-bold text-base m-0">Resep BOM · {editingRecipeProduct.name}</h3>
                <div className="text-xs text-neutral-500">
                  Harga Jual: {formatIDR(editingRecipeProduct.price)}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditingRecipeProduct(null)}
                className="p-1.5 rounded-lg hover:bg-neutral-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2">
              {recipeDraft.length === 0 ? (
                <div className="p-4 rounded-xl bg-neutral-50 text-xs text-neutral-500 text-center">
                  Belum ada bahan dalam resep ini.
                </div>
              ) : (
                recipeDraft.map((ing, idx) => (
                  <div
                    key={ing.warehouseItemId + idx}
                    className="flex items-center justify-between gap-2 p-2.5 rounded-lg border border-neutral-200 bg-neutral-50"
                  >
                    <span className="text-xs font-semibold truncate flex-1">{ing.itemName}</span>
                    <input
                      type="number"
                      min={0.1}
                      step="any"
                      value={ing.qty}
                      onChange={(e) => {
                        const val = Number(e.target.value) || 0;
                        setRecipeDraft((prev) =>
                          prev.map((x, i) => (i === idx ? { ...x, qty: val } : x))
                        );
                      }}
                      className="w-20 px-2 py-1 rounded border border-neutral-300 bg-white text-xs font-mono text-right"
                    />
                    <span className="text-xs font-mono w-8 text-neutral-600">{ing.unit}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setRecipeDraft((prev) => prev.filter((_, i) => i !== idx))
                      }
                      className="p-1 text-red-600 hover:bg-red-50 rounded cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>

            {/* Add Ingredient Row */}
            {warehouseItems.length > 0 && (
              <div className="p-3 rounded-xl bg-[#F7F6F2] border border-neutral-200 space-y-2">
                <div className="text-[11px] font-bold text-[#14261C]">+ Tambah Komposisi Bahan</div>
                <div className="flex gap-2">
                  <select
                    value={newIngWhId}
                    onChange={(e) => setNewIngWhId(e.target.value)}
                    className="flex-1 px-2.5 py-2 rounded-lg border border-neutral-300 bg-white text-xs"
                  >
                    {warehouseItems.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name} ({w.unit})
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min={0.1}
                    step="any"
                    value={newIngQty}
                    onChange={(e) => setNewIngQty(Number(e.target.value) || 1)}
                    className="w-20 px-2.5 py-2 rounded-lg border border-neutral-300 bg-white text-xs font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const wh = warehouseItems.find((w) => w.id === newIngWhId);
                      if (!wh || newIngQty <= 0) return;
                      setRecipeDraft((prev) => {
                        const existingIdx = prev.findIndex((i) => i.warehouseItemId === wh.id);
                        if (existingIdx >= 0) {
                          return prev.map((x, i) =>
                            i === existingIdx ? { ...x, qty: x.qty + newIngQty } : x
                          );
                        }
                        return [
                          ...prev,
                          {
                            warehouseItemId: wh.id,
                            itemName: wh.name,
                            qty: newIngQty,
                            unit: wh.unit,
                          },
                        ];
                      });
                    }}
                    className="px-3 py-2 rounded-lg bg-[#EA580C] text-white text-xs font-bold cursor-pointer"
                  >
                    Tambah
                  </button>
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2 border-t border-neutral-200">
              <button
                type="button"
                onClick={() => setEditingRecipeProduct(null)}
                className="px-4 py-2 rounded-lg border border-neutral-200 text-xs font-semibold cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-lg bg-[#14261C] text-[#F7F6F2] text-xs font-semibold cursor-pointer"
              >
                Simpan Resep BOM
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
