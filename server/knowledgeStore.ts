import crypto from 'node:crypto';
import net from 'node:net';
import path from 'node:path';
import type { Express, Request, Response } from 'express';
import { GoogleGenAI } from '@google/genai';
import { broadcastLiveEvent } from './liveHub';
import { readJsonSafe, writeJsonAtomic, type ServerOrderRecord } from './opsStore';
import { resolveMemberTokenFromRequest, verifyMemberCsrf } from './memberStore';
import type { ResolvedStaffCaller } from './staffAuth';

export interface KnowledgeOrderStatusCard {
  orderNumber: string;
  status: string;
  statusLabel: string;
  serviceMode: string;
  tableNumber?: string;
  itemCount?: number;
  total?: number;
  updatedAt?: number;
}

let cachedGeminiClient: { key: string; ai: GoogleGenAI } | null = null;
function getServerGeminiClient(): GoogleGenAI | null {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) return null;
  if (cachedGeminiClient && cachedGeminiClient.key === apiKey) {
    return cachedGeminiClient.ai;
  }
  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
  cachedGeminiClient = { key: apiKey, ai };
  return ai;
}

function isSafeExternalWebhookUrl(rawUrl: string): URL | null {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
  const host = parsed.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '::1' ||
    host === '0.0.0.0' ||
    host === '169.254.169.254' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    return null;
  }
  if (net.isIP(host) === 4) {
    const parts = host.split('.').map(Number);
    if (
      parts[0] === 10 ||
      parts[0] === 127 ||
      parts[0] === 0 ||
      (parts[0] === 169 && parts[1] === 254) ||
      (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) ||
      (parts[0] === 192 && parts[1] === 168)
    ) {
      return null;
    }
  } else if (net.isIP(host) === 6) {
    const lower = host.toLowerCase();
    if (lower === '::1' || lower.startsWith('fc') || lower.startsWith('fd') || lower.startsWith('fe80')) {
      return null;
    }
  }
  return parsed;
}

function extractOrderCode(question: string): string | null {
  const q = String(question || '').trim();
  const explicit = q.match(/\b((?:KJ|KOJI|ORD|INV)-[A-Z0-9]{2,16})\b/i);
  if (explicit) return explicit[1].toUpperCase();
  const hash = q.match(/#([A-Z0-9-]{3,16})\b/i);
  if (hash) return hash[1].toUpperCase();
  return null;
}

const ORDER_STATUS_LABELS: Record<string, string> = {
  pending: 'Menunggu Konfirmasi',
  paid: 'Sudah Dibayar',
  preparing: 'Sedang Disiapkan',
  ready: 'Siap Diambil / Diantar',
  served: 'Sudah Disajikan',
  completed: 'Selesai',
  cancelled: 'Dibatalkan',
};

export type KnowledgeAccessLevel = 'public' | 'member' | 'internal';
export type KnowledgeStatus = 'active' | 'draft';
export type KnowledgeArea = 'landing' | 'member' | 'backoffice' | 'sandbox';
export type KnowledgeFeedback = 'helpful' | 'unhelpful' | null;

export interface KnowledgeArticle {
  id: string;
  title: string;
  category: string;
  content: string;
  tags: string[];
  accessLevel: KnowledgeAccessLevel;
  status: KnowledgeStatus;
  createdBy?: string;
  updatedBy?: string;
  createdAt: number;
  updatedAt: number;
}

export interface KnowledgeSourceRef {
  id: string;
  title: string;
  category: string;
  accessLevel: KnowledgeAccessLevel;
}

export interface KnowledgeQaLog {
  id: string;
  question: string;
  answer: string;
  answered: boolean;
  area: KnowledgeArea;
  accessScope: KnowledgeAccessLevel;
  actorType: 'guest' | 'member' | 'staff';
  actorId?: string;
  actorName?: string;
  sources: KnowledgeSourceRef[];
  feedback: KnowledgeFeedback;
  resolved: boolean;
  resolvedArticleId?: string;
  createdAt: number;
}

export interface MemberKnowledgeMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  answered?: boolean;
  sources?: KnowledgeSourceRef[];
  followUps?: string[];
  logId?: string;
  feedback?: KnowledgeFeedback;
  createdAt: number;
}

type MemberHistoryStore = Record<string, MemberKnowledgeMessage[]>;

interface StoredIngredient {
  warehouseItemId?: string;
  itemName?: string;
  qty?: number;
  unit?: string;
}

interface StoredRecipe {
  id?: string;
  productId?: string;
  productName?: string;
  sellingPrice?: number;
  ingredients?: StoredIngredient[];
}

interface StoredWarehouseItem {
  id?: string;
  name?: string;
  unit?: string;
  costPerUnit?: number;
  unitCost?: number;
}

interface StoredBackofficeState {
  recipes?: StoredRecipe[];
  warehouseItems?: StoredWarehouseItem[];
}

const KNOWN_MENU_PRICES: Record<string, number> = {
  'prod-orochi': 24000,
  'prod-dawn-whisper': 26000,
  'prod-matcha-miracle': 28000,
  'prod-choco-berry': 27000,
  'prod-americano': 20000,
  'prod-v60': 28000,
  'prod-chicken-katsu': 35000,
  'prod-lychee-tea': 21000,
};

/**
 * Katalog rasa/kategori buat pertanyaan bertipe "kopi paling fruity",
 * "non coffee ada apa aja", "yang manis apa aja", dst. Lokal murni — tidak butuh
 * GEMINI_API_KEY — dan hanya memakai data yang memang ada di menu.
 */
type MenuFlavorEntry = {
  names: string[];
  price: number;
  categories: Array<'coffee' | 'signature' | 'manual-brew' | 'non-coffee' | 'food' | 'tea'>;
  flavors: string[];
  note: string;
};

const MENU_FLAVOR_CATALOG: MenuFlavorEntry[] = [
  {
    names: ['Orochi Iced Coffee', 'Orochi'],
    price: 24000,
    categories: ['coffee', 'signature'],
    flavors: ['bold', 'sweet', 'caramel', 'karamel', 'kuat', 'manis'],
    note: 'double espresso bold dengan gula aren organik — kuat, manis legit, creamy.',
  },
  {
    names: ['Dawn Whisper'],
    price: 26000,
    categories: ['coffee', 'signature'],
    flavors: ['creamy', 'caramel', 'karamel', 'manis', 'sweet', 'nutty'],
    note: 'espresso Arabika Malang dengan susu — creamy, caramel, lembut.',
  },
  {
    names: ['Matcha Miracle'],
    price: 28000,
    categories: ['non-coffee'],
    flavors: ['creamy', 'manis', 'sweet', 'fresh', 'segar'],
    note: 'ceremonial grade matcha Uji — creamy, grassy segar, manis seimbang.',
  },
  {
    names: ['Choco Berry'],
    price: 27000,
    categories: ['non-coffee'],
    flavors: ['fruity', 'buah', 'berry', 'beri', 'manis', 'sweet', 'coklat', 'chocolate'],
    note: 'dark chocolate + beri segar — fruity, manis, twist cokelat pahit.',
  },
  {
    names: ['KOJI Americano', 'Americano'],
    price: 20000,
    categories: ['coffee'],
    flavors: ['bold', 'kuat', 'bold crema', 'pahit'],
    note: 'espresso klasik — bold, bersih, body ringan.',
  },
  {
    names: ['V60 Single Origin', 'V60'],
    price: 28000,
    categories: ['coffee', 'manual-brew'],
    flavors: ['fruity', 'floral', 'citrus', 'jeruk', 'bright', 'asam', 'segar'],
    note: 'seduhan manual single origin — profil fruity/floral/citrus bergantian beans yang dipakai.',
  },
  {
    names: ['Chicken Katsu Bowl'],
    price: 35000,
    categories: ['food'],
    flavors: ['gurih', 'savory'],
    note: 'nasi + chicken katsu crunch + saus — mengenyangkan buat makan berat.',
  },
  {
    names: ['Iced Lychee Tea', 'Lychee Tea'],
    price: 21000,
    categories: ['non-coffee', 'tea'],
    flavors: ['fruity', 'buah', 'fresh', 'segar', 'manis', 'sweet'],
    note: 'teh + leci — fruity, segar, manis alami.',
  },
];

const BEAN_FLAVOR_CATALOG: Array<{
  name: string;
  roast: string;
  flavors: string[];
  note: string;
}> = [
  {
    name: 'Arjuno (Jawa Timur, Arabika, 1.450 mdpl)',
    roast: 'Medium',
    flavors: ['fruity', 'buah', 'citrus', 'jeruk', 'sweet', 'manis', 'brown sugar', 'floral', 'bright', 'asam'],
    note: 'notes sweet citrus, brown sugar, floral finish — paling fruity & floral di koleksi kami.',
  },
  {
    name: 'Gayo (Aceh, Arabika, 1.500 mdpl)',
    roast: 'Medium-Dark',
    flavors: ['coklat', 'chocolate', 'dark cocoa', 'spice', 'rempah', 'syrupy', 'bold', 'kuat', 'manis'],
    note: 'notes dark cocoa, spice, syrupy body — bold dan manis gelap.',
  },
  {
    name: 'Dampit (Malang, Robusta, 800 mdpl)',
    roast: 'Medium-Dark',
    flavors: ['nutty', 'almond', 'kacang', 'caramel', 'karamel', 'bold', 'kuat', 'creamy'],
    note: 'notes roasted almond, caramel, bold crema — nutty, creamy, kuat.',
  },
];

function detectFlavorCatalogIntent(question: string): 'flavor' | 'category' | null {
  const q = String(question || '').toLowerCase();
  const asksNonCoffee =
    /\b(non\s*coffee|non\s*kopi|noncoffee|bukan\s*kopi|tanpa\s*kopi|minuman\s*(selain|tanpa)\s*kopi|yang\s*nggak\s*ada\s*kopi)\b/.test(q);
  const asksFlavor =
    /\b(fruity|floral|nutty|creamy|bold|syrupy|citrus|caramel|karamel|coklat|chocolate|berry|beri|manis|asam|segar|kuat)\b/.test(q) &&
    /\b(kopi|coffee|beans|biji|menu|minuman|yang|paling|rekomend|recommend|enak)\b/.test(q);
  if (asksNonCoffee) return 'category';
  if (asksFlavor) return 'flavor';
  return null;
}

/** Jawaban lokal untuk pertanyaan flavor / kategori non-coffee — spesifik, dari katalog menu asli. */
function composeFlavorCatalogAnswer(question: string): string | null {
  const intent = detectFlavorCatalogIntent(question);
  if (!intent) return null;
  const q = String(question || '').toLowerCase();

  const formatEntries = (entries: MenuFlavorEntry[], lead: string) => {
    const lines = entries.map(
      (e) => `• ${e.names[0]} — Rp ${e.price.toLocaleString('id-ID')} (${e.note})`
    );
    return `${lead}\n${lines.join('\n')}`;
  };

  if (intent === 'category') {
    const nonCoffee = MENU_FLAVOR_CATALOG.filter((e) => e.categories.includes('non-coffee'));
    return formatEntries(
      nonCoffee,
      'Menu non-coffee di KOJI SPACE:'
    );
  }

  // intent === 'flavor': cari kata rasa spesifik di pertanyaan lalu cocokkan katalog.
  const flavorWords = [
    'fruity', 'floral', 'nutty', 'creamy', 'bold', 'syrupy', 'citrus', 'caramel',
    'karamel', 'coklat', 'chocolate', 'berry', 'beri', 'manis', 'asam', 'segar', 'kuat',
  ];
  const askedFlavors = flavorWords.filter((w) => q.includes(w));
  const asksBeans = /\b(beans|biji|single\s*origin|manual\s*brew|v60|seduhan|arabika|robusta)\b/.test(q);
  const asksCoffee = /\b(kopi|coffee|espresso|americano|latte|signature)\b/.test(q);

  const scoreEntry = (flavors: string[]) =>
    askedFlavors.reduce((acc, w) => acc + (flavors.includes(w) ? 1 : 0), 0);

  let lines: string[] = [];
  let lead = '';

  if (asksBeans) {
    const ranked = BEAN_FLAVOR_CATALOG.map((b) => ({ b, s: scoreEntry(b.flavors) }))
      .filter((x) => x.s > 0)
      .sort((a, b) => b.s - a.s);
    const picked = ranked.length > 0 ? ranked : BEAN_FLAVOR_CATALOG.map((b) => ({ b, s: 0 }));
    lead = askedFlavors.length > 0
      ? `Biji kopi dengan profil ${askedFlavors.join(', ')} di koleksi kami:`
      : 'Koleksi biji kopi single-origin kami:';
    lines = picked.map(
      ({ b }) => `• ${b.name} (${b.roast} roast) — ${b.note}`
    );
  } else {
    const pool = MENU_FLAVOR_CATALOG.filter((e) =>
      asksCoffee ? e.categories.includes('coffee') : true
    );
    const ranked = pool
      .map((e) => ({ e, s: scoreEntry(e.flavors) }))
      .filter((x) => x.s > 0)
      .sort((a, b) => b.s - a.s || (a.e.price - b.e.price));
    const picked = ranked.length > 0 ? ranked.slice(0, 3) : pool.slice(0, 3).map((e) => ({ e, s: 0 }));
    lead = askedFlavors.length > 0
      ? `Rekomendasi minuman dengan profil ${askedFlavors.join(', ')}:`
      : 'Rekomendasi minuman favorit kami:';
    lines = picked.map(
      ({ e }) => `• ${e.names[0]} — Rp ${e.price.toLocaleString('id-ID')} (${e.note})`
    );
  }

  if (lines.length === 0) return null;
  return `${lead}\n${lines.join('\n')}`;
}

