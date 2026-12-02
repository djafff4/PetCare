// Midtrans Payment Adapter + Perhitungan Komisi 10% & Biaya PG 1,5% (PRD Bagian 12 & 13)

export const COMMISSION_RATE = 0.1; // 10% komisi platform
export const PG_FEE_RATE = 0.015; // 1,5% biaya payment gateway
export const MONTHLY_SUBSCRIPTION_FEE = 100000; // Rp 100.000/bulan
export const MONTHLY_FIXED_COST_ASSUMPTION = 1000000; // Rp 1.000.000/bulan (BEP ~79 transaksi / 10 mitra)

export function calculateReservationBreakdown(grossAmount) {
  const gross = Math.max(0, Math.round(Number(grossAmount) || 0));
  const platformCommission = Math.round(gross * COMMISSION_RATE);
  const pgFee = Math.round(gross * PG_FEE_RATE);
  const netPlatformMargin = platformCommission - pgFee;
  const partnerNetAmount = gross - platformCommission;

  return {
    grossAmount: gross,
    platformCommission,
    pgFee,
    netPlatformMargin,
    partnerNetAmount
  };
}

export function calculateSubscriptionBreakdown(amount = MONTHLY_SUBSCRIPTION_FEE) {
  const gross = Math.round(Number(amount) || MONTHLY_SUBSCRIPTION_FEE);
  const pgFee = Math.round(gross * PG_FEE_RATE);
  return {
    grossAmount: gross,
    platformCommission: gross,
    pgFee,
    netPlatformMargin: gross - pgFee,
    partnerNetAmount: 0
  };
}

export async function createMidtransSnapSession({ orderId, grossAmount, customerName, customerEmail, itemName }) {
  const serverKey = process.env.MIDTRANS_SERVER_KEY;
  const isProd = process.env.MIDTRANS_IS_PRODUCTION === 'true';

  // If live Midtrans key is provided in .env, create real Snap transaction
  if (serverKey && process.env.MIDTRANS_MODE !== 'simulation') {
    const baseUrl = isProd
      ? 'https://app.midtrans.com/snap/v1/transactions'
      : 'https://app.sandbox.midtrans.com/snap/v1/transactions';
    const auth = Buffer.from(`${serverKey}:`).toString('base64');
    const resp = await fetch(baseUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Basic ${auth}`
      },
      body: JSON.stringify({
        transaction_details: { order_id: orderId, gross_amount: grossAmount },
        item_details: [{ id: orderId, price: grossAmount, quantity: 1, name: String(itemName).slice(0, 50) }],
        customer_details: { first_name: customerName, email: customerEmail }
      })
    });
    if (resp.ok) {
      const data = await resp.json();
      return { mode: isProd ? 'production' : 'sandbox', token: data.token, redirectUrl: data.redirect_url };
    }
  }

  // Interactive Local Simulation Mode (default)
  return {
    mode: 'simulation',
    token: `SIM-SNAP-${orderId}`,
    redirectUrl: null,
    availableMethods: [
      { id: 'qris_simulasi', label: 'QRIS (Midtrans Simulasi)', badge: 'Instan' },
      { id: 'va_bca_simulasi', label: 'BCA Virtual Account', badge: 'Otomatis' },
      { id: 'va_mandiri_simulasi', label: 'Mandiri Bill / VA', badge: 'Otomatis' },
      { id: 'gopay_simulasi', label: 'GoPay / E-Wallet', badge: 'Instan' }
    ]
  };
}
