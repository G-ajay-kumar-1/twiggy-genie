import dotenv from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import cors from "cors";
import jwt, { JwtPayload } from "jsonwebtoken";
import crypto from "node:crypto";
import { z } from "zod";
import { PrismaClient } from "@prisma/client";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";

dotenv.config({ path: path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../.env") });

const prisma = new PrismaClient();
const isProduction = process.env.NODE_ENV === "production";
const configuredJwtSecret = process.env.JWT_SECRET?.trim();
if (isProduction && (!configuredJwtSecret || configuredJwtSecret.length < 32)) {
  throw new Error("JWT_SECRET must be set to at least 32 characters in production.");
}
const JWT_SECRET = configuredJwtSecret || "development-only-change-me";
const app = express();
const configuredFrontendUrls = [
  process.env.FRONTEND_URL,
  ...(process.env.FRONTEND_URLS ?? "").split(",")
].map((value) => value?.trim()).filter((value): value is string => Boolean(value));
const frontendOrigins = new Set(configuredFrontendUrls.map((value) => new URL(value).origin));
if (isProduction && frontendOrigins.size === 0) {
  throw new Error("Set FRONTEND_URL or FRONTEND_URLS to the allowed frontend origin(s).");
}
if (isProduction && [...frontendOrigins].some((origin) => !origin.startsWith("https://"))) {
  throw new Error("Production frontend origins must use HTTPS.");
}
if (!isProduction) {
  for (const origin of [
    "http://localhost:5173",
    "http://localhost:5174",
    "http://127.0.0.1:5173",
    "http://127.0.0.1:5174"
  ]) frontendOrigins.add(origin);
}
app.use(cors({ origin: [...frontendOrigins], credentials: true }));
app.use(express.json({ limit: "1mb" }));

function userId(req: express.Request) {
  const token = req.headers.authorization?.replace(/^Bearer\s+/i, "");
  if (!token) return null;
  try {
    return String((jwt.verify(token, JWT_SECRET) as JwtPayload).sub);
  } catch {
    return null;
  }
}

async function getCart(userId: string) {
  return prisma.cart.findUnique({
    where: { userId },
    include: { items: { include: { dish: { include: { restaurant: true } } } } }
  });
}

async function cartHash(userId: string) {
  const cart = await getCart(userId);
  const items = cart?.items.map((item) => ({ dishId: item.dishId, quantity: item.quantity })).sort((a, b) => a.dishId.localeCompare(b.dishId)) ?? [];
  return crypto.createHash("sha256").update(JSON.stringify(items)).digest("hex");
}

function restrictionError(dish: any, profile: any) {
  if (profile?.diet === "veg" && dish.vegType === "nonveg") return "vegetarian restriction";
  if (profile?.diet === "jain" && !dish.jainFriendly) return "Jain restriction";
  if (profile?.diet === "eggetarian" && dish.vegType === "nonveg") return "eggetarian restriction";
  const conflicts = dish.allergens.filter((a: string) => (profile?.allergens ?? []).some((x: string) => x.toLowerCase() === a.toLowerCase()));
  return conflicts.length ? `allergen conflict: ${conflicts.join(", ")}` : null;
}

function registerTools(server: McpServer, authUserId: string) {
  server.registerTool("search_restaurants", {
    description: "Search the live restaurant dataset using city, cuisine, name or open status.",
    inputSchema: z.object({ city: z.string().optional(), cuisine: z.string().optional(), q: z.string().optional(), openOnly: z.boolean().optional() }),
  }, async ({ city, cuisine, q, openOnly }) => {
    const items = await prisma.restaurant.findMany({
      where: {
        ...(city ? { city: { equals: city, mode: "insensitive" } } : {}),
        ...(cuisine ? { cuisine: { equals: cuisine, mode: "insensitive" } } : {}),
        ...(q ? { OR: [{ name: { contains: q, mode: "insensitive" } }, { cuisine: { contains: q, mode: "insensitive" } }] } : {}),
        ...(openOnly ? { isOpen: true } : {})
      }, take: 50
    });
    return { content: [{ type: "text", text: JSON.stringify(items) }] };
  });

  server.registerTool("get_menu", {
    description: "Get a restaurant menu and filter dishes by diet, allergy and budget.",
    inputSchema: z.object({ restaurantId: z.string(), maxPrice: z.number().optional(), vegOnly: z.boolean().optional(), jainOnly: z.boolean().optional() }),
  }, async ({ restaurantId, maxPrice, vegOnly, jainOnly }) => {
    const items = await prisma.dish.findMany({ where: { restaurantId, ...(maxPrice ? { price: { lte: maxPrice } } : {}), ...(vegOnly ? { vegType: { not: "nonveg" } } : {}), ...(jainOnly ? { jainFriendly: true } : {}) }, take: 100 });
    return { content: [{ type: "text", text: JSON.stringify(items) }] };
  });

  server.registerTool("add_to_cart", {
    description: "Add a dish to the authenticated user's cart after server-side diet and allergen validation.",
    inputSchema: z.object({ dishId: z.string(), quantity: z.number().int().min(1).max(20).default(1) }),
  }, async ({ dishId, quantity }) => {
    const id = authUserId;
    const dish = await prisma.dish.findUnique({ where: { id: dishId }, include: { restaurant: true } });
    if (!dish) return { isError: true, content: [{ type: "text", text: "Dish not found" }] };
    if (!dish.restaurant.isOpen) return { isError: true, content: [{ type: "text", text: "Restaurant is closed" }] };
    const profile = await prisma.userProfile.findUnique({ where: { userId: id } });
    const blocked = restrictionError(dish, profile);
    if (blocked) return { isError: true, content: [{ type: "text", text: blocked }] };
    const cart = await prisma.cart.upsert({ where: { userId: id }, update: {}, create: { userId: id } });
    await prisma.cartItem.upsert({ where: { cartId_dishId: { cartId: cart.id, dishId } }, update: { quantity: { increment: quantity } }, create: { cartId: cart.id, dishId, quantity } });
    return { content: [{ type: "text", text: JSON.stringify(await getCart(id)) }] };
  });

  server.registerTool("view_cart", { description: "View the authenticated user's persistent cart.", inputSchema: z.object({}) }, async () => {
    const id = authUserId;
    return { content: [{ type: "text", text: JSON.stringify(await getCart(id)) }] };
  });

  server.registerTool("preview_order", { description: "Create an expiring confirmation ID without placing an order.", inputSchema: z.object({}) }, async () => {
    const id = authUserId;
    const cart = await getCart(id);
    if (!cart?.items.length) return { isError: true, content: [{ type: "text", text: "Cart is empty" }] };
    if (new Set(cart.items.map((i) => i.dish.restaurantId)).size > 1) return { isError: true, content: [{ type: "text", text: "Use dishes from one restaurant" }] };
    const profile = await prisma.userProfile.findUnique({ where: { userId: id } });
    for (const item of cart.items) { const blocked = restrictionError(item.dish, profile); if (blocked) return { isError: true, content: [{ type: "text", text: blocked }] }; }
    const subtotal = cart.items.reduce((sum, i) => sum + i.dish.price * i.quantity, 0);
    if (profile?.budget && subtotal > profile.budget) return { isError: true, content: [{ type: "text", text: `Budget exceeded: ₹${profile.budget}` }] };
    if (subtotal > 2000) return { isError: true, content: [{ type: "text", text: "Orders above ₹2,000 require additional explicit confirmation" }] };
    const restaurantId = cart.items[0].dish.restaurantId;
    const deliveryFee = subtotal > 500 ? 0 : 49;
    const tax = Math.round(subtotal * 0.05);
    const total = subtotal + deliveryFee + tax;
    const address = await prisma.address.findFirst({ where: { userId: id, isDefault: true } });
    const order = await prisma.order.create({ data: { number: `TG-${crypto.randomBytes(4).toString("hex").toUpperCase()}`, userId: id, restaurantId, subtotal, deliveryFee, tax, total, deliveryAddress: address?.line1 ?? "No delivery address", estimatedMinutes: 30, isPreview: true, items: { create: cart.items.map((i) => ({ dishId: i.dishId, quantity: i.quantity, unitPrice: i.dish.price })) } } });
    const confirmation = await prisma.orderConfirmation.create({ data: { orderId: order.id, userId: id, cartHash: await cartHash(id), expiresAt: new Date(Date.now() + 10 * 60 * 1000) } });
    return { content: [{ type: "text", text: JSON.stringify({ confirmationId: confirmation.id, expiresAt: confirmation.expiresAt, total, estimatedMinutes: 30 }) }] };
  });

  server.registerTool("place_order", { description: "Place an order only with a valid, unused, unexpired confirmation ID.", inputSchema: z.object({ confirmationId: z.string() }) }, async ({ confirmationId }) => {
    const id = authUserId;
    const confirmation = await prisma.orderConfirmation.findUnique({ where: { id: confirmationId }, include: { order: true } });
    if (!confirmation) return { isError: true, content: [{ type: "text", text: "Invalid confirmation ID" }] };
    if (confirmation.userId !== id) return { isError: true, content: [{ type: "text", text: "Confirmation belongs to another user" }] };
    if (confirmation.usedAt) return { isError: true, content: [{ type: "text", text: "Already used" }] };
    if (confirmation.expiresAt.getTime() < Date.now()) return { isError: true, content: [{ type: "text", text: "Expired confirmation ID" }] };
    if (confirmation.cartHash !== await cartHash(id)) return { isError: true, content: [{ type: "text", text: "Cart changed after preview" }] };
    const order = await prisma.order.update({ where: { id: confirmation.orderId }, data: { isPreview: false, status: "PLACED", statusHistory: { create: { status: "PLACED" } } }, include: { restaurant: true, items: { include: { dish: true } } } });
    await prisma.orderConfirmation.update({ where: { id: confirmation.id }, data: { usedAt: new Date() } });
    await prisma.cart.deleteMany({ where: { userId: id } });
    return { content: [{ type: "text", text: JSON.stringify(order) }] };
  });

  server.registerTool("track_order", { description: "Track an authenticated user's order.", inputSchema: z.object({ orderId: z.string() }) }, async ({ orderId }) => {
    const id = authUserId;
    const order = await prisma.order.findFirst({ where: { id: orderId, userId: id }, include: { statusHistory: true, restaurant: true } });
    if (!order) return { isError: true, content: [{ type: "text", text: "Order not found" }] };
    return { content: [{ type: "text", text: JSON.stringify({ status: order.status, estimatedMinutes: order.estimatedMinutes, timeline: order.statusHistory }) }] };
  });

  server.registerTool("cancel_order", { description: "Cancel an eligible authenticated user's order.", inputSchema: z.object({ orderId: z.string() }) }, async ({ orderId }) => {
    const id = authUserId;
    const order = await prisma.order.findFirst({ where: { id: orderId, userId: id } });
    if (!order) return { isError: true, content: [{ type: "text", text: "Order not found" }] };
    if (!["PLACED", "ACCEPTED"].includes(order.status)) return { isError: true, content: [{ type: "text", text: "Order can no longer be cancelled" }] };
    const cancelled = await prisma.order.update({ where: { id: order.id }, data: { status: "CANCELLED", statusHistory: { create: { status: "CANCELLED" } } } });
    return { content: [{ type: "text", text: JSON.stringify(cancelled) }] };
  });
}

app.get("/health", async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({ status: "ok", database: "connected" });
  } catch (error) {
    console.error("MCP health check failed", error instanceof Error ? error.message : "Unknown error");
    res.status(503).json({ status: "error", database: "unavailable" });
  }
});

app.all("/mcp", async (req, res) => {
  if (!req.headers.authorization) return res.status(401).json({ error: "Bearer token required" });
  const authUserId = userId(req);
  if (!authUserId) return res.status(401).json({ error: "Invalid bearer token" });
  const server = new McpServer({ name: "twiggy-genie-mcp", version: "1.0.0" });
  registerTools(server, authUserId);
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
  await server.connect(transport);
  await transport.handleRequest(req, res, (req as any).body);
});

const port = Number(process.env.NODE_ENV === "production"
  ? process.env.PORT ?? process.env.MCP_PORT ?? 5001
  : process.env.MCP_PORT ?? 5001);
app.listen(port, () => console.log(`Twiggy Genie MCP listening on http://localhost:${port}/mcp`));