const ALLERGEN_RULES: Array<{ label: string; keywords: string[] }> = [
  { label: 'Dairy (Susu)', keywords: ['milk', 'susu', 'cream', 'butter', 'cheese', 'keju', 'whey', 'condensed', 'kental manis', 'dairy'] },
  { label: 'Oat / Gluten', keywords: ['oat', 'gandum', 'wheat', 'tepung', 'flour', 'bread', 'roti', 'katsu', 'crumb'] },
  { label: 'Kakao', keywords: ['choco', 'coklat', 'cokelat', 'cocoa', 'kakao'] },
  { label: 'Kacang', keywords: ['almond', 'peanut', 'kacang', 'hazelnut', 'cashew', 'walnut', 'pistachio'] },
  { label: 'Kedelai', keywords: ['soy', 'kedelai', 'soya'] },
  { label: 'Telur', keywords: ['egg', 'telur', 'mayo'] },
];

const FALLBACK_CS_MESSAGE =
  'Info itu belum tercatat di data kami saat ini, jadi aku nggak mau asal tebak. Pertanyaannya sudah aku catat buat tim—sementara ini kamu bisa tanya langsung ke CS/Barista via WhatsApp +62 812-3456-7890.';

const INTERNAL_LEAK_PATTERNS: RegExp[] = [
  /allowDiscountStacking/i,
  /ops-orders\.json/i,
  /backoffice-state\.json/i,
  /knowledge-articles\.json/i,
  /radius\s*150\s*meter/i,
  /\bbackflush\b/i,
  /exception\s+request/i,
  /\brekonsiliasi\s+laci\b/i,
  /\bshift\s+report\b/i,
  /house\s+blend\s+min\.?\s*1\.?000/i,
  /\bmargin\s+minimum\s*20%/i,
  /\bbatas\s+maksimal\s+total\s+diskon\s*(adalah)?\s*35%/i,
];

const CURATED_SHORT_ANSWERS: Record<string, string> = {
  'kb-pub-lokasi-jam':
    'KOJI SPACE ada di Perumahan Griya Shanta, Blok K No. 360, Mojolangu, Kec. Lowokwaru, Kota Malang 65142.\n• Jam buka: setiap hari, 07.00 – 22.00 WIB\n• Konsep: Indoor AC & Outdoor Garden\n• WhatsApp CS: +62 812-3456-7890',
  'kb-pub-menu-harga':
    'Menu signature favorit:\n• Orochi Iced Coffee — Rp 24.000\n• Dawn Whisper — Rp 26.000\n• Matcha Miracle — Rp 28.000\n• Choco Berry — Rp 27.000\n• KOJI Americano — Rp 20.000 · V60 — Rp 28.000\n• Chicken Katsu Bowl — Rp 35.000 · Lychee Tea — Rp 21.000\nPaket hemat: 3 Cup Rp 66.000 · Mix 3 Cup Rp 69.000 · 5 Cup Rp 105.000.',
  'kb-pub-non-coffee':
    'Menu non-coffee di KOJI SPACE:\n• Matcha Miracle — Rp 28.000 (ceremonial grade matcha Uji, creamy & segar)\n• Choco Berry — Rp 27.000 (dark chocolate + beri segar, fruity & manis)\n• Iced Lychee Tea — Rp 21.000 (teh leci, fruity & segar)\nSemua bisa custom level es & gula gratis.',
  'kb-pub-addon-kustom':
    'Level es & gula bisa diatur gratis (Normal / Less / No / Hot).\nAdd-on opsional:\n• Extra Espresso Shot — +Rp 6.000\n• Ganti Oat Milk — +Rp 8.000\n• Syrup Aren / Vanilla — +Rp 5.000',
  'kb-pub-wifi-fasilitas':
    'Fasilitas yang tersedia:\n• Wi-Fi gratis cepat (SSID: KOJI_SPACE_FREE_WIFI)\n• Stopkontak di tiap meja\n• Area Indoor AC & Outdoor Garden\n• Parkir luas & mushola bersih\nCocok buat kerja, nugas, atau santai bareng teman.',
  'kb-pub-layanan-order':
    'Ada 3 cara pesan:\n• Dine In — scan QR di meja tanpa antre\n• Takeaway — Pick Up at Bar atau Self Service\n• Delivery Malang — mulai Rp 6.000 + Rp 2.500/km (maks. 12 km)\nPembayaran utama pakai QRIS.',
  'kb-pub-daftar-member':
    'Daftar My Koji gratis & aman pakai Akun Google (klik CONTINUE WITH GOOGLE).\nNomor WhatsApp opsional setelah login.\nLangsung dapat:\n• Bonus +10 Poin Koji\n• Voucher Member Baru\n• Pencatatan stamp Habit Pass',
  'kb-pub-komunitas-pilar':
    'KOJI SPACE dibangun di atas 4 pilar:\n• COFFEETALK — diskusi santai kopi & kreativitas\n• CONNECT — ruang kerja & kolaborasi nyaman\n• FAMS — suasana hangat buat keluarga & teman\n• KOJILISTEN™ — kurasi musik & playlist analog',
  'kb-mem-poin-tier':
    'Tiap belanja bersih Rp 5.000 = 1 Poin Koji.\nTingkat tier (lifetime poin):\n• Seed (0+): potong Rp 3.000 (min. Rp 40.000)\n• Brew (100+): diskon 5% maks. Rp 10.000\n• Roast (300+): diskon 10% maks. Rp 20.000\n• Reserve (600+): diskon 15% maks. Rp 35.000 (tanpa min. order)',
  'kb-mem-habit-pass':
    '3 sesi Habit Pass (maks. 1 stamp/hari):\n• Kopag (07.00–12.00) — Rp 25.000\n• Daylight (12.00–17.00) — Rp 30.000\n• After Dark (17.00–22.00) — Rp 30.000 (Dine In)\nTuntaskan ketiganya (5 kunjungan tiap sesi) untuk membuka Full Circle (+50 poin & reward terbatas).',
  'kb-mem-referral-layanan':
    'Bagikan kode referral My Koji: saat teman transaksi pertama min. Rp 25.000, kamu dapat +15 poin & teman dapat +10 poin (maks. 20 referral, jendela 14 hari).\nUntuk Dine In, minta air, tisu, bill, atau panggil barista langsung lewat menu Layanan Meja.',
};

const FOLLOW_UP_MAP: Record<string, string[]> = {
  'kb-pub-lokasi-jam': ['Wi-Fi & fasilitas?', 'Metode order?', 'Menu & harga?'],
  'kb-pub-menu-harga': ['Oat milk / less sugar?', 'Single origin beans?', 'Metode order?'],
  'kb-pub-non-coffee': ['Menu & harga?', 'Oat milk / less sugar?', 'Paket hemat?'],
  'kb-pub-addon-kustom': ['Menu & harga?', 'Single origin beans?', 'Cara daftar?'],
  'kb-pub-single-origin-beans': ['Menu & harga?', 'Oat milk / less sugar?', 'Lokasi & jam buka?'],
  'kb-pub-layanan-order': ['Lokasi & jam buka?', 'Menu & harga?', 'Cara daftar?'],
  'kb-pub-wifi-fasilitas': ['Lokasi & jam buka?', 'Konsep 4 pilar KOJI?', 'Menu & harga?'],
  'kb-pub-komunitas-pilar': ['Wi-Fi & fasilitas?', 'Lokasi & jam buka?', 'Cara daftar?'],
  'kb-pub-daftar-member': ['Menu & harga?', 'Metode order?', 'Wi-Fi & fasilitas?'],
  'kb-mem-poin-tier': ['Habit Pass?', 'Referral?', 'Menu & harga?'],
  'kb-mem-habit-pass': ['Benefit tier?', 'Referral?', 'Wi-Fi & fasilitas?'],
  'kb-mem-referral-layanan': ['Benefit tier?', 'Habit Pass?', 'Metode order?'],
  'kb-int-sop-shift': ['Cek orderan hari ini', 'Analisa resep & HPP', 'Guardrail promo?'],
  'kb-int-aturan-diskon-eskalasi': ['Cek orderan hari ini', 'Analisa resep & HPP', 'SOP tutup shift?'],
  'engine-orders-analytics': ['Analisa resep & HPP', 'SOP tutup shift?', 'Guardrail promo?'],
  'engine-recipe-costing': ['Cek orderan hari ini', 'Guardrail promo?', 'Menu & harga?'],
};

const INTERNAL_ONLY_CHIP_RE = /\b(orderan|peak\s*hour|omzet|resep|hpp|cogs|margin|sop|shift|guardrail|rekonsiliasi|gudang|absensi)\b/i;
const MEMBER_ONLY_CHIP_RE = /\b(benefit\s*tier|habit\s*pass|referral|poin\s*koji|full\s*circle|reserve|roast)\b/i;

function sanitizeFollowUpsForScope(chips: string[], scope: KnowledgeAccessLevel): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of chips) {
    const c = raw.trim();
    if (!c || seen.has(c.toLowerCase())) continue;
    if (scope !== 'internal' && INTERNAL_ONLY_CHIP_RE.test(c)) continue;
    if (scope === 'public' && MEMBER_ONLY_CHIP_RE.test(c)) continue;
    seen.add(c.toLowerCase());
    out.push(c);
    if (out.length >= 3) break;
  }
  return out;
}

function defaultFollowUpsForScope(scope: KnowledgeAccessLevel): string[] {
  if (scope === 'internal') return ['Cek orderan hari ini', 'Analisa resep & HPP', 'SOP tutup shift?'];
  if (scope === 'member') return ['Benefit tier?', 'Habit Pass?', 'Menu & harga?'];
  return ['Menu & harga?', 'Lokasi & jam buka?', 'Wi-Fi & fasilitas?'];
}

function isMemberOnlyTeaserQuestion(question: string): boolean {
  const q = question.toLowerCase();
  return /\b(benefit\s*tier|diskon\s*tier|tier\s*(seed|brew|roast|reserve)|habit\s*pass|kopag\s*pass|daylight\s*pass|after\s*dark\s*pass|full\s*circle|streak\s*mingguan|referral|referal|tukar\s*poin|redeem\s*poin|layanan\s*meja)\b/.test(q);
}

function buildFallbackResponse(question: string, scope: KnowledgeAccessLevel): {
  answer: string;
  followUps: string[];
} {
  const q = question.toLowerCase();
  if (/\b(sejak|berdiri|tahun|kapan\s*buka\s*pertama|didirikan|founded|owner|pemilik|pendiri|sejarah|history)\b/.test(q)) {
    return {
      answer:
        'Tahun berdiri dan detail sejarah KOJI SPACE belum tercatat di data kami saat ini, jadi aku nggak mau asal jawab. Pertanyaanmu sudah aku catat buat tim—kamu juga bisa tanya langsung lewat WhatsApp CS (+62 812-3456-7890).',
      followUps: sanitizeFollowUpsForScope(
        ['Konsep 4 pilar KOJI?', 'Lokasi & jam buka?', 'Menu & harga?'],
        scope
      ),
    };
  }
  if (/\b(lowongan|loker|karir|kerja\s*di\s*koji|rekrutmen|hiring|magang|internship)\b/.test(q)) {
    return {
      answer:
        'Info lowongan atau magang belum tersedia di data kami. Silakan langsung hubungi tim lewat WhatsApp CS (+62 812-3456-7890) atau Instagram @kojispace.mlg ya.',
      followUps: sanitizeFollowUpsForScope(['Lokasi & jam buka?', 'Konsep 4 pilar KOJI?'], scope),
    };
  }
  return {
    answer: FALLBACK_CS_MESSAGE,
    followUps: defaultFollowUpsForScope(scope),
  };
}

function sanitizeOutputForScope(
  answer: string,
  sources: KnowledgeSourceRef[],
  scope: KnowledgeAccessLevel
): { answer: string; sources: KnowledgeSourceRef[]; redacted: boolean } {
  const allowed = new Set(allowedLevelsForScope(scope));
  const safeSources = sources.filter((s) => allowed.has(s.accessLevel));
  if (scope !== 'internal') {
    const leaked = INTERNAL_LEAK_PATTERNS.some((re) => re.test(answer));
    if (leaked) {
      return {
        answer:
          'Maaf, detail operasional internal hanya dapat diakses oleh tim melalui Back Office. Aku bisa bantu info lain seputar menu, jam buka, atau fasilitas.',
        sources: [],
        redacted: true,
      };
    }
  }
  return { answer, sources: safeSources, redacted: false };
}

function computeTypingDelayMs(answer: string): number {
  const len = String(answer || '').length;
  const scaled = 560 + Math.min(820, Math.round(len * 2.1));
  return Math.max(620, Math.min(1380, scaled));
}

const GREETING_WORDS = new Set([
  'halo', 'hallo', 'hai', 'hi', 'hey', 'hei', 'hello', 'permisi', 'p',
  'pagi', 'siang', 'sore', 'malam', 'assalamualaikum', 'assalamu', 'alaikum',
  'selamat', 'test', 'tes', 'ping',
]);

const INDONESIAN_STOPWORDS = new Set([
  'dan', 'yang', 'di', 'ke', 'dari', 'ini', 'itu', 'untuk', 'dengan', 'pada',
  'adalah', 'atau', 'juga', 'bisa', 'ada', 'apa', 'saja', 'apaan', 'apakah',
  'bagaimana', 'gimana', 'berapa', 'siapa', 'kapan', 'dimana', 'mana', 'saya',
  'aku', 'kamu', 'kami', 'kita', 'nya', 'ya', 'yah', 'tidak', 'nggak', 'ga',
  'gak', 'dong', 'nih', 'sih', 'kan', 'kalau', 'jika', 'sudah', 'belum', 'mau',
  'ingin', 'tolong', 'tanya', 'info', 'mohon', 'kak', 'min', 'admin', 'koji',
  'space', 'aja', 'kah', 'pun', 'boleh', 'cara', 'the', 'is', 'in', 'to', 'of',
  'for', 'a', 'an', 'yg', 'dgn', 'utk', 'dg', 'dlm', 'krn', 'tp',
]);

