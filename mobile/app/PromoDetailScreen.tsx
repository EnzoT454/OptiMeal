import { useRef } from 'react';
import { Animated, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RecipeScreen, RecipeTitle, recipeColors, recipeStyles } from '../components/recipes';
import { currentPrice, discount, formatText, longDate, money, quantityPriceCondition, storeName, unitPrice } from '../components/promos';
import { ProductImage } from '../components/ProductImage';
import { deal, perWeight, saving } from '../components/deal';
import { followsOffer } from '../components/follows';
import { useFollows } from '../components/useFollows';
import { PromoStackParams } from '../types/navigation';

// =====================================================================
// Détail d'un produit : tout l'essentiel tient sur un écran.
//   photo (rabais en haut à gauche, cloche de suivi en haut à droite)
//   [MAGASIN] [🕒 Jusqu'au …]
//   Nom · « Format · prix au kg »
//   Prix + ancien prix barré, « Tu économises … »
//   petite ligne : d'où vient le prix
//   [Suivre / ✓ Suivi]  [Voir chez Metro ↗]
// =====================================================================

export default function PromoDetailScreen({ navigation, route }: NativeStackScreenProps<PromoStackParams, 'Detail'>) {
  const { offer } = route.params;
  const store = storeName(offer.retailer);
  const percent = discount(offer);
  const level = deal(percent);
  const saved = saving(offer);
  const perUnit = unitPrice(offer);
  const format = formatText(offer);
  const onPromo = !!offer.promo_price;
  const { valid_from, valid_to } = offer.promotion;
  const url = offer.source.url;

  // Étiquette de date : jusqu'à quand dure la promo (ou « Prix régulier » hors promo)
  const dateTag = !onPromo ? 'Prix régulier' : valid_to ? `Jusqu’au ${longDate(valid_to)}` : null;
  const dateLabel = !onPromo ? 'Pas en promotion cette semaine'
    : valid_from && valid_to ? `Valide du ${longDate(valid_from)} au ${longDate(valid_to)}` : dateTag ?? undefined;
  const sousTitre = [format, perUnit].filter(Boolean).join(' · ');

  // Suivi de CE produit dans CE magasin : il apparaît dans Suivis et sur l'Accueil quand il est en promo.
  const { follows, busy, toggle, error: followError } = useFollows();
  const followed = follows.some(f => followsOffer(f, offer));
  const rebond = useRef(new Animated.Value(1)).current;
  const onFollowPress = () => {
    Animated.sequence([
      Animated.timing(rebond, { toValue: 0.92, duration: 80, useNativeDriver: true }),
      Animated.spring(rebond, { toValue: 1, friction: 4, tension: 140, useNativeDriver: true }),
    ]).start();
    void toggle(offer);
  };

  return <RecipeScreen compact>
    <RecipeTitle onBack={() => navigation.goBack()}>{onPromo ? 'La bonne affaire' : 'Le produit'}</RecipeTitle>

    {/* Photo, avec le rabais et la cloche posés dessus (comme sur les cartes de la liste) */}
    <View>
      <ProductImage uri={offer.image_url} size={180} style={styles.photo} />
      {level && <View style={[styles.photoBadge, { backgroundColor: level.background }]}>
        <Text style={[styles.photoBadgeText, { color: level.color }]}>−{percent} %</Text>
      </View>}
      <Animated.View style={[styles.photoBell, { transform: [{ scale: rebond }] }]}>
        <Pressable accessibilityRole="button" accessibilityState={{ selected: followed, busy }} disabled={busy}
          accessibilityLabel={followed ? `Ne plus suivre ${offer.product_name}` : `Suivre ${offer.product_name} chez ${store}`}
          onPress={onFollowPress} hitSlop={8} style={styles.photoBellButton}>
          <Ionicons name={followed ? 'notifications' : 'notifications-outline'} size={20} color={followed ? recipeColors.green : recipeColors.muted} />
        </Pressable>
      </Animated.View>
    </View>

    {/* Magasin + jusqu'à quand */}
    <View style={styles.chips}>
      <View style={styles.storeChip}><Text style={styles.storeChipText}>{store.toUpperCase()}</Text></View>
      {dateTag && <View style={styles.dateChip} accessible accessibilityLabel={dateLabel}>
        <Ionicons name={onPromo ? 'time-outline' : 'pricetag-outline'} size={15} color={recipeColors.ink} />
        <Text style={styles.dateChipText}>{dateTag}</Text>
      </View>}
    </View>

    {/* Nom, puis format et prix au kg sur une seule ligne */}
    <View style={{ gap: 2 }}>
      <Text style={styles.name}>{offer.product_name}</Text>
      {!!sousTitre && <Text style={recipeStyles.body}>{sousTitre}</Text>}
    </View>

    {/* Prix : nouveau prix + ancien prix barré sur la même ligne, puis l'économie */}
    <View style={{ gap: 6 }}>
      <View style={styles.priceBox}>
        <View style={styles.priceLine}>
          <Text style={styles.price}>{money(currentPrice(offer))}{perWeight(offer)}</Text>
          {onPromo && offer.price.amount != null && <Text style={styles.oldPrice}
            accessibilityLabel={`au lieu de ${money(offer.price.amount)}`}>{money(offer.price.amount)}</Text>}
        </View>
        {quantityPriceCondition(offer) && <Text style={recipeStyles.body}>{quantityPriceCondition(offer)}</Text>}
        {saved != null && <Text style={[styles.saving, { color: level?.text ?? recipeColors.green }]}>
          Tu économises {money(saved)}{perWeight(offer)}
        </Text>}
      </View>
      <Text style={[recipeStyles.note, { paddingHorizontal: 4 }]}>
        {offer.retrieved_at ? `Prix relevé en ligne le ${longDate(offer.retrieved_at)}` : 'Prix relevé en ligne'} · il peut varier en magasin
      </Text>
    </View>

    {/* Les deux actions côte à côte */}
    <View style={{ gap: 6 }}>
      {!!followError && <Text style={recipeStyles.note}>{followError}</Text>}
      <View style={styles.actions}>
        <Animated.View style={{ flex: 1, transform: [{ scale: rebond }] }}>
          <Pressable accessibilityRole="button" accessibilityState={{ selected: followed, busy }} disabled={busy}
            accessibilityLabel={followed ? `Suivi. Touche pour ne plus suivre ${offer.product_name}` : `Suivre ${offer.product_name} chez ${store}`}
            onPress={onFollowPress}
            style={({ pressed }) => [styles.action, styles.follow, followed && styles.followOn, pressed && { opacity: 0.85 }]}>
            <Ionicons name={followed ? 'checkmark-circle' : 'notifications-outline'} size={20} color={followed ? recipeColors.green : 'white'} />
            <Text style={[styles.actionText, { color: followed ? recipeColors.green : 'white' }]} numberOfLines={1}>
              {followed ? 'Suivi' : 'Suivre'}
            </Text>
          </Pressable>
        </Animated.View>
        {url && <Pressable accessibilityRole="link" accessibilityLabel={`Voir ${offer.product_name} sur le site de ${store}`}
          onPress={() => Linking.openURL(url)}
          style={({ pressed }) => [styles.action, styles.site, pressed && { opacity: 0.7 }]}>
          <Text style={[styles.actionText, { color: recipeColors.ink }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>
            Voir chez {store}
          </Text>
          <Ionicons name="open-outline" size={17} color={recipeColors.ink} />
        </Pressable>}
      </View>
      <Text style={[recipeStyles.note, { textAlign: 'center' }]}>
        {followed ? 'Touche « Suivi » pour ne plus suivre ce produit'
          : `Tu le retrouveras dans Suivis et sur l’Accueil quand il sera en promo chez ${store}.`}
      </Text>
    </View>
  </RecipeScreen>;
}

const styles = StyleSheet.create({
  photo: { alignSelf: 'center', width: '100%', borderRadius: 16 },
  photoBadge: { position: 'absolute', top: 10, left: 10, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 4 },
  photoBadgeText: { fontFamily: 'DMSans_700Bold', fontSize: 14, lineHeight: 19 },
  photoBell: { position: 'absolute', top: 8, right: 8 },
  photoBellButton: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: recipeColors.light },

  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  storeChip: { backgroundColor: recipeColors.green, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 7, justifyContent: 'center' },
  storeChipText: { fontFamily: 'DMSans_700Bold', fontSize: 13, lineHeight: 18, color: 'white' },
  dateChip: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: '#eceeed', borderRadius: 10, paddingHorizontal: 12, paddingVertical: 7 },
  dateChipText: { fontFamily: 'DMSans_500Medium', fontSize: 13, lineHeight: 18, color: recipeColors.ink },

  name: { fontFamily: 'DMSans_700Bold', fontSize: 24, lineHeight: 30, color: recipeColors.ink },

  priceBox: { backgroundColor: recipeColors.light, borderRadius: 16, paddingHorizontal: 18, paddingVertical: 14, gap: 4 },
  priceLine: { flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', columnGap: 10 },
  price: { fontFamily: 'DMSans_700Bold', fontSize: 34, lineHeight: 42, color: recipeColors.green },
  oldPrice: { fontFamily: 'DMSans_500Medium', fontSize: 17, lineHeight: 22, color: recipeColors.muted, textDecorationLine: 'line-through' },
  saving: { fontFamily: 'DMSans_700Bold', fontSize: 15, lineHeight: 21 },

  actions: { flexDirection: 'row', gap: 10 },
  action: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 52, borderRadius: 14, paddingHorizontal: 12 },
  // Pas suivi : plein vert (l'action à faire). Suivi : vert pâle avec contour (c'est fait).
  follow: { borderWidth: 2, borderColor: recipeColors.green, backgroundColor: recipeColors.green },
  followOn: { backgroundColor: recipeColors.light },
  site: { borderWidth: 1, borderColor: recipeColors.border, backgroundColor: 'white' },
  actionText: { fontFamily: 'DMSans_700Bold', fontSize: 15, lineHeight: 20, flexShrink: 1 },
});