export type WebsiteTemplateId =
  | 'restaurant'
  | 'cafe'
  | 'bakery'
  | 'cloud_kitchen'
  | 'fast_food'
  | 'casual_dining'
  | 'fine_dining'
  | 'fnb_brand'
  | 'hotel_hospitality';

export type WebsiteSectionType =
  | 'hero'
  | 'about'
  | 'menu'
  | 'gallery'
  | 'promo'
  | 'testimonials'
  | 'location'
  | 'hours'
  | 'delivery_pickup'
  | 'reservation'
  | 'blog'
  | 'faq'
  | 'contact';

export interface WebsiteSection {
  id: string;
  type: WebsiteSectionType;
  enabled: boolean;
  heading: string;
  subheading: string;
  body?: string;
  ctaLabel?: string;
  ctaHref?: string;
  imageUrl?: string;
  items?: Array<{
    id: string;
    title: string;
    subtitle?: string;
    detail?: string;
    imageUrl?: string;
    rating?: number;
  }>;
}

export interface WebsiteNavLink {
  id: string;
  label: string;
  href: string;
}

export interface WebsiteConfigDocument {
  templateId: WebsiteTemplateId;
  brand: {
    siteName: string;
    tagline: string;
    logoUrl: string;
    primaryColor: string;
    accentColor: string;
    backgroundColor: string;
    surfaceColor: string;
    textColor: string;
    fontHeading: string;
    fontBody: string;
  };
  navigation: WebsiteNavLink[];
  sections: WebsiteSection[];
  contact: {
    phone: string;
    email: string;
    address: string;
    mapEmbedUrl: string;
    openingHours: string;
    deliveryNote: string;
    pickupNote: string;
  };
  social: {
    instagram: string;
    tiktok: string;
    whatsapp: string;
    facebook: string;
  };
  footer: {
    copyrightText: string;
    aboutShort: string;
  };
  seo: {
    metaTitle: string;
    metaDescription: string;
    ogImageUrl: string;
  };
  commerce: {
    orderingEnabled: boolean;
    reservationEnabled: boolean;
    showPrices: boolean;
    cardStyle: 'clean' | 'bordered' | 'editorial';
  };
}

export interface WebsiteTemplateMeta {
  id: WebsiteTemplateId;
  name: string;
  category: string;
  description: string;
  primaryColor: string;
  accentColor: string;
  backgroundColor: string;
  surfaceColor: string;
  textColor: string;
  fontHeading: string;
  fontBody: string;
  heroTitle: string;
  heroSubtitle: string;
  tags: string[];
}

