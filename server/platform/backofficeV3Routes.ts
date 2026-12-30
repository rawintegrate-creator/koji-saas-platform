import type { Express, Request, Response } from 'express';
import { recordAuditEvent } from './auditLog';
import {
  ALLOWLISTED_FIELD_TYPES,
  BackofficeV3Store,
  HOST_EXTENSION_POINTS,
  ICON_REGISTRY,
  PAGE_REGISTRY,
  validateFormFields,
  validateNavNodes,
  type DynamicFormDefinition,
  type DynamicFormField,
  type HostExtensionPoint,
  type NavBuilderNode,
  type ShiftColumnV3,
} from './backofficeV3Store';
import type { PlatformStore } from './platformStore';
import { resolveAuthenticatedTenantContext } from './tenantResolver';
import type { ResolvedStaffCaller } from '../staffAuth';

type ResolveCallerFn = (req: Request) => Promise<ResolvedStaffCaller | null>;
type VerifyCsrfFn = (req: Request) => boolean;

function sendErr(res: Response, err: unknown) {
  const code = (err as { statusCode?: number }).statusCode || 500;
  if (err instanceof Error && (err as { statusCode?: number }).statusCode === undefined) {
    console.error('[backofficeV3]', err.message);
  }
  res.status(code).json({
    error: err instanceof Error ? err.message : 'Internal server error',
    code: (err as { code?: string }).code,
  });
}

function collectSystemCoreIds(columns: ShiftColumnV3[]): Set<string> {
  const ids = new Set<string>();
  for (const col of columns) {
    for (const t of col.tasks || []) {
      if (t.isSystemCore) ids.add(t.id);
    }
  }
  return ids;
}

