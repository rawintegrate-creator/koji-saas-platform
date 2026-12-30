import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  ChevronRight,
  Clock,
  Compass,
  Gift,
  Heart,
  Home,
  LayoutGrid,
  MapPin,
  Menu,
  MessageCircle,
  Minus,
  Plus,
  Radio,
  Search,
  Send,
  ShoppingBag,
  Store,
  Tag,
  Trash2,
  Truck,
  User,
  Utensils,
  X,
} from 'lucide-react';
import { InteractiveDeliveryMap } from './InteractiveDeliveryMap';

type FulfillmentMode = 'dine_in' | 'takeaway' | 'pickup' | 'delivery' | 'scheduled' | 'preorder';
type PaymentProvider = 'cash' | 'manual_transfer' | 'qris' | 'gateway_sandbox' | 'gateway_live';

interface Product {
  id: string;
  name: string;
  category: string;
  description: string;
  image?: string;
  priceIdr: number;
  isCurrentlyAvailable: boolean;
  optionGroups: Array<{
    id: string;
    name: string;
    required: boolean;
    maxSelect: number;
    choices: Array<{ id: string; label: string; priceDeltaIdr: number }>;
  }>;
}

interface StorefrontPayload {
  tenant: { id: string; slug: string; name: string };
  storefront: {
    branding: {
      brandName: string;
      tagline: string;
      primaryColor: string;
      logoUrl?: string;
      bannerUrl?: string;
      cuisineCategory: string;
      city: string;
      area: string;
      address: string;
      phone?: string;
    };
    seo: { metaTitle: string; metaDescription: string };
    openingHours: {
      forceClosed: boolean;
      days: Record<string, { open: string; close: string; closed: boolean }>;
    };
    sections: Array<{ id: string; type: string; enabled: boolean; title: string; subtitle?: string; ctaLabel?: string; body?: string }>;
    commerceSettings: {
      guestCheckoutEnabled: boolean;
      enabledModes: FulfillmentMode[];
      enabledPaymentMethods: PaymentProvider[];
      taxRatePct: number;
      serviceFeePct: number;
      minOrderIdr: number;
      manualBankInfo?: string;
      qrisImageUrl?: string;
    };
  };
  isOpenNow: boolean;
  catalog: Product[];
  categories: string[];
  deliveryZones: Array<{ id: string; name: string; feeIdr: number; minOrderIdr: number; etaMinutes: number }>;
  promotions: Array<{ code: string; title: string; discountType: string; discountValue: number; minOrderIdr: number }>;
}

const idr = (v: number) => `Rp ${Math.round(v || 0).toLocaleString('id-ID')}`;
const WEEKDAY_ORDER = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;
const PAYMENT_LABELS: Record<PaymentProvider, string> = {
  qris: 'QRIS',
  cash: 'Cash',
  manual_transfer: 'Manual Transfer',
  gateway_sandbox: 'Gateway Sandbox',
  gateway_live: 'Online Payment',
};

