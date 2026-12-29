export interface PlatformFeatureDto {
  moduleNumber: string;
  key: string;
  name: string;
  category: string;
  requires?: string[];
}

export interface PlatformHealthDto {
  ok: boolean;
  storageMode: 'postgres-configured' | 'local-json-fallback';
  catalogCount: number;
  tenantCount: number;
  entitlementCount: number;
  rndProjectCount: number;
}

export async function fetchPlatformHealth(): Promise<PlatformHealthDto> {
  const res = await fetch('/api/platform/health', { credentials: 'include' });
  if (!res.ok) throw new Error('Failed to load platform health');
  return res.json();
}

export async function fetchFeatureCatalog(): Promise<{ features: PlatformFeatureDto[]; total: number }> {
  const res = await fetch('/api/platform/catalog', { credentials: 'include' });
  if (!res.ok) throw new Error('Failed to load feature catalog');
  return res.json();
}

export async function fetchRndProjects(tenantId = 'tenant-koji-space') {
  const res = await fetch(`/api/rnd/projects?tenantId=${encodeURIComponent(tenantId)}`, {
    credentials: 'include',
  });
  if (!res.ok) throw new Error('Failed to load R&D projects');
  return res.json();
}