const SYNONYM_GROUPS: string[][] = [
  ['lokasi', 'alamat', 'dimana', 'letak', 'tempat', 'maps', 'griya', 'shanta', 'malang', 'posisi', 'direction', 'rute'],
  ['jam', 'buka', 'tutup', 'operasional', 'jadwal', 'waktu', 'malam', 'pagi', 'open', 'close', 'hours'],
  ['kontak', 'whatsapp', 'wa', 'telepon', 'telp', 'nomor', 'hp', 'cs', 'email', 'instagram', 'ig', 'hubungi', 'admin'],
  ['menu', 'harga', 'minuman', 'makanan', 'signature', 'daftar', 'list', 'price', 'pricelist', 'katalog', 'favorit', 'best', 'seller', 'kopi', 'coffee', 'teh', 'tea', 'katsu', 'matcha', 'orochi', 'dawn', 'choco', 'americano'],
  ['addon', 'add-on', 'topping', 'extra', 'oat', 'milk', 'susu', 'plant', 'gula', 'sugar', 'es', 'ice', 'less', 'hot', 'panas', 'syrup', 'sirup', 'vanilla', 'aren', 'shot', 'kustom', 'custom'],
  ['paket', 'bundle', 'bundling', 'hemat', 'promo', 'diskon', 'group', 'rame', 'bertiga', 'cup', 'mix'],
  ['beans', 'biji', 'single', 'origin', 'arabika', 'robusta', 'arjuno', 'gayo', 'dampit', 'v60', 'manual', 'brew', 'pour', 'roast', 'elevation', 'mdpl', 'notes'],
  ['order', 'pesan', 'pemesanan', 'dine', 'takeaway', 'pickup', 'pick', 'self', 'delivery', 'antar', 'kirim', 'ongkir', 'jarak', 'qris', 'bayar', 'pembayaran', 'metode'],
  ['meja', 'kursi', 'table', 'indoor', 'outdoor', 'garden', 'sofa', 'kapasitas', 'a01', 'a02', 'a03', 'b01', 'b02', 'b03', 'duduk', 'spot'],
  ['wifi', 'wi-fi', 'internet', 'ssid', 'password', 'jaringan', 'koneksi', 'fasilitas', 'colokan', 'stopkontak', 'laptop', 'nugas', 'kerja', 'wfc', 'parkir', 'mushola', 'ac'],
  ['daftar', 'registrasi', 'register', 'signup', 'gabung', 'join', 'akun', 'member', 'membership', 'baru', 'gratis', 'login', 'masuk'],
  ['poin', 'point', 'tier', 'level', 'seed', 'brew', 'roast', 'reserve', 'voucher', 'tukar', 'redeem', 'benefit', 'keuntungan', 'loyalty', 'reward'],
  ['habit', 'pass', 'kopag', 'daylight', 'after', 'dark', 'full', 'circle', 'stamp', 'stempel', 'streak', 'mingguan', 'sesi', 'daypart'],
  ['referral', 'referal', 'kode', 'undang', 'teman', 'ajak', 'bonus', 'layanan', 'panggil', 'barista', 'air', 'tisu', 'bill', 'sendok'],
  ['komunitas', 'community', 'pilar', 'pillar', 'coffeetalk', 'connect', 'fams', 'kojilisten', 'listen', 'musik', 'playlist', 'event', 'diskusi', 'kolaborasi'],
  ['sop', 'shift', 'absensi', 'absen', 'radius', 'grinder', 'kalibrasi', 'backflush', 'rekonsiliasi', 'waste', 'gudang', 'stok', 'internal', 'kasir'],
  ['guardrail', 'stacking', 'margin', 'eskalasi', 'refund', 'komplain', 'exception', 'manager', 'owner', 'kebijakan', 'aturan'],
  // Flavor & kategori menu: bikin "kopi paling fruity", "non coffee ada apa aja", dst. bisa dipetakan.
  ['fruity', 'frutis', 'buah', 'beri', 'berry', 'citrus', 'jeruk', 'floral', 'floral finish', 'bright', 'acidity', 'asam', 'segar', 'fresh', 'manis', 'sweet', 'caramel', 'karamel', 'coklat', 'chocolate', 'kakao', 'cocoa', 'nutty', 'almond', 'kacang', 'spice', 'rempah', 'creamy', 'krim', 'bold', 'kuat', 'syrupy', 'body', 'notes', 'tasting', 'rasa', 'flavor', 'flavour', 'profil', 'profile'],
  ['non', 'noncoffee', 'non-coffee', 'nonkopi', 'non-kopi', 'bukan kopi', 'tanpa kopi', 'matcha', 'choco', 'lychee', 'lichi', 'teh', 'tea', 'minuman dingin', 'minuman manis', 'yang nggak ada kopi'],
  ['manual brew', 'manualbrew', 'v60', 'pour over', 'pourover', 'seduh', 'biji', 'beans', 'single origin', 'arabika', 'robusta', 'kemasan', 'gotika'],
];

const SYNONYM_LOOKUP = new Map<string, string[]>();
for (const group of SYNONYM_GROUPS) {
  for (const word of group) {
    SYNONYM_LOOKUP.set(word, group);
  }
}

