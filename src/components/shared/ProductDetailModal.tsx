import React, { useEffect, useMemo, useState } from 'react';
import { Check, Minus, Plus, X } from 'lucide-react';
import { formatRupiah } from '../../data/kojiData';
import {
  CartItem,
  MenuOptionGroup,
  MenuOptionItem,
  Product,
  SelectedCartOption,
} from '../../types/koji';
import {
  buildDefaultSelectedOptions,
  calculateSelectedOptionsDelta,
  extractLegacyIceSugar,
  hydrateCartItemSelectedOptions,
  resolveProductOptionGroups,
} from '../../utils/menuOptions';
import { ProductVisual } from './KojiBrand';

export interface ProductDetailConfirmPayload {
  quantity: number;
  unitPrice: number;
  selectedOptions: SelectedCartOption[];
  iceLevel?: CartItem['iceLevel'];
  sugarLevel?: CartItem['sugarLevel'];
  notes?: string;
}

interface ProductDetailModalProps {
  open: boolean;
  product: Product | null;
  optionGroups: MenuOptionGroup[];
  mode: 'add' | 'edit';
  initialQuantity?: number;
  initialNotes?: string;
  initialSelectedOptions?: SelectedCartOption[];
  initialIceLevel?: CartItem['iceLevel'];
  initialSugarLevel?: CartItem['sugarLevel'];
  onClose: () => void;
  onConfirm: (payload: ProductDetailConfirmPayload) => void;
}

