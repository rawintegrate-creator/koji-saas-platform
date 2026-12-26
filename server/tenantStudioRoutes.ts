import type { Express, Request, Response } from 'express';
import { nowMs, safeJsonParse, uid, type SaasDb } from './saasDb';
import { getClientIp, logAuditEvent, type createTenantContextResolver } from './tenantContext';

const FLAGSHIP_TV_FALLBACK_MENU = [
  { id: 'orochi-iced', title: 'Orochi Iced', category: 'Coffee', priceIdr: 24000, description: 'Signature cold espresso blend', imageUrl: '' },
  { id: 'dawn-whisper', title: 'Dawn Whisper', category: 'Coffee', priceIdr: 26000, description: 'Smooth morning latte', imageUrl: '' },
  { id: 'matcha-miracle', title: 'Matcha Miracle', category: 'Non-Coffee', priceIdr: 28000, description: 'Ceremonial grade matcha latte', imageUrl: '' },
  { id: 'choco-berry', title: 'Choco Berry', category: 'Non-Coffee', priceIdr: 27000, description: 'Rich dark chocolate with berry notes', imageUrl: '' },
  { id: 'koji-katsu-don', title: 'Chicken Katsu Don', category: 'Main Course', priceIdr: 35000, description: 'Crispy katsu served over warm rice', imageUrl: '' },
  { id: 'truffle-pasta', title: 'Creamy Truffle Pasta', category: 'Main Course', priceIdr: 42000, description: 'Creamy pasta with truffle aroma', imageUrl: '' },
];

type TenantContextResolver = ReturnType<typeof createTenantContextResolver>;

export function ensureTenantStudioTables(saasDb: SaasDb): void {
  saasDb.db.exec(`
    CREATE TABLE IF NOT EXISTS marketing_content_calendar (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL,
      title TEXT NOT NULL,
      channel TEXT NOT NULL DEFAULT 'instagram_feed',
      campaign_name TEXT NOT NULL DEFAULT '',
      scheduled_date TEXT NOT NULL,
      scheduled_time TEXT NOT NULL DEFAULT '10:00',
      status TEXT NOT NULL CHECK (status IN ('idea', 'draft', 'scheduled', 'published')) DEFAULT 'draft',
      caption TEXT NOT NULL DEFAULT '',
      hashtags TEXT NOT NULL DEFAULT '',
      media_url TEXT NOT NULL DEFAULT '',
      assigned_to TEXT NOT NULL DEFAULT '',
      created_by TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_content_calendar_tenant_date
      ON marketing_content_calendar(tenant_id, scheduled_date);

    CREATE TABLE IF NOT EXISTS tenant_tv_configs (
      tenant_id TEXT PRIMARY KEY,
      mode TEXT NOT NULL CHECK (mode IN ('menu_board', 'order_queue', 'split_promo')) DEFAULT 'split_promo',
      theme TEXT NOT NULL CHECK (theme IN ('dark_forest', 'glass_light')) DEFAULT 'dark_forest',
      headline TEXT NOT NULL DEFAULT 'Welcome — Freshly Crafted Daily',
      ticker_text TEXT NOT NULL DEFAULT 'Scan QR code to order directly from your table · Free Wi-Fi available',
      promo_slides_json TEXT NOT NULL DEFAULT '[]',
      rotation_sec INTEGER NOT NULL DEFAULT 10,
      show_qr INTEGER NOT NULL DEFAULT 1,
      updated_at INTEGER NOT NULL,
      FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS tenant_music_playlists (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL,
      name TEXT NOT NULL,
      daypart TEXT NOT NULL CHECK (daypart IN ('all', 'morning', 'afternoon', 'evening')) DEFAULT 'all',
      description TEXT NOT NULL DEFAULT '',
      created_at INTEGER NOT NULL,
      FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_music_playlists_tenant
      ON tenant_music_playlists(tenant_id);

    CREATE TABLE IF NOT EXISTS tenant_music_tracks (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL,
      playlist_id TEXT NOT NULL,
      title TEXT NOT NULL,
      artist TEXT NOT NULL DEFAULT 'In-Store Ambience',
      source_type TEXT NOT NULL CHECK (source_type IN ('stream_url', 'ambient_synth')) DEFAULT 'stream_url',
      audio_url TEXT NOT NULL DEFAULT '',
      synth_preset TEXT NOT NULL DEFAULT 'lofi_cafe',
      duration_sec INTEGER NOT NULL DEFAULT 240,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL,
      FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE,
      FOREIGN KEY (playlist_id) REFERENCES tenant_music_playlists(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_music_tracks_tenant_pl
      ON tenant_music_tracks(tenant_id, playlist_id);
  `);
}