export function registerBackofficeV3Routes(
  app: Express,
  rootDir: string,
  platformStore: PlatformStore,
  resolveStaffCaller: ResolveCallerFn,
  verifyCsrf: VerifyCsrfFn
): BackofficeV3Store {
  const store = new BackofficeV3Store(rootDir);

  // ==================== 1. DYNAMIC NAVIGATION BUILDER (NB-001..NB-020) ====================
  app.get('/api/backoffice-v3/navigation', async (req: Request, res: Response) => {
    const caller = await resolveStaffCaller(req);
    if (!caller) { res.status(401).json({ error: 'Authentication required.' }); return; }
    try {
      const ctx = await resolveAuthenticatedTenantContext(req, caller, platformStore);
      const state = await store.load(ctx.tenantId);
      res.json({
        tenantId: ctx.tenantId,
        pageRegistry: PAGE_REGISTRY,
        iconRegistry: ICON_REGISTRY,
        ...state.navigation,
      });
    } catch (err) { sendErr(res, err); }
  });

  app.put('/api/backoffice-v3/navigation/draft', async (req: Request, res: Response) => {
    if (!verifyCsrf(req)) { res.status(403).json({ error: 'Invalid CSRF token.' }); return; }
    const caller = await resolveStaffCaller(req);
    if (!caller || !['owner', 'manager'].includes(caller.role)) {
      res.status(403).json({ error: 'Owner or Manager required to edit navigation draft.' });
      return;
    }
    try {
      const ctx = await resolveAuthenticatedTenantContext(req, caller, platformStore);
      const items = (req.body?.items || []) as NavBuilderNode[];
      const check = validateNavNodes(items);
      if (!check.ok) {
        res.status(400).json({ error: check.error, code: 'INVALID_NAVIGATION' });
        return;
      }
      const state = await store.load(ctx.tenantId);
      state.navigation.draft = items;
      await store.save(ctx.tenantId, state);
      res.json({ ok: true, draft: items, summary: check });
    } catch (err) { sendErr(res, err); }
  });

  app.get('/api/backoffice-v3/navigation/preview', async (req: Request, res: Response) => {
    const caller = await resolveStaffCaller(req);
    if (!caller) { res.status(401).json({ error: 'Authentication required.' }); return; }
    try {
      const ctx = await resolveAuthenticatedTenantContext(req, caller, platformStore);
      const state = await store.load(ctx.tenantId);
      const activeKeys = new Set(await platformStore.getActiveFeatureKeys(ctx.tenantId));
      const roleFilter = String(req.query.role || caller.role || 'owner').toLowerCase();
      const source = req.query.source === 'published'
        ? state.navigation.published?.items || []
        : state.navigation.draft;

      const filterList = (list: NavBuilderNode[]): NavBuilderNode[] =>
        list
          .filter((n) => n.visible && activeKeys.has(n.featureKey) && n.visibleRoles.includes(roleFilter))
          .map((n) => ({
            ...n,
            children: n.children ? filterList(n.children) : undefined,
          }));

      res.json({ tenantId: ctx.tenantId, role: roleFilter, items: filterList(source) });
    } catch (err) { sendErr(res, err); }
  });

  app.post('/api/backoffice-v3/navigation/publish', async (req: Request, res: Response) => {
    if (!verifyCsrf(req)) { res.status(403).json({ error: 'Invalid CSRF token.' }); return; }
    const caller = await resolveStaffCaller(req);
    if (!caller) { res.status(401).json({ error: 'Authentication required.' }); return; }
    // Security rule (§48.1): plain manager without explicit permission CANNOT publish navigation
    const hasExplicitPublish =
      caller.role === 'owner' ||
      (Array.isArray((caller as { permissions?: string[] }).permissions) &&
        (caller as { permissions?: string[] }).permissions!.includes('backoffice.navigation.publish'));
    if (!hasExplicitPublish) {
      res.status(403).json({
        error: 'Permission backoffice.navigation.publish is required to publish navigation.',
        code: 'NAV_PUBLISH_DENIED',
      });
      return;
    }
    try {
      const ctx = await resolveAuthenticatedTenantContext(req, caller, platformStore);
      const state = await store.load(ctx.tenantId);
      const check = validateNavNodes(state.navigation.draft);
      if (!check.ok) {
        res.status(400).json({ error: check.error, code: 'INVALID_NAVIGATION' });
        return;
      }
      const nextVersion =
        (state.navigation.versions.reduce((m, v) => Math.max(m, v.versionNumber), 0) || 0) + 1;
      const disabledCount = state.navigation.draft.filter((n) => !n.visible).length;
      const record = {
        versionNumber: nextVersion,
        status: 'published' as const,
        items: state.navigation.draft,
        impactSummary: { itemCount: check.count, groupCount: check.groups, disabledCount },
        publishedBy: caller.email,
        publishedAt: new Date().toISOString(),
      };
      state.navigation.versions = [
        record,
        ...state.navigation.versions.map((v) => ({ ...v, status: 'archived' as const })),
      ];
      state.navigation.published = record;
      await store.save(ctx.tenantId, state);
      recordAuditEvent({
        actorUserId: caller.email,
        actorRole: caller.role,
        tenantId: ctx.tenantId,
        action: 'navigation.published',
        targetType: 'navigation_version',
        targetId: `v${nextVersion}`,
        reason: `Published navigation v${nextVersion} (${check.count} items)`,
      });
      res.status(201).json({ published: record, versions: state.navigation.versions });
    } catch (err) { sendErr(res, err); }
  });

  app.post('/api/backoffice-v3/navigation/restore/:versionNumber', async (req: Request, res: Response) => {
    if (!verifyCsrf(req)) { res.status(403).json({ error: 'Invalid CSRF token.' }); return; }
    const caller = await resolveStaffCaller(req);
    if (!caller || caller.role !== 'owner') {
      res.status(403).json({ error: 'Owner required to restore navigation version.' });
      return;
    }
    try {
      const ctx = await resolveAuthenticatedTenantContext(req, caller, platformStore);
      const targetNum = Number(req.params.versionNumber);
      const state = await store.load(ctx.tenantId);
      const prev = state.navigation.versions.find((v) => v.versionNumber === targetNum);
      if (!prev) { res.status(404).json({ error: 'Navigation version not found.' }); return; }
      const nextVersion =
        (state.navigation.versions.reduce((m, v) => Math.max(m, v.versionNumber), 0) || 0) + 1;
      const restored = {
        ...prev,
        versionNumber: nextVersion,
        status: 'published' as const,
        publishedBy: caller.email,
        publishedAt: new Date().toISOString(),
      };
      state.navigation.draft = prev.items;
      state.navigation.published = restored;
      state.navigation.versions = [
        restored,
        ...state.navigation.versions.map((v) => ({ ...v, status: 'archived' as const })),
      ];
      await store.save(ctx.tenantId, state);
      recordAuditEvent({
        actorUserId: caller.email,
        actorRole: caller.role,
        tenantId: ctx.tenantId,
        action: 'navigation.restored',
        targetType: 'navigation_version',
        targetId: `v${nextVersion}`,
        reason: `Restored v${targetNum} as v${nextVersion}`,
      });
      res.status(201).json({ published: restored, versions: state.navigation.versions });
    } catch (err) { sendErr(res, err); }
  });

  // ==================== 2. DYNAMIC FORM BUILDER (FB-001..FB-022) ====================
  app.get('/api/backoffice-v3/forms', async (req: Request, res: Response) => {
    const caller = await resolveStaffCaller(req);
    if (!caller) { res.status(401).json({ error: 'Authentication required.' }); return; }
    try {
      const ctx = await resolveAuthenticatedTenantContext(req, caller, platformStore);
      const state = await store.load(ctx.tenantId);
      res.json({
        tenantId: ctx.tenantId,
        extensionPoints: HOST_EXTENSION_POINTS,
        fieldTypes: ALLOWLISTED_FIELD_TYPES,
        forms: state.forms,
        submissions: state.formSubmissions.slice(0, 100),
      });
    } catch (err) { sendErr(res, err); }
  });

  app.post('/api/backoffice-v3/forms', async (req: Request, res: Response) => {
    if (!verifyCsrf(req)) { res.status(403).json({ error: 'Invalid CSRF token.' }); return; }
    const caller = await resolveStaffCaller(req);
    if (!caller || !['owner', 'manager'].includes(caller.role)) {
      res.status(403).json({ error: 'Owner or Manager required to create dynamic forms.' });
      return;
    }
    try {
      const ctx = await resolveAuthenticatedTenantContext(req, caller, platformStore);
      const extensionPoint = String(req.body?.extensionPoint || '') as HostExtensionPoint;
      if (!HOST_EXTENSION_POINTS.includes(extensionPoint)) {
        res.status(400).json({ error: `Unsupported extensionPoint: ${extensionPoint}` });
        return;
      }
      const name = String(req.body?.name || '').trim();
      if (name.length < 2) { res.status(400).json({ error: 'Form name is required.' }); return; }
      const fields = (req.body?.fields || []) as DynamicFormField[];
      const check = validateFormFields(fields);
      if (!check.ok) {
        res.status(400).json({ error: check.error, code: 'UNSAFE_EXPRESSION' });
        return;
      }
      const now = new Date().toISOString();
      const form: DynamicFormDefinition = {
        id: store.newId('frm'),
        tenantId: ctx.tenantId,
        extensionPoint,
        name,
        piiSensitivity: req.body?.piiSensitivity || 'internal',
        allowNihil: Boolean(req.body?.allowNihil),
        draftFields: fields,
        activeVersionId: null,
        versions: [],
        createdAt: now,
        updatedAt: now,
      };
      const state = await store.load(ctx.tenantId);
      state.forms.unshift(form);
      await store.save(ctx.tenantId, state);
      res.status(201).json({ form });
    } catch (err) { sendErr(res, err); }
  });

  app.put('/api/backoffice-v3/forms/:formId/draft', async (req: Request, res: Response) => {
    if (!verifyCsrf(req)) { res.status(403).json({ error: 'Invalid CSRF token.' }); return; }
    const caller = await resolveStaffCaller(req);
    if (!caller || !['owner', 'manager'].includes(caller.role)) {
      res.status(403).json({ error: 'Owner or Manager required.' });
      return;
    }
    try {
      const ctx = await resolveAuthenticatedTenantContext(req, caller, platformStore);
      const state = await store.load(ctx.tenantId);
      const form = state.forms.find((f) => f.id === req.params.formId);
      if (!form) { res.status(404).json({ error: 'Form not found.' }); return; }
      const fields = (req.body?.fields || []) as DynamicFormField[];
      const check = validateFormFields(fields);
      if (!check.ok) {
        res.status(400).json({ error: check.error, code: 'UNSAFE_EXPRESSION' });
        return;
      }
      form.draftFields = fields;
      if (typeof req.body?.allowNihil === 'boolean') form.allowNihil = req.body.allowNihil;
      if (req.body?.name) form.name = String(req.body.name).trim();
      form.updatedAt = new Date().toISOString();
      await store.save(ctx.tenantId, state);
      res.json({ form });
    } catch (err) { sendErr(res, err); }
  });

  app.post('/api/backoffice-v3/forms/:formId/publish', async (req: Request, res: Response) => {
    if (!verifyCsrf(req)) { res.status(403).json({ error: 'Invalid CSRF token.' }); return; }
    const caller = await resolveStaffCaller(req);
    if (!caller || !['owner', 'manager'].includes(caller.role)) {
      res.status(403).json({ error: 'Owner or Manager required.' });
      return;
    }
    try {
      const ctx = await resolveAuthenticatedTenantContext(req, caller, platformStore);
      const state = await store.load(ctx.tenantId);
      const form = state.forms.find((f) => f.id === req.params.formId);
      if (!form) { res.status(404).json({ error: 'Form not found.' }); return; }
      const check = validateFormFields(form.draftFields);
      if (!check.ok) {
        res.status(400).json({ error: check.error, code: 'UNSAFE_EXPRESSION' });
        return;
      }
      const nextNum = (form.versions.reduce((m, v) => Math.max(m, v.versionNumber), 0) || 0) + 1;
      const now = new Date().toISOString();
      const version = {
        id: store.newId('fv'),
        versionNumber: nextNum,
        status: 'published' as const,
        fields: form.draftFields.map((f) => ({ ...f })),
        publishedBy: caller.email,
        publishedAt: now,
        createdAt: now,
      };
      form.versions = [
        version,
        ...form.versions.map((v) => ({ ...v, status: 'archived' as const })),
      ];
      form.activeVersionId = version.id;
      form.updatedAt = now;
      await store.save(ctx.tenantId, state);
      res.status(201).json({ form, version });
    } catch (err) { sendErr(res, err); }
  });

  app.post('/api/backoffice-v3/forms/:formId/submissions', async (req: Request, res: Response) => {
    if (!verifyCsrf(req)) { res.status(403).json({ error: 'Invalid CSRF token.' }); return; }
    const caller = await resolveStaffCaller(req);
    if (!caller) { res.status(401).json({ error: 'Authentication required.' }); return; }
    try {
      const ctx = await resolveAuthenticatedTenantContext(req, caller, platformStore);
      const state = await store.load(ctx.tenantId);
      const form = state.forms.find((f) => f.id === req.params.formId);
      if (!form) { res.status(404).json({ error: 'Form not found.' }); return; }
      const activeVersion = form.versions.find((v) => v.id === form.activeVersionId);
      if (!activeVersion) {
        res.status(409).json({ error: 'Form has no published version yet.' });
        return;
      }
      const isNihil = Boolean(req.body?.isNihil);
      if (isNihil && !form.allowNihil) {
        res.status(400).json({ error: 'This form does not permit nihil submissions.' });
        return;
      }
      const answers = (req.body?.answers || {}) as Record<string, unknown>;
      if (!isNihil) {
        for (const f of activeVersion.fields) {
          if (f.required && f.fieldType !== 'computed') {
            const val = answers[f.key];
            if (val === undefined || val === null || String(val).trim() === '') {
              res.status(400).json({ error: `Required field missing: ${f.label}` });
              return;
            }
          }
        }
      }
      const submission = {
        id: store.newId('fsub'),
        tenantId: ctx.tenantId,
        formId: form.id,
        formVersionId: activeVersion.id,
        // Frozen immutable snapshot so historical submissions stay readable after future v2 edits!
        schemaSnapshot: activeVersion.fields.map((f) => ({ ...f })),
        answers,
        isNihil,
        submittedBy: caller.email,
        createdAt: new Date().toISOString(),
      };
      state.formSubmissions.unshift(submission);
      await store.save(ctx.tenantId, state);
      res.status(201).json({ submission });
    } catch (err) { sendErr(res, err); }
  });

  // ==================== 3. SHIFT BUILDER V3 HARDENING ====================
  app.get('/api/backoffice-v3/shifts/v3', async (req: Request, res: Response) => {
    const caller = await resolveStaffCaller(req);
    if (!caller) { res.status(401).json({ error: 'Authentication required.' }); return; }
    try {
      const ctx = await resolveAuthenticatedTenantContext(req, caller, platformStore);
      const state = await store.load(ctx.tenantId);
      res.json({ tenantId: ctx.tenantId, ...state.shifts });
    } catch (err) { sendErr(res, err); }
  });

  app.put('/api/backoffice-v3/shifts/v3', async (req: Request, res: Response) => {
    if (!verifyCsrf(req)) { res.status(403).json({ error: 'Invalid CSRF token.' }); return; }
    const caller = await resolveStaffCaller(req);
    if (!caller || !['owner', 'manager'].includes(caller.role)) {
      res.status(403).json({ error: 'Owner or Manager required.' });
      return;
    }
    try {
      const ctx = await resolveAuthenticatedTenantContext(req, caller, platformStore);
      const state = await store.load(ctx.tenantId);
      const expectedVersion = Number(req.body?.expectedVersion);
      if (Number.isFinite(expectedVersion) && expectedVersion !== state.shifts.version) {
        res.status(409).json({
          error: `Version conflict: expected v${expectedVersion}, current is v${state.shifts.version}.`,
          code: 'VERSION_CONFLICT',
        });
        return;
      }
      const nextColumns = (req.body?.columns || []) as ShiftColumnV3[];
      const migrateTo = typeof req.body?.migrateTasksToColumnId === 'string'
        ? req.body.migrateTasksToColumnId.trim()
        : '';

      // Detect removed columns with tasks & enforce migration modal contract
      const nextColIds = new Set(nextColumns.map((c) => c.id));
      for (const oldCol of state.shifts.columns) {
        if (!nextColIds.has(oldCol.id) && (oldCol.tasks || []).length > 0) {
          if (!migrateTo || !nextColIds.has(migrateTo)) {
            res.status(400).json({
              error: `Column "${oldCol.name}" still contains tasks. Provide migrateTasksToColumnId pointing to a surviving column.`,
              code: 'SHIFT_MIGRATION_REQUIRED',
            });
            return;
          }
          const target = nextColumns.find((c) => c.id === migrateTo)!;
          target.tasks = [...(target.tasks || []), ...oldCol.tasks];
        }
      }

      // Protect isSystemCore tasks from deletion
      const oldCoreIds = collectSystemCoreIds(state.shifts.columns);
      const nextCoreIds = collectSystemCoreIds(nextColumns);
      for (const coreId of oldCoreIds) {
        if (!nextCoreIds.has(coreId)) {
          res.status(409).json({
            error: `Cannot delete protected system-core task (${coreId}) while module is active.`,
            code: 'SYSTEM_CORE_PROTECTED',
          });
          return;
        }
      }

      state.shifts.columns = nextColumns;
      state.shifts.version += 1;
      state.shifts.updatedAt = new Date().toISOString();
      await store.save(ctx.tenantId, state);
      res.json({ version: state.shifts.version, columns: state.shifts.columns });
    } catch (err) { sendErr(res, err); }
  });

  app.post('/api/backoffice-v3/shifts/v3/executions', async (req: Request, res: Response) => {
    if (!verifyCsrf(req)) { res.status(403).json({ error: 'Invalid CSRF token.' }); return; }
    const caller = await resolveStaffCaller(req);
    if (!caller) { res.status(401).json({ error: 'Authentication required.' }); return; }
    try {
      const ctx = await resolveAuthenticatedTenantContext(req, caller, platformStore);
      const state = await store.load(ctx.tenantId);
      const log = {
        id: store.newId('shex'),
        shiftDate: String(req.body?.shiftDate || new Date().toISOString().slice(0, 10)),
        schemaVersion: state.shifts.version,
        templateSnapshot: JSON.parse(JSON.stringify(state.shifts.columns)) as ShiftColumnV3[],
        completions: Array.isArray(req.body?.completions) ? req.body.completions : [],
        actorEmail: caller.email,
        createdAt: new Date().toISOString(),
      };
      state.shifts.executionLogs.unshift(log);
      await store.save(ctx.tenantId, state);
      res.status(201).json({ executionLog: log });
    } catch (err) { sendErr(res, err); }
  });

  return store;
}