export const STANDARD_WEBSITE_TEMPLATES: WebsiteTemplateMeta[] = [
  {
    id: 'restaurant',
    name: 'Neighborhood Restaurant',
    category: 'Restaurant',
    description: 'Clean, appetizing layout for full-service restaurants with menu, gallery, and table booking.',
    primaryColor: '#18181B',
    accentColor: '#C81E1E',
    backgroundColor: '#FFFFFF',
    surfaceColor: '#F8F8F9',
    textColor: '#18181B',
    fontHeading: 'Inter',
    fontBody: 'Inter',
    heroTitle: 'Seasonal plates crafted fresh daily',
    heroSubtitle: 'Thoughtful comfort food, warm hospitality, and easy online ordering or table reservations.',
    tags: ['Menu', 'Reservations', 'Pickup & Delivery'],
  },
  {
    id: 'cafe',
    name: 'Specialty Coffee House',
    category: 'Cafe',
    description: 'Airy modern coffee shop site highlighting signature pours, pastries, hours, and quick pickup.',
    primaryColor: '#1F2937',
    accentColor: '#B45309',
    backgroundColor: '#FAFAF9',
    surfaceColor: '#FFFFFF',
    textColor: '#1C1917',
    fontHeading: 'Plus Jakarta Sans',
    fontBody: 'Inter',
    heroTitle: 'Small-batch coffee, roasted for every morning',
    heroSubtitle: 'Order ahead for express pickup or relax at our neighborhood brew bar.',
    tags: ['Espresso Bar', 'Quick Pickup', 'Loyalty Ready'],
  },
  {
    id: 'bakery',
    name: 'Artisan Bakery & Patisserie',
    category: 'Bakery',
    description: 'Warm editorial storefront for sourdough, viennoiserie, celebration cakes, and pre-orders.',
    primaryColor: '#3F2E21',
    accentColor: '#C2410C',
    backgroundColor: '#FFFCF8',
    surfaceColor: '#FFFFFF',
    textColor: '#292018',
    fontHeading: 'Playfair Display',
    fontBody: 'Inter',
    heroTitle: 'Baked before dawn, served warm all day',
    heroSubtitle: 'Naturally leavened loaves, laminated pastries, and custom cakes made to order.',
    tags: ['Pre-Orders', 'Lookbook', 'FAQ'],
  },
  {
    id: 'cloud_kitchen',
    name: 'Cloud Kitchen Direct',
    category: 'Cloud Kitchen',
    description: 'Conversion-focused delivery storefront built for fast browsing, bundles, and zero friction checkout.',
    primaryColor: '#111827',
    accentColor: '#DC2626',
    backgroundColor: '#FFFFFF',
    surfaceColor: '#F3F4F6',
    textColor: '#111827',
    fontHeading: 'Inter',
    fontBody: 'Inter',
    heroTitle: 'Hot bowls & signature boxes, straight to your door',
    heroSubtitle: 'Direct-from-kitchen pricing with live status updates and scheduled group drops.',
    tags: ['Delivery First', 'Bundles', 'Fast Checkout'],
  },
  {
    id: 'fast_food',
    name: 'Modern Quick-Serve',
    category: 'Fast Food',
    description: 'High-contrast crisp storefront with bold promos, combo cards, and speedy pickup.',
    primaryColor: '#18181B',
    accentColor: '#DC2626',
    backgroundColor: '#FFFFFF',
    surfaceColor: '#F4F4F5',
    textColor: '#09090B',
    fontHeading: 'Plus Jakarta Sans',
    fontBody: 'Inter',
    heroTitle: 'Crispy, juicy, ready in minutes',
    heroSubtitle: 'Grab your favorite combo online and skip the queue at pickup.',
    tags: ['Combos', 'Promo Banners', 'Express Pickup'],
  },
  {
    id: 'casual_dining',
    name: 'All-Day Casual Dining',
    category: 'Casual Dining',
    description: 'Balanced hospitality layout for brunch-to-dinner venues, family tables, and group events.',
    primaryColor: '#1E293B',
    accentColor: '#0F766E',
    backgroundColor: '#F8FAFC',
    surfaceColor: '#FFFFFF',
    textColor: '#0F172A',
    fontHeading: 'Plus Jakarta Sans',
    fontBody: 'Inter',
    heroTitle: 'Gather around good food, morning to night',
    heroSubtitle: 'Generous sharing plates, craft drinks, and relaxed spaces for every occasion.',
    tags: ['Group Dining', 'Gallery', 'Reservations'],
  },
  {
    id: 'fine_dining',
    name: 'Chef’s Table Fine Dining',
    category: 'Fine Dining',
    description: 'Minimalist monochrome editorial design built for tasting menus, sommelier notes, and reservations.',
    primaryColor: '#09090B',
    accentColor: '#71717A',
    backgroundColor: '#FFFFFF',
    surfaceColor: '#FAFAFA',
    textColor: '#09090B',
    fontHeading: 'Playfair Display',
    fontBody: 'Inter',
    heroTitle: 'An intimate study in local ingredients',
    heroSubtitle: 'Seasonal tasting menus curated nightly. Advance table reservations recommended.',
    tags: ['Tasting Menu', 'Editorial', 'Private Dining'],
  },
  {
    id: 'fnb_brand',
    name: 'F&B Brand & Roastery',
    category: 'F&B Brand',
    description: 'Direct-to-consumer packaged goods site for bottled drinks, coffee beans, sauces, and retail boxes.',
    primaryColor: '#18181B',
    accentColor: '#C81E1E',
    backgroundColor: '#FFFFFF',
    surfaceColor: '#F4F4F5',
    textColor: '#18181B',
    fontHeading: 'Inter',
    fontBody: 'Inter',
    heroTitle: 'Crafted flavors for home & wholesale',
    heroSubtitle: 'Shop pantry staples, roast drops, and gift sets shipped nationwide.',
    tags: ['D2C Shop', 'Wholesale', 'Stories'],
  },
  {
    id: 'hotel_hospitality',
    name: 'Boutique Hotel & Lounge',
    category: 'Hospitality',
    description: 'Serene multi-service hospitality site combining room highlights, dining, guest FAQ, and booking.',
    primaryColor: '#1F2937',
    accentColor: '#9A3412',
    backgroundColor: '#FCFCFB',
    surfaceColor: '#FFFFFF',
    textColor: '#1F2937',
    fontHeading: 'Playfair Display',
    fontBody: 'Inter',
    heroTitle: 'Quiet comfort with signature dining downstairs',
    heroSubtitle: 'Stay, dine, and unwind in thoughtfully designed rooms and welcoming communal spaces.',
    tags: ['Rooms', 'Dining', 'Concierge'],
  },
];

