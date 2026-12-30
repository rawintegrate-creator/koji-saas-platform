import React, { useCallback, useEffect, useState } from 'react';
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { ArrowDown, ArrowUp, Eye, EyeOff, GripVertical, Plus, RefreshCw, Save, Trash2, Wand2 } from 'lucide-react';
import { useI18n } from '../../context/I18nContext';
import {
  fetchFormSchema,
  fetchNavigationConfig,
  saveFormSchema,
  saveNavigationConfig,
  type FormFieldSchemaDto,
  type NavBuilderItemDto,
} from '../../services/platformService';

function SortableNavRow({
  item,
  idx,
  canEdit,
  onMove,
  onToggleVisible,
}: {
  item: NavBuilderItemDto;
  idx: number;
  canEdit: boolean;
  onMove: (idx: number, dir: -1 | 1) => void;
  onToggleVisible: (id: string) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: item.id,
    disabled: !canEdit,
  });

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.65 : 1,
    zIndex: isDragging ? 20 : undefined,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`p-3 rounded-lg border bg-[#F5F6F8] flex items-center justify-between gap-2 text-xs ${
        isDragging ? 'border-[#E85B19] shadow-md bg-white' : 'border-[#E3E5E8]'
      }`}
    >
      <div className="flex items-center gap-2 min-w-0">
        {canEdit && (
          <button
            type="button"
            {...attributes}
            {...listeners}
            aria-label={`Drag ${item.label}`}
            className="p-1 text-[#858992] hover:text-[#E85B19] cursor-grab active:cursor-grabbing shrink-0"
          >
            <GripVertical className="w-4 h-4" />
          </button>
        )}
        <div className="min-w-0">
          <div className="font-semibold text-[#17181B] truncate">
            {item.order}. {item.label}
          </div>
          <div className="font-mono text-[10px] text-[#64676D]">
            {item.routeKey} · {item.featureKey}
          </div>
        </div>
      </div>
      {canEdit && (
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => onMove(idx, -1)}
            className="p-1.5 rounded border border-[#E3E5E8] bg-white hover:bg-[#F0F1F3] cursor-pointer"
            aria-label="Move up"
          >
            <ArrowUp className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onMove(idx, 1)}
            className="p-1.5 rounded border border-[#E3E5E8] bg-white hover:bg-[#F0F1F3] cursor-pointer"
            aria-label="Move down"
          >
            <ArrowDown className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onToggleVisible(item.id)}
            className="p-1.5 rounded border border-[#E3E5E8] bg-white hover:bg-[#F0F1F3] cursor-pointer"
            aria-label="Toggle visibility"
          >
            {item.visible ? (
              <Eye className="w-3.5 h-3.5 text-[#16834A]" />
            ) : (
              <EyeOff className="w-3.5 h-3.5 text-[#858992]" />
            )}
          </button>
        </div>
      )}
    </div>
  );
}

