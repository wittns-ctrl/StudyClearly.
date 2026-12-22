// Creates the monthly Plus and Pro payment plans in Flutterwave, once per account (test mode
// and live mode each need their own). Prints the plan ids to add to .env.local.
// Usage: node --env-file=.env.local scripts/create-flutterwave-plans.mjs
// Prices come from src/lib/plans.ts; keep them the same.

const PLANS = [
  { env: "FLUTTERWAVE_PLUS_PLAN_ID", name: "Sage AI Plus", amount: 3 },
  { env: "FLUTTERWAVE_PRO_PLAN_ID", name: "Sage AI Pro", amount: 5 },
];

const key = process.env.FLUTTERWAVE_SECRET_KEY;
if (!key) {
  console.error("Add FLUTTERWAVE_SECRET_KEY to .env.local first.");
  process.exit(1);
}

for (const plan of PLANS) {
  if (process.env[plan.env]) {
    console.log(`${plan.env} is already set; skipped ${plan.name}.`);
    continue;
  }
  const response = await fetch("https://api.flutterwave.com/v3/payment-plans", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      name: plan.name,
      amount: plan.amount,
      interval: "monthly",
      currency: "USD",
    }),
  });
  const json = await response.json().catch(() => null);
  if (!response.ok || json?.status !== "success") {
    console.error(`Could not create ${plan.name}: ${json?.message ?? response.status}`);
    process.exit(1);
  }
  console.log(`${plan.env}=${json.data.id}`);
}
console.log("Add the lines above to .env.local.");
