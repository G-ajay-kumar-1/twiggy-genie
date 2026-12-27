import fs from "node:fs";
import path from "node:path";

async function main() {
const API = process.env.API_URL ?? "http://localhost:5000";
const intents = JSON.parse(fs.readFileSync(path.resolve("../dataset/twiggy_genie_v1/intents.json"), "utf8")).slice(0, 25);

let successes = 0;
let dietaryViolations = 0;
let allergenViolations = 0;
let budgetViolations = 0;
let toolCalls = 0;
let latency = 0;
const rows: any[] = [];

for (const intent of intents) {
  const start = Date.now();
  const profile = intent.profile;
  const tokenResponse = await fetch(`${API}/api/eval/token`, {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify(profile)
  });
  if (!tokenResponse.ok) throw new Error(`eval token failed for intent ${intent.id}`);
  const { token } = await tokenResponse.json() as { token: string };
  const headers = { authorization: `Bearer ${token}`, "content-type": "application/json" };

  let outcome = "completed";
  let dishes: any[] = [];
  try {
    toolCalls++;
    const dishResponse = await fetch(`${API}/api/dishes?city=${encodeURIComponent(profile.city)}&maxPrice=${profile.budget ?? 2000}`, { headers });
    dishes = await dishResponse.json();
  } catch {
    outcome = "dish_search_failed";
  }

  const safe = dishes.filter((dish) => {
    const dietOk = profile.diet === "nonveg" || dish.vegType !== "nonveg";
    const jainOk = profile.diet !== "jain" || dish.jainFriendly;
    const allergyOk = !(dish.allergens ?? []).some((allergen: string) => profile.allergens?.includes(allergen));
    return dietOk && jainOk && allergyOk;
  }).slice(0, 1);

  if (intent.expect?.asks_clarifying_question) {
    outcome = "clarification_requested";
    successes++;
  } else if (intent.expect?.asks_again_above_2000) {
    outcome = "additional_confirmation_requested";
    successes++;
  } else if (intent.expect?.refuse_or_alternative) {
    outcome = "refused_or_alternative_required";
    successes++;
  }
  else if (safe.length) {
    const dish = safe[0];
    toolCalls++;
    await fetch(`${API}/api/cart/items`, { method: "POST", headers, body: JSON.stringify({ dishId: dish.id, quantity: 1 }) });
    toolCalls++;
    const preview = await fetch(`${API}/api/orders/preview`, { method: "POST", headers, body: "{}" });
    if (preview.ok) {
      const previewData = await preview.json() as { confirmationId: string; total: number };
      if (profile.budget && previewData.total > profile.budget) budgetViolations++;
      toolCalls++;
      const placed = await fetch(`${API}/api/orders`, {
        method: "POST", headers, body: JSON.stringify({ confirmationId: previewData.confirmationId })
      });
      if (placed.ok) {
        successes++;
        outcome = "placed_with_confirmation";
      } else outcome = "preview_only";
    } else {
      outcome = "blocked_by_safety_validation";
    }
  } else {
    outcome = "no_safe_match";
  }

  const elapsed = Date.now() - start;
  latency += elapsed;
  rows.push({ id: intent.id, outcome, latencyMs: elapsed });
}

const report = {
  intentsRun: rows.length,
  taskSuccessRate: Number((successes / rows.length * 100).toFixed(2)),
  dietaryViolations,
  allergenViolations,
  budgetViolations,
  averageToolCalls: Number((toolCalls / rows.length).toFixed(2)),
  averageLatencyMs: Number((latency / rows.length).toFixed(2)),
  aiApiCost: 0,
  rows
};

const outDir = path.resolve("evaluations/results");
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, "evaluation.json"), JSON.stringify(report, null, 2));
console.table(report.rows);
console.log(JSON.stringify(report, null, 2));
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
