import type { OrderStatus } from '../types/koji';

export const STREAK_DAY_LABELS = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'] as const;

export interface KojiPersonaGreeting {
  badge: string;
  headline: string;
  subline: string;
}

export function getKojiPersonaGreeting(rawName?: string): KojiPersonaGreeting {
  const firstName = (rawName || '').trim().split(/\s+/)[0] || 'Teman Koji';
  const hour = new Date().getHours();

  if (hour >= 5 && hour < 11) {
    return {
      badge: 'Pagi di Griya Shanta',
      headline: `Selamat pagi, ${firstName}!`,
      subline: 'Mulai hari dengan Kopag & seduhan Single-Origin hangat di KOJI SPACE.',
    };
  }
  if (hour >= 11 && hour < 15) {
    return {
      badge: 'Daylight Break',
      headline: `Waktunya rehat sejenak, ${firstName}.`,
      subline: 'Take your Pleasure in your Leisure — kopi dingin & menu makan siang siap menemani.',
    };
  }
  if (hour >= 15 && hour < 18) {
    return {
      badge: 'Sore Santai',
      headline: `Halo sore, ${firstName}!`,
      subline: 'Pas banget buat nugas, Coffeetalk, atau kumpul bareng di area taman KOJI.',
    };
  }
  return {
    badge: 'After Dark Session',
    headline: `Selamat malam, ${firstName}.`,
    subline: 'Nikmati suasana tenang After Dark sambil menyelesaikan aktivitasmu malam ini.',
  };
}

export function getWarmOrderStatusCopy(status: OrderStatus): string {
  switch (status) {
    case 'Pending':
      return 'Pesananmu sudah kami terima. Sebentar lagi barista mulai menyiapkan ya!';
    case 'Order Confirmed':
      return 'Pesanan terkonfirmasi! Barista kami segera menyeduh dengan penuh perhatian.';
    case 'Brewing':
    case 'Preparing':
      return 'Sedang diracik & diseduh segar oleh tim bar KOJI SPACE.';
    case 'Ready':
      return 'Pesananmu sudah siap! Silakan ambil di bar atau tunggu di mejamu.';
    case 'Ready for Dispatch':
      return 'Pesanan sudah dikemas rapi dan menunggu kurir berangkat ke lokasimu.';
    case 'On the Way':
      return 'Kurir sedang dalam perjalanan menuju alamatmu. Selamat menunggu!';
    case 'Served':
      return 'Pesanan telah diantar. Take your Pleasure in your Leisure!';
    case 'Delivered':
      return 'Pesanan sudah tiba. Terima kasih sudah memesan dari KOJI SPACE!';
    case 'Cancelled':
      return 'Pesanan ini telah dibatalkan. Hubungi barista jika butuh bantuan.';
    default:
      return 'Status pesanan sedang diperbarui.';
  }
}
