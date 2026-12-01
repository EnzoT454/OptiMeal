import { useRef } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { recipeColors as c } from './recipes';
import { useNouveauSuivi } from './useFollows';
import { usePointPromos } from './promosNonVues';

export type OngletPromo = 'promos' | 'idees' | 'suivis';

// largeur : « Idées repas » a besoin de plus de place que « Promos » et « Suivis »
const ONGLETS: { id: OngletPromo; label: string; ecran: string; largeur: number }[] = [
  { id: 'promos', label: 'Promos', ecran: 'List', largeur: 1 },
  { id: 'idees', label: 'Idées repas', ecran: 'Cook', largeur: 1.45 },
  { id: 'suivis', label: 'Suivis', ecran: 'Follows', largeur: 1 },
];

// Sélecteur segmenté de l'onglet Promos : 3 vues de la même page.
// Sur « Suivis » :
//   - point rouge (sans chiffre) : un produit suivi est en promo et pas encore vu.
//     Il disparaît quand on ouvre Suivis (voir promosNonVues.ts).
//   - « +1 » vert qui apparaît puis disparaît : on vient de suivre un produit.
export function OngletsPromos({ actif }: { actif: OngletPromo }) {
  const navigation = useNavigation<any>();
  const nouvellesPromos = usePointPromos();

  // Animation du « +1 » : 0 = caché, 1 = visible
  const plusUn = useRef(new Animated.Value(0)).current;
  useNouveauSuivi(() => {
    plusUn.stopAnimation();
    plusUn.setValue(0);
    Animated.sequence([
      Animated.spring(plusUn, { toValue: 1, friction: 5, tension: 120, useNativeDriver: true }),
      Animated.delay(900),
      Animated.timing(plusUn, { toValue: 0, duration: 300, useNativeDriver: true }),
    ]).start();
  });

  function ouvrir(o: typeof ONGLETS[number]) {
    if (o.id === actif) return;
    if (o.id === 'promos') navigation.popToTop();              // l'écran Promos est la base de la pile
    else if (actif === 'promos') navigation.navigate(o.ecran); // depuis Promos : on ouvre la vue
    else navigation.replace(o.ecran);                          // entre Idées repas et Suivis : on remplace
  }

  return (
    <View style={styles.barre} accessibilityRole="tablist">
      {ONGLETS.map((o) => {
        const estActif = o.id === actif;
        const point = o.id === 'suivis' && nouvellesPromos && !estActif;
        return (
          <Pressable
            key={o.id}
            accessibilityRole="tab"
            accessibilityState={{ selected: estActif }}
            accessibilityLabel={point ? `${o.label}, nouvelle promo sur un produit suivi` : o.label}
            onPress={() => ouvrir(o)}
            style={[styles.onglet, { flex: o.largeur }, estActif && styles.ongletActif]}
          >
            <Text
              style={[styles.texte, estActif && styles.texteActif]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.8}
              maxFontSizeMultiplier={1.2}
            >
              {o.label}
            </Text>
            {point && <View style={styles.point} accessible={false} />}
            {o.id === 'suivis' && (
              <Animated.View pointerEvents="none" accessible={false}
                style={[styles.plusUn, {
                  opacity: plusUn,
                  transform: [{ scale: plusUn.interpolate({ inputRange: [0, 1], outputRange: [0.5, 1] }) }],
                }]}>
                <Text style={styles.textePlusUn} maxFontSizeMultiplier={1.2}>+1</Text>
              </Animated.View>
            )}
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  barre: { flexDirection: 'row', backgroundColor: '#ECEAE4', borderRadius: 14, padding: 4, gap: 4 },
  onglet: { minHeight: 40, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderRadius: 11, paddingHorizontal: 6 },
  ongletActif: {
    backgroundColor: 'white',
    shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 3, shadowOffset: { width: 0, height: 1 }, elevation: 1,
  },
  texte: { fontFamily: 'DMSans_500Medium', fontSize: 14, lineHeight: 19, color: c.muted, flexShrink: 1 },
  texteActif: { fontFamily: 'DMSans_700Bold', color: c.ink },
  // Point rouge : nouvelle promo sur un produit suivi
  point: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#d1361b' },
  // « +1 » vert, posé à droite du mot « Suivis » sans pousser le texte
  plusUn: { position: 'absolute', right: 4, minWidth: 24, height: 20, borderRadius: 10, paddingHorizontal: 5,
    alignItems: 'center', justifyContent: 'center', backgroundColor: c.green },
  textePlusUn: { fontFamily: 'DMSans_700Bold', fontSize: 11, lineHeight: 14, color: 'white' },
});