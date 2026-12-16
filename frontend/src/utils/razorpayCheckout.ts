declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => {
      open: () => void;
      on: (event: string, cb: (resp: unknown) => void) => void;
    };
  }
}

export function loadRazorpayScript(): Promise<boolean> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined') return resolve(false);
    if (window.Razorpay) return resolve(true);
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export interface RazorpaySuccessPayload {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

let cachedLogoDataUrl: string | null = null;

async function getRazorpayLogoDataUrl(): Promise<string | undefined> {
  if (cachedLogoDataUrl) return cachedLogoDataUrl;
  if (typeof window === 'undefined') return undefined;
  try {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('logo load failed'));
      img.src = '/Logo_wihtout_Background.png';
    });
    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, size, size);
    const pad = 10;
    const scale = Math.min((size - pad * 2) / img.width, (size - pad * 2) / img.height);
    const w = img.width * scale;
    const h = img.height * scale;
    ctx.drawImage(img, (size - w) / 2, (size - h) / 2, w, h);
    cachedLogoDataUrl = canvas.toDataURL('image/png');
    return cachedLogoDataUrl;
  } catch {
    return `${window.location.origin}/TownYaar_Logo.png`;
  }
}

export async function openRazorpayModal(params: {
  keyId: string;
  orderId: string;
  amountPaise: number;
  name: string;
  description: string;
  prefill?: { name?: string; contact?: string; email?: string };
}): Promise<RazorpaySuccessPayload> {
  const [loaded, logoUrl] = await Promise.all([
    loadRazorpayScript(),
    getRazorpayLogoDataUrl(),
  ]);
  if (!loaded || !window.Razorpay) {
    throw new Error('Failed to load Razorpay Checkout SDK. Check internet connection.');
  }

  return new Promise((resolve, reject) => {
    const rzp = new window.Razorpay!({
      key: params.keyId,
      amount: params.amountPaise,
      currency: 'INR',
      name: params.name,
      description: params.description,
      image: logoUrl,
      order_id: params.orderId,
      prefill: params.prefill || {},
      theme: { color: '#FF5A00', backdrop_color: '#0F2C4C' },
      handler: (response: RazorpaySuccessPayload) => {
        resolve(response);
      },
      modal: {
        ondismiss: () => reject(new Error('Payment cancelled by user')),
      },
    });
    rzp.on('payment.failed', () => {
      reject(new Error('Razorpay payment failed'));
    });
    rzp.open();
  });
}
