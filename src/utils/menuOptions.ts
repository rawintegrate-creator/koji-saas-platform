import { CartItem, MenuOptionGroup, Product, SelectedCartOption } from '../types/koji';
import { DEFAULT_OPTION_GROUPS, PRODUCTS } from '../data/kojiData';

/**
 * Resolves the active MenuOptionGroup[] attached to a Product.
 * - If product.optionGroupIds is an explicit array (even `[]`), respect it strictly so items with 0 options stay 0.
 * - Only if optionGroupIds is undefined (legacy cached product), infer from default catalog or beverage flags.
 */
export function resolveProductOptionGroups(
  product: Product | null | undefined,
  allGroups: MenuOptionGroup[]
): MenuOptionGroup[] {
  if (!product) return [];

  let groupIds = product.optionGroupIds;

  if (groupIds === undefined) {
    const defaultMatch = PRODUCTS.find((p) => p.id === product.id);
    if (defaultMatch && Array.isArray(defaultMatch.optionGroupIds)) {
      groupIds = defaultMatch.optionGroupIds;
    } else if (product.isBeverage) {
      groupIds = ['og-ice', 'og-sugar'];
    } else {
      groupIds = [];
    }
  }

  const groupMap = new Map<string, MenuOptionGroup>();
  for (const g of allGroups) {
    groupMap.set(g.id, g);
  }

  return groupIds
    .map((id) => groupMap.get(id))
    .filter((g): g is MenuOptionGroup => Boolean(g && g.options.length > 0));
}

/**
 * Builds default SelectedCartOption[] for a product's option groups.
 * Required groups auto-select their first option; optional groups start empty.
 */
export function buildDefaultSelectedOptions(groups: MenuOptionGroup[]): SelectedCartOption[] {
  const result: SelectedCartOption[] = [];
  for (const group of groups) {
    if (group.required && group.options.length > 0) {
      const first = group.options[0];
      result.push({
        groupId: group.id,
        groupName: group.name,
        optionIds: [first.id],
        labels: [first.label],
        priceDelta: Number(first.priceDelta) || 0,
      });
    }
  }
  return result;
}

/**
 * Hydrates initial SelectedCartOption[] when editing an existing CartItem.
 * Supports both new `selectedOptions` and legacy `iceLevel`/`sugarLevel`.
 */
export function hydrateCartItemSelectedOptions(
  item: CartItem | null | undefined,
  groups: MenuOptionGroup[]
): SelectedCartOption[] {
  if (!item) return buildDefaultSelectedOptions(groups);

  if (Array.isArray(item.selectedOptions) && item.selectedOptions.length > 0) {
    const hydrated: SelectedCartOption[] = [];
    for (const group of groups) {
      const prev = item.selectedOptions.find((s) => s.groupId === group.id);
      if (!prev) {
        if (group.required && group.options.length > 0) {
          const first = group.options[0];
          hydrated.push({
            groupId: group.id,
            groupName: group.name,
            optionIds: [first.id],
            labels: [first.label],
            priceDelta: Number(first.priceDelta) || 0,
          });
        }
        continue;
      }
      const validOptions = group.options.filter(
        (opt) => prev.optionIds.includes(opt.id) || prev.labels.includes(opt.label)
      );
      if (validOptions.length > 0) {
        const chosen = group.selectionType === 'single' ? [validOptions[0]] : validOptions;
        hydrated.push({
          groupId: group.id,
          groupName: group.name,
          optionIds: chosen.map((o) => o.id),
          labels: chosen.map((o) => o.label),
          priceDelta: chosen.reduce((sum, o) => sum + (Number(o.priceDelta) || 0), 0),
        });
      } else if (group.required && group.options.length > 0) {
        const first = group.options[0];
        hydrated.push({
          groupId: group.id,
          groupName: group.name,
          optionIds: [first.id],
          labels: [first.label],
          priceDelta: Number(first.priceDelta) || 0,
        });
      }
    }
    return hydrated;
  }

  // Legacy CartItem fallback (`iceLevel` / `sugarLevel`)
  const legacyResult: SelectedCartOption[] = [];
  for (const group of groups) {
    const lowerName = group.name.toLowerCase();
    if (item.iceLevel && (group.id === 'og-ice' || lowerName.includes('es') || lowerName.includes('penyajian'))) {
      const match = group.options.find(
        (o) => o.label.toLowerCase() === item.iceLevel?.toLowerCase()
      );
      if (match) {
        legacyResult.push({
          groupId: group.id,
          groupName: group.name,
          optionIds: [match.id],
          labels: [match.label],
          priceDelta: Number(match.priceDelta) || 0,
        });
        continue;
      }
    }
    if (item.sugarLevel && (group.id === 'og-sugar' || lowerName.includes('gula'))) {
      const match = group.options.find(
        (o) => o.label.toLowerCase() === item.sugarLevel?.toLowerCase()
      );
      if (match) {
        legacyResult.push({
          groupId: group.id,
          groupName: group.name,
          optionIds: [match.id],
          labels: [match.label],
          priceDelta: Number(match.priceDelta) || 0,
        });
        continue;
      }
    }
    if (group.required && group.options.length > 0) {
      const first = group.options[0];
      legacyResult.push({
        groupId: group.id,
        groupName: group.name,
        optionIds: [first.id],
        labels: [first.label],
        priceDelta: Number(first.priceDelta) || 0,
      });
    }
  }
  return legacyResult;
}

