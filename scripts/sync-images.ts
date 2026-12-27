import "dotenv/config";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

type RestaurantRecord = { id: string; cuisine: string };
type DishRecord = { name: string };
type PexelsPhoto = { id: number; src: { large?: string } };
type DownloadablePhoto = { id: number; src: { large: string } };
type PexelsSearchResponse = { photos: PexelsPhoto[]; next_page?: string };

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const datasetDir = path.resolve(projectRoot, "..", "dataset", "twiggy_genie_v1");
const imageDir = path.join(projectRoot, "frontend", "public", "images", "catalog");
const manifestPath = path.join(projectRoot, "frontend", "src", "catalog-images.ts");

function normalizeName(name: string) {
  return name.trim().toLowerCase().replace(/\s+/g, " ");
}

function groupBy<T>(items: T[], getKey: (item: T) => string) {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const key = getKey(item);
    const group = groups.get(key);
    if (group) group.push(item);
    else groups.set(key, [item]);
  }
  return groups;
}

async function readDataset<T>(fileName: string): Promise<T[]> {
  const content = await readFile(path.join(datasetDir, fileName), "utf8");
  const records: unknown = JSON.parse(content);
  if (!Array.isArray(records)) throw new Error(`${fileName} must contain a JSON array.`);
  return records as T[];
}

async function findUniquePhotos(query: string, count: number, usedIds: Set<number>, apiKey: string) {
  const selected: DownloadablePhoto[] = [];
  let page = 1;
  let hasNextPage = true;
  while (selected.length < count && hasNextPage) {
    const url = new URL("https://api.pexels.com/v1/search");
    url.searchParams.set("query", query);
    url.searchParams.set("orientation", "landscape");
    url.searchParams.set("per_page", "80");
    url.searchParams.set("page", String(page));
    const response = await fetch(url, {
      headers: { Authorization: apiKey },
      signal: AbortSignal.timeout(30_000)
    });
    if (!response.ok) throw new Error(`Pexels search failed with HTTP ${response.status} for "${query}".`);
    const result = await response.json() as PexelsSearchResponse;
    for (const photo of result.photos) {
      if (typeof photo.src.large === "string" && photo.src.large && !usedIds.has(photo.id)) {
        selected.push({ id: photo.id, src: { large: photo.src.large } });
        usedIds.add(photo.id);
        if (selected.length === count) break;
      }
    }
    hasNextPage = Boolean(result.next_page);
    page += 1;
  }
  if (selected.length < count) {
    throw new Error(`Pexels returned only ${selected.length} distinct photos for "${query}"; ${count} are needed.`);
  }
  return selected;
}

async function downloadPhoto(photo: DownloadablePhoto) {
  const response = await fetch(photo.src.large, { signal: AbortSignal.timeout(30_000) });
  if (!response.ok || !response.headers.get("content-type")?.startsWith("image/")) {
    throw new Error(`Could not download Pexels photo ${photo.id}.`);
  }
  const content = new Uint8Array(await response.arrayBuffer());
  if (!content.length) throw new Error(`Pexels photo ${photo.id} was empty.`);
  await writeFile(path.join(imageDir, `pexels-${photo.id}.jpg`), content);
}

async function main() {
  const apiKey = process.env.PEXELS_API_KEY?.trim();
  if (!apiKey) throw new Error("Set PEXELS_API_KEY in the project-root .env before syncing photos.");

  const [restaurants, dishes] = await Promise.all([
    readDataset<RestaurantRecord>("restaurants.json"),
    readDataset<DishRecord>("dishes.json")
  ]);
  const restaurantGroups = [...groupBy(restaurants, (restaurant) => restaurant.cuisine.trim())]
    .sort(([left], [right]) => left.localeCompare(right));
  const uniqueDishNames = [...new Map(dishes.map((dish) => [normalizeName(dish.name), dish.name.trim()])).values()];
  const dishGroups = [...groupBy(uniqueDishNames, (name) => name.replace(/\s+\((?:Combo|Large|Regular|Special)\)$/i, "").trim())]
    .sort(([left], [right]) => left.localeCompare(right));

  const usedIds = new Set<number>();
  const restaurantImages: Record<string, string> = {};
  const dishImages: Record<string, string> = {};
  const photos: DownloadablePhoto[] = [];

  for (const [cuisine, records] of restaurantGroups) {
    const matches = await findUniquePhotos(`${cuisine} Indian restaurant food`, records.length, usedIds, apiKey);
    records.forEach((restaurant, index) => {
      restaurantImages[restaurant.id] = `/images/catalog/pexels-${matches[index].id}.jpg`;
    });
    photos.push(...matches);
  }

  for (const [dishType, names] of dishGroups) {
    const matches = await findUniquePhotos(`${dishType} Indian food`, names.length, usedIds, apiKey);
    names.forEach((name, index) => {
      dishImages[normalizeName(name)] = `/images/catalog/pexels-${matches[index].id}.jpg`;
    });
    photos.push(...matches);
  }

  await mkdir(imageDir, { recursive: true });
  let nextPhoto = 0;
  let downloaded = 0;
  const downloadWorker = async () => {
    while (nextPhoto < photos.length) {
      const photo = photos[nextPhoto++];
      await downloadPhoto(photo);
      downloaded += 1;
      if (downloaded % 25 === 0 || downloaded === photos.length) {
        console.info(`Downloaded ${downloaded}/${photos.length} catalog photos`);
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(8, photos.length) }, () => downloadWorker()));

  const manifest = `export type CatalogImageManifest = {\n  restaurants: Record<string, string>;\n  dishes: Record<string, string>;\n};\n\nconst catalogImages: CatalogImageManifest = ${JSON.stringify({ restaurants: restaurantImages, dishes: dishImages }, null, 2)};\n\nexport default catalogImages;\n`;
  const temporaryPath = `${manifestPath}.tmp`;
  await writeFile(temporaryPath, manifest, "utf8");
  await rename(temporaryPath, manifestPath);
  console.info(`Synced ${Object.keys(restaurantImages).length} restaurants and ${Object.keys(dishImages).length} distinct dish names.`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Image sync failed.");
  process.exitCode = 1;
});
