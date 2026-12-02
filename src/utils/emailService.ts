import emailjs from '@emailjs/browser';
import { formatCurrencyINR } from './commerce';

export const EMAILJS_PUBLIC_KEY = 'u1XCPN5o6MgHC3yS2';
export const EMAILJS_SERVICE_ID = 'service_1ihvwko';
export const EMAILJS_OTP_TEMPLATE_ID = 'template_pi1rzmu';
export const EMAILJS_ORDER_TEMPLATE_ID = 'template_7jetc79';

let emailjsInitialized = false;

export function ensureEmailJsInitialized(): void {
  if (emailjsInitialized) return;
  try {
    emailjs.init({ publicKey: EMAILJS_PUBLIC_KEY });
    emailjsInitialized = true;
  } catch {
    // ignore init errors in restricted environments
  }
}

export interface OrderConfirmationEmailParams {
  email: string;
  customerName: string;
  orderNumber: string;
  itemsSummary: string;
  totalAmount: number;
  paymentMethod: string;
  deliveryAddress?: string;
}

export async function sendOrderConfirmationEmail(
  params: OrderConfirmationEmailParams,
): Promise<{ sent: boolean; email: string }> {
  const cleanEmail = params.email.trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return { sent: false, email: '' };
  }

  try {
    ensureEmailJsInitialized();
    await emailjs.send(EMAILJS_SERVICE_ID, EMAILJS_ORDER_TEMPLATE_ID, {
      email: cleanEmail,
      to_email: cleanEmail,
      customer_name: params.customerName || 'Valued Customer',
      order_number: params.orderNumber,
      order_id: params.orderNumber,
      items_summary: params.itemsSummary,
      total_amount: formatCurrencyINR(params.totalAmount),
      payment_method: params.paymentMethod,
      delivery_address: params.deliveryAddress || 'Digital / Verified Delivery',
    });
    return { sent: true, email: cleanEmail };
  } catch {
    return { sent: false, email: cleanEmail };
  }
}
