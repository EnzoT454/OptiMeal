import { productCategoryName } from '../services/productCategories';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ProductImage } from './ProductImage';
import { shoppingColors } from '../services/shoppingPresentation';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useAuth } from '../context/AuthContext';
import { listCommand, listsPath, localDate, previewCalendar, previewCreationPrices, quantityLabel } from '../services/shoppingLists';
import type {
  ShoppingCalendarPreviewRead, ShoppingComparedNeed, ShoppingDraftPricingRead, ShoppingItemRead,
  ShoppingPeriod, ShoppingScenario, ShoppingScenarioName,
} from '../types/shoppingLists';
import { useListCommand } from './lists/useListCommand';
import { calendarNeed, calendarProductsName, calendarProductSelection } from '../services/shoppingCalendarProducts';
import { storeName } from './promos';
import { RecipeButton, RecipeScreen, recipeColors as c } from './recipes';

// Aperçu du calendrier et création atomique du scénario sélectionné.
const SCENARIOS: { id: ShoppingScenarioName; label: string }[] = [
  { id: 'cheapest', label: 'Le moins cher' },
  { id: 'maxi', label: 'Maxi' },
  { id: 'metro', label: 'Metro' },
  { id: 'superc', label: 'Super C' },
];

const VERT_PALE = '#CFE3D5';
const enDollars = (n: number) => `${n.toFixed(2).replace('.', ',')} $`;
const montantScenario = (scenario?: ShoppingScenario | null) => {
  if (!scenario?.needs.some(need => need.lines.length > 0)) return null;
  const amount = Number(scenario.known_amount);
  return Number.isFinite(amount) ? `${scenario.complete ? '' : '≈ '}${enDollars(amount)}` : null;
};
const majuscule = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

// Regroupe les articles par rayon (catégorie), dans l'ordre alphabétique des rayons
function parRayon(articles: ShoppingItemRead[]) {
  const groupes = new Map<string, ShoppingItemRead[]>();
  for (const a of articles) {
    const rayon = productCategoryName(a.category);
    groupes.set(rayon, [...(groupes.get(rayon) ?? []), a]);
  }
  return [...groupes.entries()].sort(([x], [y]) => x.localeCompare(y, 'fr'));
}