export default function TenantStorefrontApp({
  slug,
  onNavigate,
}: {
  slug: string;
  onNavigate?: (path: string) => void;
}) {
  const [data, setData] = useState<StorefrontPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeCategory, setActiveCategory] = useState('All');
  const [search, setSearch] = useState('');

  // Guest session id scoped strictly per tenant slug
  const guestSession = useMemo(() => {
    const key = `koji_guest_${slug}`;
    let cur = '';
    try {
      cur = localStorage.getItem(key) || '';
      if (!cur) {
        cur = `gst-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
        localStorage.setItem(key, cur);
      }
    } catch {
      cur = `gst-${Date.now().toString(36)}`;
    }
    return cur;
  }, [slug]);

  const [cart, setCart] = useState<any | null>(null);
  const [cartToken, setCartToken] = useState<string>(() => {
    try { return localStorage.getItem(`koji_cart_tok_${slug}`) || ''; } catch { return ''; }
  });
  const [trackingToken, setTrackingToken] = useState<string>('');
  const [cartOpen, setCartOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [orderModeOpen, setOrderModeOpen] = useState(false);
  const [voucherModalOpen, setVoucherModalOpen] = useState(false);
  const [tableCodeInput, setTableCodeInput] = useState('T-01');
  const [pickupTiming, setPickupTiming] = useState('Now (±15 min)');
  const [view, setView] = useState<'store' | 'checkout' | 'tracking' | 'account'>('store');
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [selectedChoices, setSelectedChoices] = useState<string[]>([]);
  const [itemNote, setItemNote] = useState('');
  const [itemQty, setItemQty] = useState(1);
  const [voucherInput, setVoucherInput] = useState('');
  const [toast, setToast] = useState<string | null>(null);

  // Checkout state
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [deliveryPin, setDeliveryPin] = useState<{ lat: number; lng: number } | null>(null);
  const [paymentProvider, setPaymentProvider] = useState<PaymentProvider>('qris');
  const [checkoutBusy, setCheckoutBusy] = useState(false);

  // Tracking & Chat state
  const [activeOrder, setActiveOrder] = useState<any | null>(null);
  const [activePayment, setActivePayment] = useState<any | null>(null);
  const [chatMessages, setChatMessages] = useState<any[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [chatOpen, setChatOpen] = useState(false);
  const [orderSseLive, setOrderSseLive] = useState(false);
  const [unreadChatCount, setUnreadChatCount] = useState(0);

  // Customer Account state
  const [favorites, setFavorites] = useState<string[]>([]);
  const [addresses, setAddresses] = useState<any[]>([]);
  const [orderHistory, setOrderHistory] = useState<any[]>([]);
  const [loyaltyPoints, setLoyaltyPoints] = useState<number>(0);
  const [loyaltyEnabled, setLoyaltyEnabled] = useState<boolean>(true);
  const [feedbackRating, setFeedbackRating] = useState<number>(5);
  const [feedbackComment, setFeedbackComment] = useState<string>('');
  const [submittedFeedback, setSubmittedFeedback] = useState<any | null>(null);
  const [newAddrLabel, setNewAddrLabel] = useState('Home');
  const [newAddrText, setNewAddrText] = useState('');

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3200);
  };

  const tenantHeaders = useMemo(
    () => ({
      'Content-Type': 'application/json',
      'X-Requested-With': 'XMLHttpRequest',
      'X-Koji-Tenant-Slug': slug,
      ...(cartToken ? { 'X-Cart-Token': cartToken } : {}),
      ...(trackingToken ? { 'X-Tracking-Token': trackingToken } : {}),
      'X-Guest-Session': guestSession,
    }),
    [slug, guestSession, cartToken, trackingToken]
  );

  const loadStorefront = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/public/storefront/${encodeURIComponent(slug)}`);
      const body = await res.json().catch(() => null);
      if (!res.ok) throw new Error(body?.error || 'Storefront unavailable.');
      setData(body);
      if (body.storefront?.seo?.metaTitle) document.title = body.storefront.seo.metaTitle;
      const firstPay = body.storefront?.commerceSettings?.enabledPaymentMethods?.[0];
      if (firstPay) setPaymentProvider(firstPay);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [slug]);

  const loadAccount = useCallback(async () => {
    try {
      const res = await fetch(`/api/commerce/account/profile?slug=${encodeURIComponent(slug)}`, {
        headers: tenantHeaders,
      });
      if (!res.ok) return;
      const body = await res.json();
      setFavorites(Array.isArray(body.favorites) ? body.favorites : []);
      setAddresses(Array.isArray(body.addresses) ? body.addresses : []);
      setOrderHistory(Array.isArray(body.orders) ? body.orders : []);
      setLoyaltyPoints(Number(body.loyaltyPoints || 0));
      setLoyaltyEnabled(body.loyaltyEnabled !== false);
    } catch {
      // ignore
    }
  }, [slug, tenantHeaders]);

  const ensureCart = useCallback(async () => {
    if (cart?.id && cart?.status === 'active' && cartToken) return { cart, token: cartToken };
    const savedKey = `koji_cart_${slug}`;
    const savedTokKey = `koji_cart_tok_${slug}`;
    let savedId = '';
    let savedTok = cartToken;
    try {
      savedId = localStorage.getItem(savedKey) || '';
      savedTok = savedTok || localStorage.getItem(savedTokKey) || '';
    } catch {
      // ignore
    }
    if (savedId && savedTok) {
      const res = await fetch(`/api/commerce/carts/${savedId}?slug=${encodeURIComponent(slug)}`, {
        headers: { ...tenantHeaders, 'X-Cart-Token': savedTok },
      });
      if (res.ok) {
        const body = await res.json();
        if (body.cart?.status === 'active') {
          setCart(body.cart);
          setCartToken(savedTok);
          return { cart: body.cart, token: savedTok };
        }
      }
    }
    const createdRes = await fetch(`/api/commerce/carts?slug=${encodeURIComponent(slug)}`, {
      method: 'POST',
      headers: tenantHeaders,
      body: JSON.stringify({ fulfillmentMode: 'takeaway' }),
    });
    const createdBody = await createdRes.json();
    if (!createdRes.ok) throw new Error(createdBody?.error || 'Could not create cart.');
    const newTok = createdBody.cartToken || createdBody.cart?.sessionToken || '';
    setCart(createdBody.cart);
    setCartToken(newTok);
    try {
      localStorage.setItem(savedKey, createdBody.cart.id);
      localStorage.setItem(savedTokKey, newTok);
    } catch {
      // ignore
    }
    return { cart: createdBody.cart, token: newTok };
  }, [cart, cartToken, slug, tenantHeaders]);

  useEffect(() => {
    void loadStorefront();
    void loadAccount();
  }, [loadStorefront, loadAccount]);

  const refreshOrder = useCallback(
    async (orderRef: string) => {
      const res = await fetch(`/api/commerce/orders/${encodeURIComponent(orderRef)}?slug=${encodeURIComponent(slug)}`, {
        headers: tenantHeaders,
      });
      if (res.ok) {
        const body = await res.json();
        setActiveOrder(body.order);
        setActivePayment(body.payment);
        setSubmittedFeedback(body.feedback || null);
      }
    },
    [slug, tenantHeaders]
  );

  const loadChat = useCallback(
    async (order: any) => {
      if (!order) return;
      const res = await fetch(
        `/api/chat/${encodeURIComponent(order.orderId)}/messages?orderNumber=${encodeURIComponent(order.orderNumber)}`,
        { headers: tenantHeaders }
      );
      if (res.ok) {
        const body = await res.json();
        setChatMessages(Array.isArray(body.messages) ? body.messages : []);
      }
    },
    [tenantHeaders]
  );

  // Realtime per-order SSE subscription (order status + live chat auto-push)
  useEffect(() => {
    if (
      typeof window === 'undefined' ||
      typeof EventSource === 'undefined' ||
      !activeOrder?.orderNumber ||
      !trackingToken
    ) {
      setOrderSseLive(false);
      return;
    }
    const streamUrl = `/api/commerce/orders/${encodeURIComponent(activeOrder.orderNumber)}/stream?slug=${encodeURIComponent(slug)}&trackingToken=${encodeURIComponent(trackingToken)}`;
    const es = new EventSource(streamUrl);

    es.addEventListener('connected', () => setOrderSseLive(true));
    es.addEventListener('orders:updated', () => {
      void refreshOrder(activeOrder.orderNumber);
    });
    es.addEventListener('chat:message', () => {
      void loadChat(activeOrder);
      if (!chatOpen) {
        setUnreadChatCount((c) => c + 1);
      }
    });
    es.addEventListener('chat:read', () => {
      void loadChat(activeOrder);
    });
    es.onerror = () => setOrderSseLive(false);

    return () => {
      es.close();
      setOrderSseLive(false);
    };
  }, [activeOrder?.orderId, activeOrder?.orderNumber, trackingToken, slug, refreshOrder, loadChat, chatOpen]);

  const handleAddToCart = async (product: Product, choiceIds: string[] = [], qty = 1, note = '') => {
    try {
      const { cart: c, token } = await ensureCart();
      const res = await fetch(`/api/commerce/carts/${c.id}/items?slug=${encodeURIComponent(slug)}`, {
        method: 'POST',
        headers: { ...tenantHeaders, 'X-Cart-Token': token },
        body: JSON.stringify({ productId: product.id, quantity: qty, selectedChoiceIds: choiceIds, note }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body?.error || 'Failed to add item.');
      setCart(body.cart);
      setSelectedProduct(null);
      setSelectedChoices([]);
      setItemNote('');
      setItemQty(1);
      showToast(`Added ${product.name} to cart`);
    } catch (err) {
      showToast((err as Error).message);
    }
  };

  const handleUpdateQty = async (itemId: string, quantity: number) => {
    if (!cart) return;
    const res = await fetch(`/api/commerce/carts/${cart.id}/items/${itemId}?slug=${encodeURIComponent(slug)}`, {
      method: 'PATCH',
      headers: tenantHeaders,
      body: JSON.stringify({ quantity }),
    });
    const body = await res.json();
    if (res.ok) setCart(body.cart);
  };

  const handleApplyVoucher = async (code: string) => {
    if (!cart) return;
    const res = await fetch(`/api/commerce/carts/${cart.id}/voucher?slug=${encodeURIComponent(slug)}`, {
      method: 'POST',
      headers: tenantHeaders,
      body: JSON.stringify({ code }),
    });
    const body = await res.json();
    if (body.cart) setCart(body.cart);
    if (!res.ok) showToast(body?.error || 'Invalid voucher');
    else showToast('Voucher applied');
  };

  const handleUpdateFulfillment = async (mode: FulfillmentMode, zoneId?: string | null, tableCode?: string | null) => {
    const ensured = cart?.id ? { cart, token: cartToken } : await ensureCart();
    const res = await fetch(`/api/commerce/carts/${ensured.cart.id}/fulfillment?slug=${encodeURIComponent(slug)}`, {
      method: 'PATCH',
      headers: { ...tenantHeaders, 'X-Cart-Token': ensured.token },
      body: JSON.stringify({
        fulfillmentMode: mode,
        deliveryZoneId: zoneId,
        ...(tableCode !== undefined ? { tableCode } : {}),
      }),
    });
    const body = await res.json();
    if (res.ok) setCart(body.cart);
    else showToast(body?.error || 'Could not update order mode');
  };

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cart) return;
    setCheckoutBusy(true);
    try {
      const res = await fetch(`/api/commerce/carts/${cart.id}/checkout?slug=${encodeURIComponent(slug)}`, {
        method: 'POST',
        headers: tenantHeaders,
        body: JSON.stringify({
          customerName,
          customerPhone,
          deliveryAddress,
          paymentProvider,
        }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body?.error || 'Checkout failed.');
      setActiveOrder(body.order);
      setActivePayment(body.payment);
      const tTok = body.trackingToken || body.order?.trackingToken || '';
      setTrackingToken(tTok);
      setCart(null);
      setCartToken('');
      try {
        localStorage.removeItem(`koji_cart_${slug}`);
        localStorage.removeItem(`koji_cart_tok_${slug}`);
      } catch {
        // ignore
      }
      setView('tracking');
      void loadChat(body.order);
      void loadAccount();
      showToast(`Order ${body.order.orderNumber} created`);
    } catch (err) {
      showToast((err as Error).message);
    } finally {
      setCheckoutBusy(false);
    }
  };

  const handleSandboxPay = async (action: 'confirm' | 'fail' | 'expire') => {
    if (!activePayment) return;
    const res = await fetch(`/api/commerce/payments/${activePayment.id}/sandbox-action?slug=${encodeURIComponent(slug)}`, {
      method: 'POST',
      headers: tenantHeaders,
      body: JSON.stringify({ action }),
    });
    const body = await res.json();
    if (res.ok) {
      setActivePayment(body.payment);
      setActiveOrder(body.order);
      showToast(`SANDBOX: Payment ${body.payment.status}`);
    } else {
      showToast(body?.error || 'Action failed');
    }
  };

  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeOrder || !chatInput.trim()) return;
    const res = await fetch(`/api/chat/${encodeURIComponent(activeOrder.orderId)}/messages`, {
      method: 'POST',
      headers: {
        ...tenantHeaders,
        'x-order-number': activeOrder.orderNumber,
      },
      body: JSON.stringify({
        senderRole: 'customer',
        senderName: activeOrder.customerName,
        senderUid: guestSession,
        orderNumber: activeOrder.orderNumber,
        text: chatInput.trim(),
      }),
    });
    if (res.ok) {
      setChatInput('');
      void loadChat(activeOrder);
    } else {
      const errBody = await res.json().catch(() => null);
      showToast(errBody?.error || 'Could not send chat message.');
    }
  };

  const handleToggleFav = async (productId: string) => {
    const res = await fetch(`/api/commerce/account/favorites/toggle?slug=${encodeURIComponent(slug)}`, {
      method: 'POST',
      headers: tenantHeaders,
      body: JSON.stringify({ productId }),
    });
    if (res.ok) {
      const body = await res.json();
      setFavorites(body.favorites || []);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F7F6F2] p-6 sm:p-10 space-y-6 animate-pulse">
        <div className="h-12 bg-white rounded-2xl border border-[#E3E5E8] max-w-6xl mx-auto" />
        <div className="h-64 bg-[#ECEDE9] rounded-3xl max-w-6xl mx-auto" />
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 max-w-6xl mx-auto">
          {[1, 2, 3].map((k) => <div key={k} className="h-44 bg-white rounded-2xl border border-[#E3E5E8]" />)}
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen bg-[#F7F6F2] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-[#E3E5E8] rounded-3xl p-8 text-center space-y-4">
          <Store className="w-10 h-10 text-[#E85B19] mx-auto" />
          <h1 className="text-xl font-extrabold text-[#181B1D]">Storefront Unavailable</h1>
          <p className="text-sm text-[#64676D]">{error || 'This store could not be loaded.'}</p>
          <button
            type="button"
            onClick={() => (onNavigate ? onNavigate('/discover') : window.location.assign('/discover'))}
            className="px-5 h-10 rounded-xl bg-[#181B1D] text-white text-xs font-bold cursor-pointer"
          >
            Browse Stores
          </button>
        </div>
      </div>
    );
  }

  const sf = data.storefront;
  const brandColor = sf.branding.primaryColor || '#E85B19';
  const filteredCatalog = data.catalog.filter((p) => {
    if (activeCategory !== 'All' && p.category !== activeCategory) return false;
    if (search.trim() && !`${p.name} ${p.description} ${p.category}`.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  });
  const cartCount = cart?.items?.reduce((s: number, i: any) => s + i.quantity, 0) || 0;

  const currentMode: FulfillmentMode = (cart?.fulfillmentMode as FulfillmentMode) || sf.commerceSettings.enabledModes[0] || 'takeaway';
  const activeDeliveryZone = data.deliveryZones.find((z) => z.id === cart?.deliveryZoneId) || data.deliveryZones[0] || null;

  return (
    <div className="min-h-screen bg-[#F7F6F2] text-[#181B1D] font-sans pb-28 lg:pb-16">
      {/* Desktop & Mobile Handcrafted Sticky Glass Header (koji-space navigation pattern) */}
      <header className="sticky top-0 z-30 bg-white/92 backdrop-blur-md border-b border-[#E3E5E8]">
        <div className="max-w-6xl mx-auto px-4 sm:px-8 h-16 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => setView('store')}
            className="flex items-center gap-2.5 min-w-0 cursor-pointer shrink-0"
          >
            <span
              className="w-9 h-9 rounded-xl text-white flex items-center justify-center font-extrabold text-sm shrink-0 shadow-xs"
              style={{ backgroundColor: brandColor }}
            >
              {sf.branding.brandName.slice(0, 1).toUpperCase()}
            </span>
            <div className="text-left min-w-0">
              <p className="text-sm font-extrabold truncate">{sf.branding.brandName}</p>
              <p className="text-[10px] font-semibold text-[#64676D] flex items-center gap-1">
                <span className={`w-1.5 h-1.5 rounded-full ${data.isOpenNow ? 'bg-emerald-500' : 'bg-neutral-400'}`} />
                {data.isOpenNow ? 'Open Now' : 'Closed'}
                {sf.branding.city ? ` · ${sf.branding.city}` : ''}
              </p>
            </div>
          </button>

          {/* Desktop Center Navigation Tabs with Signature Active Underline */}
          <nav aria-label="Storefront Navigation" className="hidden lg:flex items-center gap-6 text-sm font-medium text-[#64676D]">
            {[
              { id: 'home', label: 'Home', active: view === 'store', onClick: () => setView('store') },
              {
                id: 'menu',
                label: 'Menu',
                active: false,
                onClick: () => {
                  setView('store');
                  setTimeout(() => document.getElementById('menu-catalog')?.scrollIntoView({ behavior: 'smooth' }), 60);
                },
              },
              { id: 'mode', label: 'Order Mode & Map', active: orderModeOpen, onClick: () => setOrderModeOpen(true) },
              {
                id: 'track',
                label: 'Track',
                active: view === 'tracking',
                onClick: () => (activeOrder ? setView('tracking') : setView('account')),
              },
              {
                id: 'account',
                label: 'My Account',
                active: view === 'account',
                onClick: () => {
                  setView('account');
                  void loadAccount();
                },
              },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={item.onClick}
                className={`relative py-1 whitespace-nowrap transition-colors cursor-pointer ${
                  item.active ? 'text-[#181B1D] font-bold' : 'hover:text-[#181B1D]'
                }`}
              >
                {item.label}
                {item.active && (
                  <span
                    className="absolute left-0 right-0 -bottom-0.5 h-0.5 rounded-full"
                    style={{ backgroundColor: brandColor }}
                  />
                )}
              </button>
            ))}
          </nav>

          {/* Right Actions: Account, Cart Pill, Sidebar Drawer Button */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setOrderModeOpen(true)}
              className="hidden sm:inline-flex items-center gap-1.5 h-9 px-3 rounded-full border border-[#E3E5E8] bg-[#F7F6F2] hover:border-[#E85B19] text-xs font-bold cursor-pointer"
            >
              {currentMode === 'delivery' ? (
                <Truck className="w-3.5 h-3.5 text-[#E85B19]" />
              ) : (
                <Utensils className="w-3.5 h-3.5 text-[#E85B19]" />
              )}
              <span className="capitalize">{currentMode.replace('_', ' ')}</span>
            </button>
            <button
              type="button"
              onClick={() => setCartOpen(true)}
              className="inline-flex items-center gap-2 h-9 px-3.5 rounded-full text-white text-xs font-bold cursor-pointer shadow-xs"
              style={{ backgroundColor: brandColor }}
            >
              <ShoppingBag className="w-4 h-4" />
              <span>Cart</span>
              <span className="px-1.5 py-0.5 rounded-full bg-white/25 tabular-nums text-[11px]">{cartCount}</span>
            </button>
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="inline-flex items-center justify-center w-9 h-9 rounded-full border border-[#E3E5E8] bg-white hover:bg-[#F7F6F2] cursor-pointer"
              aria-label="Open Store Menu Drawer"
            >
              <Menu className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Persistent Fulfillment Mode & Delivery Map Quick Bar (inspired by CartCheckoutView) */}
      {view === 'store' && (
        <div className="max-w-6xl mx-auto px-4 sm:px-8 pt-4">
          <div className="px-4 py-2.5 rounded-2xl bg-white border border-[#E3E5E8] flex items-center justify-between gap-3 shadow-2xs">
            <div className="flex items-center gap-2.5 min-w-0">
              <span
                className="w-7 h-7 rounded-xl flex items-center justify-center shrink-0"
                style={{ backgroundColor: '#FFF1E8', color: brandColor }}
              >
                {currentMode === 'delivery' ? <Truck className="w-3.5 h-3.5" /> : <MapPin className="w-3.5 h-3.5" />}
              </span>
              <p className="text-xs sm:text-sm font-semibold truncate">
                {currentMode === 'delivery'
                  ? `Delivery · ${deliveryAddress || activeDeliveryZone?.name || 'Drop map pin to calculate delivery'}`
                  : currentMode === 'dine_in'
                    ? `Dine-In · Table ${cart?.tableCode || tableCodeInput}`
                    : `${currentMode === 'pickup' ? 'Pickup' : 'Takeaway'} · ${pickupTiming}`}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setOrderModeOpen(true)}
              className="text-xs font-extrabold whitespace-nowrap shrink-0 cursor-pointer hover:underline"
              style={{ color: brandColor }}
            >
              Change Mode / Map
            </button>
          </div>
        </div>
      )}

      {toast && (
        <div className="fixed bottom-20 lg:bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-full bg-[#181B1D] text-white text-xs font-semibold shadow-lg">
          {toast}
        </div>
      )}

      {/* MAIN STOREFRONT VIEW */}
      {view === 'store' && (
        <main className="max-w-6xl mx-auto px-4 sm:px-8 py-6 space-y-8">
          {sf.sections.filter((s) => s.enabled).map((sec) => {
            if (sec.type === 'hero') {
              return (
                <section
                  key={sec.id}
                  className="rounded-3xl overflow-hidden text-white p-8 sm:p-12 relative"
                  style={{
                    background: sf.branding.bannerUrl
                      ? `linear-gradient(120deg, rgba(24,27,29,0.85), rgba(24,27,29,0.4)), url(${sf.branding.bannerUrl}) center/cover`
                      : `linear-gradient(135deg, ${brandColor} 0%, #181B1D 85%)`,
                  }}
                >
                  <div className="max-w-xl space-y-3">
                    <span className="inline-flex px-3 py-1 rounded-full bg-white/15 text-[11px] font-bold uppercase tracking-wider">
                      {sf.branding.cuisineCategory}
                    </span>
                    <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight leading-tight">
                      {sec.title || sf.branding.brandName}
                    </h1>
                    <p className="text-sm sm:text-base text-white/85">{sec.subtitle || sf.branding.tagline}</p>
                    <a
                      href="#menu-catalog"
                      className="inline-flex items-center gap-2 mt-2 px-5 h-11 rounded-xl bg-white text-[#181B1D] text-sm font-bold hover:bg-[#F7F6F2]"
                    >
                      {sec.ctaLabel || 'Order Now'}
                    </a>
                  </div>
                </section>
              );
            }

            if (sec.type === 'promotions' && data.promotions.length > 0) {
              return (
                <section key={sec.id} className="space-y-3">
                  <h2 className="text-xl font-extrabold">{sec.title}</h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {data.promotions.map((p) => (
                      <div key={p.code} className="bg-white border border-[#E3E5E8] rounded-2xl p-4 flex items-center justify-between gap-3">
                        <div className="space-y-0.5">
                          <p className="text-xs font-extrabold inline-flex items-center gap-1" style={{ color: brandColor }}>
                            <Tag className="w-3.5 h-3.5" /> {p.code}
                          </p>
                          <p className="text-sm font-bold">{p.title}</p>
                          <p className="text-[11px] text-[#64676D]">
                            {p.discountType === 'percent' ? `${p.discountValue}% off` : `${idr(p.discountValue)} off`} · Min {idr(p.minOrderIdr)}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => { setVoucherInput(p.code); void ensureCart().then(() => handleApplyVoucher(p.code)); }}
                          className="px-3 h-8 rounded-lg border border-[#E3E5E8] text-[11px] font-bold hover:bg-[#F7F6F2] cursor-pointer"
                        >
                          Use
                        </button>
                      </div>
                    ))}
                  </div>
                </section>
              );
            }

            if (sec.type === 'featured_menu') {
              const feat = data.catalog.slice(0, 3);
              if (feat.length === 0) return null;
              return (
                <section key={sec.id} className="space-y-3">
                  <h2 className="text-xl font-extrabold">{sec.title}</h2>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    {feat.map((p) => (
                      <div key={p.id} className="bg-white border border-[#E3E5E8] rounded-2xl p-4 flex flex-col gap-3">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="text-[10px] font-bold uppercase text-[#858992]">{p.category}</p>
                            <h3 className="text-base font-extrabold">{p.name}</h3>
                          </div>
                          <button type="button" onClick={() => handleToggleFav(p.id)} aria-label="Toggle favorite" className="cursor-pointer">
                            <Heart className={`w-4 h-4 ${favorites.includes(p.id) ? 'fill-red-500 text-red-500' : 'text-[#858992]'}`} />
                          </button>
                        </div>
                        <p className="text-xs text-[#64676D] line-clamp-2">{p.description}</p>
                        <div className="mt-auto flex items-center justify-between pt-2">
                          <span className="text-sm font-extrabold tabular-nums">{idr(p.priceIdr)}</span>
                          <button
                            type="button"
                            disabled={!p.isCurrentlyAvailable}
                            onClick={() => p.optionGroups.length > 0 ? setSelectedProduct(p) : handleAddToCart(p)}
                            className="px-3.5 h-9 rounded-xl text-white text-xs font-bold disabled:opacity-40 cursor-pointer"
                            style={{ backgroundColor: brandColor }}
                          >
                            {p.isCurrentlyAvailable ? '+ Add' : 'Sold Out'}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              );
            }

            if (sec.type === 'catalog') {
              return (
                <section id="menu-catalog" key={sec.id} className="space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <h2 className="text-xl font-extrabold">{sec.title}</h2>
                    <div className="relative w-full sm:w-64">
                      <Search className="w-4 h-4 text-[#858992] absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Search menu..."
                        className="w-full h-10 pl-9 pr-3 rounded-xl border border-[#E3E5E8] bg-white text-xs"
                      />
                    </div>
                  </div>
                  <div className="flex gap-2 overflow-x-auto pb-1">
                    {['All', ...data.categories].map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setActiveCategory(cat)}
                        className={`px-3.5 h-9 rounded-full text-xs font-semibold whitespace-nowrap border cursor-pointer ${
                          activeCategory === cat
                            ? 'text-white border-transparent'
                            : 'bg-white border-[#E3E5E8] text-[#181B1D]'
                        }`}
                        style={activeCategory === cat ? { backgroundColor: brandColor } : undefined}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>
                  {filteredCatalog.length === 0 ? (
                    <div className="bg-white border border-[#E3E5E8] rounded-2xl p-10 text-center text-sm text-[#64676D]">
                      No menu items published for this store yet.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                      {filteredCatalog.map((p) => (
                        <article key={p.id} className="bg-white border border-[#E3E5E8] rounded-2xl p-4 flex flex-col gap-2.5">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <span className="text-[10px] font-bold uppercase text-[#858992]">{p.category}</span>
                              <h3 className="text-sm font-extrabold">{p.name}</h3>
                            </div>
                            <button type="button" onClick={() => handleToggleFav(p.id)} className="cursor-pointer">
                              <Heart className={`w-4 h-4 ${favorites.includes(p.id) ? 'fill-red-500 text-red-500' : 'text-[#858992]'}`} />
                            </button>
                          </div>
                          <p className="text-xs text-[#64676D] line-clamp-2">{p.description}</p>
                          <div className="mt-auto pt-2 flex items-center justify-between border-t border-[#F0F1F3]">
                            <span className="text-sm font-extrabold tabular-nums">{idr(p.priceIdr)}</span>
                            <button
                              type="button"
                              disabled={!p.isCurrentlyAvailable}
                              onClick={() => (p.optionGroups.length > 0 ? setSelectedProduct(p) : handleAddToCart(p))}
                              className="px-3.5 h-8 rounded-lg bg-[#181B1D] text-white text-xs font-bold hover:opacity-90 disabled:opacity-40 cursor-pointer"
                            >
                              {p.isCurrentlyAvailable ? 'Add' : 'Unavailable'}
                            </button>
                          </div>
                        </article>
                      ))}
                    </div>
                  )}
                </section>
              );
            }

            if (sec.type === 'story') {
              return (
                <section key={sec.id} className="bg-white border border-[#E3E5E8] rounded-3xl p-6 sm:p-8 space-y-2">
                  <h2 className="text-xl font-extrabold">{sec.title}</h2>
                  <p className="text-sm text-[#64676D] leading-relaxed">{sec.body || sf.branding.tagline}</p>
                </section>
              );
            }

            if (sec.type === 'location_hours') {
              return (
                <section key={sec.id} className="bg-white border border-[#E3E5E8] rounded-3xl p-6 sm:p-8 grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-2">
                    <h2 className="text-xl font-extrabold">{sec.title}</h2>
                    {sf.branding.address && (
                      <p className="text-sm text-[#64676D] inline-flex items-start gap-2">
                        <MapPin className="w-4 h-4 mt-0.5 shrink-0" style={{ color: brandColor }} />
                        <span>{sf.branding.address}</span>
                      </p>
                    )}
                    <p className="text-xs font-semibold text-[#64676D] flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5" /> {data.isOpenNow ? 'Currently accepting orders' : 'Currently closed (scheduled orders may be available)'}
                    </p>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    {WEEKDAY_ORDER.filter((d) => sf.openingHours.days?.[d]).map((day) => {
                      const h = sf.openingHours.days[day];
                      return (
                        <div key={day} className="flex justify-between border-b border-[#F0F1F3] pb-1">
                          <span className="uppercase font-bold text-[#858992]">{day}</span>
                          <span className="tabular-nums font-semibold">{h.closed ? 'Closed' : `${h.open}–${h.close}`}</span>
                        </div>
                      );
                    })}
                  </div>
                </section>
              );
            }
            return null;
          })}
        </main>
      )}

      {/* CHECKOUT VIEW */}
      {view === 'checkout' && cart && (
        <main className="max-w-3xl mx-auto px-4 sm:px-8 py-6 space-y-5">
          <button type="button" onClick={() => setView('store')} className="inline-flex items-center gap-1.5 text-xs font-bold text-[#64676D] cursor-pointer">
            <ArrowLeft className="w-4 h-4" /> Back to Menu
          </button>
          <h1 className="text-2xl font-extrabold">Checkout</h1>
          <form onSubmit={handleCheckout} className="space-y-5">
            <section className="bg-white border border-[#E3E5E8] rounded-2xl p-5 space-y-3">
              <p className="text-xs font-bold uppercase text-[#858992]">1. Fulfillment Mode</p>
              <div className="flex flex-wrap gap-2">
                {sf.commerceSettings.enabledModes.map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => handleUpdateFulfillment(m)}
                    className={`px-3.5 h-9 rounded-xl border text-xs font-bold capitalize cursor-pointer ${
                      cart.fulfillmentMode === m ? 'text-white border-transparent' : 'border-[#E3E5E8] bg-white'
                    }`}
                    style={cart.fulfillmentMode === m ? { backgroundColor: brandColor } : undefined}
                  >
                    {m.replace('_', ' ')}
                  </button>
                ))}
              </div>
              {cart.fulfillmentMode === 'delivery' && (
                <div className="pt-2 space-y-3">
                  <InteractiveDeliveryMap
                    storeName={sf.branding.brandName}
                    storeAddress={sf.branding.address}
                    address={deliveryAddress}
                    onChangeAddress={setDeliveryAddress}
                    pin={deliveryPin}
                    onChangePin={setDeliveryPin}
                    zones={data.deliveryZones}
                    selectedZoneId={cart.deliveryZoneId || data.deliveryZones[0]?.id || null}
                    onSelectZone={(zId) => void handleUpdateFulfillment('delivery', zId)}
                    savedAddresses={addresses}
                    brandColor={brandColor}
                  />
                </div>
              )}
              {cart.fulfillmentMode === 'dine_in' && (
                <div className="pt-2">
                  <label className="text-xs font-semibold text-[#64676D] block mb-1">Table Number</label>
                  <input
                    value={tableCodeInput}
                    onChange={(e) => {
                      setTableCodeInput(e.target.value);
                      void handleUpdateFulfillment('dine_in', null, e.target.value);
                    }}
                    placeholder="e.g. T-01"
                    className="w-40 h-10 px-3 rounded-xl border border-[#E3E5E8] text-sm"
                  />
                </div>
              )}
            </section>

            <section className="bg-white border border-[#E3E5E8] rounded-2xl p-5 space-y-3">
              <p className="text-xs font-bold uppercase text-[#858992]">2. Customer Details</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input required value={customerName} onChange={(e) => setCustomerName(e.target.value)} placeholder="Full Name" className="h-11 px-3 rounded-xl border border-[#E3E5E8] text-sm" />
                <input required value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} placeholder="Phone / WhatsApp" className="h-11 px-3 rounded-xl border border-[#E3E5E8] text-sm" />
              </div>
              {cart.fulfillmentMode === 'delivery' && (
                <textarea required value={deliveryAddress} onChange={(e) => setDeliveryAddress(e.target.value)} placeholder="Full Delivery Address" rows={2} className="w-full p-3 rounded-xl border border-[#E3E5E8] text-sm" />
              )}
            </section>

            <section className="bg-white border border-[#E3E5E8] rounded-2xl p-5 space-y-3">
              <p className="text-xs font-bold uppercase text-[#858992]">3. Payment Method</p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {sf.commerceSettings.enabledPaymentMethods.map((pm) => (
                  <button
                    key={pm}
                    type="button"
                    onClick={() => setPaymentProvider(pm)}
                    className={`h-11 rounded-xl border text-xs font-bold cursor-pointer ${
                      paymentProvider === pm ? 'border-[#181B1D] bg-[#181B1D] text-white' : 'border-[#E3E5E8] bg-white'
                    }`}
                  >
                    {PAYMENT_LABELS[pm] || pm.replace('_', ' ')}
                  </button>
                ))}
              </div>
            </section>

            <section className="bg-white border border-[#E3E5E8] rounded-2xl p-5 space-y-2 text-sm">
              <div className="flex justify-between"><span className="text-[#64676D]">Subtotal</span><span className="tabular-nums">{idr(cart.pricing.subtotalIdr)}</span></div>
              {cart.pricing.discountIdr > 0 && <div className="flex justify-between text-emerald-700"><span>Discount</span><span className="tabular-nums">-{idr(cart.pricing.discountIdr)}</span></div>}
              {cart.pricing.serviceFeeIdr > 0 && <div className="flex justify-between"><span className="text-[#64676D]">Service Fee</span><span className="tabular-nums">{idr(cart.pricing.serviceFeeIdr)}</span></div>}
              {cart.pricing.taxIdr > 0 && <div className="flex justify-between"><span className="text-[#64676D]">Tax ({cart.pricing.taxRatePct}%)</span><span className="tabular-nums">{idr(cart.pricing.taxIdr)}</span></div>}
              {cart.pricing.deliveryFeeIdr > 0 && <div className="flex justify-between"><span className="text-[#64676D]">Delivery</span><span className="tabular-nums">{idr(cart.pricing.deliveryFeeIdr)}</span></div>}
              <div className="flex justify-between font-extrabold text-base border-t border-[#E3E5E8] pt-2">
                <span>Grand Total</span>
                <span className="tabular-nums">{idr(cart.pricing.grandTotalIdr)}</span>
              </div>
              <button
                type="submit"
                disabled={checkoutBusy}
                className="w-full h-12 mt-3 rounded-xl text-white font-bold text-sm cursor-pointer disabled:opacity-50"
                style={{ backgroundColor: brandColor }}
              >
                {checkoutBusy ? 'Placing Order...' : `Place Order · ${idr(cart.pricing.grandTotalIdr)}`}
              </button>
            </section>
          </form>
        </main>
      )}

      {/* ORDER TRACKING & PAYMENT VIEW */}
      {view === 'tracking' && activeOrder && (
        <main className="max-w-3xl mx-auto px-4 sm:px-8 py-6 space-y-5">
          <div className="flex items-center justify-between">
            <button type="button" onClick={() => setView('store')} className="inline-flex items-center gap-1.5 text-xs font-bold text-[#64676D] cursor-pointer">
              <ArrowLeft className="w-4 h-4" /> Back to Store
            </button>
            <div className="flex items-center gap-2">
              <span
                data-testid="order-sse-status"
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold ${
                  orderSseLive ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'
                }`}
              >
                <Radio className="w-3 h-3" />
                {orderSseLive ? 'Live Updates' : 'Connecting...'}
              </span>
              <button type="button" onClick={() => void refreshOrder(activeOrder.orderNumber)} className="text-xs font-bold underline cursor-pointer">
                Refresh Status
              </button>
            </div>
          </div>
          <div className="bg-white border border-[#E3E5E8] rounded-3xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-mono text-[#858992]">Order #{activeOrder.orderNumber}</p>
                <h1 className="text-2xl font-extrabold">{activeOrder.fulfillmentStatus}</h1>
              </div>
              <span className="px-3 py-1 rounded-full bg-[#FFF1E8] text-[#CE480F] text-xs font-bold">
                Payment: {activeOrder.paymentStatus}
              </span>
            </div>

            {!import.meta.env.PROD && activePayment?.isSandbox && activePayment?.status === 'Pending' && (
              <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 space-y-2">
                <p className="text-xs font-bold text-amber-900">SANDBOX Payment Simulator (Live gateway credentials not configured)</p>
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={() => handleSandboxPay('confirm')} className="px-3.5 h-9 rounded-lg bg-emerald-600 text-white text-xs font-bold cursor-pointer">Mark Paid</button>
                  <button type="button" onClick={() => handleSandboxPay('fail')} className="px-3.5 h-9 rounded-lg bg-red-600 text-white text-xs font-bold cursor-pointer">Simulate Failed</button>
                  <button type="button" onClick={() => handleSandboxPay('expire')} className="px-3.5 h-9 rounded-lg bg-neutral-700 text-white text-xs font-bold cursor-pointer">Simulate Expired</button>
                </div>
              </div>
            )}

            <div className="border-t border-[#E3E5E8] pt-4 space-y-2">
              {(activeOrder.items || []).map((it: any) => (
                <div key={it.id} className="flex justify-between text-xs">
                  <span>{it.quantity}× {it.productNameSnapshot}</span>
                  <span className="tabular-nums font-semibold">{idr(it.lineTotalIdr)}</span>
                </div>
              ))}
              <div className="flex justify-between font-extrabold text-sm border-t border-[#E3E5E8] pt-2">
                <span>Total Paid / Due</span>
                <span className="tabular-nums">{idr(activeOrder.pricing.grandTotalIdr)}</span>
              </div>
            </div>

            <div className="border-t border-[#E3E5E8] pt-4 space-y-2">
              <p className="text-xs font-bold uppercase text-[#858992]">Timeline</p>
              {(activeOrder.timeline || []).map((t: any, i: number) => (
                <div key={i} className="flex items-start gap-2 text-xs">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 mt-0.5 shrink-0" />
                  <div>
                    <span className="font-bold">{t.status}</span> — <span className="text-[#64676D]">{t.note}</span>
                  </div>
                </div>
              ))}
            </div>

            {['Ready', 'Out for Delivery', 'Completed'].includes(activeOrder.fulfillmentStatus) && (
              <div className="border-t border-[#E3E5E8] pt-4 space-y-2.5">
                <p className="text-xs font-bold uppercase text-[#858992]">Rate Your Order</p>
                {submittedFeedback ? (
                  <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 font-semibold">
                    Thank you! You rated this order {submittedFeedback.rating}/5 ★
                  </div>
                ) : (
                  <div className="space-y-2">
                    <div className="flex gap-1.5">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <button
                          key={star}
                          type="button"
                          onClick={() => setFeedbackRating(star)}
                          className={`w-9 h-9 rounded-lg border text-xs font-extrabold cursor-pointer ${
                            feedbackRating >= star
                              ? 'bg-[#E85B19] border-[#E85B19] text-white'
                              : 'bg-white border-[#E3E5E8] text-[#64676D]'
                          }`}
                        >
                          {star}★
                        </button>
                      ))}
                    </div>
                    <div className="flex gap-2">
                      <input
                        value={feedbackComment}
                        onChange={(e) => setFeedbackComment(e.target.value)}
                        placeholder="Share feedback on food & service (optional)..."
                        className="flex-1 h-9 px-3 rounded-xl border border-[#E3E5E8] text-xs"
                      />
                      <button
                        type="button"
                        onClick={async () => {
                          const r = await fetch(
                            `/api/commerce/orders/${encodeURIComponent(activeOrder.orderNumber)}/feedback?slug=${encodeURIComponent(slug)}`,
                            {
                              method: 'POST',
                              headers: tenantHeaders,
                              body: JSON.stringify({ rating: feedbackRating, comment: feedbackComment }),
                            }
                          );
                          if (r.ok) {
                            const b = await r.json();
                            setSubmittedFeedback(b.feedback);
                            showToast('Feedback submitted!');
                          }
                        }}
                        className="px-4 h-9 rounded-xl bg-[#181B1D] text-white text-xs font-bold cursor-pointer"
                      >
                        Submit
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                setChatOpen(true);
                setUnreadChatCount(0);
                void loadChat(activeOrder);
              }}
              className="inline-flex items-center gap-2 px-4 h-10 rounded-xl bg-[#181B1D] text-white text-xs font-bold cursor-pointer"
            >
              <MessageCircle className="w-4 h-4" /> Chat with Store
              {unreadChatCount > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-[#E85B19] text-white text-[10px] font-extrabold">
                  {unreadChatCount}
                </span>
              )}
            </button>
          </div>
        </main>
      )}

      {/* CUSTOMER ACCOUNT VIEW */}
      {view === 'account' && (
        <main className="max-w-3xl mx-auto px-4 sm:px-8 py-6 space-y-5">
          <button type="button" onClick={() => setView('store')} className="inline-flex items-center gap-1.5 text-xs font-bold text-[#64676D] cursor-pointer">
            <ArrowLeft className="w-4 h-4" /> Back to Store
          </button>
          <h1 className="text-2xl font-extrabold">My Account</h1>
          {loyaltyEnabled && (
            <section className="bg-white border border-[#E3E5E8] rounded-2xl p-5 flex items-center justify-between">
              <div>
                <p className="text-[11px] font-bold uppercase text-[#858992]">Loyalty Balance</p>
                <p className="text-2xl font-extrabold tabular-nums text-[#E85B19]">{loyaltyPoints} pts</p>
              </div>
              <span className="text-xs text-[#64676D]">Earned automatically on completed orders</span>
            </section>
          )}
          <section className="bg-white border border-[#E3E5E8] rounded-2xl p-5 space-y-3">
            <h2 className="text-sm font-extrabold">Saved Addresses ({addresses.length})</h2>
            <div className="flex gap-2">
              <input value={newAddrLabel} onChange={(e) => setNewAddrLabel(e.target.value)} placeholder="Label" className="w-28 h-9 px-2.5 rounded-lg border border-[#E3E5E8] text-xs" />
              <input value={newAddrText} onChange={(e) => setNewAddrText(e.target.value)} placeholder="Full address..." className="flex-1 h-9 px-2.5 rounded-lg border border-[#E3E5E8] text-xs" />
              <button
                type="button"
                onClick={async () => {
                  if (!newAddrText.trim()) return;
                  await fetch(`/api/commerce/account/addresses?slug=${encodeURIComponent(slug)}`, {
                    method: 'POST',
                    headers: tenantHeaders,
                    body: JSON.stringify({ label: newAddrLabel, recipientName: customerName || 'Guest', recipientPhone: customerPhone || '-', fullAddress: newAddrText }),
                  });
                  setNewAddrText('');
                  void loadAccount();
                }}
                className="px-3 h-9 rounded-lg bg-[#181B1D] text-white text-xs font-bold cursor-pointer"
              >
                Save
              </button>
            </div>
            {addresses.map((a) => (
              <div key={a.id} className="text-xs border-t border-[#F0F1F3] pt-2">
                <span className="font-bold">{a.label}:</span> {a.fullAddress}
              </div>
            ))}
          </section>
          <section className="bg-white border border-[#E3E5E8] rounded-2xl p-5 space-y-3">
            <h2 className="text-sm font-extrabold">Order History ({orderHistory.length})</h2>
            {orderHistory.length === 0 ? (
              <p className="text-xs text-[#64676D]">No past orders in this store yet.</p>
            ) : (
              orderHistory.map((o) => (
                <div key={o.orderId} className="flex items-center justify-between text-xs border-t border-[#F0F1F3] pt-2">
                  <div>
                    <p className="font-bold">#{o.orderNumber} · {o.fulfillmentStatus}</p>
                    <p className="text-[#64676D]">{idr(o.pricing.grandTotalIdr)}</p>
                  </div>
                  <button type="button" onClick={() => { setActiveOrder(o); setView('tracking'); }} className="underline font-bold cursor-pointer">Track</button>
                </div>
              ))
            )}
          </section>
        </main>
      )}

      {/* PRODUCT OPTION MODAL */}
      {selectedProduct && (
        <div className="fixed inset-0 z-40 bg-black/50 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white rounded-t-3xl sm:rounded-3xl max-w-md w-full p-6 space-y-4 max-h-[85vh] overflow-y-auto">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-lg font-extrabold">{selectedProduct.name}</h3>
                <p className="text-xs text-[#64676D]">{idr(selectedProduct.priceIdr)}</p>
              </div>
              <button type="button" onClick={() => setSelectedProduct(null)} className="cursor-pointer"><X className="w-5 h-5" /></button>
            </div>
            {selectedProduct.optionGroups.map((g) => (
              <div key={g.id} className="space-y-2">
                <p className="text-xs font-bold">{g.name} {g.required && <span className="text-red-600">*</span>}</p>
                <div className="flex flex-wrap gap-2">
                  {g.choices.map((c) => {
                    const active = selectedChoices.includes(c.id);
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() =>
                          setSelectedChoices((prev) =>
                            active ? prev.filter((x) => x !== c.id) : [...prev, c.id]
                          )
                        }
                        className={`px-3 h-9 rounded-xl border text-xs font-semibold cursor-pointer ${
                          active ? 'bg-[#181B1D] text-white border-[#181B1D]' : 'border-[#E3E5E8]'
                        }`}
                      >
                        {c.label} {c.priceDeltaIdr > 0 ? `+${idr(c.priceDeltaIdr)}` : ''}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
            <input value={itemNote} onChange={(e) => setItemNote(e.target.value)} placeholder="Special instructions (optional)" className="w-full h-10 px-3 rounded-xl border border-[#E3E5E8] text-xs" />
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center border border-[#E3E5E8] rounded-xl">
                <button type="button" onClick={() => setItemQty((q) => Math.max(1, q - 1))} className="w-9 h-9 flex items-center justify-center cursor-pointer"><Minus className="w-3.5 h-3.5" /></button>
                <span className="w-8 text-center text-xs font-bold tabular-nums">{itemQty}</span>
                <button type="button" onClick={() => setItemQty((q) => q + 1)} className="w-9 h-9 flex items-center justify-center cursor-pointer"><Plus className="w-3.5 h-3.5" /></button>
              </div>
              <button
                type="button"
                onClick={() => handleAddToCart(selectedProduct, selectedChoices, itemQty, itemNote)}
                className="flex-1 h-10 rounded-xl text-white text-xs font-bold cursor-pointer"
                style={{ backgroundColor: brandColor }}
              >
                Add to Cart
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SLIDE-OVER CART DRAWER */}
      {cartOpen && (
        <div className="fixed inset-0 z-40 bg-black/45 flex justify-end">
          <div className="bg-white w-full max-w-md h-full flex flex-col">
            <div className="p-5 border-b border-[#E3E5E8] flex items-center justify-between">
              <h2 className="text-lg font-extrabold">Your Cart</h2>
              <button type="button" onClick={() => setCartOpen(false)} className="cursor-pointer"><X className="w-5 h-5" /></button>
            </div>
            <div className="flex-1 overflow-y-auto p-5 space-y-3">
              {!cart || cart.items.length === 0 ? (
                <p className="text-sm text-[#64676D] text-center py-12">Your cart is empty.</p>
              ) : (
                <>
                  {cart.items.map((it: any) => (
                    <div key={it.id} className="border border-[#E3E5E8] rounded-2xl p-3 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-bold truncate">{it.productNameSnapshot}</p>
                        <p className="text-xs text-[#64676D] tabular-nums">{idr(it.lineTotalIdr)}</p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button type="button" onClick={() => handleUpdateQty(it.id, it.quantity - 1)} className="w-7 h-7 rounded-lg border border-[#E3E5E8] flex items-center justify-center cursor-pointer">
                          {it.quantity === 1 ? <Trash2 className="w-3.5 h-3.5" /> : <Minus className="w-3.5 h-3.5" />}
                        </button>
                        <span className="w-6 text-center text-xs font-bold tabular-nums">{it.quantity}</span>
                        <button type="button" onClick={() => handleUpdateQty(it.id, it.quantity + 1)} className="w-7 h-7 rounded-lg border border-[#E3E5E8] flex items-center justify-center cursor-pointer"><Plus className="w-3.5 h-3.5" /></button>
                      </div>
                    </div>
                  ))}
                  <div className="flex gap-2 pt-2">
                    <input value={voucherInput} onChange={(e) => setVoucherInput(e.target.value)} placeholder="Voucher code..." className="flex-1 h-9 px-3 rounded-xl border border-[#E3E5E8] text-xs uppercase" />
                    <button type="button" onClick={() => handleApplyVoucher(voucherInput)} className="px-4 h-9 rounded-xl bg-[#181B1D] text-white text-xs font-bold cursor-pointer">Apply</button>
                  </div>
                </>
              )}
            </div>
            <div className="p-3 border-t border-[#E3E5E8] flex gap-2">
              <button
                type="button"
                onClick={() => setVoucherModalOpen(true)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F6F2] hover:bg-[#ECEAE3] border border-[#E3E5E8] flex items-center justify-between text-xs font-bold cursor-pointer"
              >
                <span className="inline-flex items-center gap-2">
                  <Gift className="w-4 h-4 text-[#E85B19]" />
                  <span>{cart?.voucherCode ? `Voucher: ${cart.voucherCode}` : 'Browse Store Vouchers'}</span>
                </span>
                <ChevronRight className="w-4 h-4 text-[#858992]" />
              </button>
            </div>
            {cart && cart.items.length > 0 && (
              <div className="p-5 border-t border-[#E3E5E8] space-y-2 text-xs">
                <div className="flex justify-between"><span className="text-[#64676D]">Subtotal</span><span className="tabular-nums font-semibold">{idr(cart.pricing.subtotalIdr)}</span></div>
                {cart.pricing.discountIdr > 0 && <div className="flex justify-between text-emerald-700"><span>Voucher Discount</span><span className="tabular-nums font-semibold">-{idr(cart.pricing.discountIdr)}</span></div>}
                <div className="flex justify-between text-sm font-extrabold pt-1"><span>Total</span><span className="tabular-nums">{idr(cart.pricing.grandTotalIdr)}</span></div>
                <button
                  type="button"
                  onClick={() => { setCartOpen(false); setView('checkout'); }}
                  className="w-full h-11 rounded-xl text-white text-sm font-bold cursor-pointer mt-2"
                  style={{ backgroundColor: brandColor }}
                >
                  Proceed to Checkout
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* LIVE ORDER CHAT DRAWER */}
      {chatOpen && activeOrder && (
        <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white w-full max-w-md rounded-t-3xl sm:rounded-3xl flex flex-col max-h-[80vh] shadow-2xl">
            <div className="p-4 border-b border-[#E3E5E8] flex items-center justify-between">
              <p className="text-sm font-extrabold">Chat · Order #{activeOrder.orderNumber}</p>
              <button type="button" onClick={() => setChatOpen(false)} className="w-8 h-8 rounded-full hover:bg-[#F7F6F2] flex items-center justify-center cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <div className="flex-1 overflow-y-auto p-4 space-y-2 min-h-[200px]">
              {chatMessages.length === 0 ? (
                <p className="text-xs text-[#858992] text-center py-8">Start a conversation with the store team.</p>
              ) : (
                chatMessages.map((m) => (
                  <div key={m.id} className={`p-2.5 rounded-2xl text-xs max-w-[85%] ${m.senderRole === 'customer' ? 'bg-[#181B1D] text-white ml-auto' : 'bg-[#F7F6F2] text-[#181B1D]'}`}>
                    <p className="font-bold text-[10px] opacity-70">{m.senderName}</p>
                    <p>{m.text}</p>
                  </div>
                ))
              )}
            </div>
            <form onSubmit={handleSendChat} className="p-3 border-t border-[#E3E5E8] flex gap-2">
              <input value={chatInput} onChange={(e) => setChatInput(e.target.value)} placeholder="Type a message..." className="flex-1 h-10 px-3 rounded-xl border border-[#E3E5E8] text-xs" />
              <button type="submit" className="w-10 h-10 rounded-xl text-white flex items-center justify-center cursor-pointer" style={{ backgroundColor: brandColor }}>
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>
        </div>
      )}

      {/* SLIDE-OVER STOREFRONT SIDEBAR DRAWER (koji-space SlideDrawer pattern) */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div className="fixed inset-0 bg-[#181B1D]/50 backdrop-blur-xs" onClick={() => setDrawerOpen(false)} />
          <aside className="relative z-10 w-full max-w-sm bg-[#F7F6F2] h-full overflow-y-auto flex flex-col justify-between shadow-2xl">
            <div>
              <div className="px-5 pt-5 pb-5 bg-[#FFF1E8] border-b border-[#E3E5E8]">
                <div className="flex items-start justify-between gap-3 mb-3">
                  <div>
                    <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#CE480F]">
                      {sf.branding.cuisineCategory}
                    </p>
                    <h2 className="text-xl font-extrabold text-[#181B1D] leading-tight">
                      {sf.branding.brandName}
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDrawerOpen(false)}
                    aria-label="Close Store Menu"
                    className="w-9 h-9 rounded-full bg-white text-[#181B1D] flex items-center justify-center shadow-sm cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <p className="text-xs text-[#64676D]">{sf.branding.tagline}</p>
              </div>

              <div className="p-4 space-y-1">
                {[
                  { label: 'Storefront Home', icon: Home, action: () => { setView('store'); setDrawerOpen(false); } },
                  {
                    label: 'Browse Menu',
                    icon: LayoutGrid,
                    action: () => {
                      setView('store');
                      setDrawerOpen(false);
                      setTimeout(() => document.getElementById('menu-catalog')?.scrollIntoView({ behavior: 'smooth' }), 80);
                    },
                  },
                  { label: 'Order Mode & Delivery Map', icon: Truck, action: () => { setDrawerOpen(false); setOrderModeOpen(true); } },
                  { label: 'Vouchers & Offers', icon: Gift, action: () => { setDrawerOpen(false); setVoucherModalOpen(true); } },
                  { label: 'Track Active Order', icon: Clock, action: () => { setDrawerOpen(false); setView(activeOrder ? 'tracking' : 'account'); } },
                  { label: 'My Account & Loyalty', icon: User, action: () => { setDrawerOpen(false); setView('account'); void loadAccount(); } },
                  {
                    label: 'Explore All Stores',
                    icon: Compass,
                    action: () => {
                      setDrawerOpen(false);
                      if (onNavigate) onNavigate('/discover');
                      else window.location.assign('/discover');
                    },
                  },
                ].map((link) => {
                  const Icon = link.icon;
                  return (
                    <button
                      key={link.label}
                      type="button"
                      onClick={link.action}
                      className="w-full flex items-center justify-between px-3.5 py-3 rounded-xl text-left text-sm font-semibold text-[#181B1D] hover:bg-white transition-colors cursor-pointer"
                    >
                      <span className="flex items-center gap-3">
                        <Icon className="w-4 h-4 text-[#E85B19]" />
                        <span>{link.label}</span>
                      </span>
                      <ChevronRight className="w-4 h-4 text-[#858992]" />
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="p-5 border-t border-[#E3E5E8] bg-white space-y-2 text-xs text-[#64676D]">
              {sf.branding.address && (
                <p className="flex items-start gap-2">
                  <MapPin className="w-3.5 h-3.5 text-[#E85B19] mt-0.5 shrink-0" />
                  <span>{sf.branding.address}</span>
                </p>
              )}
              <p className="text-[11px] font-semibold text-[#858992]">Powered by KOJI Hospitality OS</p>
            </div>
          </aside>
        </div>
      )}

      {/* ORDER MODE & INTERACTIVE DELIVERY MAP POPUP MODAL */}
      {orderModeOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white rounded-t-3xl sm:rounded-3xl max-w-2xl w-full max-h-[90vh] overflow-y-auto shadow-2xl">
            <div className="sticky top-0 z-10 bg-white/95 backdrop-blur-md px-6 py-4 border-b border-[#E3E5E8] flex items-center justify-between">
              <div>
                <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#E85B19]">Fulfillment Method</p>
                <h2 className="text-lg font-extrabold">Choose Order Mode &amp; Delivery Map</h2>
              </div>
              <button
                type="button"
                onClick={() => setOrderModeOpen(false)}
                aria-label="Close Order Mode Modal"
                className="w-9 h-9 rounded-full bg-[#F7F6F2] hover:bg-[#ECEAE3] flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-5">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {sf.commerceSettings.enabledModes.map((m) => {
                  const active = currentMode === m;
                  return (
                    <button
                      key={m}
                      type="button"
                      onClick={() => {
                        const defaultZone = m === 'delivery' ? (cart?.deliveryZoneId || data.deliveryZones[0]?.id || null) : null;
                        void handleUpdateFulfillment(m, defaultZone, m === 'dine_in' ? tableCodeInput : undefined);
                      }}
                      className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer ${
                        active ? 'text-white border-transparent shadow-sm' : 'bg-[#F7F6F2] border-[#E3E5E8] hover:bg-white'
                      }`}
                      style={active ? { backgroundColor: brandColor } : undefined}
                    >
                      <p className="text-xs font-extrabold capitalize">{m.replace('_', ' ')}</p>
                      <p className={`text-[11px] mt-0.5 ${active ? 'text-white/80' : 'text-[#64676D]'}`}>
                        {m === 'delivery'
                          ? 'Drop map pin & courier'
                          : m === 'dine_in'
                            ? 'Served to your table'
                            : m === 'scheduled' || m === 'preorder'
                              ? 'Schedule ahead'
                              : 'Self-pickup at counter'}
                      </p>
                    </button>
                  );
                })}
              </div>

              {currentMode === 'dine_in' && (
                <div className="p-4 rounded-2xl bg-[#F7F6F2] border border-[#E3E5E8] space-y-2">
                  <label className="text-xs font-bold block">Table Number / Code</label>
                  <input
                    value={tableCodeInput}
                    onChange={(e) => {
                      setTableCodeInput(e.target.value);
                      void handleUpdateFulfillment('dine_in', null, e.target.value);
                    }}
                    placeholder="e.g. T-01, Indoor 4"
                    className="w-full sm:w-64 h-10 px-3 rounded-xl border border-[#E3E5E8] bg-white text-sm"
                  />
                </div>
              )}

              {(currentMode === 'takeaway' || currentMode === 'pickup') && (
                <div className="p-4 rounded-2xl bg-[#F7F6F2] border border-[#E3E5E8] space-y-2">
                  <p className="text-xs font-bold">Pickup Timing</p>
                  <div className="flex flex-wrap gap-2">
                    {['Now (±15 min)', 'In 15 min', 'In 30 min'].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setPickupTiming(preset)}
                        className={`px-3.5 h-9 rounded-full text-xs font-bold border cursor-pointer ${
                          pickupTiming === preset ? 'bg-[#181B1D] text-white border-[#181B1D]' : 'bg-white border-[#E3E5E8]'
                        }`}
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {currentMode === 'delivery' && (
                <InteractiveDeliveryMap
                  storeName={sf.branding.brandName}
                  storeAddress={sf.branding.address}
                  address={deliveryAddress}
                  onChangeAddress={setDeliveryAddress}
                  pin={deliveryPin}
                  onChangePin={setDeliveryPin}
                  zones={data.deliveryZones}
                  selectedZoneId={cart?.deliveryZoneId || data.deliveryZones[0]?.id || null}
                  onSelectZone={(zId) => void handleUpdateFulfillment('delivery', zId)}
                  savedAddresses={addresses}
                  brandColor={brandColor}
                />
              )}

              <button
                type="button"
                onClick={() => {
                  setOrderModeOpen(false);
                  showToast(`Order mode set to ${currentMode.replace('_', ' ')}`);
                }}
                className="w-full h-11 rounded-full text-white text-sm font-bold cursor-pointer"
                style={{ backgroundColor: brandColor }}
              >
                Confirm {currentMode.replace('_', ' ')} Mode
              </button>
            </div>
          </div>
        </div>
      )}

      {/* VOUCHER PICKER POPUP MODAL */}
      {voucherModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white rounded-t-3xl sm:rounded-3xl max-w-md w-full p-6 space-y-4 max-h-[82vh] overflow-y-auto shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-extrabold flex items-center gap-2">
                <Gift className="w-5 h-5 text-[#E85B19]" /> Store Vouchers
              </h3>
              <button type="button" onClick={() => setVoucherModalOpen(false)} className="w-8 h-8 rounded-full bg-[#F7F6F2] flex items-center justify-center cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex gap-2">
              <input
                value={voucherInput}
                onChange={(e) => setVoucherInput(e.target.value)}
                placeholder="Enter voucher code..."
                className="flex-1 h-10 px-3 rounded-xl border border-[#E3E5E8] text-xs uppercase"
              />
              <button
                type="button"
                onClick={() => {
                  void ensureCart().then(() => handleApplyVoucher(voucherInput));
                  setVoucherModalOpen(false);
                }}
                className="px-4 h-10 rounded-xl bg-[#181B1D] text-white text-xs font-bold cursor-pointer"
              >
                Apply
              </button>
            </div>
            <div className="space-y-2.5">
              {data.promotions.length === 0 ? (
                <p className="text-xs text-[#64676D] text-center py-6">No public vouchers active right now.</p>
              ) : (
                data.promotions.map((p) => (
                  <div key={p.code} className="p-3.5 rounded-2xl border border-[#E3E5E8] bg-[#F7F6F2] flex items-center justify-between gap-3">
                    <div>
                      <p className="text-xs font-extrabold" style={{ color: brandColor }}>{p.code}</p>
                      <p className="text-xs font-bold">{p.title}</p>
                      <p className="text-[11px] text-[#64676D]">Min {idr(p.minOrderIdr)}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setVoucherInput(p.code);
                        void ensureCart().then(() => handleApplyVoucher(p.code));
                        setVoucherModalOpen(false);
                      }}
                      className="px-3.5 h-8 rounded-full text-white text-xs font-bold cursor-pointer"
                      style={{ backgroundColor: brandColor }}
                    >
                      Use
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* FLOATING GLASS MOBILE BOTTOM NAVBAR (koji-space MobileBottomNav pattern) */}
      {view !== 'checkout' && (
        <div className="lg:hidden fixed bottom-0 left-0 right-0 z-30 px-3 pb-3 pt-1 pointer-events-none">
          <nav
            aria-label="Storefront Mobile Navigation"
            className="pointer-events-auto max-w-md mx-auto bg-white/92 backdrop-blur-md border border-[#E3E5E8] rounded-[22px] shadow-[0_8px_28px_rgba(24,27,29,0.14)] px-1.5 py-1.5"
          >
            <div className="grid grid-cols-5 items-center">
              {[
                { id: 'home', label: 'Home', icon: Home, active: view === 'store' && !orderModeOpen, onClick: () => setView('store') },
                {
                  id: 'menu',
                  label: 'Menu',
                  icon: LayoutGrid,
                  active: false,
                  onClick: () => {
                    setView('store');
                    setTimeout(() => document.getElementById('menu-catalog')?.scrollIntoView({ behavior: 'smooth' }), 60);
                  },
                },
                { id: 'mode', label: 'Order', icon: Truck, active: orderModeOpen, onClick: () => setOrderModeOpen(true) },
                {
                  id: 'track',
                  label: 'Track',
                  icon: Clock,
                  active: view === 'tracking',
                  onClick: () => (activeOrder ? setView('tracking') : setView('account')),
                },
                {
                  id: 'account',
                  label: 'Account',
                  icon: User,
                  active: view === 'account',
                  onClick: () => {
                    setView('account');
                    void loadAccount();
                  },
                },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={item.onClick}
                    className={`relative flex flex-col items-center justify-center py-1.5 gap-0.5 min-h-[46px] rounded-2xl transition-colors cursor-pointer ${
                      item.active ? '' : 'text-[#64676D]'
                    }`}
                    style={item.active ? { color: brandColor } : undefined}
                  >
                    <Icon className="w-[19px] h-[19px]" />
                    <span className="text-[10px] font-semibold leading-tight whitespace-nowrap">{item.label}</span>
                    {item.active && (
                      <span
                        className="absolute bottom-0.5 w-6 h-[3px] rounded-full"
                        style={{ backgroundColor: brandColor }}
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </nav>
        </div>
      )}
    </div>
  );
}