const SEED_ARTICLES: KnowledgeArticle[] = [
  {
    id: 'kb-pub-lokasi-jam',
    title: 'Lokasi, Jam Buka & Kontak KOJI SPACE',
    category: 'Informasi Umum',
    content:
      'KOJI SPACE berlokasi di Perumahan Griya Shanta, Blok K No. 360, Mojolangu, Kec. Lowokwaru, Kota Malang, Jawa Timur 65142. Jam operasional buka setiap hari pukul 07.00 – 22.00 WIB. Konsep kami adalah Green Cozy Industrial Coffee Space ("Take your Pleasure in your Leisure") dengan area Indoor AC dan Outdoor Garden. Kontak CS/WhatsApp: +62 812-3456-7890, email: hello@kojispace.id, Instagram: @kojispace.mlg.',
    tags: ['lokasi', 'alamat', 'jam buka', 'operasional', 'kontak', 'whatsapp', 'malang', 'griya shanta', 'cs', 'tutup', 'buka'],
    accessLevel: 'public',
    status: 'active',
    updatedBy: 'system-seed',
    createdAt: Date.now() - 86400000 * 5,
    updatedAt: Date.now() - 86400000 * 2,
  },
  {
    id: 'kb-pub-menu-harga',
    title: 'Daftar Menu Signature & Harga',
    category: 'Produk & Harga',
    content:
      'Menu favorit di KOJI SPACE: Orochi Iced Coffee Rp 24.000 (double espresso bold + gula aren organik; rasa bold, manis, creamy), Dawn Whisper Rp 26.000 (espresso Arabika Malang; rasa creamy, caramel, nutty), Matcha Miracle Rp 28.000 (ceremonial grade matcha Uji; non-coffee, creamy & segar), Choco Berry Rp 27.000 (dark chocolate + beri segar; non-coffee, fruity & manis), KOJI Americano Rp 20.000 (espresso klasik, bold & bersih), V60 Single Origin Rp 28.000 (manual brew, profil fruity/floral/citrus), Iced Lychee Tea Rp 21.000 (non-coffee, teh leci fruity & segar), dan Chicken Katsu Bowl Rp 35.000 (makanan, gurih mengenyangkan). Tersedia juga Paket Hemat: Paket Bertiga 3 Cup Rp 66.000 (hemat 15%), Paket Satu Meja 5 Cup Rp 105.000 (hemat 19%), dan KOJI Mix Favorite 3 Cup Rp 69.000 (hemat 14%).',
    tags: ['menu', 'harga', 'orochi', 'matcha', 'dawn whisper', 'choco berry', 'kopi', 'katsu', 'americano', 'v60', 'lychee tea', 'paket hemat', 'bundle', 'promo', 'produk', 'signature', 'minuman', 'makanan', 'non coffee', 'non-coffee', 'fruity', 'creamy', 'bold', 'manis', 'flavor', 'rasa'],
    accessLevel: 'public',
    status: 'active',
    updatedBy: 'system-seed',
    createdAt: Date.now() - 86400000 * 5,
    updatedAt: Date.now() - 86400000 * 2,
  },
  {
    id: 'kb-pub-non-coffee',
    title: 'Menu Non-Coffee (Bukan Kopi)',
    category: 'Produk & Harga',
    content:
      'Menu non-coffee di KOJI SPACE: Matcha Miracle Rp 28.000 (ceremonial grade matcha Uji, creamy dan segar), Choco Berry Rp 27.000 (dark chocolate + beri segar, fruity dan manis), dan Iced Lychee Tea Rp 21.000 (teh leci, fruity dan segar). Semua minuman non-coffee bisa custom level es dan gula gratis, plus add-on oat milk / syrup bila mau.',
    tags: ['non coffee', 'non-coffee', 'noncoffee', 'bukan kopi', 'tanpa kopi', 'matcha', 'matcha miracle', 'choco berry', 'lychee tea', 'teh', 'tea', 'minuman', 'menu', 'fruity', 'manis', 'segar', 'creamy'],
    accessLevel: 'public',
    status: 'active',
    updatedBy: 'system-seed',
    createdAt: Date.now() - 86400000 * 5,
    updatedAt: Date.now() - 86400000 * 2,
  },
  {
    id: 'kb-pub-addon-kustom',
    title: 'Pilihan Level Es, Gula & Add-on Minuman',
    category: 'Produk & Harga',
    content:
      'Semua minuman kopi dan non-coffee bisa disesuaikan gratis untuk Level Es (Normal Ice, Less Ice, No Ice, atau Hot) dan Level Gula (Normal Sugar, Less Sugar, atau No Sugar). Tersedia juga Add-on berbayar: Extra Espresso Shot (+Rp 6.000), Ganti Oat Milk (+Rp 8.000), dan Syrup Aren / Vanilla (+Rp 5.000).',
    tags: ['addon', 'add-on', 'es', 'gula', 'less sugar', 'no sugar', 'hot', 'oat milk', 'susu oat', 'extra shot', 'syrup', 'vanilla', 'aren', 'topping', 'kustom'],
    accessLevel: 'public',
    status: 'active',
    updatedBy: 'system-seed',
    createdAt: Date.now() - 86400000 * 5,
    updatedAt: Date.now() - 86400000 * 2,
  },
  {
    id: 'kb-pub-single-origin-beans',
    title: 'Koleksi Single-Origin Beans KOJI SPACE',
    category: 'Produk & Harga',
    content:
      'Koleksi biji kopi Single-Origin (kemasan 200g / seduhan V60): (1) Arjuno, Jawa Timur — Arabika, 1.450 mdpl, Medium roast, notes sweet citrus, brown sugar, floral finish — paling fruity dan floral. (2) Gayo, Aceh — Arabika, 1.500 mdpl, Medium-Dark roast, notes dark cocoa, spice, syrupy body — bold dan manis gelap. (3) Dampit, Malang — Robusta, 800 mdpl, Medium-Dark roast, notes roasted almond, caramel, bold crema — nutty, creamy, kuat.',
    tags: ['beans', 'biji kopi', 'single origin', 'arabika', 'robusta', 'arjuno', 'gayo', 'dampit', 'v60', 'manual brew', 'roast', 'fruity', 'floral', 'nutty', 'creamy', 'bold', 'citrus', 'caramel', 'chocolate', 'notes', 'tasting notes', 'flavor'],
    accessLevel: 'public',
    status: 'active',
    updatedBy: 'system-seed',
    createdAt: Date.now() - 86400000 * 5,
    updatedAt: Date.now() - 86400000 * 2,
  },
  {
    id: 'kb-pub-layanan-order',
    title: 'Metode Pemesanan, Pembayaran & Pengantaran',
    category: 'Layanan',
    content:
      'Tersedia 3 metode pemesanan: Dine In (scan QR di meja tanpa antre), Takeaway (Pick Up at Bar atau Self Service), dan Delivery area Malang (biaya dasar Rp 6.000 + Rp 2.500/km, jarak maksimal 12 km). Metode pembayaran utama di aplikasi adalah QRIS. Untuk pesanan rame-rame tersedia fitur Group Order dan Paket Bundling Hemat.',
    tags: ['order', 'pesan', 'dine in', 'takeaway', 'delivery', 'ongkir', 'qris', 'bayar', 'pembayaran', 'group order', 'layanan', 'qr meja'],
    accessLevel: 'public',
    status: 'active',
    updatedBy: 'system-seed',
    createdAt: Date.now() - 86400000 * 5,
    updatedAt: Date.now() - 86400000 * 2,
  },
  {
    id: 'kb-pub-wifi-fasilitas',
    title: 'Fasilitas Ruang, Daftar Meja & Wi-Fi Pengunjung',
    category: 'Fasilitas',
    content:
      'Fasilitas KOJI SPACE meliputi Wi-Fi cepat gratis (SSID: KOJI_SPACE_FREE_WIFI), stopkontak di tiap meja, ruang Indoor AC sejuk, Outdoor Garden asri, area parkir luas, dan mushola bersih. Tersedia pilihan meja Indoor (A01 Meja Kerja 4 kursi, A02 Sofa Santai 4 kursi, A03 Long Table 6 kursi) dan Outdoor (B01 Garden Bench 4 kursi, B02 Teras Hijau 2 kursi, B03 Area Komunitas 6 kursi).',
    tags: ['wifi', 'wi-fi', 'internet', 'fasilitas', 'colokan', 'stopkontak', 'parkir', 'mushola', 'indoor', 'outdoor', 'nugas', 'kerja', 'laptop', 'meja', 'kursi'],
    accessLevel: 'public',
    status: 'active',
    updatedBy: 'system-seed',
    createdAt: Date.now() - 86400000 * 5,
    updatedAt: Date.now() - 86400000 * 2,
  },
  {
    id: 'kb-pub-komunitas-pilar',
    title: '4 Pilar Komunitas & Suasana KOJI SPACE',
    category: 'Informasi Umum',
    content:
      'KOJI SPACE berdiri di atas 4 pilar pengalaman: COFFEETALK (diskusi santai seputar kopi & kreativitas bersama komunitas Malang), CONNECT (ruang kolaborasi nyaman dengan Wi-Fi & colokan), FAMS (suasana hangat ramah keluarga & sahabat di Indoor maupun Outdoor Garden), dan KOJILISTEN™ (kurasi musik analog & playlist santai dari pagi hingga malam).',
    tags: ['komunitas', 'coffeetalk', 'connect', 'fams', 'kojilisten', 'musik', 'playlist', 'event', 'suasana', 'pilar'],
    accessLevel: 'public',
    status: 'active',
    updatedBy: 'system-seed',
    createdAt: Date.now() - 86400000 * 5,
    updatedAt: Date.now() - 86400000 * 2,
  },
  {
    id: 'kb-pub-daftar-member',
    title: 'Cara Daftar Akun My Koji (Gratis)',
    category: 'Membership',
    content:
      'Pendaftaran My Koji gratis dan aman menggunakan Akun Google (klik CONTINUE WITH GOOGLE). Nomor WhatsApp hanya diminta sebagai informasi profil opsional setelah verifikasi Google. Member baru langsung mendapatkan bonus +10 Poin Koji, akses pemesanan lengkap, klaim voucher (seperti Diskon Member Baru Rp 10.000), dan pencatatan stamp Habit Pass.',
    tags: ['daftar', 'registrasi', 'my koji', 'member', 'gabung', 'bonus', 'gratis', 'akun', 'google', 'login', 'signup'],
    accessLevel: 'public',
    status: 'active',
    updatedBy: 'system-seed',
    createdAt: Date.now() - 86400000 * 5,
    updatedAt: Date.now() - 86400000 * 2,
  },
  {
    id: 'kb-mem-poin-tier',
    title: 'Aturan Poin Koji & Benefit Tier Member',
    category: 'Loyalty & Reward',
    content:
      'Setiap transaksi member bernilai 1 Poin Koji per kelipatan belanja bersih Rp 5.000. Tingkat Tier dihitung dari lifetime poin: Seed (0+ poin): potongan Rp 3.000 min. order Rp 40.000; Brew (100+ poin): diskon 5% maks. Rp 10.000 (min. Rp 35.000); Roast (300+ poin): diskon 10% maks. Rp 20.000 (min. Rp 30.000); Reserve (600+ poin): diskon 15% maks. Rp 35.000 tanpa minimal belanja. Poin dapat ditukar voucher Rp 5.000 (10 poin), Rp 10.000 Welcome (20 poin, min. Rp 35.000), Rp 15.000 (25 poin), atau gratis 1 Orochi/Kopi Susu (40 poin).',
    tags: ['poin', 'tier', 'seed', 'brew', 'roast', 'reserve', 'diskon', 'voucher', 'tukar poin', 'benefit', 'loyalty', 'reward'],
    accessLevel: 'member',
    status: 'active',
    updatedBy: 'system-seed',
    createdAt: Date.now() - 86400000 * 4,
    updatedAt: Date.now() - 86400000 * 1,
  },
  {
    id: 'kb-mem-habit-pass',
    title: 'Habit Pass, Full Circle & Streak Mingguan',
    category: 'Loyalty & Reward',
    content:
      'Member dapat mengumpulkan stamp pada 3 sesi Habit Pass (maks. 1 stamp/hari): Kopag Pass (07.00–12.00, Rp 25.000 hemat 22%, Dine In & Takeaway), Daylight Pass (12.00–17.00, Rp 30.000 hemat 21%, Dine In & Takeaway), dan After Dark Pass (17.00–22.00, Rp 30.000 hemat 21%, Dine In Only). Jika ketiga pass selesai (masing-masing 5 kunjungan), member membuka hadiah KOJI Full Circle (+50 bonus poin & menu/merch terbatas). Streak Mingguan memberi bonus +15 Poin Koji saat aktif minimal 3 hari dalam seminggu.',
    tags: ['habit pass', 'kopag', 'daylight', 'after dark', 'full circle', 'stamp', 'streak', 'mingguan', 'reward', 'daypart'],
    accessLevel: 'member',
    status: 'active',
    updatedBy: 'system-seed',
    createdAt: Date.now() - 86400000 * 4,
    updatedAt: Date.now() - 86400000 * 1,
  },
  {
    id: 'kb-mem-referral-layanan',
    title: 'Program Referral & Layanan Meja Member',
    category: 'Layanan Member',
    content:
      'Bagikan kode referral My Koji ke teman. Saat teman mendaftar dan menyelesaikan transaksi pertama minimal Rp 25.000, pengundang mendapat +15 Poin Koji dan teman mendapat +10 Poin Koji (maks. 20 referral per member dalam jendela atribusi 14 hari). Saat Dine In, member dapat meminta air minum, tisu, gula/sedotan, alat makan, bill, atau memanggil barista langsung dari menu Layanan Meja.',
    tags: ['referral', 'kode', 'teman', 'layanan meja', 'panggil barista', 'air', 'tisu', 'bill', 'poin hilang'],
    accessLevel: 'member',
    status: 'active',
    updatedBy: 'system-seed',
    createdAt: Date.now() - 86400000 * 4,
    updatedAt: Date.now() - 86400000 * 1,
  },
  {
    id: 'kb-int-sop-shift',
    title: 'SOP Buka & Tutup Shift Bar / Kasir',
    category: 'SOP Internal',
    content:
      'Absensi wajib dilakukan melalui tab Tim & Toko → Absensi dalam radius 150 meter dari titik Griya Shanta. Saat buka shift (06.30 WIB): kalibrasi grinder & espresso Orochi, cek stok minimum bahan gudang (house blend min. 1.000g, fresh milk min. 3.000ml), dan aktifkan status toko Buka. Saat tutup shift (22.00 WIB): backflush mesin, rekonsiliasi laci kasir Cash vs QRIS, catat waste bahan di tab Gudang, dan simpan Shift Report.',
    tags: ['sop', 'shift', 'buka', 'tutup', 'absensi', 'radius', 'kasir', 'grinder', 'gudang', 'rekonsiliasi'],
    accessLevel: 'internal',
    status: 'active',
    updatedBy: 'system-seed',
    createdAt: Date.now() - 86400000 * 3,
    updatedAt: Date.now() - 86400000 * 1,
  },
  {
    id: 'kb-int-aturan-diskon-eskalasi',
    title: 'Kebijakan Guardrail Promo & Eskalasi Poin',
    category: 'Kebijakan Internal',
    content:
      'Penggabungan diskon bundle dengan benefit tier TIDAK diperbolehkan (allowDiscountStacking = false). Batas maksimal total diskon adalah 35% dari gross order dengan margin minimum 20%. Jika member komplain poin/stamp belum masuk setelah transaksi, staf kasir/barista dilarang mengubah poin manual tanpa izin; wajib ajukan Exception Request di Back Office agar ditinjau Owner/Manager. Refund QRIS wajib verifikasi referensi pembayaran dan alasan pembatalan.',
    tags: ['guardrail', 'diskon', 'stacking', 'margin', 'eskalasi', 'refund', 'exception', 'manager', 'owner', 'internal'],
    accessLevel: 'internal',
    status: 'active',
    updatedBy: 'system-seed',
    createdAt: Date.now() - 86400000 * 3,
    updatedAt: Date.now() - 86400000 * 1,
  },
  {
    id: 'kb-mem-reschedule-sla',
    title: 'Reschedule Booking, Perpanjangan & SLA Bantuan Member',
    category: 'Layanan Member',
    content:
      'Member dapat meminta reschedule atau perpanjangan reservasi meja/ruang minimal 2 jam sebelum waktu kedatangan melalui menu Layanan Meja atau Chat Barista. Untuk dukungan prioritas member, SLA respons Barista/CS adalah rata-rata 5–15 menit pada jam operasional (07.00 – 22.00 WIB). Jika kendala terkait transaksi QRIS atau poin belum masuk, sertakan kode pesanan agar tim dapat memverifikasi lebih cepat.',
    tags: ['reschedule', 'perpanjangan', 'booking', 'reservasi', 'sla', 'prioritas', 'bantuan', 'member', 'qris', 'tagihan', 'langganan'],
    accessLevel: 'member',
    status: 'active',
    updatedBy: 'system-seed',
    createdAt: Date.now() - 86400000 * 3,
    updatedAt: Date.now() - 86400000 * 1,
  },
  {
    id: 'kb-int-n8n-docker-ops',
    title: 'Otomasi n8n (QRIS) & Playbook Deployment Docker/VPS',
    category: 'SOP Internal',
    content:
      'Integrasi otomasi internal menggunakan webhook n8n yang dikonfigurasi melalui variabel server N8N_WEBHOOK_URL untuk menghubungkan notifikasi QRIS Gmail/WhatsApp ke pencatatan keuangan (Sure / Actual Budget / Google Sheets) dan pengingat langganan (Wallos). Deployment disarankan menggunakan container Docker di VPS dengan volume persisten untuk folder data/ serta backup harian terjadwal. Gunakan tab Ecosystem & Stack Hub di Back Office untuk katalog layanan dan template Docker Compose.',
    tags: ['n8n', 'webhook', 'qris', 'gmail', 'whatsapp', 'docker', 'vps', 'backup', 'deployment', 'wallos', 'sure', 'keuangan'],
    accessLevel: 'internal',
    status: 'active',
    updatedBy: 'system-seed',
    createdAt: Date.now() - 86400000 * 2,
    updatedAt: Date.now() - 86400000 * 1,
  },
];

function formatIDR(amount: number): string {
  const n = Math.round(Number(amount) || 0);
  return `Rp ${n.toLocaleString('id-ID')}`;
}

function getWibParts(ts: number): { dateKey: string; hour: number } {
  const d = new Date(ts + 7 * 60 * 60 * 1000);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return { dateKey: `${y}-${m}-${day}`, hour: d.getUTCHours() };
}

function detectIntent(question: string): 'orders_analytics' | 'recipe_costing' | 'kb' {
  const q = String(question || '').toLowerCase();

  const isRecipeIntent =
    /\b(analisa\s+resep|analisis\s+resep|hpp|cogs|modal|biaya\s+resep|biaya\s+produksi|costing|food\s*cost)\b/.test(q) ||
    (/\b(margin|keuntungan|profit)\b/.test(q) && /\b(resep|menu|porsi|cup|bahan|jual|produk|orochi|matcha|kopi|katsu)\b/.test(q)) ||
    (/\bresep\b/.test(q) && /\b(hitung|analisa|analisis|biaya|harga|alergen|modal|bahan|margin)\b/.test(q));

  if (isRecipeIntent) return 'recipe_costing';

  const isOrdersIntent =
    /\b(orderan\s+jam|cek\s+order|cek\s+orderan|rekap\s+order|total\s+order|jumlah\s+order|order\s+hari\s+ini|orderan\s+hari\s+ini|pesanan\s+hari\s+ini|peak\s*hour|jam\s+sibuk|jam\s+ramai|jam\s+rame|jam\s+berapa\s+ramai|omzet|omset|penjualan\s+hari\s+ini|item\s+terlaris|menu\s+terlaris|top\s+menu|paling\s+laku|transaksi\s+hari\s+ini)\b/.test(q) ||
    (/\border(an)?\b/.test(q) && /\b(hari\s+ini|jam\s+berapa|ramai|rame|sibuk|rekap|total|berapa|banyak|omzet|penjualan)\b/.test(q));

  if (isOrdersIntent) return 'orders_analytics';

  return 'kb';
}

function allowedLevelsForScope(scope: KnowledgeAccessLevel): KnowledgeAccessLevel[] {
  if (scope === 'internal') return ['public', 'member', 'internal'];
  if (scope === 'member') return ['public', 'member'];
  return ['public'];
}

function normalizeWords(text: string): string[] {
  return String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .map((t) => t.trim())
    .filter(Boolean);
}

function tokenizeQuery(text: string): string[] {
  return normalizeWords(text).filter((t) => t.length >= 2 && !INDONESIAN_STOPWORDS.has(t));
}

function isPureGreeting(text: string): boolean {
  const words = normalizeWords(text);
  if (words.length === 0 || words.length > 4) return false;
  return (
    words.every((w) => GREETING_WORDS.has(w) || INDONESIAN_STOPWORDS.has(w)) &&
    words.some((w) => GREETING_WORDS.has(w))
  );
}

function expandTokensWithSynonyms(tokens: string[]): { primary: string[]; expanded: Set<string> } {
  const expanded = new Set<string>();
  for (const token of tokens) {
    expanded.add(token);
    const group = SYNONYM_LOOKUP.get(token);
    if (group) {
      for (const syn of group) expanded.add(syn);
    }
  }
  return { primary: tokens, expanded };
}

