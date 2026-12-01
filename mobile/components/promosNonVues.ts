import { useEffect, useState } from 'react';
import { readAccountJSON, updateAccountJSON, writeAccountJSON, type LocalAccount } from '../services/accountStorage';
import type { Offer } from '../types/api';
import { followsOffer, type Follow } from './follows';
import { isOnPromo } from './search';

// =====================================================================
// Point rouge à côté de « Suivis » (en haut de la page Promos).
// Il apparaît quand un produit suivi est en promo ET que l'utilisateur ne l'a pas encore vu.
// Il disparaît dès que l'utilisateur ouvre l'écran « Suivis ».
//
// « Vu » est retenu sur le téléphone, par compte (même stockage que les suivis).
// Une promo = un produit + sa date de fin : la même promo la semaine suivante compte comme nouvelle.
// =====================================================================

const KEY = 'optimeal.promosSuiviesVues';

// État partagé par toute l'app (le point s'affiche dans OngletsPromos, le calcul se fait dans les écrans)
let point = false;
const ecouteurs = new Set<(visible: boolean) => void>();

function changerPoint(visible: boolean) {
  if (visible === point) return;
  point = visible;
  ecouteurs.forEach(e => e(visible));
}

// Dans OngletsPromos : true s'il faut afficher le point rouge
export function usePointPromos() {
  const [visible, setVisible] = useState(point);
  useEffect(() => {
    ecouteurs.add(setVisible);
    setVisible(point);
    return () => { ecouteurs.delete(setVisible); };
  }, []);
  return visible;
}

const cleDePromo = (o: Offer) => `${o.product_id}|${o.promotion.valid_to ?? ''}`;

function clesSuiviesEnPromo(follows: Follow[], offers: Offer[]) {
  return offers.filter(o => isOnPromo(o) && follows.some(f => followsOffer(f, o))).map(cleDePromo);
}

function liste(valeur: unknown): string[] {
  return Array.isArray(valeur) ? valeur.filter((v): v is string => typeof v === 'string') : [];
}

// Accueil et page Promos : y a-t-il une promo suivie pas encore vue ?
export async function verifierPromosSuivies(userId: LocalAccount, follows: Follow[], offers: Offer[]) {
  if (!userId) { changerPoint(false); return; }
  const cles = clesSuiviesEnPromo(follows, offers);
  try {
    const vues = new Set(liste(await readAccountJSON<string[]>(userId, KEY, [])));
    changerPoint(cles.some(k => !vues.has(k)));
  } catch {
    // lecture impossible : on n'affiche rien plutôt qu'un point faux
  }
}

// Écran Suivis : tout ce qui est affiché est maintenant « vu »
export async function marquerPromosVues(userId: LocalAccount, follows: Follow[], offers: Offer[]) {
  changerPoint(false);
  if (!userId) return;
  try {
    await writeAccountJSON(userId, KEY, clesSuiviesEnPromo(follows, offers));
  } catch {
    // pas grave : le point reviendra au prochain calcul
  }
}

// On vient de suivre un produit déjà en promo : pas besoin de le signaler, l'utilisateur l'a sous les yeux
export async function marquerUnePromoVue(userId: LocalAccount, offer: Offer) {
  if (!userId || !isOnPromo(offer)) return;
  const cle = cleDePromo(offer);
  try {
    await updateAccountJSON<string[]>(userId, KEY, [], courant => {
      const vues = liste(courant);
      return vues.includes(cle) ? vues : [...vues, cle];
    });
  } catch {
    // pas grave
  }
}