function seedDefaultMusicIfEmpty(saasDb: SaasDb, tenantId: string): void {
  const { db } = saasDb;
  const count = Number(
    (db.prepare(`SELECT count(*) AS c FROM tenant_music_playlists WHERE tenant_id = ?`).get(tenantId) as { c: number } | undefined)?.c || 0
  );
  if (count > 0) return;

  const ts = nowMs();
  const playlists = [
    {
      id: uid('mpl'),
      name: 'RAW SONIC · Morning Espresso',
      daypart: 'morning',
      description: 'Warm, bright acoustic ambience for morning coffee service — zero external music subscription.',
      tracks: [
        { title: 'Morning Sunbeam Rhodes', artist: 'RAW SONIC Studio', preset: 'morning_breeze' },
        { title: 'Espresso Bar Warmth', artist: 'RAW SONIC Studio', preset: 'lofi_cafe' },
      ],
    },
    {
      id: uid('mpl'),
      name: 'RAW SONIC · Afternoon Lo-Fi Focus',
      daypart: 'afternoon',
      description: 'Chill lo-fi & gentle rain background for work-from-cafe hours.',
      tracks: [
        { title: 'Rainy Window Lo-Fi', artist: 'RAW SONIC Studio', preset: 'rainy_cafe' },
        { title: 'Botanical Study Chords', artist: 'RAW SONIC Studio', preset: 'lofi_cafe' },
      ],
    },
    {
      id: uid('mpl'),
      name: 'RAW SONIC · Evening Jazz Lounge',
      daypart: 'evening',
      description: 'Smooth deep lounge harmonies for dinner and evening hangout.',
      tracks: [
        { title: 'Velvet Lounge Pad', artist: 'RAW SONIC Studio', preset: 'evening_jazz' },
        { title: 'Midnight Roast Ambience', artist: 'RAW SONIC Studio', preset: 'rainy_cafe' },
      ],
    },
  ];

  saasDb.transaction(() => {
    for (const pl of playlists) {
      db.prepare(`
        INSERT INTO tenant_music_playlists (id, tenant_id, name, daypart, description, created_at)
        VALUES (?, ?, ?, ?, ?, ?)
      `).run(pl.id, tenantId, pl.name, pl.daypart, pl.description, ts);

      pl.tracks.forEach((tr, idx) => {
        db.prepare(`
          INSERT INTO tenant_music_tracks (
            id, tenant_id, playlist_id, title, artist, source_type, audio_url, synth_preset, duration_sec, sort_order, created_at
          ) VALUES (?, ?, ?, ?, ?, 'ambient_synth', '', ?, 300, ?, ?)
        `).run(uid('mtr'), tenantId, pl.id, tr.title, tr.artist, tr.preset, idx, ts);
      });
    }
  });
}