export default function EpicerieSemaine({ period, onOpen, header }: {
  header?: ReactNode; period: ShoppingPeriod; onOpen: (id: string) => void;
}) {
  const { width, fontScale } = useWindowDimensions();
  const [largeur, setLargeur] = useState(width - 40);
  const deuxColonnes = (largeur - 18) / 4 < 68 * fontScale;
  const { session } = useAuth();
  const userId = session?.user.id;

  const [apercu, setApercu] = useState<ShoppingCalendarPreviewRead | null>(null);
  const [prix, setPrix] = useState<ShoppingDraftPricingRead | null>(null);
  const { start_date, end_date } = period;
  const identity = `${userId}:${start_date}:${end_date}`;
  const previewIdentity = useRef(identity);
  const current = useRef(identity); current.current = identity;
  const generation = useRef(0), creating = useRef(false);
  const command = useListCommand(`calendar-products:${period.start_date}:${period.end_date}`);
  const [loadedIdentity, setLoadedIdentity] = useState('');
  const [working, setWorking] = useState(false), [confirmation, setConfirmation] = useState(false);
  const [creationError, setCreationError] = useState('');
  const [chargement, setChargement] = useState(true);
  const [erreur, setErreur] = useState<string | null>(null);
  const [prixIndisponibles, setPrixIndisponibles] = useState(false);
  const [choix, setChoix] = useState<ShoppingScenarioName>('cheapest');
  const [essai, setEssai] = useState(0);
  const [detail, setDetail] = useState<{ identity: string; id: string } | null>(null);

  // Recalculer à chaque changement de semaine (et à chaque retour sur l'onglet Épicerie)
  useEffect(() => {
    if (!userId) return;
    let annule = false; generation.current++; creating.current = false;
    if (previewIdentity.current !== identity) { previewIdentity.current = identity; setChoix('cheapest'); }
    setDetail(null);
    setWorking(false); setConfirmation(false); setCreationError(''); setApercu(null);
    setChargement(true); setErreur(null); setPrix(null); setPrixIndisponibles(false);

    // Date des courses : aujourd'hui si c'est dans la semaine affichée, sinon le lundi
    const auj = localDate();
    const dateCourses = auj >= start_date && auj <= end_date ? auj : start_date;

    (async () => {
      try {
        const a = await previewCalendar({ start_date, end_date, purchase_date: dateCourses }, userId);
        if (annule) return;
        setApercu(a);

        const articles = a.items.filter((i) => !i.removed);
        if (articles.length === 0) return;

        // Les prix : si ça échoue, on garde quand même les articles
        try {
          const p = await previewCreationPrices({
            items: articles.map((i) => ({ name: i.name, ingredient_id: i.ingredient_id, required: i.required })),
            purchase_date: dateCourses,
            choices: [],
          }, userId);
          if (!annule) setPrix(p);
        } catch {
          if (!annule) setPrixIndisponibles(true);
        }
      } catch {
        if (!annule) setErreur("Impossible de préparer l'épicerie de cette semaine.");
      } finally {
        if (!annule) { setChargement(false); setLoadedIdentity(identity); }
      }
    })();

    return () => { annule = true; generation.current++; };
  }, [start_date, end_date, userId, essai, identity]);

  // ---- Ce qu'on affiche ----
  const articles = (apercu?.items ?? []).filter((i) => !i.removed);
  const articleSelectionne = detail?.identity === identity ? articles.find(article => article.id === detail.id) : null;
  const plats = [...new Set(articleSelectionne?.contributions.map(contribution => contribution.recipe_name).filter((name): name is string => !!name) ?? [])];
  const scenario = prix?.scenarios.find((s) => s.scenario === choix) ?? null;
  const selection = scenario ? calendarProductSelection(articles, scenario) : null;
  const locked = working || command.locked || chargement || loadedIdentity !== identity;
  async function createProducts() {
    if (creating.current || !command.ready || command.busy || (!command.pending && (locked || !apercu || !prix || !scenario || !selection?.included.length))) return;
    const version = generation.current;
    const isCurrent = () => current.current === identity && generation.current === version;
    creating.current = true; setWorking(true); setCreationError('');
    try {
      let intent = command.pending;
      if (!intent && apercu && prix && scenario && selection) {
        // Le serveur revérifie le devis complet ; les besoins sans prix restent inclus.
        intent = listCommand(`${listsPath}/from-calendar`, {
          ...period, name: calendarProductsName(period), purchase_date: apercu.purchase_date,
          kind: 'products', activate: true, preview_fingerprint: apercu.preview_fingerprint,
          accept_partial: !!apercu.excluded_meals.length,
          excluded_item_ids: [],
          pricing: { fingerprint: prix.fingerprint, scenario: choix, choices: [], accept_partial: !scenario.complete },
        });
      }
      if (!intent || !isCurrent()) return;
      const result = await command.run(intent);
      if (result && isCurrent()) { setConfirmation(false); onOpen(result.id); }
    } catch (failure) {
      if (isCurrent()) setCreationError(failure instanceof Error ? failure.message : 'Création impossible. Réessaie.');
    } finally {
      if (isCurrent()) { creating.current = false; setWorking(false); }
    }
  }
  const nbExclus = apercu?.excluded_meals.length ?? 0;
  const nomScenario = SCENARIOS.find((s) => s.id === choix)?.label ?? '';

  const unknownCount = selection?.unpriced.length ?? articles.length;
  const montant = montantScenario(scenario);
  const loading = chargement || loadedIdentity !== identity;
  const footer = <View style={styles.footer}>
    {!!(creationError || command.error) && <>
      <Text accessibilityRole="alert" style={styles.note}>{creationError || command.error}</Text>
      <RecipeButton title="Actualiser l’aperçu" variant="neutral" disabled={working || command.busy || !!command.pending} onPress={() => setEssai(n => n + 1)} />
    </>}
    {command.pending ? <>
      <Text style={styles.note}>La création reste à confirmer. Reprends la demande pour éviter une liste en double.</Text>
      <RecipeButton title="Reprendre la création" disabled={working || command.busy || !command.ready} onPress={() => void createProducts()} />
    </> : confirmation ? <>
      <Text accessibilityRole="alert" style={styles.texte}>{nbExclus} repas sans recette accessible ne seront pas inclus.</Text>
      <View style={styles.actionsConfirmation}>
        <RecipeButton title="Annuler" variant="neutral" disabled={working} style={{ flex: 1 }} onPress={() => setConfirmation(false)} />
        <RecipeButton title="Confirmer la création" style={{ flex: 1 }} disabled={locked} onPress={() => void createProducts()} />
      </View>
    </> : <View style={[styles.action, deuxColonnes && { flexWrap: 'wrap' }]}>
      <View accessible accessibilityLabel={`${loading ? 'Chargement des' : articles.length} articles`} style={styles.compteurAction}>
        <MaterialCommunityIcons name="basket-outline" size={24} color={c.green} accessible={false} />
        <Text style={styles.nombreAction}>{loading ? '…' : articles.length} articles</Text>
      </View>
      <RecipeButton title={working ? 'Préparation…' : 'Créer la liste'}
        leadingIcon={<MaterialCommunityIcons name="playlist-plus" size={24} color="white" accessible={false} />}
        style={{ flexGrow: 1, flexBasis: deuxColonnes ? '100%' : 170, minWidth: 0 }}
        disabled={locked || !command.ready || !selection?.included.length}
        onPress={() => { if (nbExclus) setConfirmation(true); else void createProducts(); }} />
    </View>}
  </View>;

  if (loading) return <RecipeScreen compact footer={footer}>{header}
    <ActivityIndicator accessibilityLabel="Chargement de l’épicerie et des prix" color={c.green} style={{ marginTop: 16 }} />
  </RecipeScreen>;

  return (
    <RecipeScreen compact footer={footer}>
      {header}
      {working && <ActivityIndicator accessibilityLabel="Création de la liste de produits" color={c.green} />}
      {!!erreur && <View style={styles.carte}>
        <Text accessibilityRole="alert" style={styles.texte}>{erreur}</Text>
        <RecipeButton title="Actualiser l’aperçu" variant="neutral" disabled={working || command.busy || !!command.pending} onPress={() => setEssai(n => n + 1)} />
      </View>}
      {/* Aucun ingrédient : pas encore de repas avec recette */}
      {articles.length === 0 && !erreur && (
        <View style={styles.carte}>
          <MaterialCommunityIcons name="basket-outline" size={28} color={c.green} accessible={false} />
          <Text style={styles.titreVide}>Ton épicerie apparaîtra ici</Text>
          <Text style={styles.texte}>Planifie des repas avec des recettes : leurs ingrédients s’ajoutent automatiquement.</Text>
        </View>
      )}

      {articles.length > 0 && (
        <>
          <View style={styles.total}>
            <Text style={styles.surtitreTotal}>
              {scenario?.complete ? 'Sous-total estimé' : 'Sous-total connu'} · {nomScenario}
            </Text>
            <Text style={styles.montantTotal}>{montant ?? '- $'}</Text>

            <View style={styles.compteurs}>
              <Compteur icon="store-outline" value={scenario?.store_count ?? 0} label="Magasins" />
              <View style={styles.separateurCompteur} />
              <Compteur icon="help-circle-outline" value={unknownCount} label="Sans prix" sansPrix />
            </View>
          </View>

          <View accessibilityRole="radiogroup" accessibilityLabel="Comparer les scénarios de prix"
            onLayout={event => setLargeur(event.nativeEvent.layout.width)} style={styles.scenarios}>
            {SCENARIOS.map(s => {
              const resultat = prix?.scenarios.find(value => value.scenario === s.id);
              const valeur = montantScenario(resultat);
              const actif = s.id === choix;
              const montantCarte = valeur ?? '- $';
              return <Pressable key={s.id} accessibilityRole="radio"
                accessibilityLabel={`${s.label}, ${valeur ? resultat?.complete ? 'total estimé' : 'sous-total connu' : 'prix indisponible'}, ${montantCarte}`}
                accessibilityState={{ checked: actif, selected: actif, disabled: locked || !resultat }}
                disabled={locked || !resultat}
                onPress={() => { setDetail(null); setChoix(s.id); setConfirmation(false); setCreationError(''); }}
                style={[styles.scenario, { flexBasis: deuxColonnes ? '48%' : 0 }, actif && styles.scenarioActif]}>
                {actif && <MaterialCommunityIcons name="check-circle" size={17} color="white" accessible={false} style={styles.coche} />}
                <Text style={[styles.nomScenario, actif && styles.scenarioTexteActif]}>{s.label}</Text>
                <Text style={[styles.prixScenario, actif && styles.scenarioTexteActif]}>{montantCarte}</Text>
              </Pressable>;
            })}
          </View>

          {/* Les articles, par rayon */}
          {parRayon(articles).map(([rayon, items]) => (
            <View key={rayon} style={{ gap: 6 }}>
              <Text style={styles.rayon}>{rayon.toUpperCase()}</Text>
              <View style={styles.groupe}>
                {items.map((a, index) => (
                  <LigneArticle key={a.id} article={a} besoin={calendarNeed(a, scenario)}
                    avecPrix derniere={index === items.length - 1} onPress={() => setDetail({ identity, id: a.id })} />
                ))}
              </View>
            </View>
          ))}

          {nbExclus > 0 && (
            <Text style={styles.note}>
              {nbExclus} repas sans recette accessible {nbExclus > 1 ? 'ne sont' : "n'est"} pas inclus.
            </Text>
          )}

          {!selection?.included.length && <Text style={styles.note}>Les prix ne sont pas disponibles. Actualise l’aperçu pour préparer la liste.</Text>}
          {(prixIndisponibles || !selection?.included.length) && <RecipeButton title="Réessayer les prix" variant="neutral" disabled={locked || !!command.pending} onPress={() => setEssai(n => n + 1)} />}

        </>
      )}
      {articleSelectionne && <Modal visible transparent animationType="fade" onRequestClose={() => setDetail(null)}>
        <View style={styles.fondDetail}>
          <Pressable accessibilityRole="button" accessibilityLabel="Fermer les plats concernés" onPress={() => setDetail(null)} style={styles.fermerDetail} />
          <SafeAreaView accessibilityViewIsModal onAccessibilityEscape={() => setDetail(null)} edges={['top', 'bottom', 'left', 'right']} style={styles.detail}>
            <ScrollView contentContainerStyle={{ gap: 16 }}>
              <Text accessibilityRole="header" style={styles.titreVide}>Plats concernés</Text>
              <Text style={styles.nomArticle}>{majuscule(articleSelectionne.name)}</Text>
              {plats.length ? plats.map(nom => <View key={nom} style={styles.plat}>
                <MaterialCommunityIcons name="silverware-fork-knife" size={20} color={c.green} accessible={false} />
                <Text style={[styles.texte, { flex: 1, color: c.ink }]}>{nom}</Text>
              </View>) : <Text style={styles.texte}>Aucun plat associé.</Text>}
              <RecipeButton title="Fermer" variant="neutral" onPress={() => setDetail(null)} />
            </ScrollView>
          </SafeAreaView>
        </View>
      </Modal>}
    </RecipeScreen>
  );
}