function retrieveRelevantArticles(
  articles: KnowledgeArticle[],
  query: string,
  scope: KnowledgeAccessLevel,
  limit = 3,
  lastSourceIds?: string[]
): Array<{ article: KnowledgeArticle; score: number }> {
  const allowed = new Set(allowedLevelsForScope(scope));
  const candidates = articles.filter(
    (a) => a.status === 'active' && allowed.has(a.accessLevel)
  );
  if (candidates.length === 0) return [];

  const tokens = tokenizeQuery(query);
  if (tokens.length === 0) return [];
  const { primary, expanded } = expandTokensWithSynonyms(tokens);
  const queryLower = query.toLowerCase().trim();
  const contextSet = new Set((lastSourceIds || []).filter(Boolean));
  const isShortFollowUp = tokens.length <= 2 && contextSet.size > 0;

  const scored = candidates.map((article) => {
    const titleLower = article.title.toLowerCase();
    const categoryLower = article.category.toLowerCase();
    const tagsLower = article.tags.map((t) => t.toLowerCase());
    const contentLower = article.content.toLowerCase();
    let score = 0;
    let directHits = 0;

    if (queryLower.length >= 4) {
      if (titleLower.includes(queryLower)) { score += 18; directHits += 2; }
      if (contentLower.includes(queryLower)) { score += 10; directHits += 1; }
      if (tagsLower.some((t) => t.includes(queryLower))) { score += 14; directHits += 1; }
    }

    for (const token of primary) {
      let tokenMatched = false;
      if (titleLower.includes(token)) { score += 9; tokenMatched = true; }
      if (categoryLower.includes(token)) { score += 5; tokenMatched = true; }
      if (tagsLower.some((t) => t === token)) { score += 10; tokenMatched = true; }
      else if (tagsLower.some((t) => t.includes(token) || (token.length >= 4 && token.includes(t)))) { score += 6; tokenMatched = true; }
      if (contentLower.includes(token)) {
        const occurrences = contentLower.split(token).length - 1;
        score += Math.min(6, occurrences * 2);
        tokenMatched = true;
      }
      if (tokenMatched) directHits += 1;
    }

    if (directHits > 0) {
      for (const syn of expanded) {
        if (primary.includes(syn)) continue;
        if (titleLower.includes(syn)) score += 4;
        if (tagsLower.some((t) => t === syn || (syn.length >= 4 && t.includes(syn)))) score += 3;
        if (contentLower.includes(syn)) score += 1.5;
      }
      // Gently boost previous-turn article on short conversational follow-ups
      if (isShortFollowUp && contextSet.has(article.id)) {
        score += 5;
      }
    }

    return { article, score, directHits };
  });

  const minDirect = primary.length >= 4 ? 2 : 1;
  return scored
    .filter((s) => s.directHits >= minDirect && s.score >= 8)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(({ article, score }) => ({ article, score }));
}

