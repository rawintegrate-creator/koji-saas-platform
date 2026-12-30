import React, { useCallback, useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Background,
  Controls,
  MiniMap,
  ReactFlow,
  addEdge,
  useEdgesState,
  useNodesState,
  type Connection,
  type Edge,
  type Node,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import FullCalendar from '@fullcalendar/react';
import dayGridPlugin from '@fullcalendar/daygrid';
import timeGridPlugin from '@fullcalendar/timegrid';
import interactionPlugin from '@fullcalendar/interaction';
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
import {
  AlertCircle,
  Calendar,
  Camera,
  CheckCircle2,
  GripVertical,
  Lock,
  Play,
  Plus,
  Save,
  Workflow,
} from 'lucide-react';
import {
  KojiTabsContent,
  KojiTabsList,
  KojiTabsRoot,
  KojiTabsTrigger,
} from '../../components/ui/KojiPrimitives';
import { AnimatedList } from '../../components/ui/adopted/AnimatedList';
import { ShimmerButton } from '../../components/ui/adopted/MagicUiPrimitives';
import { FormBuilderPanel, NavigationBuilderPanel } from './NavigationFormBuildersPanel';
import {
  createPhotoReport,
  executeOperationalRule,
  fetchOperationalRules,
  fetchPhotoReports,
  fetchRosterEvents,
  fetchShiftBoard,
  reviewPhotoReport,
  saveOperationalRule,
  saveShiftBoard,
  upsertRosterEvent,
  type ShiftColumn,
  type ShiftTaskCard,
} from '../../services/ecosystemService';

function SortableShiftCard({
  card,
  onMoveRight,
}: {
  card: ShiftTaskCard;
  onMoveRight?: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: card.id,
  });
  return (
    <div
      ref={setNodeRef}
      style={{
        transform: CSS.Transform.toString(transform),
        transition,
        opacity: isDragging ? 0.6 : 1,
      }}
      className="p-3 rounded-xl bg-white border border-[#DFE3DB] shadow-xs space-y-1.5"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-start gap-2 min-w-0">
          <button
            type="button"
            {...attributes}
            {...listeners}
            aria-label={`Drag ${card.title}`}
            className="text-[#858992] hover:text-[#E85B19] cursor-grab mt-0.5 shrink-0"
          >
            <GripVertical className="w-4 h-4" />
          </button>
          <p className="text-xs font-bold text-[#181B1D] leading-snug">{card.title}</p>
        </div>
        {onMoveRight && (
          <button
            type="button"
            onClick={onMoveRight}
            className="text-[10px] font-semibold text-[#E85B19] hover:underline shrink-0 cursor-pointer"
          >
            Move →
          </button>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
        <span className="px-2 py-0.5 rounded-md bg-[#F5F6F8] text-[#52585D] font-semibold">{card.division}</span>
        {card.isSystemCore && (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#FFF1E8] text-[#CE480F] font-semibold">
            <Lock className="w-2.5 h-2.5" /> System Core
          </span>
        )}
        {card.requiresPhoto && (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#EEF5FF] text-[#1769AA] font-semibold">
            <Camera className="w-2.5 h-2.5" /> Photo
          </span>
        )}
      </div>
    </div>
  );
}

export function DynamicBuildersWorkspace({ tenantId }: { tenantId: string }) {
  const qc = useQueryClient();
  const [tab, setTab] = useState('rules');
  const [banner, setBanner] = useState<{ tone: 'success' | 'error'; msg: string } | null>(null);

  // 1. React Flow Operational Rules State
  const rulesQ = useQuery({
    queryKey: ['builders-rules', tenantId],
    queryFn: () => fetchOperationalRules(tenantId),
  });
  const activeRule = rulesQ.data?.rules[0] || null;
  const [ruleName, setRuleName] = useState('Stock Opname Variance Escalation');
  const [nodes, setNodes, onNodesChange] = useNodesState<Node>([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>([]);
  const [testVariancePct, setTestVariancePct] = useState(8);

  useEffect(() => {
    if (!activeRule) return;
    setRuleName(activeRule.name);
    setNodes(activeRule.nodes as Node[]);
    setEdges(activeRule.edges as Edge[]);
  }, [activeRule, setEdges, setNodes]);

  const onConnect = useCallback(
    (params: Connection) => setEdges((eds) => addEdge({ ...params, label: 'linked' }, eds)),
    [setEdges]
  );

  const saveRuleM = useMutation({
    mutationFn: () =>
      saveOperationalRule(
        {
          id: activeRule?.id,
          name: ruleName,
          enabled: true,
          nodes: nodes.map((n) => ({ id: n.id, type: n.type, position: n.position, data: n.data })),
          edges: edges.map((e) => ({ id: e.id, source: e.source, target: e.target, label: typeof e.label === 'string' ? e.label : undefined })),
        },
        tenantId
      ),
    onSuccess: (res) => {
      setBanner({ tone: 'success', msg: `Rule graph "${res.rule.name}" validated & saved (v${res.rule.version}).` });
      qc.invalidateQueries({ queryKey: ['builders-rules', tenantId] });
    },
    onError: (err: Error) => setBanner({ tone: 'error', msg: err.message }),
  });

  const execRuleM = useMutation({
    mutationFn: () => {
      if (!activeRule) throw new Error('Save a rule graph first.');
      return executeOperationalRule(activeRule.id, { variancePct: testVariancePct }, tenantId);
    },
    onSuccess: (res) => {
      setBanner({
        tone: 'success',
        msg: res.execution.matched
          ? `Rule matched (variancePct=${testVariancePct}) -> executed: ${res.execution.actionsExecuted.join(', ')}`
          : `Rule evaluated (variancePct=${testVariancePct}) -> condition false, 0 actions triggered.`,
      });
      qc.invalidateQueries({ queryKey: ['builders-rules', tenantId] });
    },
    onError: (err: Error) => setBanner({ tone: 'error', msg: err.message }),
  });

  // 2. Shift Kanban (dnd-kit)
  const shiftQ = useQuery({
    queryKey: ['builders-shifts', tenantId],
    queryFn: () => fetchShiftBoard(tenantId),
  });
  const [columns, setColumns] = useState<ShiftColumn[]>([]);
  useEffect(() => {
    if (shiftQ.data?.columns) setColumns(shiftQ.data.columns);
  }, [shiftQ.data]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const saveShiftM = useMutation({
    mutationFn: (nextCols: ShiftColumn[]) => saveShiftBoard(nextCols, tenantId),
    onSuccess: () => {
      setBanner({ tone: 'success', msg: 'Shift Kanban configuration persisted & audited.' });
      qc.invalidateQueries({ queryKey: ['builders-shifts', tenantId] });
    },
    onError: (err: Error) => setBanner({ tone: 'error', msg: err.message }),
  });

  const handleKanbanDragEnd = (colId: string, event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    setColumns((prev) =>
      prev.map((col) => {
        if (col.id !== colId) return col;
        const oldIdx = col.cards.findIndex((c) => c.id === active.id);
        const newIdx = col.cards.findIndex((c) => c.id === over.id);
        if (oldIdx < 0 || newIdx < 0) return col;
        return { ...col, cards: arrayMove(col.cards, oldIdx, newIdx) };
      })
    );
  };

  // 3. FullCalendar Roster Scheduling
  const rosterQ = useQuery({
    queryKey: ['builders-roster', tenantId],
    queryFn: () => fetchRosterEvents(tenantId),
  });
  const [rosterStaff, setRosterStaff] = useState('');
  const [rosterRole, setRosterRole] = useState('Barista');
  const upsertRosterM = useMutation({
    mutationFn: (payload: Record<string, unknown>) => upsertRosterEvent(payload, tenantId),
    onSuccess: () => {
      setRosterStaff('');
      setBanner({ tone: 'success', msg: 'Staff roster shift saved to calendar.' });
      qc.invalidateQueries({ queryKey: ['builders-roster', tenantId] });
    },
    onError: (err: Error) => setBanner({ tone: 'error', msg: err.message }),
  });

  // 4. Outlet Photo Reports
  const photoQ = useQuery({
    queryKey: ['builders-photos', tenantId],
    queryFn: () => fetchPhotoReports(tenantId),
  });
  const [photoSummary, setPhotoSummary] = useState('');
  const [photoCategory, setPhotoCategory] = useState<'opening_inspection' | 'closing_inspection' | 'hygiene_audit' | 'maintenance'>('opening_inspection');
  const createPhotoM = useMutation({
    mutationFn: () =>
      createPhotoReport(
        { outlet: 'Main Outlet', category: photoCategory, summary: photoSummary, checklistPassed: true },
        tenantId
      ),
    onSuccess: () => {
      setPhotoSummary('');
      setBanner({ tone: 'success', msg: 'Photo inspection report submitted for supervisor review.' });
      qc.invalidateQueries({ queryKey: ['builders-photos', tenantId] });
    },
    onError: (err: Error) => setBanner({ tone: 'error', msg: err.message }),
  });

  const reviewPhotoM = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'approved' | 'action_required' }) =>
      reviewPhotoReport(id, { reviewStatus: status, reviewNote: `Reviewed as ${status}` }, tenantId),
    onSuccess: () => {
      setBanner({ tone: 'success', msg: 'Supervisor review recorded.' });
      qc.invalidateQueries({ queryKey: ['builders-photos', tenantId] });
    },
  });

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-extrabold text-[#181B1D] flex items-center gap-2">
          <Workflow className="w-5 h-5 text-[#E85B19]" /> Dynamic Operations Builders
        </h2>
        <p className="text-xs text-[#52585D] mt-0.5">
          Powered by React Flow (@xyflow/react), dnd-kit Shift Kanban, FullCalendar Staff Roster &amp; Supervisor Photo Inspections.
        </p>
      </div>

      {banner && (
        <div className={`p-3 rounded-xl border text-xs font-semibold flex items-center justify-between ${banner.tone === 'success' ? 'bg-[#ECFDF3] border-[#16834A]/30 text-[#16834A]' : 'bg-red-50 border-red-200 text-red-700'}`}>
          <span className="flex items-center gap-2">
            {banner.tone === 'success' ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
            {banner.msg}
          </span>
          <button type="button" onClick={() => setBanner(null)} className="underline text-[11px] cursor-pointer">Dismiss</button>
        </div>
      )}

      <KojiTabsRoot value={tab} onValueChange={setTab} className="space-y-4">
        <KojiTabsList>
          <KojiTabsTrigger value="rules">Visual Operational Rules (React Flow)</KojiTabsTrigger>
          <KojiTabsTrigger value="kanban">Shift Kanban (dnd-kit)</KojiTabsTrigger>
          <KojiTabsTrigger value="calendar">Staff Roster (FullCalendar)</KojiTabsTrigger>
          <KojiTabsTrigger value="photos">Outlet Photo Reports</KojiTabsTrigger>
          <KojiTabsTrigger value="navigation">Navigation Builder</KojiTabsTrigger>
          <KojiTabsTrigger value="forms">Form Builder</KojiTabsTrigger>
        </KojiTabsList>

        <KojiTabsContent value="navigation">
          <NavigationBuilderPanel tenantId={tenantId} />
        </KojiTabsContent>

        <KojiTabsContent value="forms">
          <FormBuilderPanel tenantId={tenantId} />
        </KojiTabsContent>

        {/* REACT FLOW VISUAL OPERATIONAL RULES BUILDER */}
        <KojiTabsContent value="rules" className="space-y-4">
          <div className="bg-white border border-[#DFE3DB] rounded-2xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <input
                value={ruleName}
                onChange={(e) => setRuleName(e.target.value)}
                aria-label="Operational rule name"
                className="h-9 px-3 rounded-xl border border-[#DFE3DB] text-xs font-bold min-w-[260px]"
              />
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setNodes((nds) => [
                      ...nds,
                      {
                        id: `act_${Date.now()}`,
                        type: 'output',
                        position: { x: 600, y: 220 + nds.length * 10 },
                        data: { label: 'Action: Notify HQ Supervisor', kind: 'action', actionKey: 'notify_hq_supervisor' },
                      },
                    ])
                  }
                  className="px-3 h-9 rounded-xl border border-[#DFE3DB] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Action Node
                </button>
                <ShimmerButton type="button" onClick={() => saveRuleM.mutate()} disabled={saveRuleM.isPending} className="px-4 h-9 text-xs">
                  <Save className="w-3.5 h-3.5" /> Save &amp; Validate Graph
                </ShimmerButton>
              </div>
            </div>

            <div className="h-[380px] w-full rounded-xl border border-[#DFE3DB] overflow-hidden bg-[#F7F6F2]">
              <ReactFlow
                nodes={nodes}
                edges={edges}
                onNodesChange={onNodesChange}
                onEdgesChange={onEdgesChange}
                onConnect={onConnect}
                fitView
                fitViewOptions={{ padding: 0.36 }}
              >
                <Background />
                <Controls />
                <MiniMap style={{ width: 112, height: 72 }} pannable zoomable />
              </ReactFlow>
            </div>

            {/* Real Backend Rule Execution Test Harness */}
            <div className="pt-3 border-t border-[#EDF0F4] flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs">
                <span className="font-semibold text-[#52585D]">Run Backend Evaluator (variancePct):</span>
                <input
                  type="number"
                  value={testVariancePct}
                  onChange={(e) => setTestVariancePct(Number(e.target.value))}
                  className="w-20 h-9 px-2.5 rounded-lg border border-[#DFE3DB] tabular-nums"
                />
                <button
                  type="button"
                  onClick={() => execRuleM.mutate()}
                  disabled={execRuleM.isPending}
                  className="px-3.5 h-9 rounded-xl bg-[#181B1D] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" /> Execute Rule on Server
                </button>
              </div>
              <span className="text-[11px] text-[#64676D]">
                Executions logged: <strong>{rulesQ.data?.executions.length ?? 0}</strong>
              </span>
            </div>

            {(rulesQ.data?.executions.length ?? 0) > 0 && (
              <AnimatedList
                items={rulesQ.data!.executions.slice(0, 5)}
                getKey={(ex) => ex.id}
                renderItem={(ex) => (
                  <div className="p-2.5 rounded-xl bg-[#F7F6F2] border border-[#DFE3DB] text-xs flex justify-between gap-2">
                    <span>
                      <strong>{ex.matched ? 'MATCHED' : 'NO MATCH'}</strong> · {ex.actionsExecuted.join(', ') || 'No action'}
                    </span>
                    <span className="text-[10px] text-[#64676D]">{new Date(ex.executedAt).toLocaleTimeString()}</span>
                  </div>
                )}
              />
            )}
          </div>
        </KojiTabsContent>

        {/* SHIFT KANBAN (dnd-kit) */}
        <KojiTabsContent value="kanban" className="space-y-4">
          <div className="flex justify-between items-center">
            <p className="text-xs text-[#52585D]">
              Drag cards to reorder within a shift or move across shifts. System-core closing checkpoints are protected by backend guardrails.
            </p>
            <ShimmerButton type="button" onClick={() => saveShiftM.mutate(columns)} disabled={saveShiftM.isPending} className="px-4 h-9 text-xs">
              <Save className="w-3.5 h-3.5" /> Save Shift Board
            </ShimmerButton>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {columns.map((col, colIdx) => (
              <div key={col.id} className="rounded-2xl bg-[#ECEDE9] border border-[#DFE3DB] p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-bold text-[#181B1D]">{col.name}</h3>
                    <p className="text-[11px] font-semibold text-[#CE480F] tabular-nums">{col.startTime} – {col.endTime}</p>
                  </div>
                  <span className="px-2 py-0.5 rounded-full bg-white text-[10px] font-bold">{col.cards.length}</span>
                </div>

                <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={(e) => handleKanbanDragEnd(col.id, e)}>
                  <SortableContext items={col.cards.map((c) => c.id)} strategy={verticalListSortingStrategy}>
                    <div className="space-y-2">
                      {col.cards.map((card) => (
                        <SortableShiftCard
                          key={card.id}
                          card={card}
                          onMoveRight={
                            columns.length > 1
                              ? () => {
                                  const nextColIdx = (colIdx + 1) % columns.length;
                                  setColumns((prev) =>
                                    prev.map((c, idx) => {
                                      if (idx === colIdx) return { ...c, cards: c.cards.filter((x) => x.id !== card.id) };
                                      if (idx === nextColIdx) return { ...c, cards: [...c.cards, card] };
                                      return c;
                                    })
                                  );
                                }
                              : undefined
                          }
                        />
                      ))}
                    </div>
                  </SortableContext>
                </DndContext>
              </div>
            ))}
          </div>
        </KojiTabsContent>

        {/* STAFF ROSTER CALENDAR (FullCalendar MIT Plugins) */}
        <KojiTabsContent value="calendar" className="space-y-4">
          <div className="bg-white border border-[#DFE3DB] rounded-2xl p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold flex items-center gap-2">
                <Calendar className="w-4 h-4 text-[#E85B19]" /> Interactive Staff Roster (FullCalendar)
              </h3>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!rosterStaff.trim()) return;
                  const today = new Date().toISOString().slice(0, 10);
                  upsertRosterM.mutate({
                    title: `${rosterRole} · ${rosterStaff.trim()}`,
                    staffName: rosterStaff.trim(),
                    role: rosterRole,
                    outlet: 'Main Outlet',
                    start: `${today}T09:00:00`,
                    end: `${today}T17:00:00`,
                  });
                }}
                className="flex flex-wrap items-center gap-2"
              >
                <input value={rosterStaff} onChange={(e) => setRosterStaff(e.target.value)} placeholder="Staff name..." className="h-9 px-3 rounded-xl border border-[#DFE3DB] text-xs" />
                <select value={rosterRole} onChange={(e) => setRosterRole(e.target.value)} className="h-9 px-2.5 rounded-xl border border-[#DFE3DB] text-xs">
                  <option value="Barista">Barista</option>
                  <option value="Cashier">Cashier</option>
                  <option value="Kitchen">Kitchen</option>
                  <option value="Manager">Manager</option>
                </select>
                <button type="submit" className="px-3.5 h-9 rounded-xl bg-[#E85B19] text-white text-xs font-semibold cursor-pointer">
                  + Schedule Shift
                </button>
              </form>
            </div>

            <div className="text-xs">
              <FullCalendar
                plugins={[dayGridPlugin, timeGridPlugin, interactionPlugin]}
                initialView="timeGridWeek"
                headerToolbar={{ left: 'prev,next today', center: 'title', right: 'dayGridMonth,timeGridWeek,timeGridDay' }}
                editable
                height={440}
                events={(rosterQ.data?.events || []).map((ev) => ({
                  id: ev.id,
                  title: `${ev.title} (${ev.staffName})`,
                  start: ev.start,
                  end: ev.end,
                  backgroundColor: '#E85B19',
                  borderColor: '#CE480F',
                }))}
                eventDrop={(info) => {
                  const orig = rosterQ.data?.events.find((e) => e.id === info.event.id);
                  if (!orig || !info.event.start || !info.event.end) return;
                  upsertRosterM.mutate({
                    ...orig,
                    start: info.event.start.toISOString(),
                    end: info.event.end.toISOString(),
                  });
                }}
              />
            </div>
          </div>
        </KojiTabsContent>

        {/* OUTLET PHOTO REPORTS */}
        <KojiTabsContent value="photos" className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (photoSummary.trim()) createPhotoM.mutate();
            }}
            className="lg:col-span-5 bg-white border border-[#DFE3DB] rounded-2xl p-5 space-y-3"
          >
            <h3 className="text-sm font-bold flex items-center gap-2">
              <Camera className="w-4 h-4 text-[#E85B19]" /> Submit Outlet Photo Inspection
            </h3>
            <select value={photoCategory} onChange={(e) => setPhotoCategory(e.target.value as typeof photoCategory)} className="w-full h-10 px-3 rounded-xl border border-[#DFE3DB] text-xs">
              <option value="opening_inspection">Opening Inspection</option>
              <option value="closing_inspection">Closing Inspection</option>
              <option value="hygiene_audit">Hygiene Audit</option>
              <option value="maintenance">Equipment Maintenance</option>
            </select>
            <textarea rows={3} required value={photoSummary} onChange={(e) => setPhotoSummary(e.target.value)} placeholder="Describe inspection findings & photo evidence..." className="w-full p-3 rounded-xl border border-[#DFE3DB] text-xs" />
            <button type="submit" disabled={createPhotoM.isPending} className="w-full h-10 rounded-xl bg-[#E85B19] text-white text-xs font-semibold cursor-pointer">
              Submit Photo Report
            </button>
          </form>

          <div className="lg:col-span-7 bg-white border border-[#DFE3DB] rounded-2xl p-5 space-y-3">
            <h3 className="text-sm font-bold">Supervisor Review Queue ({photoQ.data?.reports.length ?? 0})</h3>
            <AnimatedList
              items={photoQ.data?.reports || []}
              getKey={(r) => r.id}
              renderItem={(r) => (
                <div className="p-3.5 rounded-xl bg-[#F7F6F2] border border-[#DFE3DB] text-xs space-y-2">
                  <div className="flex justify-between items-center gap-2">
                    <span className="font-bold text-[#181B1D]">{r.outlet} · {r.category.replace('_', ' ')}</span>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${r.reviewStatus === 'approved' ? 'bg-[#ECFDF3] text-[#16834A]' : r.reviewStatus === 'action_required' ? 'bg-red-50 text-red-700' : 'bg-[#FFF1E8] text-[#CE480F]'}`}>
                      {r.reviewStatus}
                    </span>
                  </div>
                  <p className="text-[#52585D]">{r.summary}</p>
                  <div className="flex items-center justify-between pt-1">
                    <span className="text-[10px] text-[#64676D]">By {r.submittedBy}</span>
                    {r.reviewStatus === 'pending' && (
                      <div className="flex gap-1.5">
                        <button type="button" onClick={() => reviewPhotoM.mutate({ id: r.id, status: 'approved' })} className="px-2.5 py-1 rounded-lg bg-[#16834A] text-white text-[10px] font-semibold cursor-pointer">
                          Approve
                        </button>
                        <button type="button" onClick={() => reviewPhotoM.mutate({ id: r.id, status: 'action_required' })} className="px-2.5 py-1 rounded-lg bg-amber-600 text-white text-[10px] font-semibold cursor-pointer">
                          Flag Action
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              )}
            />
          </div>
        </KojiTabsContent>
      </KojiTabsRoot>
    </div>
  );
}