export function calculateSelectedOptionsDelta(selected: SelectedCartOption[]): number {
  return selected.reduce((sum, s) => sum + (Number(s.priceDelta) || 0), 0);
}

export function extractLegacyIceSugar(selected: SelectedCartOption[]): {
  iceLevel?: CartItem['iceLevel'];
  sugarLevel?: CartItem['sugarLevel'];
} {
  let iceLevel: CartItem['iceLevel'];
  let sugarLevel: CartItem['sugarLevel'];
  for (const sel of selected) {
    const firstLabel = sel.labels[0];
    if (
      firstLabel === 'Normal Ice' ||
      firstLabel === 'Less Ice' ||
      firstLabel === 'No Ice' ||
      firstLabel === 'Hot'
    ) {
      iceLevel = firstLabel;
    }
    if (
      firstLabel === 'Normal Sugar' ||
      firstLabel === 'Less Sugar' ||
      firstLabel === 'No Sugar'
    ) {
      sugarLevel = firstLabel;
    }
  }
  return { iceLevel, sugarLevel };
}

export function formatSelectedOptionsSummary(
  item: Pick<
    CartItem,
    'selectedOptions' | 'iceLevel' | 'sugarLevel' | 'notes' | 'isBundle' | 'bundleItems'
  >
): string {
  if (item.isBundle) {
    return item.bundleItems?.join(', ') || 'Paket Hemat';
  }
  if (Array.isArray(item.selectedOptions) && item.selectedOptions.length > 0) {
    const parts = item.selectedOptions.flatMap((g) => g.labels).filter(Boolean);
    if (item.notes?.trim()) parts.push(`Catatan: ${item.notes.trim()}`);
    return parts.join(' · ');
  }
  const legacy: string[] = [item.iceLevel, item.sugarLevel].filter((v): v is NonNullable<typeof v> =>
    Boolean(v)
  );
  if (item.notes?.trim()) legacy.push(`Catatan: ${item.notes.trim()}`);
  return legacy.join(' · ') || 'Tanpa tambahan';
}

export function serializeSelectedOptionsKey(selected?: SelectedCartOption[]): string {
  if (!Array.isArray(selected) || selected.length === 0) return '';
  return [...selected]
    .sort((a, b) => a.groupId.localeCompare(b.groupId))
    .map((g) => `${g.groupId}:${[...g.optionIds].sort().join(',')}`)
    .join('|');
}

/**
 * Ensures cached/persisted SiteConfig products and optionGroups merge cleanly
 * with default KOJI optionGroups without losing custom admin changes.
 */
export function mergeCatalogOptionGroups(
  incomingGroups?: MenuOptionGroup[] | null
): MenuOptionGroup[] {
  if (!Array.isArray(incomingGroups) || incomingGroups.length === 0) {
    return DEFAULT_OPTION_GROUPS;
  }
  return incomingGroups
    .filter((g) => g && typeof g.id === 'string' && typeof g.name === 'string')
    .map((g) => ({
      id: g.id,
      name: g.name,
      selectionType: g.selectionType === 'multiple' ? 'multiple' : 'single',
      required: Boolean(g.required),
      options: Array.isArray(g.options)
        ? g.options
            .filter((o) => o && typeof o.label === 'string' && o.label.trim().length > 0)
            .map((o, idx) => ({
              id: o.id || `${g.id}-opt-${idx}`,
              label: o.label.trim(),
              priceDelta: Number.isFinite(Number(o.priceDelta)) ? Number(o.priceDelta) : 0,
            }))
        : [],
    }));
}

export function migrateProductOptionGroupIds(product: Product): Product {
  if (Array.isArray(product.optionGroupIds)) {
    return product;
  }
  const defaultMatch = PRODUCTS.find((p) => p.id === product.id);
  if (defaultMatch && Array.isArray(defaultMatch.optionGroupIds)) {
    return { ...product, optionGroupIds: defaultMatch.optionGroupIds };
  }
  return {
    ...product,
    optionGroupIds: product.isBeverage ? ['og-ice', 'og-sugar'] : [],
  };
}
