import type {
  KojiOrder,
  OrderStatus as OpsOrderStatus,
  PaymentStatus as OpsPaymentStatus,
} from '../data/kojiOpsData';
import type { Order } from '../types/koji';

export function mapStorefrontStatusToOps(status: Order['status']): OpsOrderStatus {
  switch (status) {
    case 'Pending':
      return 'pending';
    case 'Brewing':
    case 'Order Confirmed':
    case 'Preparing':
      return 'preparing';
    case 'Ready':
    case 'Ready for Dispatch':
    case 'On the Way':
      return 'ready';
    case 'Served':
    case 'Delivered':
      return 'completed';
    case 'Cancelled':
      return 'cancelled';
    default:
      return 'pending';
  }
}

export function mapStorefrontPaymentToOps(status: Order['paymentStatus']): OpsPaymentStatus {
  switch (status) {
    case 'Paid':
      return 'paid';
    case 'Pending':
      return 'waiting_payment';
    case 'AwaitingVerification':
      return 'pending_verification';
    default:
      return 'unpaid';
  }
}

export function mapOpsStatusToStorefront(
  status: OpsOrderStatus,
  fulfillmentMethod: Order['fulfillmentMethod']
): Order['status'] {
  if (fulfillmentMethod === 'shipping') {
    switch (status) {
      case 'pending':
        return 'Order Confirmed';
      case 'preparing':
        return 'Preparing';
      case 'ready':
        return 'On the Way';
      case 'completed':
        return 'Delivered';
      case 'cancelled':
        return 'Cancelled';
      default:
        return 'Order Confirmed';
    }
  }
  switch (status) {
    case 'pending':
      return 'Pending';
    case 'preparing':
      return 'Brewing';
    case 'ready':
      return 'Ready';
    case 'completed':
      return 'Served';
    case 'cancelled':
      return 'Cancelled';
    default:
      return 'Pending';
  }
}

export function mapOpsPaymentToStorefront(status: OpsPaymentStatus): Order['paymentStatus'] {
  switch (status) {
    case 'paid':
      return 'Paid';
    case 'waiting_payment':
      return 'Pending';
    case 'pending_verification':
      return 'AwaitingVerification';
    case 'refunded':
      return 'Failed';
    default:
      return 'Unpaid';
  }
}

export function mapStorefrontOrderToOps(
  order: Order,
  customerName: string,
  customerPhone: string,
  memberId: string
): KojiOrder {
  const orderType: KojiOrder['orderType'] =
    order.fulfillmentMethod === 'dine_in'
      ? 'Dine In'
      : order.fulfillmentMethod === 'takeaway'
      ? 'Takeaway'
      : 'Delivery';
  const orderChannel: KojiOrder['orderChannel'] =
    order.fulfillmentMethod === 'dine_in'
      ? 'QR Meja'
      : order.fulfillmentMethod === 'takeaway'
      ? 'Takeaway Self'
      : 'Web Delivery';
  const tableOrAddress =
    order.fulfillmentMethod === 'dine_in'
      ? order.tableNumber || 'A01'
      : order.fulfillmentMethod === 'takeaway'
      ? order.queueNumber || order.pickupMethod || 'Takeaway'
      : order.deliveryAddress || 'Delivery';

  return {
    id: order.id,
    orderNumber: order.id,
    userId: memberId || 'storefront-member',
    customerName,
    customerPhone,
    orderType,
    orderChannel,
    tableOrAddress,
    notes: order.courierNotes || '',
    items: order.items.map((it, idx) => ({
      productId: `sf-item-${idx}`,
      name: it.name,
      price: it.quantity > 0 ? Math.round(it.price / it.quantity) : it.price,
      qty: it.quantity,
      note: it.variantLabel || undefined,
    })),
    subtotal: order.subtotal,
    discount: order.discount,
    total: order.total,
    paymentMethod: 'QRIS',
    paymentStatus: mapStorefrontPaymentToOps(order.paymentStatus),
    paymentRef: `QRIS-${order.id}`,
    memberId: memberId || 'KJ-GUEST',
    status: mapStorefrontStatusToOps(order.status),
    posConfirmed: order.paymentStatus === 'Paid',
    earnedPoints: order.pointsAwarded || 0,
    createdAt: new Date(order.createdAt || Date.now()),
  };
}