function splitSentences(text: string): string[] {
  const cleaned = String(text || '').replace(/\s+/g, ' ').trim();
  if (!cleaned) return [];
  const SENTINEL = '§§DOT§§';
  const protectedText = cleaned.replace(
    /\b(No|Kec|Kel|Jl|Blk|Rp|Min|Maks|dsb|dll|dst|Dr|Mr|Ms)\./gi,
    `$1${SENTINEL}`
  );
  const parts = protectedText.split(/(?<=[.!?])\s+(?=[A-Z0-9(])/);
  return parts.map((p) => p.replaceAll(SENTINEL, '.').trim()).filter(Boolean);
}

function composeLocalGroundedAnswer(
  question: string,
  matched: Array<{ article: KnowledgeArticle; score: number }>,
  scope: KnowledgeAccessLevel
): { answer: string; usedSources: KnowledgeSourceRef[]; followUps: string[] } {
  const tokens = tokenizeQuery(question);
  const { expanded } = expandTokensWithSynonyms(tokens);

  // Pertanyaan bertipe flavor/kategori ("kopi paling fruity", "non coffee ada apa aja")
  // dijawab spesifik dari katalog menu rasa — bukan fallback generik.
  if (scope !== 'internal') {
    const flavorAnswer = composeFlavorCatalogAnswer(question);
    if (flavorAnswer) {
      const top = matched[0];
      return {
        answer: flavorAnswer,
        usedSources: top
          ? [
              {
                id: top.article.id,
                title: top.article.title,
                category: 'Knowledge Base',
                accessLevel: top.article.accessLevel,
              },
            ]
          : [],
        followUps: sanitizeFollowUpsForScope(
          ['Menu & harga?', 'Single origin beans?', 'Paket hemat?'],
          scope
        ),
      };
    }
  }

  const top = matched[0];
  const secondary =
    matched[1] && matched[1].score >= top.score * 0.65 && matched[1].score >= 10
      ? matched[1]
      : null;

  const chosen = secondary ? [top.article, secondary.article] : [top.article];
  const answerParts: string[] = [];

  // Use concise scannable cards when a single core article is matched cleanly
  if (!secondary && CURATED_SHORT_ANSWERS[top.article.id]) {
    const qLower = question.toLowerCase();
    // If user asked a specific sub-detail (e.g., "paket hemat", "meja"), extract targeted sentence instead of card
    const isSpecificMeja = top.article.id === 'kb-pub-wifi-fasilitas' && /\b(meja|kursi|sofa|a01|a02|a03|b01|b02|b03|kapasitas)\b/.test(qLower);
    const isSpecificKontak = top.article.id === 'kb-pub-lokasi-jam' && /\b(email|instagram|ig|@)\b/.test(qLower);
    const isSpecificVoucher = top.article.id === 'kb-mem-poin-tier' && /\b(voucher|tukar|redeem|gratis)\b/.test(qLower);
    if (!isSpecificMeja && !isSpecificKontak && !isSpecificVoucher) {
      const followUps = sanitizeFollowUpsForScope(
        FOLLOW_UP_MAP[top.article.id] || defaultFollowUpsForScope(scope),
        scope
      );
      return {
        answer: CURATED_SHORT_ANSWERS[top.article.id],
        usedSources: [
          {
            id: top.article.id,
            title: top.article.title,
            category: 'Knowledge Base',
            accessLevel: top.article.accessLevel,
          },
        ],
        followUps,
      };
    }
  }

  for (const article of chosen) {
    const sentences = splitSentences(article.content);
    if (sentences.length <= 2 && !secondary) {
      answerParts.push(article.content.trim());
      continue;
    }

    const scoredSentences = sentences.map((s, idx) => {
      const lower = s.toLowerCase();
      let sScore = idx === 0 ? 0.4 : 0;
      for (const tok of tokens) {
        if (lower.includes(tok)) sScore += 4;
      }
      for (const syn of expanded) {
        if (tokens.includes(syn)) continue;
        if (lower.includes(syn)) sScore += 1.2;
      }
      return { s, idx, sScore };
    });

    const maxTake = secondary ? 1 : 2;
    const picked = scoredSentences
      .filter((x) => x.sScore > 0)
      .sort((a, b) => b.sScore - a.sScore || a.idx - b.idx)
      .slice(0, maxTake)
      .sort((a, b) => a.idx - b.idx)
      .map((x) => x.s);

    if (picked.length > 0) {
      answerParts.push(picked.join(' '));
    } else if (sentences.length > 0) {
      answerParts.push(sentences.slice(0, maxTake).join(' '));
    }
  }

  const answer =
    answerParts.length > 1
      ? answerParts.map((part, i) => `• ${chosen[i].title}: ${part}`).join('\n\n')
      : answerParts[0] || top.article.content;

  const followUps = sanitizeFollowUpsForScope(
    FOLLOW_UP_MAP[top.article.id] || defaultFollowUpsForScope(scope),
    scope
  );

  return {
    answer: answer.trim(),
    usedSources: chosen.map((art) => ({
      id: art.id,
      title: art.title,
      category: 'Knowledge Base',
      accessLevel: art.accessLevel,
    })),
    followUps,
  };
}

function parseFaqImportText(
  rawText: string,
  defaults: { category: string; accessLevel: KnowledgeAccessLevel; status: KnowledgeStatus; actor: string }
): KnowledgeArticle[] {
  const text = String(rawText || '').trim();
  if (!text) return [];
  const now = Date.now();
  const results: KnowledgeArticle[] = [];

  const blocks = text
    .split(/\n\s*---+\s*\n|\n{2,}(?=(?:Q|Tanya|Pertanyaan)\s*[:.]|#{1,3}\s+)/i)
    .map((b) => b.trim())
    .filter(Boolean);

  for (const block of blocks) {
    const qaMatch = block.match(
      /^(?:Q|Tanya|Pertanyaan)\s*[:.]\s*(.+?)\n+(?:A|Jawab|Jawaban)\s*[:.]\s*([\s\S]+)$/i
    );
    const mdMatch = block.match(/^#{1,3}\s+(.+?)\n+([\s\S]+)$/);

    let title = '';
    let content = '';
    if (qaMatch) {
      title = qaMatch[1].trim();
      content = qaMatch[2].trim();
    } else if (mdMatch) {
      title = mdMatch[1].trim();
      content = mdMatch[2].trim();
    } else {
      const lines = block.split('\n').map((l) => l.trim()).filter(Boolean);
      if (lines.length >= 2) {
        title = lines[0].replace(/^[-*•\d.)\s]+/, '').trim();
        content = lines.slice(1).join(' ').trim();
      } else if (lines.length === 1 && lines[0].length > 15) {
        title = lines[0].slice(0, 72).trim();
        content = lines[0].trim();
      }
    }

    if (!title || !content) continue;
    const autoTags = Array.from(new Set(tokenizeQuery(title).slice(0, 6)));
    results.push({
      id: `kb-${now.toString(36)}-${crypto.randomBytes(3).toString('hex')}`,
      title: title.slice(0, 120),
      category: defaults.category || 'Umum',
      content: content.slice(0, 4000),
      tags: autoTags,
      accessLevel: defaults.accessLevel,
      status: defaults.status,
      createdBy: defaults.actor,
      updatedBy: defaults.actor,
      createdAt: now,
      updatedAt: now,
    });
  }

  return results.slice(0, 50);
}

const VALID_LEVELS = new Set<KnowledgeAccessLevel>(['public', 'member', 'internal']);
const VALID_STATUSES = new Set<KnowledgeStatus>(['active', 'draft']);

const askRateMap = new Map<string, { count: number; resetAt: number }>();
function checkRateLimit(key: string, maxRequests = 40, windowMs = 60_000): boolean {
  const now = Date.now();
  const entry = askRateMap.get(key);
  if (!entry || entry.resetAt <= now) {
    askRateMap.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (entry.count >= maxRequests) return false;
  entry.count += 1;
  return true;
}

export function registerKnowledgeStoreRoutes(
  app: Express,
  rootDir: string,
  resolveStaffCaller: (req: Request) => Promise<ResolvedStaffCaller | null>,
  verifyStaffCsrf: (req: Request) => boolean
): void {
  const ARTICLES_FILE = path.resolve(rootDir, 'data', 'knowledge-articles.json');
  const LOGS_FILE = path.resolve(rootDir, 'data', 'knowledge-logs.json');
  const HISTORY_FILE = path.resolve(rootDir, 'data', 'knowledge-history.json');
  const ORDERS_FILE = path.resolve(rootDir, 'data', 'ops-orders.json');
  const BACKOFFICE_FILE = path.resolve(rootDir, 'data', 'backoffice-state.json');

  async function readArticles(): Promise<KnowledgeArticle[]> {
    const existing = await readJsonSafe<KnowledgeArticle[] | null>(ARTICLES_FILE, null);
    if (!Array.isArray(existing)) {
      await writeJsonAtomic(ARTICLES_FILE, SEED_ARTICLES);
      return SEED_ARTICLES;
    }
    const existingIds = new Set(existing.map((a) => a.id));
    const missingSeeds = SEED_ARTICLES.filter((s) => !existingIds.has(s.id));
    if (missingSeeds.length > 0) {
      const merged = [...existing, ...missingSeeds];
      await writeJsonAtomic(ARTICLES_FILE, merged);
      return merged;
    }
    return existing;
  }

  async function writeArticles(list: KnowledgeArticle[]): Promise<void> {
    await writeJsonAtomic(ARTICLES_FILE, list);
  }

  async function readLogs(): Promise<KnowledgeQaLog[]> {
    const existing = await readJsonSafe<KnowledgeQaLog[]>(LOGS_FILE, []);
    return Array.isArray(existing) ? existing : [];
  }

  async function writeLogs(list: KnowledgeQaLog[]): Promise<void> {
    await writeJsonAtomic(LOGS_FILE, list.slice(0, 1000));
  }

  async function readHistory(): Promise<MemberHistoryStore> {
    const existing = await readJsonSafe<MemberHistoryStore>(HISTORY_FILE, {});
    return existing && typeof existing === 'object' ? existing : {};
  }

  async function writeHistory(map: MemberHistoryStore): Promise<void> {
    await writeJsonAtomic(HISTORY_FILE, map);
  }

  function isManagerOrOwner(caller: ResolvedStaffCaller | null): boolean {
    return Boolean(caller && (caller.role === 'owner' || caller.role === 'manager'));
  }

  /**
   * Local Orders Analytics Engine — reads real `data/ops-orders.json` (internal role only).
   */
  async function runOrdersAnalytics(question: string): Promise<{
    answer: string;
    answered: boolean;
    sources: KnowledgeSourceRef[];
  }> {
    const orders = await readJsonSafe<ServerOrderRecord[]>(ORDERS_FILE, []);
    const activeOrders = Array.isArray(orders)
      ? orders.filter((o) => o && o.status !== 'cancelled')
      : [];

    const sourceRef: KnowledgeSourceRef = {
      id: 'engine-orders-analytics',
      title: 'Orders Analytics',
      category: 'Orders Analytics',
      accessLevel: 'internal',
    };

    if (activeOrders.length === 0) {
      return {
        answer:
          'Data orderan di server masih kosong saat ini, jadi rekap jam sibuk, omzet, maupun item terlaris belum bisa dihitung. Silakan lakukan transaksi lewat Kasir/POS atau aplikasi dulu ya.',
        answered: false,
        sources: [sourceRef],
      };
    }

    const q = question.toLowerCase();
    const askTodayOnly = /\bhari\s+ini\b/.test(q);
    const todayKey = getWibParts(Date.now()).dateKey;

    const targetOrders = askTodayOnly
      ? activeOrders.filter((o) => getWibParts(Number(o.createdAt) || 0).dateKey === todayKey)
      : activeOrders;

    if (targetOrders.length === 0) {
      return {
        answer: `Belum ada orderan masuk hari ini (${todayKey} WIB). Total riwayat tercatat: ${activeOrders.length} transaksi. Coba tanya "rekap orderan & peak hour" untuk lihat seluruh data.`,
        answered: true,
        sources: [sourceRef],
      };
    }

    const hourBuckets = new Map<number, { count: number; revenue: number }>();
    const itemCounts = new Map<string, number>();
    let totalRevenue = 0;

    for (const o of targetOrders) {
      const ts = Number(o.createdAt) || Date.now();
      const { hour } = getWibParts(ts);
      const rev = Number(o.total) || 0;
      totalRevenue += rev;

      const cur = hourBuckets.get(hour) || { count: 0, revenue: 0 };
      cur.count += 1;
      cur.revenue += rev;
      hourBuckets.set(hour, cur);

      if (Array.isArray(o.items)) {
        for (const it of o.items) {
          const name = String(it?.name || '').trim();
          const qty = Number(it?.qty) || 1;
          if (!name) continue;
          itemCounts.set(name, (itemCounts.get(name) || 0) + qty);
        }
      }
    }

    const sortedHours = Array.from(hourBuckets.entries()).sort(
      (a, b) => b[1].count - a[1].count || b[1].revenue - a[1].revenue
    );
    const peak = sortedHours[0];
    const peakLabel = peak
      ? `${String(peak[0]).padStart(2, '0')}.00–${String((peak[0] + 1) % 24).padStart(2, '0')}.00 WIB (${peak[1].count} order)`
      : '-';

    const topItems = Array.from(itemCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([name, qty]) => `${name} (${qty}x)`)
      .join(', ');

    const scopeLabel = askTodayOnly ? `hari ini (${todayKey})` : 'seluruh data aktif';
    const hourPreview = sortedHours
      .slice(0, 3)
      .map(([h, v]) => `${String(h).padStart(2, '0')}:00 (${v.count})`)
      .join(' · ');

    const lines = [
      `Rekap orderan ${scopeLabel}: ${targetOrders.length} transaksi, omzet ${formatIDR(totalRevenue)}.`,
      `Peak hour: ${peakLabel}. Sebaran jam ramai: ${hourPreview}.`,
      topItems ? `Menu terlaris: ${topItems}.` : '',
    ].filter(Boolean);

    return {
      answer: lines.join('\n'),
      answered: true,
      sources: [sourceRef],
    };
  }

  /**
   * Local Recipe Costing / HPP Engine — reads real `data/backoffice-state.json` (internal role only).
   */
  async function runRecipeCosting(question: string): Promise<{
    answer: string;
    answered: boolean;
    sources: KnowledgeSourceRef[];
  }> {
    const state = await readJsonSafe<StoredBackofficeState>(BACKOFFICE_FILE, {});
    const recipes = Array.isArray(state?.recipes) ? state.recipes : [];
    const warehouse = Array.isArray(state?.warehouseItems) ? state.warehouseItems : [];

    const sourceRef: KnowledgeSourceRef = {
      id: 'engine-recipe-costing',
      title: 'Recipe Costing',
      category: 'Recipe Costing',
      accessLevel: 'internal',
    };

    if (recipes.length === 0) {
      return {
        answer:
          'Data resep & bahan di Back Office masih kosong saat ini, jadi analisa HPP dan margin belum bisa dihitung. Silakan simpan resep dulu di menu Menu & Gudang → Resep.',
        answered: false,
        sources: [sourceRef],
      };
    }

    const whMap = new Map<string, StoredWarehouseItem>();
    for (const item of warehouse) {
      if (item?.id) whMap.set(String(item.id), item);
    }

    const q = question.toLowerCase();
    const matchedRecipes = recipes.filter((r) => {
      const name = String(r?.productName || '').toLowerCase();
      return name && name.split(/\s+/).some((w) => w.length >= 4 && q.includes(w));
    });
    const targets = (matchedRecipes.length > 0 ? matchedRecipes : recipes).slice(0, 3);

    const summaries: string[] = [];
    for (const r of targets) {
      const name = String(r?.productName || r?.productId || 'Produk');
      const ingredients = Array.isArray(r?.ingredients) ? r.ingredients : [];
      let totalCost = 0;
      const allergenSet = new Set<string>();
      const missingCostNames: string[] = [];

      for (const ing of ingredients) {
        const wh = ing?.warehouseItemId ? whMap.get(String(ing.warehouseItemId)) : undefined;
        const unitCost = Number(wh?.costPerUnit ?? wh?.unitCost ?? 0);
        const qty = Number(ing?.qty) || 0;
        const label = String(ing?.itemName || wh?.name || ing?.warehouseItemId || '');
        if (!wh || unitCost <= 0) {
          if (label) missingCostNames.push(label);
        } else {
          totalCost += qty * unitCost;
        }
        const checkText = label.toLowerCase();
        for (const rule of ALLERGEN_RULES) {
          if (rule.keywords.some((kw) => checkText.includes(kw))) {
            allergenSet.add(rule.label);
          }
        }
      }

      const sellPrice =
        Number(r?.sellingPrice) ||
        (r?.productId ? KNOWN_MENU_PRICES[String(r.productId)] : 0) ||
        0;

      const hppPct = sellPrice > 0 ? ((totalCost / sellPrice) * 100).toFixed(1) : null;
      const marginRp = sellPrice > 0 ? sellPrice - totalCost : null;
      const marginPct = sellPrice > 0 ? (((sellPrice - totalCost) / sellPrice) * 100).toFixed(1) : null;
      const allergens = allergenSet.size > 0 ? Array.from(allergenSet).join(', ') : 'Tidak terdeteksi';

      const parts = [
        `• ${name}: HPP ${formatIDR(totalCost)}/porsi`,
        sellPrice > 0
          ? `(jual ${formatIDR(sellPrice)}, HPP ${hppPct}%, margin ${formatIDR(marginRp!)} / ${marginPct}%)`
          : '(harga jual belum terpetakan)',
        `· Alergen: ${allergens}.`,
        missingCostNames.length > 0 ? `Harga bahan belum lengkap: ${missingCostNames.join(', ')}.` : '',
      ].filter(Boolean);

      summaries.push(parts.join(' '));
    }

    return {
      answer: summaries.join('\n'),
      answered: true,
      sources: [sourceRef],
    };
  }

  async function lookupOrderStatusCard(
    orderCode: string,
    scope: KnowledgeAccessLevel
  ): Promise<{
    answer: string;
    orderStatus: KnowledgeOrderStatusCard | null;
    answered: boolean;
  }> {
    const orders = await readJsonSafe<ServerOrderRecord[]>(ORDERS_FILE, []);
    const list = Array.isArray(orders) ? orders : [];
    const target = orderCode.toUpperCase();
    const match = list.find((o) => {
      if (!o) return false;
      const num = String((o as unknown as Record<string, unknown>).orderNumber || '').toUpperCase();
      const id = String(o.id || '').toUpperCase();
      return num === target || id === target || num.endsWith(target) || id.endsWith(target);
    });

    if (!match) {
      return {
        answer: `Kode pesanan \`${target}\` belum ditemukan di data aktif kami. Pastikan kode yang dimasukkan benar atau hubungi tim Barista/CS via WhatsApp.`,
        orderStatus: null,
        answered: false,
      };
    }

    const raw = match as unknown as Record<string, unknown>;
    const displayNum = String(raw.orderNumber || match.id || target);
    const statusKey = String(match.status || 'pending').toLowerCase();
    const statusLabel = ORDER_STATUS_LABELS[statusKey] || match.status || 'Diproses';
    const serviceMode = String(raw.serviceMode || raw.fulfillment || 'Dine In');
    const tableNumber = raw.tableNumber ? String(raw.tableNumber) : undefined;
    const itemCount = Array.isArray(match.items)
      ? match.items.reduce((sum, it) => sum + (Number(it?.qty) || 1), 0)
      : undefined;

    const card: KnowledgeOrderStatusCard = {
      orderNumber: displayNum,
      status: statusKey,
      statusLabel,
      serviceMode,
      tableNumber: scope === 'public' ? undefined : tableNumber,
      itemCount,
      total: scope === 'internal' ? Number(match.total) || undefined : undefined,
      updatedAt: Number(raw.updatedAt || match.createdAt) || undefined,
    };

    const modeHint = tableNumber && scope !== 'public' ? ` · Meja ${tableNumber}` : '';
    return {
      answer: `Status pesanan **${displayNum}**: **${statusLabel}** (${serviceMode}${modeHint}).`,
      orderStatus: card,
      answered: true,
    };
  }

  async function tryGeminiGroundedAnswer(
    question: string,
    matched: Array<{ article: KnowledgeArticle; score: number }>,
    scope: KnowledgeAccessLevel
  ): Promise<{
    answer: string;
    usedSources: KnowledgeSourceRef[];
    foundInContext: boolean;
  } | null> {
    const ai = getServerGeminiClient();
    if (!ai || matched.length === 0) return null;

    const contextBlock = matched
      .map(
        ({ article }) =>
          `[ID: ${article.id}]\nJudul: ${article.title}\nKategori: ${article.category}\nIsi: ${article.content}`
      )
      .join('\n\n---\n\n');

    const systemInstruction =
      'Kamu adalah KOJI Assist untuk KOJI SPACE Malang. ' +
      'Jawab pertanyaan pengguna dalam Bahasa Indonesia yang natural, ramah, padat, langsung ke inti (maksimal 2–4 kalimat atau bullet singkat). ' +
      'JANGAN selalu mengawali jawaban dengan kata "Halo" pada pertanyaan biasa. ' +
      'ATURAN ANTI-HALUSINASI: Jawab HANYA berdasarkan artikel Knowledge Base yang diberikan. ' +
      'Jika jawaban tidak ditemukan di artikel yang diberikan, set foundInContext=false, usedArticleIds=[], dan sampaikan dengan jujur bahwa info belum tersedia tanpa mengarang.';

    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: `KONTEKS KNOWLEDGE BASE (${scope}):\n${contextBlock}\n\nPERTANYAAN PENGGUNA:\n${question}`,
        system_instruction: systemInstruction,
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              foundInContext: { type: 'boolean' },
              answer: { type: 'string' },
              usedArticleIds: {
                type: 'array',
                items: { type: 'string' },
              },
            },
            required: ['foundInContext', 'answer', 'usedArticleIds'],
          },
        },
      });

      const rawText = interaction.output_text?.trim();
      if (!rawText) return null;
      const parsed = JSON.parse(rawText) as {
        foundInContext?: boolean;
        answer?: string;
        usedArticleIds?: string[];
      };

      const allowedMap = new Map(matched.map(({ article }) => [article.id, article]));
      const validIds = Array.isArray(parsed.usedArticleIds)
        ? parsed.usedArticleIds.filter((id) => allowedMap.has(String(id)))
        : [];
      const usedSources: KnowledgeSourceRef[] = validIds.map((id) => {
        const art = allowedMap.get(String(id))!;
        return {
          id: art.id,
          title: art.title,
          category: 'Knowledge Base',
          accessLevel: art.accessLevel,
        };
      });

      const finalAnswer = String(parsed.answer || '').trim();
      if (!finalAnswer) return null;
      return {
        foundInContext: Boolean(parsed.foundInContext),
        answer: finalAnswer,
        usedSources:
          usedSources.length > 0 && parsed.foundInContext
            ? usedSources
            : parsed.foundInContext
            ? [
                {
                  id: matched[0].article.id,
                  title: matched[0].article.title,
                  category: 'Knowledge Base',
                  accessLevel: matched[0].article.accessLevel,
                },
              ]
            : [],
      };
    } catch {
      return null;
    }
  }

  async function runGroundedQa(params: {
    question: string;
    scope: KnowledgeAccessLevel;
    area: KnowledgeArea;
    actorType: 'guest' | 'member' | 'staff';
    actorId?: string;
    actorName?: string;
    persistLog: boolean;
    lastSourceIds?: string[];
  }): Promise<{
    answer: string;
    answered: boolean;
    sources: KnowledgeSourceRef[];
    followUps: string[];
    typingDelayMs: number;
    orderStatus: KnowledgeOrderStatusCard | null;
    engine: 'gemini' | 'local';
    logId?: string;
  }> {
    if (isPureGreeting(params.question)) {
      const scopeHint =
        params.scope === 'internal'
          ? 'menu, loyalty member, rekap orderan, HPP resep, atau SOP internal'
          : params.scope === 'member'
          ? 'Poin Koji, benefit tier, Habit Pass, referral, atau menu'
          : 'menu, jam buka, lokasi, Wi-Fi, atau cara daftar My Koji';
      const greeting = `Halo Koji People! 👋 Mau tanya soal ${scopeHint}?`;
      return {
        answer: greeting,
        answered: true,
        sources: [],
        followUps: defaultFollowUpsForScope(params.scope),
        typingDelayMs: 650,
        orderStatus: null,
        engine: 'local',
      };
    }

    // ---- INTENT ROUTER (runs before static KB fallback) ----
    const intent = detectIntent(params.question);
    let answer = FALLBACK_CS_MESSAGE;
    let answered = false;
    let usedSources: KnowledgeSourceRef[] = [];
    let followUps: string[] = defaultFollowUpsForScope(params.scope);
    let orderStatus: KnowledgeOrderStatusCard | null = null;
    let engine: 'gemini' | 'local' = 'local';

    if (intent === 'orders_analytics') {
      if (params.scope !== 'internal') {
        answer =
          'Rekap orderan, omzet, dan jam sibuk hanya bisa diakses tim internal melalui Back Office. Aku tetap bisa bantu info menu, lokasi, atau jam buka kalau kamu perlu.';
        answered = true;
        usedSources = [];
        followUps = sanitizeFollowUpsForScope(['Menu & harga?', 'Lokasi & jam buka?'], params.scope);
      } else {
        const res = await runOrdersAnalytics(params.question);
        answer = res.answer;
        answered = res.answered;
        usedSources = res.sources;
        followUps = sanitizeFollowUpsForScope(FOLLOW_UP_MAP['engine-orders-analytics'], params.scope);
      }
    } else if (intent === 'recipe_costing') {
      if (params.scope !== 'internal') {
        answer =
          'Analisa resep, HPP, dan margin bersifat internal khusus Back Office. Kalau kamu mau cek harga jual menu atau pilihan add-on, silakan tanya aja.';
        answered = true;
        usedSources = [];
        followUps = sanitizeFollowUpsForScope(['Menu & harga?', 'Oat milk / less sugar?'], params.scope);
      } else {
        const res = await runRecipeCosting(params.question);
        answer = res.answer;
        answered = res.answered;
        usedSources = res.sources;
        followUps = sanitizeFollowUpsForScope(FOLLOW_UP_MAP['engine-recipe-costing'], params.scope);
      }
    } else if (params.scope === 'public' && isMemberOnlyTeaserQuestion(params.question)) {
      // Polite non-leaky teaser when public guests ask about member-only perks
      answer =
        'Detail benefit tier, Habit Pass, dan kode referral tersedia khusus setelah kamu masuk ke akun My Koji (daftar gratis ~10 detik). Mau cek cara daftarnya?';
      answered = true;
      usedSources = [];
      followUps = ['Cara daftar?', 'Menu & harga?', 'Lokasi & jam buka?'];
    } else {
      const orderCode = extractOrderCode(params.question);
      if (orderCode) {
        const lookup = await lookupOrderStatusCard(orderCode, params.scope);
        answer = lookup.answer;
        answered = lookup.answered;
        orderStatus = lookup.orderStatus;
        usedSources = [];
        followUps = sanitizeFollowUpsForScope(['Lokasi & jam buka?', 'Menu & harga?'], params.scope);
      } else {
        const articles = await readArticles();
        const matched = retrieveRelevantArticles(
          articles,
          params.question,
          params.scope,
          3,
          params.lastSourceIds
        );
        if (matched.length > 0) {
          const geminiRes = await tryGeminiGroundedAnswer(params.question, matched, params.scope);
          if (geminiRes) {
            engine = 'gemini';
            if (geminiRes.foundInContext) {
              answer = geminiRes.answer;
              usedSources = geminiRes.usedSources;
              answered = true;
              followUps = sanitizeFollowUpsForScope(
                FOLLOW_UP_MAP[geminiRes.usedSources[0]?.id || matched[0].article.id] ||
                  defaultFollowUpsForScope(params.scope),
                params.scope
              );
            } else {
              const fb = buildFallbackResponse(params.question, params.scope);
              answer = geminiRes.answer || fb.answer;
              followUps = fb.followUps;
              usedSources = [];
              answered = false;
            }
          } else {
            const composed = composeLocalGroundedAnswer(params.question, matched, params.scope);
            answer = composed.answer;
            usedSources = composed.usedSources;
            followUps = composed.followUps;
            answered = true;
          }
        } else if (
          params.scope !== 'internal' &&
          composeFlavorCatalogAnswer(params.question)
        ) {
          // Retrieval KB gagal, tapi pertanyaan masih bisa dijawab dari katalog menu rasa.
          const flavorAnswer = composeFlavorCatalogAnswer(params.question) as string;
          answer = flavorAnswer;
          usedSources = [];
          followUps = sanitizeFollowUpsForScope(
            ['Menu & harga?', 'Single origin beans?', 'Paket hemat?'],
            params.scope
          );
          answered = true;
        } else {
          const fb = buildFallbackResponse(params.question, params.scope);
          answer = fb.answer;
          followUps = fb.followUps;
          answered = false;
        }
      }
    }

    // ---- DUAL-LAYER ZERO-LEAK SANITIZER ----
    const sanitized = sanitizeOutputForScope(answer, usedSources, params.scope);
    answer = sanitized.answer;
    usedSources = sanitized.sources;
    if (sanitized.redacted) {
      followUps = defaultFollowUpsForScope(params.scope);
      orderStatus = null;
    }

    let logId: string | undefined;
    if (params.persistLog) {
      logId = `klog-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`;
      const newLog: KnowledgeQaLog = {
        id: logId,
        question: params.question.slice(0, 500),
        answer: answer.slice(0, 2000),
        answered,
        area: params.area,
        accessScope: params.scope,
        actorType: params.actorType,
        actorId: params.actorId,
        actorName: params.actorName,
        sources: usedSources,
        feedback: null,
        resolved: answered,
        createdAt: Date.now(),
      };
      const logs = await readLogs();
      logs.unshift(newLog);
      await writeLogs(logs);
      broadcastLiveEvent('knowledge:log_created', { id: logId, answered, area: params.area });
    }

    return {
      answer,
      answered,
      sources: usedSources,
      followUps,
      typingDelayMs: computeTypingDelayMs(answer),
      orderStatus,
      engine,
      logId,
    };
  }

  // ---- PUBLIC / MEMBER / STAFF Q&A (100% Local Engine, No API Key Required) ----
  app.post('/api/knowledge/ask', async (req: Request, res: Response) => {
    const clientIp = req.ip || 'unknown';
    if (!checkRateLimit(clientIp, 40, 60_000)) {
      res.status(429).json({ error: 'Terlalu banyak pertanyaan. Mohon tunggu sebentar.' });
      return;
    }

    const question = String(req.body?.question || '').trim().slice(0, 500);
    if (!question || question.length < 2) {
      res.status(400).json({ error: 'Pertanyaan tidak boleh kosong.' });
      return;
    }

    const requestedArea = String(req.body?.area || 'landing').trim();
    const staffCaller = await resolveStaffCaller(req);
    const memberToken = resolveMemberTokenFromRequest(req);

    // Strictly derive access scope from verified server-side session — NEVER trust client role/scope
    let accessScope: KnowledgeAccessLevel = 'public';
    let actorType: 'guest' | 'member' | 'staff' = 'guest';
    let actorId: string | undefined;
    let actorName: string | undefined;
    let area: KnowledgeArea = 'landing';

    if (requestedArea === 'backoffice' && staffCaller) {
      if (!verifyStaffCsrf(req)) {
        res.status(403).json({ error: 'Permintaan tidak valid.' });
        return;
      }
      accessScope = 'internal';
      actorType = 'staff';
      actorId = staffCaller.account.id;
      actorName = staffCaller.account.name || staffCaller.email;
      area = 'backoffice';
    } else if (memberToken) {
      if (!verifyMemberCsrf(req)) {
        res.status(403).json({ error: 'Permintaan tidak valid.' });
        return;
      }
      accessScope = 'member';
      actorType = 'member';
      actorId = memberToken.sub;
      actorName = memberToken.memberCode;
      area = requestedArea === 'landing' ? 'landing' : 'member';
    } else if (staffCaller) {
      if (!verifyStaffCsrf(req)) {
        res.status(403).json({ error: 'Permintaan tidak valid.' });
        return;
      }
      accessScope = 'internal';
      actorType = 'staff';
      actorId = staffCaller.account.id;
      actorName = staffCaller.account.name || staffCaller.email;
      area = requestedArea === 'member' ? 'member' : 'landing';
    }

    const lastSourceIds = Array.isArray(req.body?.lastSourceIds)
      ? req.body.lastSourceIds.map((id: unknown) => String(id).trim()).filter(Boolean).slice(0, 4)
      : undefined;

    const result = await runGroundedQa({
      question,
      scope: accessScope,
      area,
      actorType,
      actorId,
      actorName,
      persistLog: true,
      lastSourceIds,
    });

    let memberMessages: MemberKnowledgeMessage[] | undefined;
    if (memberToken && area === 'member') {
      const now = Date.now();
      const historyMap = await readHistory();
      const list = Array.isArray(historyMap[memberToken.sub]) ? historyMap[memberToken.sub] : [];
      const userMsg: MemberKnowledgeMessage = {
        id: `km-u-${now.toString(36)}-${crypto.randomBytes(2).toString('hex')}`,
        role: 'user',
        text: question,
        createdAt: now,
      };
      const aiMsg: MemberKnowledgeMessage = {
        id: `km-a-${(now + 1).toString(36)}-${crypto.randomBytes(2).toString('hex')}`,
        role: 'assistant',
        text: result.answer,
        answered: result.answered,
        sources: result.sources,
        followUps: result.followUps,
        logId: result.logId,
        feedback: null,
        createdAt: now + 1,
      };
      const nextList = [...list, userMsg, aiMsg].slice(-80);
      historyMap[memberToken.sub] = nextList;
      await writeHistory(historyMap);
      memberMessages = nextList;
    }

    res.json({
      answer: result.answer,
      answered: result.answered,
      sources: result.sources,
      followUps: result.followUps,
      typingDelayMs: result.typingDelayMs,
      orderStatus: result.orderStatus,
      engine: result.engine,
      accessScope,
      logId: result.logId,
      history: memberMessages,
    });
  });

  // ---- MEMBER PERSISTENT HISTORY ----
  app.get('/api/knowledge/history', async (req: Request, res: Response) => {
    const memberToken = resolveMemberTokenFromRequest(req);
    if (!memberToken) {
      res.json({ messages: [], authenticated: false });
      return;
    }
    const historyMap = await readHistory();
    const list = Array.isArray(historyMap[memberToken.sub]) ? historyMap[memberToken.sub] : [];
    res.json({ messages: list, authenticated: true });
  });

  app.delete('/api/knowledge/history', async (req: Request, res: Response) => {
    if (!verifyMemberCsrf(req)) {
      res.status(403).json({ error: 'Permintaan tidak valid.' });
      return;
    }
    const memberToken = resolveMemberTokenFromRequest(req);
    if (!memberToken) {
      res.status(401).json({ error: 'Login member diperlukan.' });
      return;
    }
    const historyMap = await readHistory();
    delete historyMap[memberToken.sub];
    await writeHistory(historyMap);
    res.json({ ok: true });
  });

  // ---- FEEDBACK (Membantu / Belum Membantu) ----
  app.post('/api/knowledge/logs/:id/feedback', async (req: Request, res: Response) => {
    if (!verifyMemberCsrf(req)) {
      res.status(403).json({ error: 'Permintaan tidak valid.' });
      return;
    }
    const logId = String(req.params.id || '').trim();
    const rawFeedback = String(req.body?.feedback || '').trim();
    if (rawFeedback !== 'helpful' && rawFeedback !== 'unhelpful') {
      res.status(400).json({ error: 'Nilai umpan balik harus helpful atau unhelpful.' });
      return;
    }

    const memberToken = resolveMemberTokenFromRequest(req);
    const staffCaller = await resolveStaffCaller(req);
    if (!memberToken && !staffCaller) {
      res.status(401).json({ error: 'Login diperlukan untuk memberi umpan balik.' });
      return;
    }

    const logs = await readLogs();
    const idx = logs.findIndex((l) => l.id === logId);
    if (idx === -1) {
      res.status(404).json({ error: 'Log pertanyaan tidak ditemukan.' });
      return;
    }
    const log = logs[idx];
    if (memberToken && !staffCaller && log.actorId && log.actorId !== memberToken.sub) {
      res.status(403).json({ error: 'Tidak dapat mengubah umpan balik milik akun lain.' });
      return;
    }

    log.feedback = rawFeedback;
    if (rawFeedback === 'unhelpful') {
      log.resolved = false;
    }
    logs[idx] = log;
    await writeLogs(logs);

    if (memberToken) {
      const historyMap = await readHistory();
      const list = historyMap[memberToken.sub];
      if (Array.isArray(list)) {
        historyMap[memberToken.sub] = list.map((m) =>
          m.logId === logId ? { ...m, feedback: rawFeedback } : m
        );
        await writeHistory(historyMap);
      }
    }

    broadcastLiveEvent('knowledge:log_updated', { id: logId, feedback: rawFeedback });
    res.json({ ok: true, log });
  });

  // ---- BACK OFFICE: KNOWLEDGE BASE CRUD ----
  app.get('/api/knowledge/articles', async (req: Request, res: Response) => {
    const caller = await resolveStaffCaller(req);
    if (!caller) {
      res.status(401).json({ error: 'Login staf diperlukan.' });
      return;
    }
    const q = String(req.query.q || '').trim().toLowerCase();
    const category = String(req.query.category || '').trim();
    const accessLevel = String(req.query.accessLevel || '').trim();
    const status = String(req.query.status || '').trim();

    let list = await readArticles();
    if (q) {
      list = list.filter(
        (a) =>
          a.title.toLowerCase().includes(q) ||
          a.content.toLowerCase().includes(q) ||
          a.category.toLowerCase().includes(q) ||
          a.tags.some((t) => t.toLowerCase().includes(q))
      );
    }
    if (category && category !== 'all') {
      list = list.filter((a) => a.category === category);
    }
    if (VALID_LEVELS.has(accessLevel as KnowledgeAccessLevel)) {
      list = list.filter((a) => a.accessLevel === accessLevel);
    }
    if (VALID_STATUSES.has(status as KnowledgeStatus)) {
      list = list.filter((a) => a.status === status);
    }

    list.sort((a, b) => b.updatedAt - a.updatedAt);
    res.json({ articles: list });
  });

  app.post('/api/knowledge/articles', async (req: Request, res: Response) => {
    const caller = await resolveStaffCaller(req);
    if (!isManagerOrOwner(caller)) {
      res.status(403).json({ error: 'Hanya Owner atau Manager yang dapat menambah artikel Knowledge Base.' });
      return;
    }
    if (!verifyStaffCsrf(req)) {
      res.status(403).json({ error: 'Permintaan tidak valid.' });
      return;
    }

    const title = String(req.body?.title || '').trim().slice(0, 140);
    const category = String(req.body?.category || 'Umum').trim().slice(0, 60) || 'Umum';
    const content = String(req.body?.content || '').trim().slice(0, 6000);
    const rawTags = req.body?.tags;
    const tags = Array.isArray(rawTags)
      ? rawTags.map((t) => String(t).trim().toLowerCase()).filter(Boolean).slice(0, 20)
      : String(rawTags || '')
          .split(',')
          .map((t) => t.trim().toLowerCase())
          .filter(Boolean)
          .slice(0, 20);
    const accessLevel: KnowledgeAccessLevel = VALID_LEVELS.has(req.body?.accessLevel)
      ? req.body.accessLevel
      : 'public';
    const status: KnowledgeStatus = VALID_STATUSES.has(req.body?.status)
      ? req.body.status
      : 'active';

    if (!title || !content) {
      res.status(400).json({ error: 'Judul dan isi artikel wajib diisi.' });
      return;
    }

    const now = Date.now();
    const article: KnowledgeArticle = {
      id: `kb-${now.toString(36)}-${crypto.randomBytes(3).toString('hex')}`,
      title,
      category,
      content,
      tags,
      accessLevel,
      status,
      createdBy: caller!.email,
      updatedBy: caller!.email,
      createdAt: now,
      updatedAt: now,
    };

    const list = await readArticles();
    list.unshift(article);
    await writeArticles(list);
    broadcastLiveEvent('knowledge:updated', { action: 'created', id: article.id });
    res.status(201).json({ article });
  });

  app.put('/api/knowledge/articles/:id', async (req: Request, res: Response) => {
    const caller = await resolveStaffCaller(req);
    if (!isManagerOrOwner(caller)) {
      res.status(403).json({ error: 'Hanya Owner atau Manager yang dapat mengedit artikel Knowledge Base.' });
      return;
    }
    if (!verifyStaffCsrf(req)) {
      res.status(403).json({ error: 'Permintaan tidak valid.' });
      return;
    }

    const id = String(req.params.id || '').trim();
    const list = await readArticles();
    const idx = list.findIndex((a) => a.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Artikel tidak ditemukan.' });
      return;
    }

    const current = list[idx];
    const title = req.body?.title !== undefined ? String(req.body.title).trim().slice(0, 140) : current.title;
    const category = req.body?.category !== undefined ? String(req.body.category).trim().slice(0, 60) || 'Umum' : current.category;
    const content = req.body?.content !== undefined ? String(req.body.content).trim().slice(0, 6000) : current.content;
    let tags = current.tags;
    if (req.body?.tags !== undefined) {
      tags = Array.isArray(req.body.tags)
        ? req.body.tags.map((t: unknown) => String(t).trim().toLowerCase()).filter(Boolean).slice(0, 20)
        : String(req.body.tags || '')
            .split(',')
            .map((t) => t.trim().toLowerCase())
            .filter(Boolean)
            .slice(0, 20);
    }
    const accessLevel: KnowledgeAccessLevel = VALID_LEVELS.has(req.body?.accessLevel)
      ? req.body.accessLevel
      : current.accessLevel;
    const status: KnowledgeStatus = VALID_STATUSES.has(req.body?.status)
      ? req.body.status
      : current.status;

    if (!title || !content) {
      res.status(400).json({ error: 'Judul dan isi artikel wajib diisi.' });
      return;
    }

    const updated: KnowledgeArticle = {
      ...current,
      title,
      category,
      content,
      tags,
      accessLevel,
      status,
      updatedBy: caller!.email,
      updatedAt: Date.now(),
    };
    list[idx] = updated;
    await writeArticles(list);
    broadcastLiveEvent('knowledge:updated', { action: 'updated', id: updated.id });
    res.json({ article: updated });
  });

  app.delete('/api/knowledge/articles/:id', async (req: Request, res: Response) => {
    const caller = await resolveStaffCaller(req);
    if (!isManagerOrOwner(caller)) {
      res.status(403).json({ error: 'Hanya Owner atau Manager yang dapat menghapus artikel Knowledge Base.' });
      return;
    }
    if (!verifyStaffCsrf(req)) {
      res.status(403).json({ error: 'Permintaan tidak valid.' });
      return;
    }

    const id = String(req.params.id || '').trim();
    const list = await readArticles();
    const next = list.filter((a) => a.id !== id);
    if (next.length === list.length) {
      res.status(404).json({ error: 'Artikel tidak ditemukan.' });
      return;
    }
    await writeArticles(next);
    broadcastLiveEvent('knowledge:updated', { action: 'deleted', id });
    res.json({ ok: true });
  });

  app.post('/api/knowledge/articles/import', async (req: Request, res: Response) => {
    const caller = await resolveStaffCaller(req);
    if (!isManagerOrOwner(caller)) {
      res.status(403).json({ error: 'Hanya Owner atau Manager yang dapat mengimpor Knowledge Base.' });
      return;
    }
    if (!verifyStaffCsrf(req)) {
      res.status(403).json({ error: 'Permintaan tidak valid.' });
      return;
    }

    const rawText = String(req.body?.text || '').slice(0, 60000);
    const category = String(req.body?.category || 'FAQ Impor').trim().slice(0, 60) || 'FAQ Impor';
    const accessLevel: KnowledgeAccessLevel = VALID_LEVELS.has(req.body?.accessLevel)
      ? req.body.accessLevel
      : 'public';
    const status: KnowledgeStatus = VALID_STATUSES.has(req.body?.status)
      ? req.body.status
      : 'active';

    const parsed = parseFaqImportText(rawText, {
      category,
      accessLevel,
      status,
      actor: caller!.email,
    });
    if (parsed.length === 0) {
      res.status(400).json({
        error: 'Format impor belum dikenali. Gunakan pasangan "Q: ... / A: ..." atau pisahkan blok dengan "---".',
      });
      return;
    }

    const existing = await readArticles();
    await writeArticles([...parsed, ...existing]);
    broadcastLiveEvent('knowledge:updated', { action: 'imported', count: parsed.length });
    res.status(201).json({ importedCount: parsed.length, articles: parsed });
  });

  // ---- BACK OFFICE: LOGS & ANALYTICS ----
  app.get('/api/knowledge/logs', async (req: Request, res: Response) => {
    const caller = await resolveStaffCaller(req);
    if (!isManagerOrOwner(caller)) {
      res.status(403).json({ error: 'Hanya Owner atau Manager yang dapat melihat log tanya jawab.' });
      return;
    }
    const filter = String(req.query.filter || 'all').trim();
    const allLogs = await readLogs();

    const stats = {
      total: allLogs.length,
      answered: allLogs.filter((l) => l.answered).length,
      unanswered: allLogs.filter((l) => !l.answered).length,
      helpful: allLogs.filter((l) => l.feedback === 'helpful').length,
      unhelpful: allLogs.filter((l) => l.feedback === 'unhelpful').length,
    };

    let filtered = allLogs;
    if (filter === 'unanswered') {
      filtered = allLogs.filter((l) => !l.answered);
    } else if (filter === 'negative') {
      filtered = allLogs.filter((l) => l.feedback === 'unhelpful');
    } else if (filter === 'attention') {
      filtered = allLogs.filter((l) => !l.answered || l.feedback === 'unhelpful');
    }

    res.json({ logs: filtered.slice(0, 200), stats });
  });

  app.post('/api/knowledge/logs/:id/resolve', async (req: Request, res: Response) => {
    const caller = await resolveStaffCaller(req);
    if (!isManagerOrOwner(caller)) {
      res.status(403).json({ error: 'Hanya Owner atau Manager yang dapat menandai log selesai.' });
      return;
    }
    if (!verifyStaffCsrf(req)) {
      res.status(403).json({ error: 'Permintaan tidak valid.' });
      return;
    }
    const id = String(req.params.id || '').trim();
    const logs = await readLogs();
    const idx = logs.findIndex((l) => l.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Log tidak ditemukan.' });
      return;
    }
    logs[idx] = {
      ...logs[idx],
      resolved: true,
      resolvedArticleId: req.body?.articleId ? String(req.body.articleId).slice(0, 80) : logs[idx].resolvedArticleId,
    };
    await writeLogs(logs);
    res.json({ ok: true, log: logs[idx] });
  });

  // ---- BACK OFFICE: SANDBOX PREVIEW ----
  app.post('/api/knowledge/sandbox', async (req: Request, res: Response) => {
    const caller = await resolveStaffCaller(req);
    if (!caller) {
      res.status(401).json({ error: 'Login staf diperlukan untuk menggunakan Sandbox Q&A.' });
      return;
    }
    if (!verifyStaffCsrf(req)) {
      res.status(403).json({ error: 'Permintaan tidak valid.' });
      return;
    }

    const question = String(req.body?.question || '').trim().slice(0, 500);
    if (!question) {
      res.status(400).json({ error: 'Pertanyaan uji coba tidak boleh kosong.' });
      return;
    }
    const simulatedScope: KnowledgeAccessLevel = VALID_LEVELS.has(req.body?.simulatedScope)
      ? req.body.simulatedScope
      : 'public';

    const result = await runGroundedQa({
      question,
      scope: simulatedScope,
      area: 'sandbox',
      actorType: 'staff',
      actorId: caller.account.id,
      actorName: caller.account.name || caller.email,
      persistLog: false,
    });

    res.json({
      answer: result.answer,
      answered: result.answered,
      sources: result.sources,
      followUps: result.followUps,
      typingDelayMs: result.typingDelayMs,
      orderStatus: result.orderStatus,
      engine: result.engine,
      simulatedScope,
    });
  });

  // ---- PUBLIC / MEMBER READ-ONLY GUIDE ----
  app.get('/api/knowledge/guide', async (req: Request, res: Response) => {
    const staffCaller = await resolveStaffCaller(req);
    const memberToken = resolveMemberTokenFromRequest(req);
    const accessScope: KnowledgeAccessLevel = staffCaller || memberToken ? 'member' : 'public';
    const allowed = new Set(allowedLevelsForScope(accessScope));
    const q = String(req.query.q || '').trim().toLowerCase();

    const list = (await readArticles())
      .filter((a) => a.status === 'active' && allowed.has(a.accessLevel))
      .filter((a) => {
        if (!q) return true;
        return (
          a.title.toLowerCase().includes(q) ||
          a.category.toLowerCase().includes(q) ||
          a.content.toLowerCase().includes(q) ||
          a.tags.some((t) => t.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => a.accessLevel.localeCompare(b.accessLevel) || b.updatedAt - a.updatedAt);

    res.json({ articles: list, accessScope });
  });

  // ---- BACK OFFICE: ECOSYSTEM & STACK HUB STATUS ----
  app.get('/api/knowledge/ecosystem/status', async (req: Request, res: Response) => {
    const caller = await resolveStaffCaller(req);
    if (!caller) {
      res.status(401).json({ error: 'Login staf diperlukan.' });
      return;
    }
    const [articles, logs, orders] = await Promise.all([
      readArticles(),
      readLogs(),
      readJsonSafe<ServerOrderRecord[]>(ORDERS_FILE, []),
    ]);
    res.json({
      geminiConfigured: Boolean((process.env.GEMINI_API_KEY || '').trim()),
      n8nConfigured: Boolean((process.env.N8N_WEBHOOK_URL || '').trim()),
      ordersCount: Array.isArray(orders) ? orders.filter((o) => o && o.status !== 'cancelled').length : 0,
      articlesCount: articles.length,
      unansweredCount: logs.filter((l) => !l.answered).length,
    });
  });

  // ---- BACK OFFICE: SSRF-SAFE n8n WEBHOOK TEST ----
  app.post('/api/knowledge/ecosystem/n8n-test', async (req: Request, res: Response) => {
    const caller = await resolveStaffCaller(req);
    if (!isManagerOrOwner(caller)) {
      res.status(403).json({ error: 'Hanya Owner atau Manager yang dapat menguji webhook n8n.' });
      return;
    }
    if (!verifyStaffCsrf(req)) {
      res.status(403).json({ error: 'Permintaan tidak valid.' });
      return;
    }

    const rawUrl = (process.env.N8N_WEBHOOK_URL || '').trim();
    if (!rawUrl) {
      res.status(400).json({ error: 'N8N_WEBHOOK_URL belum dikonfigurasi di Settings > Secrets server.' });
      return;
    }
    const safeUrl = isSafeExternalWebhookUrl(rawUrl);
    if (!safeUrl) {
      res.status(400).json({ error: 'URL webhook n8n harus berupa alamat http/https publik yang valid.' });
      return;
    }

    const eventName = String(req.body?.event || 'koji.ecosystem.ping').trim().slice(0, 64);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 7000);
    try {
      const response = await fetch(safeUrl.toString(), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          event: eventName,
          source: 'koji-space-backoffice',
          actor: caller!.email,
          timestamp: new Date().toISOString(),
        }),
        signal: controller.signal,
      });
      res.json({
        ok: response.ok,
        status: response.status,
        message: response.ok
          ? `Webhook n8n merespons HTTP ${response.status}.`
          : `Webhook n8n mengembalikan status HTTP ${response.status}.`,
      });
    } catch {
      res.status(502).json({ error: 'Tidak dapat terhubung ke endpoint webhook n8n.' });
    } finally {
      clearTimeout(timer);
    }
  });
}
