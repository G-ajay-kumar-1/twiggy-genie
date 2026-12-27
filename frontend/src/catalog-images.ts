export type CatalogImageManifest = {
  restaurants: Record<string, string>;
  dishes: Record<string, string>;
};

const catalogImages: CatalogImageManifest = {
  restaurants: {},
  dishes: {}
};

export default catalogImages;