export function buildDefaultWebsiteConfig(
  templateId: WebsiteTemplateId,
  tenantName: string,
  opts?: { address?: string; phone?: string; email?: string; brandColor?: string; logoUrl?: string }
): WebsiteConfigDocument {
  const tpl = STANDARD_WEBSITE_TEMPLATES.find((t) => t.id === templateId) || STANDARD_WEBSITE_TEMPLATES[0];
  const primary = opts?.brandColor || tpl.accentColor;

  return {
    templateId: tpl.id,
    brand: {
      siteName: tenantName,
      tagline: tpl.heroSubtitle,
      logoUrl: opts?.logoUrl || '',
      primaryColor: primary,
      accentColor: tpl.primaryColor,
      backgroundColor: tpl.backgroundColor,
      surfaceColor: tpl.surfaceColor,
      textColor: tpl.textColor,
      fontHeading: tpl.fontHeading,
      fontBody: tpl.fontBody,
    },
    navigation: [
      { id: 'nav_menu', label: 'Menu', href: '#menu' },
      { id: 'nav_about', label: 'About', href: '#about' },
      { id: 'nav_gallery', label: 'Gallery', href: '#gallery' },
      { id: 'nav_location', label: 'Location', href: '#location' },
      { id: 'nav_faq', label: 'FAQ', href: '#faq' },
    ],
    sections: [
      {
        id: 'sec_hero',
        type: 'hero',
        enabled: true,
        heading: tpl.heroTitle,
        subheading: tpl.heroSubtitle,
        ctaLabel: 'Order Online',
        ctaHref: '#menu',
        imageUrl: '',
      },
      {
        id: 'sec_promo',
        type: 'promo',
        enabled: true,
        heading: 'Direct Order Perk',
        subheading: 'Order directly from our official website for fresh preparation and exclusive bundles.',
        ctaLabel: 'Browse Catalog',
        ctaHref: '#menu',
      },
      {
        id: 'sec_menu',
        type: 'menu',
        enabled: true,
        heading: 'Menu & Catalog',
        subheading: 'Live products synced directly from your KOJI Commerce catalog.',
      },
      {
        id: 'sec_about',
        type: 'about',
        enabled: true,
        heading: `About ${tenantName}`,
        subheading: 'Quality ingredients, consistent craft, and genuine hospitality.',
        body: `Welcome to ${tenantName}. We prepare every order with care, sourcing fresh ingredients daily so our guests enjoy dependable quality whether dining in, picking up, or ordering delivery.`,
      },
      {
        id: 'sec_gallery',
        type: 'gallery',
        enabled: true,
        heading: 'Inside Our Space',
        subheading: 'Highlights from our kitchen, bar, and guest table.',
        items: [
          { id: 'gal_1', title: 'Signature Dish', subtitle: 'Chef favorite' },
          { id: 'gal_2', title: 'Fresh Brews & Drinks', subtitle: 'Crafted to order' },
          { id: 'gal_3', title: 'Warm Atmosphere', subtitle: 'Designed for gathering' },
        ],
      },
      {
        id: 'sec_delivery',
        type: 'delivery_pickup',
        enabled: true,
        heading: 'Delivery & Pickup',
        subheading: 'Choose how you want to enjoy your order.',
        body: 'Fast in-store pickup with live readiness status and direct local delivery options.',
      },
      {
        id: 'sec_reservation',
        type: 'reservation',
        enabled: tpl.id === 'restaurant' || tpl.id === 'casual_dining' || tpl.id === 'fine_dining' || tpl.id === 'hotel_hospitality',
        heading: 'Reserve a Table',
        subheading: 'Request a booking and our team will confirm promptly.',
      },
      {
        id: 'sec_testimonials',
        type: 'testimonials',
        enabled: true,
        heading: 'Guest Reviews',
        subheading: 'What our customers appreciate most.',
        items: [
          { id: 'rev_1', title: 'Nadia P.', subtitle: 'Verified Guest', detail: 'Consistent flavor, clean presentation, and fast pickup every time.', rating: 5 },
          { id: 'rev_2', title: 'Raka W.', subtitle: 'Regular Customer', detail: 'Online ordering is super straightforward and the staff is always welcoming.', rating: 5 },
        ],
      },
      {
        id: 'sec_location',
        type: 'location',
        enabled: true,
        heading: 'Visit Us',
        subheading: opts?.address || 'Add your street address in Website Studio → Contact & Location.',
      },
      {
        id: 'sec_hours',
        type: 'hours',
        enabled: true,
        heading: 'Operating Hours',
        subheading: 'Daily 08:00 – 22:00 (configurable in Website Studio).',
      },
      {
        id: 'sec_blog',
        type: 'blog',
        enabled: true,
        heading: 'Stories & Updates',
        subheading: 'Seasonal releases, kitchen notes, and upcoming events.',
      },
      {
        id: 'sec_faq',
        type: 'faq',
        enabled: true,
        heading: 'Frequently Asked Questions',
        subheading: 'Quick answers about ordering, allergens, and reservations.',
      },
      {
        id: 'sec_contact',
        type: 'contact',
        enabled: true,
        heading: 'Get in Touch',
        subheading: 'Questions about catering, large orders, or partnerships? Reach out anytime.',
      },
    ],
    contact: {
      phone: opts?.phone || '',
      email: opts?.email || '',
      address: opts?.address || '',
      mapEmbedUrl: '',
      openingHours: 'Daily 08:00 – 22:00',
      deliveryNote: 'Local delivery available during operating hours.',
      pickupNote: 'Express counter pickup ready in 10–20 minutes.',
    },
    social: {
      instagram: '',
      tiktok: '',
      whatsapp: opts?.phone || '',
      facebook: '',
    },
    footer: {
      copyrightText: `© ${new Date().getFullYear()} ${tenantName}. Powered by KOJI (RAW DIGITAL TECH).`,
      aboutShort: `${tenantName} — fresh craft, seamless online ordering.`,
    },
    seo: {
      metaTitle: `${tenantName} — Official Website & Online Ordering`,
      metaDescription: tpl.heroSubtitle,
      ogImageUrl: '',
    },
    commerce: {
      orderingEnabled: true,
      reservationEnabled: tpl.id === 'restaurant' || tpl.id === 'casual_dining' || tpl.id === 'fine_dining' || tpl.id === 'hotel_hospitality',
      showPrices: true,
      cardStyle: tpl.id === 'fine_dining' ? 'editorial' : 'clean',
    },
  };
}
