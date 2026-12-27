import { PrismaClient } from "@prisma/client";
import fs from "node:fs";
import path from "node:path";

const prisma = new PrismaClient();
const dataDir = path.resolve(process.cwd(), "dataset", "twiggy_genie_v1");

async function main() {
  const restaurants = JSON.parse(fs.readFileSync(path.join(dataDir, "restaurants.json"), "utf8"));
  const dishes = JSON.parse(fs.readFileSync(path.join(dataDir, "dishes.json"), "utf8"));

  await prisma.restaurant.createMany({
    data: restaurants.map((r: any) => ({
      id: r.id, name: r.name, city: r.city, cuisine: r.cuisine,
      description: r.description, lat: r.lat, lng: r.lng, rating: r.rating,
      openHours: r.open_hours, isOpen: r.is_open, priceBand: r.price_band
    })),
    skipDuplicates: true
  });
  await prisma.dish.createMany({
    data: dishes.map((d: any) => ({
      id: d.id, restaurantId: d.restaurant_id, name: d.name,
      vegType: d.veg_type, jainFriendly: d.jain_friendly,
      spiceLevel: d.spice_level, allergens: d.allergens,
      price: d.price, prepMinutes: d.prep_minutes, rating: d.rating
    })),
    skipDuplicates: true
  });

  const [restaurantCount, dishCount] = await Promise.all([
    prisma.restaurant.count(), prisma.dish.count()
  ]);
  console.log(`Seeded ${restaurantCount} restaurants and ${dishCount} dishes`);
}

main().finally(() => prisma.$disconnect()).catch((error) => {
  console.error(error);
  process.exit(1);
});