export function registerTenantStudioRoutes(
  app: Express,
  saasDb: SaasDb,
  ctx: TenantContextResolver
): void {
  ensureTenantStudioTables(saasDb);
  const { db } = saasDb;

  // ============================================================================
  // A. CONTENT CALENDAR & CAMPAIGN PLANNER (IG, TikTok, WA, Email, Promo)
  // ============================================================================
  app.get('/api/marketing/calendar', async (req: Request, res: Response) => {
    const access = await ctx.resolveTenantAccess(req, res, { permission: 'dashboard:read' });
    if (!access) return;

    const channel = String(req.query.channel || '').trim();
    const status = String(req.query.status || '').trim();
    const month = String(req.query.month || '').trim(); // YYYY-MM

    let sql = `SELECT * FROM marketing_content_calendar WHERE tenant_id = ?`;
    const params: Array<string | number> = [access.tenantId];
    if (channel) {
      sql += ` AND channel = ?`;
      params.push(channel);
    }
    if (status) {
      sql += ` AND status = ?`;
      params.push(status);
    }
    if (/^\d{4}-\d{2}$/.test(month)) {
      sql += ` AND scheduled_date LIKE ?`;
      params.push(`${month}-%`);
    }
    sql += ` ORDER BY scheduled_date ASC, scheduled_time ASC LIMIT 250`;

    const items = db.prepare(sql).all(...params);
    res.json({ items });
  });

  app.post('/api/marketing/calendar', async (req: Request, res: Response) => {
    const access = await ctx.resolveTenantAccess(req, res, { permission: 'commerce:write', csrf: true });
    if (!access) return;

    const title = String(req.body?.title || '').trim().slice(0, 140);
    const channel = String(req.body?.channel || 'instagram_feed').trim();
    const campaignName = String(req.body?.campaignName || '').trim().slice(0, 80);
    const scheduledDate = String(req.body?.scheduledDate || new Date().toISOString().slice(0, 10)).trim();
    const scheduledTime = String(req.body?.scheduledTime || '10:00').trim();
    const status = ['idea', 'draft', 'scheduled', 'published'].includes(String(req.body?.status))
      ? String(req.body.status)
      : 'draft';
    const caption = String(req.body?.caption || '').trim().slice(0, 2200);
    const hashtags = String(req.body?.hashtags || '').trim().slice(0, 400);
    const mediaUrl = String(req.body?.mediaUrl || '').trim().slice(0, 500);
    const assignedTo = String(req.body?.assignedTo || access.actor.email).trim().slice(0, 120);

    if (!title) {
      res.status(400).json({ error: 'Content title is required.' });
      return;
    }

    const id = uid('cnt');
    const ts = nowMs();
    db.prepare(`
      INSERT INTO marketing_content_calendar (
        id, tenant_id, title, channel, campaign_name, scheduled_date, scheduled_time,
        status, caption, hashtags, media_url, assigned_to, created_by, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      access.tenantId,
      title,
      channel,
      campaignName,
      scheduledDate,
      scheduledTime,
      status,
      caption,
      hashtags,
      mediaUrl,
      assignedTo,
      access.actor.email,
      ts,
      ts
    );

    logAuditEvent(db, {
      tenantId: access.tenantId,
      actorType: 'tenant',
      actorEmail: access.actor.email,
      action: 'marketing.calendar_created',
      targetType: 'content_calendar',
      targetId: id,
      metadata: { channel, scheduledDate, status },
      ipAddress: getClientIp(req),
    });
    const item = db.prepare(`SELECT * FROM marketing_content_calendar WHERE id = ?`).get(id);
    res.status(201).json({ item });
  });

  app.patch('/api/marketing/calendar/:id', async (req: Request, res: Response) => {
    const access = await ctx.resolveTenantAccess(req, res, { permission: 'commerce:write', csrf: true });
    if (!access) return;

    const id = String(req.params.id);
    const existing = db
      .prepare(`SELECT * FROM marketing_content_calendar WHERE id = ? AND tenant_id = ?`)
      .get(id, access.tenantId) as Record<string, unknown> | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Content item not found.' });
      return;
    }

    const nextStatus = ['idea', 'draft', 'scheduled', 'published'].includes(String(req.body?.status))
      ? String(req.body.status)
      : String(existing.status);
    const nextTitle = req.body?.title !== undefined ? String(req.body.title).trim().slice(0, 140) : String(existing.title);
    const nextDate = req.body?.scheduledDate !== undefined ? String(req.body.scheduledDate).trim() : String(existing.scheduled_date);
    const nextTime = req.body?.scheduledTime !== undefined ? String(req.body.scheduledTime).trim() : String(existing.scheduled_time);
    const nextCaption = req.body?.caption !== undefined ? String(req.body.caption).trim() : String(existing.caption);
    const nextHashtags = req.body?.hashtags !== undefined ? String(req.body.hashtags).trim() : String(existing.hashtags);
    const nextChannel = req.body?.channel !== undefined ? String(req.body.channel).trim() : String(existing.channel);

    db.prepare(`
      UPDATE marketing_content_calendar
      SET title = ?, channel = ?, scheduled_date = ?, scheduled_time = ?, status = ?, caption = ?, hashtags = ?, updated_at = ?
      WHERE id = ? AND tenant_id = ?
    `).run(nextTitle, nextChannel, nextDate, nextTime, nextStatus, nextCaption, nextHashtags, nowMs(), id, access.tenantId);

    const updated = db.prepare(`SELECT * FROM marketing_content_calendar WHERE id = ?`).get(id);
    res.json({ item: updated });
  });

  app.delete('/api/marketing/calendar/:id', async (req: Request, res: Response) => {
    const access = await ctx.resolveTenantAccess(req, res, { permission: 'commerce:write', csrf: true });
    if (!access) return;

    const info = db
      .prepare(`DELETE FROM marketing_content_calendar WHERE id = ? AND tenant_id = ?`)
      .run(String(req.params.id), access.tenantId);
    if (!info.changes) {
      res.status(404).json({ error: 'Content item not found.' });
      return;
    }
    res.json({ ok: true });
  });

  // ============================================================================
  // B. TV DISPLAY / DIGITAL SIGNAGE CONFIGURATION + PUBLIC TV FEED (/tv/:slug)
  // ============================================================================
  app.get('/api/tv/config', async (req: Request, res: Response) => {
    const access = await ctx.resolveTenantAccess(req, res, { permission: 'dashboard:read' });
    if (!access) return;

    const row = db.prepare(`SELECT * FROM tenant_tv_configs WHERE tenant_id = ?`).get(access.tenantId) as
      | Record<string, unknown>
      | undefined;
    if (!row) {
      res.json({
        config: {
          mode: 'split_promo',
          theme: 'dark_forest',
          headline: 'Freshly Crafted Daily',
          tickerText: 'Scan QR code to order directly from your table · Free Wi-Fi available',
          promoSlides: [
            { title: 'Signature Coffee & Bites', subtitle: 'Crafted fresh to order every day', badge: 'BEST SELLER' },
          ],
          rotationSec: 10,
          showQr: true,
        },
      });
      return;
    }
    res.json({
      config: {
        mode: String(row.mode),
        theme: String(row.theme),
        headline: String(row.headline),
        tickerText: String(row.ticker_text),
        promoSlides: safeJsonParse(row.promo_slides_json, []),
        rotationSec: Number(row.rotation_sec || 10),
        showQr: Boolean(row.show_qr),
        updatedAt: Number(row.updated_at || 0),
      },
    });
  });

  app.put('/api/tv/config', async (req: Request, res: Response) => {
    const access = await ctx.resolveTenantAccess(req, res, { permission: 'website:write', csrf: true });
    if (!access) return;

    const mode = ['menu_board', 'order_queue', 'split_promo'].includes(String(req.body?.mode))
      ? String(req.body.mode)
      : 'split_promo';
    const theme = ['dark_forest', 'glass_light'].includes(String(req.body?.theme))
      ? String(req.body.theme)
      : 'dark_forest';
    const headline = String(req.body?.headline || 'Freshly Crafted Daily').trim().slice(0, 120);
    const tickerText = String(req.body?.tickerText || '').trim().slice(0, 300);
    const promoSlides = Array.isArray(req.body?.promoSlides) ? req.body.promoSlides.slice(0, 10) : [];
    const rotationSec = Math.max(4, Math.min(60, Number(req.body?.rotationSec || 10)));
    const showQr = req.body?.showQr === false ? 0 : 1;
    const ts = nowMs();

    db.prepare(`
      INSERT INTO tenant_tv_configs (tenant_id, mode, theme, headline, ticker_text, promo_slides_json, rotation_sec, show_qr, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(tenant_id) DO UPDATE SET
        mode = excluded.mode,
        theme = excluded.theme,
        headline = excluded.headline,
        ticker_text = excluded.ticker_text,
        promo_slides_json = excluded.promo_slides_json,
        rotation_sec = excluded.rotation_sec,
        show_qr = excluded.show_qr,
        updated_at = excluded.updated_at
    `).run(access.tenantId, mode, theme, headline, tickerText, JSON.stringify(promoSlides), rotationSec, showQr, ts);

    res.json({ ok: true, mode, theme, headline, tickerText, promoSlides, rotationSec, showQr: Boolean(showQr) });
  });

  // Public Smart TV display endpoint (read-only, tenant-scoped, zero customer PII)
  app.get('/api/public/tv/:slug', (req: Request, res: Response) => {
    const slug = String(req.params.slug || '').trim().toLowerCase();
    const tenant = db
      .prepare(`SELECT id, slug, name, brand_color, logo_url, website_type, status FROM tenants WHERE slug = ? AND status != 'archived'`)
      .get(slug) as Record<string, unknown> | undefined;
    if (!tenant) {
      res.status(404).json({ error: 'Tenant TV display not found.' });
      return;
    }
    const tenantId = String(tenant.id);
    const cfgRow = db.prepare(`SELECT * FROM tenant_tv_configs WHERE tenant_id = ?`).get(tenantId) as
      | Record<string, unknown>
      | undefined;

    const products = db
      .prepare(`
        SELECT id, title, category, price_idr, description, media_json
        FROM commerce_products
        WHERE tenant_id = ? AND status = 'active'
        ORDER BY category ASC, title ASC
        LIMIT 40
      `)
      .all(tenantId) as Array<Record<string, unknown>>;

    // Live order queue from kds_tickets (only order_number & status — never email/phone!)
    let preparingOrders: Array<{ orderNumber: string; status: string }> = [];
    let readyOrders: Array<{ orderNumber: string; status: string }> = [];
    try {
      const tickets = db
        .prepare(`
          SELECT order_number, status
          FROM kds_tickets
          WHERE tenant_id = ? AND status IN ('queued', 'accepted', 'preparing', 'ready')
          ORDER BY created_at DESC
          LIMIT 24
        `)
        .all(tenantId) as Array<{ order_number: string; status: string }>;
      preparingOrders = tickets
        .filter((t) => ['queued', 'accepted', 'preparing'].includes(t.status))
        .map((t) => ({ orderNumber: t.order_number, status: t.status }));
      readyOrders = tickets
        .filter((t) => t.status === 'ready')
        .map((t) => ({ orderNumber: t.order_number, status: t.status }));
    } catch {
      // kds_tickets table may not have rows yet
    }

    let menuItems = products.map((p) => ({
      id: String(p.id),
      title: String(p.title),
      category: String(p.category || 'Menu'),
      priceIdr: Number(p.price_idr || 0),
      description: String(p.description || ''),
      imageUrl: safeJsonParse<string[]>(p.media_json, [])[0] || '',
    }));

    // Fallback to tenant's Back Office catalog doc (or flagship default menu) if Commerce hasn't been synced yet
    if (menuItems.length === 0) {
      try {
        const kv = db
          .prepare(`SELECT data_json FROM tenant_kv_docs WHERE tenant_id = ? AND doc_key IN ('backoffice-state','site-config','backoffice_catalog') ORDER BY updated_at DESC LIMIT 1`)
          .get(tenantId) as { data_json?: string } | undefined;
        const parsed = safeJsonParse<any>(kv?.data_json, null);
        const list = Array.isArray(parsed)
          ? parsed
          : Array.isArray(parsed?.products)
          ? parsed.products
          : Array.isArray(parsed?.catalog?.products)
          ? parsed.catalog.products
          : [];
        if (list.length > 0) {
          menuItems = list
            .filter((item: any) => item && item.available !== false)
            .slice(0, 40)
            .map((item: any, idx: number) => ({
              id: String(item.id || `menu_${idx}`),
              title: String(item.name || item.title || 'Menu Item'),
              category: String(item.category || 'Signature'),
              priceIdr: Number(item.price || item.priceIdr || 0),
              description: String(item.description || ''),
              imageUrl: String(item.image || item.imageUrl || ''),
            }));
        }
      } catch {
        // ignore kv fallback errors
      }
    }
    if (menuItems.length === 0 && slug === 'koji-space') {
      menuItems = FLAGSHIP_TV_FALLBACK_MENU;
    }

    res.json({
      tenant: {
        slug: tenant.slug,
        name: tenant.name,
        brandColor: tenant.brand_color,
        websiteType: tenant.website_type,
      },
      config: cfgRow
        ? {
            mode: String(cfgRow.mode),
            theme: String(cfgRow.theme),
            headline: String(cfgRow.headline),
            tickerText: String(cfgRow.ticker_text),
            promoSlides: safeJsonParse(cfgRow.promo_slides_json, []),
            rotationSec: Number(cfgRow.rotation_sec || 10),
            showQr: Boolean(cfgRow.show_qr),
          }
        : {
            mode: 'split_promo',
            theme: 'dark_forest',
            headline: `${String(tenant.name)} — Freshly Crafted Daily`,
            tickerText: 'Scan QR code to order directly from your table · Enjoy your time!',
            promoSlides: [{ title: String(tenant.name), subtitle: 'Freshly prepared menu & curated atmosphere', badge: 'LIVE' }],
            rotationSec: 10,
            showQr: true,
          },
      menu: menuItems,
      queue: {
        preparing: preparingOrders,
        ready: readyOrders,
      },
      ts: nowMs(),
    });
  });

  // ============================================================================
  // C. IN-STORE MUSIC & AMBIENCE PLAYER (RAW MUSIK / RAW SONIC FOR EVERY TENANT)
  // ============================================================================
  // Online Music & Live Radio Search proxy (zero API key: YouTube Music InnerTube + iTunes Previews + Radio Browser Live Streams)
  app.get('/api/music/search', async (req: Request, res: Response) => {
    const access = await ctx.resolveTenantAccess(req, res, { permission: 'dashboard:read' });
    if (!access) return;

    const q = String(req.query.q || '').trim().slice(0, 100);
    const kind = String(req.query.kind || 'all').toLowerCase(); // 'all' | 'ytmusic' | 'song' | 'radio'
    if (q.length < 2) {
      res.status(400).json({ error: 'Kata kunci pencarian minimal 2 karakter.' });
      return;
    }

    const ytTracks: Array<Record<string, unknown>> = [];
    const songs: Array<Record<string, unknown>> = [];
    const radios: Array<Record<string, unknown>> = [];

    const tasks: Array<Promise<void>> = [];

    if (kind === 'all' || kind === 'ytmusic') {
      tasks.push(
        (async () => {
          try {
            const r = await fetch('https://music.youtube.com/youtubei/v1/search?prettyPrint=false', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'User-Agent':
                  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
                Origin: 'https://music.youtube.com',
                Referer: 'https://music.youtube.com/',
              },
              body: JSON.stringify({
                context: {
                  client: {
                    clientName: 'WEB_REMIX',
                    clientVersion: '1.20240724.01.00',
                    hl: 'id',
                    gl: 'ID',
                  },
                },
                query: q,
                params: 'EgWKAQIIAWoMEAMQBBAJEAoQBRAREBA%3D',
              }),
              signal: AbortSignal.timeout(7000),
            });
            if (!r.ok) return;
            const data = (await r.json()) as any;
            const sections: any[] =
              data?.contents?.tabbedSearchResultsRenderer?.tabs?.[0]?.tabRenderer?.content?.sectionListRenderer
                ?.contents || [];
            for (const s of sections) {
              const shelf: any[] = s?.musicShelfRenderer?.contents || [];
              for (const c of shelf) {
                if (ytTracks.length >= 16) break;
                const rr = c?.musicResponsiveListItemRenderer;
                if (!rr) continue;
                const videoId: string =
                  rr?.playlistItemData?.videoId ||
                  rr?.overlay?.musicItemThumbnailOverlayRenderer?.content?.musicPlayButtonRenderer
                    ?.playNavigationEndpoint?.watchEndpoint?.videoId ||
                  '';
                if (!videoId || !/^[a-zA-Z0-9_-]{11}$/.test(videoId)) continue;
                const cols: any[] = rr?.flexColumns || [];
                const title = (cols[0]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs || [])
                  .map((x: any) => String(x?.text || ''))
                  .join('')
                  .trim();
                if (!title) continue;
                const metaText = (cols[1]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs || [])
                  .map((x: any) => String(x?.text || ''))
                  .join('')
                  .trim();
                const parts = metaText.split('•').map((p: string) => p.trim()).filter(Boolean);
                const artist = parts[0] || 'YouTube Music';
                const album = parts.length >= 3 ? parts[1] : '';
                const durationLabel = parts.length >= 2 ? parts[parts.length - 1] : '';
                const thumbs: any[] = rr?.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails || [];
                const artworkUrl = String(thumbs[thumbs.length - 1]?.url || '').trim();
                ytTracks.push({
                  id: `yt_${videoId}`,
                  videoId,
                  title,
                  artist,
                  album,
                  durationLabel,
                  artworkUrl,
                  sourceType: 'stream_url',
                  audioUrl: `ytmusic:${videoId}`,
                  durationSec: 0,
                  kind: 'youtube_music',
                });
              }
            }
          } catch {
            // graceful fallback if YouTube Music endpoint unreachable
          }
        })()
      );
    }

    if (kind === 'all' || kind === 'song') {
      tasks.push(
        (async () => {
          try {
            const url = `https://itunes.apple.com/search?term=${encodeURIComponent(q)}&media=music&entity=song&limit=12`;
            const r = await fetch(url, { signal: AbortSignal.timeout(7000) });
            if (!r.ok) return;
            const j = (await r.json()) as { results?: Array<Record<string, any>> };
            for (const item of j.results || []) {
              const streamUrl = String(item.previewUrl || '').trim();
              if (!streamUrl) continue;
              songs.push({
                id: `itunes_${item.trackId}`,
                title: String(item.trackName || 'Untitled'),
                artist: String(item.artistName || 'Unknown Artist'),
                album: String(item.collectionName || ''),
                artworkUrl: String(item.artworkUrl100 || ''),
                sourceType: 'stream_url',
                audioUrl: streamUrl,
                durationSec: Math.round(Number(item.trackTimeMillis || 30000) / 1000),
                kind: 'song_preview',
              });
            }
          } catch {
            // graceful fallback if external API unreachable
          }
        })()
      );
    }

    if (kind === 'all' || kind === 'radio') {
      tasks.push(
        (async () => {
          try {
            const url = `https://de1.api.radio-browser.info/json/stations/search?name=${encodeURIComponent(q)}&limit=8&hidebroken=true&order=votes&reverse=true`;
            const r = await fetch(url, {
              headers: { 'User-Agent': 'RAW-MUSIK-KOJI-SaaS/1.0' },
              signal: AbortSignal.timeout(7000),
            });
            if (!r.ok) return;
            const list = (await r.json()) as Array<Record<string, any>>;
            for (const st of list || []) {
              const streamUrl = String(st.url_resolved || st.url || '').trim();
              if (!streamUrl || !streamUrl.startsWith('https://')) continue;
              radios.push({
                id: `radio_${st.stationuuid}`,
                title: String(st.name || 'Live Radio').trim(),
                artist: `Live Radio · ${String(st.country || 'Global')}${st.bitrate ? ` (${st.bitrate}kbps)` : ''}`,
                album: String(st.tags || '').slice(0, 60),
                artworkUrl: String(st.favicon || ''),
                sourceType: 'stream_url',
                audioUrl: streamUrl,
                durationSec: 0,
                kind: 'live_radio',
              });
            }
          } catch {
            // graceful fallback
          }
        })()
      );
    }

    await Promise.all(tasks);
    res.json({
      query: q,
      results: [...ytTracks, ...songs, ...radios],
      ytCount: ytTracks.length,
      songsCount: songs.length,
      radiosCount: radios.length,
    });
  });

  app.get('/api/music/library', async (req: Request, res: Response) => {
    const access = await ctx.resolveTenantAccess(req, res, { permission: 'dashboard:read' });
    if (!access) return;

    seedDefaultMusicIfEmpty(saasDb, access.tenantId);

    const playlists = db
      .prepare(`SELECT * FROM tenant_music_playlists WHERE tenant_id = ? ORDER BY created_at ASC`)
      .all(access.tenantId);
    const tracks = db
      .prepare(`SELECT * FROM tenant_music_tracks WHERE tenant_id = ? ORDER BY sort_order ASC, created_at ASC`)
      .all(access.tenantId);

    res.json({ playlists, tracks });
  });

  app.post('/api/music/playlists', async (req: Request, res: Response) => {
    const access = await ctx.resolveTenantAccess(req, res, { permission: 'dashboard:read', csrf: true });
    if (!access) return;

    const name = String(req.body?.name || '').trim().slice(0, 80);
    const daypart = ['all', 'morning', 'afternoon', 'evening'].includes(String(req.body?.daypart))
      ? String(req.body.daypart)
      : 'all';
    const description = String(req.body?.description || '').trim().slice(0, 200);
    if (!name) {
      res.status(400).json({ error: 'Playlist name is required.' });
      return;
    }

    const id = uid('mpl');
    db.prepare(`
      INSERT INTO tenant_music_playlists (id, tenant_id, name, daypart, description, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(id, access.tenantId, name, daypart, description, nowMs());

    const playlist = db.prepare(`SELECT * FROM tenant_music_playlists WHERE id = ?`).get(id);
    res.status(201).json({ playlist });
  });

  app.delete('/api/music/playlists/:id', async (req: Request, res: Response) => {
    const access = await ctx.resolveTenantAccess(req, res, { permission: 'dashboard:read', csrf: true });
    if (!access) return;

    const info = db
      .prepare(`DELETE FROM tenant_music_playlists WHERE id = ? AND tenant_id = ?`)
      .run(String(req.params.id), access.tenantId);
    if (!info.changes) {
      res.status(404).json({ error: 'Playlist not found.' });
      return;
    }
    res.json({ ok: true });
  });

  app.post('/api/music/tracks', async (req: Request, res: Response) => {
    const access = await ctx.resolveTenantAccess(req, res, { permission: 'dashboard:read', csrf: true });
    if (!access) return;

    const playlistId = String(req.body?.playlistId || '').trim();
    const title = String(req.body?.title || '').trim().slice(0, 120);
    const artist = String(req.body?.artist || 'Store Playlist').trim().slice(0, 80);
    const sourceType = req.body?.sourceType === 'ambient_synth' ? 'ambient_synth' : 'stream_url';
    const audioUrl = String(req.body?.audioUrl || '').trim().slice(0, 600);
    const synthPreset = String(req.body?.synthPreset || 'lofi_cafe').trim();

    if (!playlistId || !title) {
      res.status(400).json({ error: 'playlistId and title are required.' });
      return;
    }
    if (sourceType === 'stream_url' && !/^https?:\/\/|^\/files\//i.test(audioUrl)) {
      res.status(400).json({ error: 'Valid audio URL (https://... or /files/...) is required for stream_url tracks.' });
      return;
    }

    const pl = db
      .prepare(`SELECT id FROM tenant_music_playlists WHERE id = ? AND tenant_id = ?`)
      .get(playlistId, access.tenantId);
    if (!pl) {
      res.status(404).json({ error: 'Playlist not found for this tenant.' });
      return;
    }

    const id = uid('mtr');
    db.prepare(`
      INSERT INTO tenant_music_tracks (
        id, tenant_id, playlist_id, title, artist, source_type, audio_url, synth_preset, duration_sec, sort_order, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 240, 0, ?)
    `).run(id, access.tenantId, playlistId, title, artist, sourceType, audioUrl, synthPreset, nowMs());

    const track = db.prepare(`SELECT * FROM tenant_music_tracks WHERE id = ?`).get(id);
    res.status(201).json({ track });
  });

  app.delete('/api/music/tracks/:id', async (req: Request, res: Response) => {
    const access = await ctx.resolveTenantAccess(req, res, { permission: 'dashboard:read', csrf: true });
    if (!access) return;

    const info = db
      .prepare(`DELETE FROM tenant_music_tracks WHERE id = ? AND tenant_id = ?`)
      .run(String(req.params.id), access.tenantId);
    if (!info.changes) {
      res.status(404).json({ error: 'Track not found.' });
      return;
    }
    res.json({ ok: true });
  });
}
