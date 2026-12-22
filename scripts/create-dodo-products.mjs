// Creates the monthly Plus and Pro products in Dodo Payments, once for test mode and once for
// live mode (the key decides which). Prints the product ids to add to .env.local.
// Usage: node --env-file=.env.local scripts/create-dodo-products.mjs
// Prices are in cents and include tax; keep them the same as src/lib/plans.ts.

const PRODUCTS = [
  { env: "DODO_PLUS_PRODUCT_ID", name: "Sage AI Plus", price: 300 },
  { env: "DODO_PRO_PRODUCT_ID", name: "Sage AI Pro", price: 500 },
];

const key = process.env.DODO_PAYMENTS_API_KEY;
if (!key) {
  console.error("Add DODO_PAYMENTS_API_KEY to .env.local first.");
  process.exit(1);
}
const isLive = key.startsWith("dodo_live_");
const url = process.env.DODO_API_URL ?? `https://${isLive ? "live" : "test"}.dodopayments.com`;
console.log(isLive ? "Live mode: real payments." : "Test mode.");

for (const product of PRODUCTS) {
  if (process.env[product.env]) {
    console.log(`${product.env} is already set; skipped ${product.name}.`);
    continue;
  }
  const response = await fetch(`${url}/products`, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      name: product.name,
      tax_category: "saas",
      price: {
        type: "recurring_price",
        price: product.price,
        currency: "USD",
        tax_inclusive: true,
        discount_bps: 0,
        purchasing_power_parity: false,
        payment_frequency_count: 1,
        payment_frequency_interval: "Month",
        // How long the subscription may run in all; it renews each month until then.
        subscription_period_count: 10,
        subscription_period_interval: "Year",
      },
    }),
  });
  const json = await response.json().catch(() => null);
  if (!response.ok || !json?.product_id) {
    console.error(`Could not create ${product.name}: ${json?.message ?? response.status}`);
    process.exit(1);
  }
  console.log(`${product.env}=${json.product_id}`);
}
console.log("Add the lines above to .env.local.");
