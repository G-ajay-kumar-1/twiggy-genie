import catalogImages from "./catalog-images";

const images = {
  dosa: "/images/masala-dosa.jpg",
  idli: "/images/idli-sambar.jpg",
  biryani: "/images/hyderabadi-biryani.jpg",
  thali: "/images/indian-thali.jpg",
  chowMein: "https://upload.wikimedia.org/wikipedia/commons/a/a6/Homemade_Chow_mein_with_shrimps_and_meat_with_a_choy_and_Choung.jpg",
  chineseStirFry: "/images/chinese-stir-fry.jpg",
  salad: "/images/salad-platter.jpg",
  saladBowl: "/images/salad-bowl.jpg",
  gulabJamun: "https://upload.wikimedia.org/wikipedia/commons/c/c1/Gulab-jamun-wallpaper-1.jpg",
  cake: "/images/chocolate-cake.jpg",
  samosa: "https://upload.wikimedia.org/wikipedia/commons/c/c4/Samosas%2C_snack_food_at_Wikipedia%27s_16th_Birthday_celebration_in_Chittagong_%2801%29.jpg",
  paniPuri: "https://upload.wikimedia.org/wikipedia/commons/e/e9/Pani_Puri1.JPG",
  roll: "/images/kathi-roll.jpg",
  butterChicken: "https://upload.wikimedia.org/wikipedia/commons/4/41/Butter_Chicken_%26_Butter_Naan_-_Home_-_Chandigarh_-_India_-_0006.jpg",
  chickenTikka: "https://upload.wikimedia.org/wikipedia/commons/b/bd/Tandoorimumbai.jpg",
  paratha: "https://upload.wikimedia.org/wikipedia/commons/1/1e/Triangle_paratha_%28cropped%29.JPG",
  fishCurry: "https://upload.wikimedia.org/wikipedia/commons/d/da/Ilish_fish_curry_in_Bangladesh_.jpg"
};

const restaurantImages: [RegExp, string[]][] = [
  [/south indian|dosa/, [images.dosa, images.idli, images.thali]],
  [/biryani/, [images.biryani, images.thali]],
  [/north indian/, [images.butterChicken, images.paratha, images.biryani]],
  [/chinese/, [images.chowMein, images.chineseStirFry]],
  [/healthy|salad/, [images.salad, images.saladBowl]],
  [/dessert|sweet/, [images.gulabJamun, images.cake]],
  [/street/, [images.paniPuri, images.samosa, images.roll]]
];

function normalizedName(name: string) {
  return name.trim().toLowerCase().replace(/\s+/g, " ");
}

export function restaurantImage(cuisine: string, restaurantId: string) {
  const catalogImage = catalogImages.restaurants[restaurantId];
  if (catalogImage) return catalogImage;
  const pool = restaurantImages.find(([pattern]) => pattern.test(cuisine.toLowerCase()))?.[1] ?? [images.thali];
  const numericId = Number(restaurantId.replace(/\D/g, "")) || 0;
  return pool[Math.max(0, numericId - 1) % pool.length];
}

export function dishImage(name: string) {
  const key = normalizedName(name);
  const catalogImage = catalogImages.dishes[key];
  if (catalogImage) return catalogImage;
  if (/biryani|pulao/.test(key)) return images.biryani;
  if (/dosa/.test(key)) return images.dosa;
  if (/idli|sambar|vada|upma/.test(key)) return images.idli;
  if (/pani puri|samosa|chaat|vada pav|dabeli/.test(key)) return /pani puri|chaat/.test(key) ? images.paniPuri : images.samosa;
  if (/fish|prawn|crab|seafood/.test(key)) return images.fishCurry;
  if (/chicken|kebab|tikka/.test(key)) return images.chickenTikka;
  if (/cake|brownie|custard|ice cream|kulfi|rasmalai|gulab jamun|sweet/.test(key)) return /cake|brownie/.test(key) ? images.cake : images.gulabJamun;
  if (/salad|sprout|quinoa/.test(key)) return images.salad;
  if (/noodle|manchurian|schezwan|fried rice|chilli paneer/.test(key)) return /noodle/.test(key) ? images.chowMein : images.chineseStirFry;
  if (/paratha|naan|roti/.test(key)) return images.paratha;
  if (/curry|paneer|dal|thali|khichdi|rice/.test(key)) return images.thali;
  if (/roll/.test(key)) return images.roll;
  return images.thali;
}