function Compteur({ icon, value, label, sansPrix = false }: {
  icon: 'store-outline' | 'help-circle-outline'; value: number; label: string; sansPrix?: boolean;
}) {
  const couleur = sansPrix ? shoppingColors.incomplete : VERT_PALE;
  return <View accessible accessibilityLabel={sansPrix
    ? `${value} article${value > 1 ? 's' : ''} sans prix`
    : `${value} ${label.toLocaleLowerCase('fr')}`} style={[styles.compteur, sansPrix && styles.sansPrix]}>
    <MaterialCommunityIcons name={icon} size={18} color={couleur} accessible={false} />
    <Text style={[styles.nombreTotal, sansPrix && { color: couleur }]}>{value}</Text>
    <Text style={[styles.texteTotal, { color: couleur }]}>{sansPrix ? `article${value > 1 ? 's' : ''} sans prix` : label.toLocaleLowerCase('fr')}</Text>
  </View>;
}

// Une ligne : photo du produit retenu, nom · quantité, prix et magasin.
function LigneArticle({ article, besoin, avecPrix, derniere, onPress }: {
  article: ShoppingItemRead; besoin?: ShoppingComparedNeed; avecPrix: boolean; derniere: boolean; onPress: () => void;
}) {
  const montant = besoin?.amount != null ? Number(besoin.amount) : null;
  const source = besoin?.lines[0]?.sale.raw_source;
  const magasin = source?.retailer;
  const photo = typeof source?.image_url === 'string' ? source.image_url : null;

  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Plats concernés par ${article.name}`}
      accessibilityHint="Afficher les recettes qui utilisent cet ingrédient."
      onPress={onPress} style={({ pressed }) => [styles.ligne, !derniere && styles.separateur, pressed && { opacity: 0.7 }]}>
      <ProductImage key={photo ?? article.id} uri={photo} size={44} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={styles.nomArticle}>
          {majuscule(article.name)}
          {article.required.length > 0 && <Text style={styles.quantite}> · {quantityLabel(article.required)}</Text>}
        </Text>
      </View>
      {avecPrix && (
        <View style={{ alignItems: 'flex-end', flexShrink: 1 }}>
          {montant !== null && Number.isFinite(montant)
            ? <Text style={styles.prix}>{enDollars(montant)}</Text>
            : <Text accessibilityLabel="Prix inconnu" style={styles.prixInconnu}>- $</Text>}
          {magasin && <Text style={styles.magasin}>{storeName(magasin)}</Text>}
        </View>
      )}
    </Pressable>
  );
}

const OMBRE = {
  shadowColor: '#1a2e22',
  shadowOpacity: 0.06,
  shadowRadius: 12,
  shadowOffset: { width: 0, height: 4 },
  elevation: 2,
};

const styles = StyleSheet.create({
  carte: { backgroundColor: 'white', borderRadius: 20, padding: 18, gap: 8, alignItems: 'flex-start', ...OMBRE },
  titreVide: { fontFamily: 'DMSans_700Bold', fontSize: 17, lineHeight: 23, color: c.ink },
  texte: { fontFamily: 'DMSans_500Medium', fontSize: 14, lineHeight: 20, color: c.muted },
  note: { fontFamily: 'DMSans_500Medium', fontSize: 12, lineHeight: 17, color: c.muted },


  total: { alignSelf: 'stretch', alignItems: 'center', backgroundColor: c.green, borderRadius: 20, paddingHorizontal: 18, paddingVertical: 16, gap: 8 },
  surtitreTotal: { fontFamily: 'DMSans_500Medium', fontSize: 13, lineHeight: 18, color: VERT_PALE, textAlign: 'center' },
  montantTotal: { fontFamily: 'DMSans_700Bold', fontSize: 30, lineHeight: 38, color: 'white' },
  texteTotal: { fontFamily: 'DMSans_500Medium', fontSize: 11, lineHeight: 16, color: VERT_PALE, textAlign: 'center', flexShrink: 1 },
  compteurs: { alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center', paddingTop: 8, gap: 4 },
  fermerDetail: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 },
  fondDetail: { flex: 1, justifyContent: 'center', padding: 20, backgroundColor: '#0007' },
  detail: { maxHeight: '85%', borderRadius: 22, backgroundColor: c.background, padding: 20 },
  plat: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  sansPrix: { backgroundColor: 'white', borderRadius: 10, paddingHorizontal: 10, paddingVertical: 8 },
  compteur: { flex: 1, minWidth: 0, flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', alignItems: 'center', gap: 4 },
  nombreTotal: { fontFamily: 'DMSans_700Bold', fontSize: 14, lineHeight: 20, color: 'white' },
  separateurCompteur: { width: 1, height: 22, backgroundColor: 'rgba(255,255,255,0.25)' },

  scenarios: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  scenario: { flexGrow: 1, minWidth: 0, minHeight: 80, paddingTop: 19, paddingBottom: 10, paddingHorizontal: 4, gap: 4, alignItems: 'center', justifyContent: 'center', borderRadius: 14, backgroundColor: c.light },
  scenarioActif: { backgroundColor: c.green },
  nomScenario: { fontFamily: 'DMSans_700Bold', fontSize: 11, lineHeight: 15, color: c.green, textAlign: 'center' },
  prixScenario: { fontFamily: 'DMSans_700Bold', fontSize: 15, lineHeight: 21, color: c.green, textAlign: 'center' },
  scenarioTexteActif: { color: 'white' },
  coche: { position: 'absolute', right: 5, top: 4 },
  footer: { flexShrink: 0, paddingHorizontal: 16, paddingVertical: 10, gap: 8, backgroundColor: c.background, borderTopWidth: 1, borderTopColor: c.border },
  action: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: c.light, borderRadius: 16, padding: 8 },
  compteurAction: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, flexGrow: 1, flexShrink: 1, paddingHorizontal: 4, borderRightWidth: 1, borderRightColor: c.border, paddingRight: 12 },
  nombreAction: { fontFamily: 'DMSans_700Bold', fontSize: 14, lineHeight: 20, color: c.ink, flexShrink: 1 },
  actionsConfirmation: { flexDirection: 'row', gap: 8 },

  rayon: { fontFamily: 'DMSans_700Bold', fontSize: 12, lineHeight: 16, color: c.muted, letterSpacing: 0.6, marginLeft: 4 },
  groupe: { backgroundColor: 'white', borderRadius: 16, paddingHorizontal: 14, ...OMBRE },
  ligne: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  separateur: { borderBottomWidth: 1, borderBottomColor: c.border },
  nomArticle: { fontFamily: 'DMSans_700Bold', fontSize: 15, lineHeight: 20, color: c.ink },
  quantite: { fontFamily: 'DMSans_500Medium', color: c.muted },
  prix: { fontFamily: 'DMSans_700Bold', fontSize: 15, lineHeight: 20, color: c.ink },
  prixInconnu: { fontFamily: 'DMSans_500Medium', fontSize: 12, lineHeight: 16, color: c.muted },
  magasin: { fontFamily: 'DMSans_500Medium', fontSize: 12, lineHeight: 16, color: c.muted },

});
