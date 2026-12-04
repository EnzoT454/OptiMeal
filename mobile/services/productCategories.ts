// Les anciennes données gardent deux catégories ; l’interface les présente ensemble.
export function productCategoryName(category?: string | null): string {
  const name = category?.trim() || 'Autres';
  const normalized = name.toLocaleLowerCase('fr').replace(/œ/g, 'oe');
  return ['oeufs', 'produits laitiers', 'produits laitiers et oeufs'].includes(normalized)
    ? 'Produits laitiers et œufs' : name;
}

export function productCategoryId(id: number | null): number | null {
  return id === 6 ? 5 : id;
}