export function DynamicBuildersTab({
  effectiveRole,
  resolveBearer,
  onToast,
}: {
  effectiveRole: string;
  resolveBearer: () => Promise<string | null>;
  onToast: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}) {
  const { t } = useI18n();
  const [navItems, setNavItems] = useState<NavBuilderItemDto[]>([]);
  const [fields, setFields] = useState<FormFieldSchemaDto[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [newFieldLabel, setNewFieldLabel] = useState('');
  const [newFieldType, setNewFieldType] = useState<FormFieldSchemaDto['fieldType']>('text');
  const canEdit = effectiveRole === 'owner' || effectiveRole === 'manager';

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [nRes, fRes] = await Promise.all([
        fetchNavigationConfig('tenant-koji-space', resolveBearer),
        fetchFormSchema('tenant-koji-space', resolveBearer),
      ]);
      setNavItems(nRes.items);
      setFields(fRes.fields);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [resolveBearer]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    setNavItems((items) => {
      const oldIndex = items.findIndex((i) => i.id === active.id);
      const newIndex = items.findIndex((i) => i.id === over.id);
      if (oldIndex < 0 || newIndex < 0) return items;
      return arrayMove(items, oldIndex, newIndex).map((item, i) => ({ ...item, order: i + 1 }));
    });
  };

  const moveNav = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= navItems.length) return;
    setNavItems((items) => arrayMove(items, idx, target).map((item, i) => ({ ...item, order: i + 1 })));
  };

  const handleSaveNav = async () => {
    setSaving(true);
    try {
      const res = await saveNavigationConfig(navItems, 'tenant-koji-space', resolveBearer);
      setNavItems(res.items);
      onToast(t('Navigation configuration saved & audited.', 'Konfigurasi navigasi disimpan & diaudit.'), 'success');
    } catch (err) {
      onToast((err as Error).message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleAddField = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFieldLabel.trim()) return;
    setFields((prev) => [
      ...prev,
      {
        id: `fld_${Date.now()}`,
        label: newFieldLabel.trim(),
        fieldType: newFieldType,
        required: false,
      },
    ]);
    setNewFieldLabel('');
  };

  const handleSaveFields = async () => {
    setSaving(true);
    try {
      const res = await saveFormSchema(fields, 'tenant-koji-space', resolveBearer);
      setFields(res.fields);
      onToast(t('Daily report form schema saved & audited.', 'Skema form laporan harian disimpan & diaudit.'), 'success');
    } catch (err) {
      onToast((err as Error).message, 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#17181B] flex items-center gap-2">
            <Wand2 className="w-5 h-5 text-[#E85B19]" />
            {t('Dynamic Navigation & Form Builders', 'Dynamic Navigation & Form Builders')}
          </h2>
          <p className="text-xs text-[#64676D]">
            {t(
              'Drag-and-drop (@dnd-kit/sortable) connected to /api/platform/builders/* — guarded by feature registry.',
              'Drag-and-drop (@dnd-kit/sortable) terhubung ke /api/platform/builders/* — dijaga oleh feature registry.'
            )}
          </p>
        </div>
        <button
          type="button"
          onClick={loadAll}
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

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Sortable Navigation Builder */}
        <div className="bg-white border border-[#E3E5E8] rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-[#17181B]">
              {t('Back Office Navigation Order', 'Urutan Navigasi Back Office')}
            </h3>
            {canEdit && (
              <button
                type="button"
                onClick={handleSaveNav}
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#E85B19] hover:bg-[#CE480F] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" /> {t('Save', 'Simpan')}
              </button>
            )}
          </div>

          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
            <SortableContext items={navItems.map((i) => i.id)} strategy={verticalListSortingStrategy}>
              <div className="space-y-2">
                {navItems.map((item, idx) => (
                  <SortableNavRow
                    key={item.id}
                    item={item}
                    idx={idx}
                    canEdit={canEdit}
                    onMove={moveNav}
                    onToggleVisible={(id) =>
                      setNavItems((prev) =>
                        prev.map((x) => (x.id === id ? { ...x, visible: !x.visible } : x))
                      )
                    }
                  />
                ))}
              </div>
            </SortableContext>
          </DndContext>
        </div>

        {/* Form Schema Builder */}
        <div className="bg-white border border-[#E3E5E8] rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-[#17181B]">
              {t('Daily Outlet Report Form Schema', 'Skema Form Laporan Harian Outlet')}
            </h3>
            {canEdit && (
              <button
                type="button"
                onClick={handleSaveFields}
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#E85B19] hover:bg-[#CE480F] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" /> {t('Save', 'Simpan')}
              </button>
            )}
          </div>

          <div className="space-y-2">
            {fields.map((f) => (
              <div
                key={f.id}
                className="p-3 rounded-lg border border-[#E3E5E8] bg-[#F5F6F8] flex items-center justify-between gap-2 text-xs"
              >
                <div className="min-w-0">
                  <div className="font-semibold text-[#17181B] truncate">{f.label}</div>
                  <div className="font-mono text-[10px] text-[#64676D]">type: {f.fieldType}</div>
                </div>
                {canEdit && (
                  <div className="flex items-center gap-2 shrink-0">
                    <label className="inline-flex items-center gap-1 text-[11px] text-[#64676D] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={f.required}
                        onChange={() =>
                          setFields((prev) =>
                            prev.map((x) => (x.id === f.id ? { ...x, required: !x.required } : x))
                          )
                        }
                        className="accent-[#E85B19]"
                      />
                      {t('Required', 'Wajib')}
                    </label>
                    <button
                      type="button"
                      onClick={() => setFields((prev) => prev.filter((x) => x.id !== f.id))}
                      className="p-1.5 rounded border border-red-200 bg-white text-red-600 hover:bg-red-50 cursor-pointer"
                      aria-label="Delete field"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>

          {canEdit && (
            <form onSubmit={handleAddField} className="pt-3 border-t border-[#E3E5E8] flex flex-wrap gap-2">
              <input
                value={newFieldLabel}
                onChange={(e) => setNewFieldLabel(e.target.value)}
                placeholder={t('New field label…', 'Label field baru…')}
                className="flex-1 min-w-[140px] h-9 px-3 rounded-lg border border-[#E3E5E8] text-xs"
              />
              <select
                value={newFieldType}
                onChange={(e) => setNewFieldType(e.target.value as FormFieldSchemaDto['fieldType'])}
                className="h-9 px-2.5 rounded-lg border border-[#E3E5E8] text-xs"
              >
                <option value="text">text</option>
                <option value="number">number</option>
                <option value="currency">currency</option>
                <option value="photo">photo</option>
                <option value="select">select</option>
                <option value="textarea">textarea</option>
              </select>
              <button
                type="submit"
                className="h-9 px-3 rounded-lg bg-[#181B1D] text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> {t('Add', 'Tambah')}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