export function ProductDetailModal({
  open,
  product,
  optionGroups,
  mode,
  initialQuantity = 1,
  initialNotes = '',
  initialSelectedOptions,
  initialIceLevel,
  initialSugarLevel,
  onClose,
  onConfirm,
}: ProductDetailModalProps) {
  const resolvedGroups = useMemo(
    () => resolveProductOptionGroups(product, optionGroups),
    [product, optionGroups]
  );

  const [selectedOptions, setSelectedOptions] = useState<SelectedCartOption[]>([]);
  const [qty, setQty] = useState(1);
  const [notes, setNotes] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !product) return;
    setQty(Math.max(1, initialQuantity || 1));
    setNotes(initialNotes || '');
    setValidationError(null);
    if (mode === 'edit') {
      setSelectedOptions(
        hydrateCartItemSelectedOptions(
          {
            id: 'edit-preview',
            productId: product.id,
            name: product.name,
            cupTint: product.cupTint,
            unitPrice: product.price,
            quantity: initialQuantity || 1,
            selectedOptions: initialSelectedOptions,
            iceLevel: initialIceLevel,
            sugarLevel: initialSugarLevel,
            notes: initialNotes,
          },
          resolvedGroups
        )
      );
    } else {
      setSelectedOptions(buildDefaultSelectedOptions(resolvedGroups));
    }
  }, [
    open,
    product,
    mode,
    initialQuantity,
    initialNotes,
    initialSelectedOptions,
    initialIceLevel,
    initialSugarLevel,
    resolvedGroups,
  ]);

  if (!open || !product) return null;

  const isSoldOut = product.available === false || product.stock === 0;
  const maxStock =
    typeof product.stock === 'number' && product.stock > 0 ? product.stock : 99;
  const isLowStock = !isSoldOut && typeof product.stock === 'number' && product.stock <= 10;

  const optionsDelta = calculateSelectedOptionsDelta(selectedOptions);
  const computedUnitPrice = Math.max(0, product.price + optionsDelta);
  const totalPrice = computedUnitPrice * qty;

  const isOptionSelected = (groupId: string, optionId: string) => {
    const grp = selectedOptions.find((s) => s.groupId === groupId);
    return grp ? grp.optionIds.includes(optionId) : false;
  };

  const handleToggleOption = (group: MenuOptionGroup, opt: MenuOptionItem) => {
    setValidationError(null);
    setSelectedOptions((prev) => {
      const existing = prev.find((s) => s.groupId === group.id);
      if (group.selectionType === 'single') {
        const alreadySelected = existing?.optionIds.includes(opt.id);
        if (alreadySelected && !group.required) {
          return prev.filter((s) => s.groupId !== group.id);
        }
        const nextEntry: SelectedCartOption = {
          groupId: group.id,
          groupName: group.name,
          optionIds: [opt.id],
          labels: [opt.label],
          priceDelta: Number(opt.priceDelta) || 0,
        };
        if (existing) {
          return prev.map((s) => (s.groupId === group.id ? nextEntry : s));
        }
        return [...prev, nextEntry];
      }

      // Multiple selection
      const currentIds = existing ? existing.optionIds : [];
      const exists = currentIds.includes(opt.id);
      let nextIds = exists
        ? currentIds.filter((id) => id !== opt.id)
        : [...currentIds, opt.id];

      if (group.required && nextIds.length === 0) {
        return prev;
      }

      const chosenItems = group.options.filter((o) => nextIds.includes(o.id));
      if (chosenItems.length === 0) {
        return prev.filter((s) => s.groupId !== group.id);
      }

      const nextEntry: SelectedCartOption = {
        groupId: group.id,
        groupName: group.name,
        optionIds: chosenItems.map((o) => o.id),
        labels: chosenItems.map((o) => o.label),
        priceDelta: chosenItems.reduce((sum, o) => sum + (Number(o.priceDelta) || 0), 0),
      };
      if (existing) {
        return prev.map((s) => (s.groupId === group.id ? nextEntry : s));
      }
      return [...prev, nextEntry];
    });
  };

  const handleConfirm = () => {
    const missingRequired = resolvedGroups.find((g) => {
      if (!g.required) return false;
      const sel = selectedOptions.find((s) => s.groupId === g.id);
      return !sel || sel.optionIds.length === 0;
    });
    if (missingRequired) {
      setValidationError(`Pilih minimal 1 opsi pada "${missingRequired.name}"`);
      return;
    }

    const legacy = extractLegacyIceSugar(selectedOptions);
    onConfirm({
      quantity: qty,
      unitPrice: computedUnitPrice,
      selectedOptions,
      iceLevel: legacy.iceLevel,
      sugarLevel: legacy.sugarLevel,
      notes: notes.trim() || undefined,
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4">
      <div
        className="fixed inset-0 bg-koji-forest-deep/50 backdrop-blur-xs"
        onClick={onClose}
      />
      <div className="relative z-10 w-full max-w-md bg-white rounded-t-[28px] sm:rounded-[28px] overflow-hidden max-h-[90dvh] flex flex-col shadow-2xl">
        <div className="relative h-48 sm:h-56 bg-koji-canvas shrink-0">
          <ProductVisual
            name={product.name}
            image={product.image}
            cupTint={product.cupTint}
            cupSwirl={product.cupSwirl}
            className="w-full h-full"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup detail menu"
            className="absolute top-3.5 right-3.5 w-9 h-9 rounded-full bg-white text-koji-ink flex items-center justify-center shadow-sm"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 sm:p-5 overflow-y-auto space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] text-koji-ink/60">
                {product.category}
                {product.isNewEssential && (
                  <span className="font-serif italic text-koji-amber ml-1.5">· New Essentials</span>
                )}
              </p>
              <h2 className="font-display font-bold text-lg text-koji-ink leading-snug">
                {product.name}
              </h2>
            </div>
            <div className="text-right shrink-0">
              <p className="font-display font-extrabold text-base text-koji-green tabular-nums">
                {formatRupiah(computedUnitPrice)}
              </p>
              {optionsDelta !== 0 && (
                <p className="text-[10px] text-koji-ink/55 tabular-nums">
                  Base {formatRupiah(product.price)}
                </p>
              )}
            </div>
          </div>

          <p className="text-xs text-koji-ink/75 leading-relaxed">{product.description}</p>

          {(isSoldOut || isLowStock) && (
            <div
              className={`px-3 py-2 rounded-xl text-xs font-semibold border ${
                isSoldOut
                  ? 'bg-neutral-100 border-neutral-300 text-neutral-700'
                  : 'bg-amber-50 border-amber-200 text-amber-900'
              }`}
            >
              {isSoldOut
                ? 'Menu ini sedang habis / tidak tersedia saat ini.'
                : `Stok terbatas: tersisa ${product.stock} porsi.`}
            </div>
          )}

          {resolvedGroups.length > 0 && (
            <div className="space-y-3.5 pt-1">
              {resolvedGroups.map((group) => (
                <div key={group.id} className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <p className="text-xs font-semibold text-koji-green truncate">{group.name}</p>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wide shrink-0 ${
                          group.required
                            ? 'bg-koji-cta/15 text-koji-cta'
                            : 'bg-koji-muted text-koji-ink/65'
                        }`}
                      >
                        {group.required ? 'Wajib' : 'Opsional'}
                      </span>
                    </div>
                    <span className="text-[10px] text-koji-ink/55 shrink-0">
                      {group.selectionType === 'single' ? 'Pilih 1' : 'Bisa pilih >1'}
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {group.options.map((opt) => {
                      const active = isOptionSelected(group.id, opt.id);
                      const delta = Number(opt.priceDelta) || 0;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => handleToggleOption(group, opt)}
                          className={`px-3 py-2 rounded-xl text-[11px] font-semibold border transition-colors inline-flex items-center gap-1.5 ${
                            active
                              ? 'bg-koji-green text-white border-koji-green shadow-xs'
                              : 'bg-koji-canvas text-koji-ink border-koji-border-strong hover:border-koji-green/40'
                          }`}
                        >
                          {active && <Check className="w-3 h-3 shrink-0" />}
                          <span>{opt.label}</span>
                          {delta !== 0 && (
                            <span
                              className={`tabular-nums text-[10px] ${
                                active ? 'text-koji-amber-soft' : 'text-koji-cta'
                              }`}
                            >
                              {delta > 0 ? `+${formatRupiah(delta)}` : formatRupiah(delta)}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}

          {validationError && (
            <div className="px-3 py-2 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-semibold">
              {validationError}
            </div>
          )}

          <div className="space-y-1">
            <label className="block text-[11px] font-semibold text-koji-ink/70">
              Catatan Pesanan
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Catatan tambahan (opsional)..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-koji-canvas border border-koji-border-strong text-xs focus:outline-none focus:ring-2 focus:ring-koji-amber/30 focus:border-koji-green"
            />
          </div>
        </div>

        <div className="p-4 border-t border-koji-border bg-white flex items-center gap-2.5 shrink-0">
          <div className="flex items-center gap-2 bg-koji-canvas border border-koji-border-strong rounded-full px-2 py-1">
            <button
              type="button"
              onClick={() => setQty((q) => Math.max(1, q - 1))}
              aria-label="Kurangi jumlah"
              className="w-7 h-7 rounded-full bg-white flex items-center justify-center text-koji-green"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <span className="w-5 text-center text-xs font-bold tabular-nums">{qty}</span>
            <button
              type="button"
              disabled={isSoldOut}
              onClick={() => setQty((q) => Math.min(maxStock, q + 1))}
              aria-label="Tambah jumlah"
              className="w-7 h-7 rounded-full bg-white flex items-center justify-center text-koji-green disabled:opacity-40"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>
          <button
            type="button"
            disabled={isSoldOut}
            onClick={handleConfirm}
            className={`flex-1 py-3 px-4 rounded-full font-bold text-xs flex items-center justify-between transition-colors ${
              isSoldOut
                ? 'bg-neutral-300 text-neutral-600 cursor-not-allowed'
                : 'bg-koji-cta hover:bg-koji-cta-hover text-white'
            }`}
          >
            <span>
              {isSoldOut
                ? 'Stok Habis'
                : mode === 'edit'
                ? 'Simpan Perubahan'
                : 'Tambah ke Keranjang'}
            </span>
            {!isSoldOut && <span className="tabular-nums">{formatRupiah(totalPrice)}</span>}
          </button>
        </div>
      </div>
    </div>
  );
}
