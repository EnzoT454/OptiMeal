import { ComponentProps, PropsWithChildren, type ComponentRef, type ReactNode, type Ref } from 'react';
import { Alert, NativeScrollEvent, NativeSyntheticEvent, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button, Field, Screen } from './ui';

// background : le fond de TOUS les écrans (menthe pâle ; avant : '#fafbf8').
// light : le vert pâle des puces, cercles et onglets, un peu plus foncé qu'avant ('#edf5ec')
//         pour bien se voir sur le fond menthe.
export const recipeColors = { background: '#eef6f1', ink: '#192d23', muted: '#617068', green: '#216b48', light: '#ddeee3', border: '#e1e8df', warning: '#9f2d20', warningBackground: '#fff4f1', warningBorder: '#e8b4aa' };
const icons = {
  book: require('../assets/figma/book.svg'), search: require('../assets/figma/search.svg'),
  leaf: require('../assets/figma/leaf.svg'), back: require('../assets/figma/back.svg'),
};

export function FigmaRecipeIcon({ name }: { name: keyof typeof icons }) {
  return <Image source={icons[name]} style={{ width: 24, height: 24 }} contentFit="contain" accessible={false} />;
}
// avecEntete : l'écran a déjà une barre du haut (titre + flèche), qui gère l'espace de la barre d'état.
// Sans ça, l'espace serait compté deux fois et un grand vide apparaîtrait sous la barre du haut.
// fond (facultatif) : une autre couleur de fond pour cet écran (ex. l'Accueil, pour que les cartes blanches ressortent).
// scrollRef / onScroll (facultatifs) : passés au ScrollView de l'écran (ex. le Calendrier défile jusqu'au jour touché).
// flottant (facultatif) : un bouton qui flotte au-dessus du contenu, en bas à droite (ex. la pastille « Aperçu épicerie »).
export function RecipeScreen({ children, compact = false, avecEntete = false, footer, fond, scrollRef, onScroll, flottant }: PropsWithChildren<{
  compact?: boolean; avecEntete?: boolean; footer?: ReactNode; fond?: string;
  scrollRef?: Ref<ComponentRef<typeof ScrollView>>; onScroll?: (e: NativeSyntheticEvent<NativeScrollEvent>) => void; flottant?: ReactNode;
}>) {
  const couleurFond = fond ?? recipeColors.background;
  return <SafeAreaView edges={avecEntete ? ['left', 'right'] : ['top', 'left', 'right']} style={{ flex: 1, backgroundColor: couleurFond }}>
    <View style={{ flex: 1, minHeight: 0, backgroundColor: couleurFond }}>
      <Screen scrollRef={scrollRef} onScroll={onScroll}
        contentStyle={[recipeStyles.screen, compact && { gap: 12 }, flottant != null && { paddingBottom: 96 }, { backgroundColor: couleurFond }]}>{children}</Screen>
      {flottant != null && <View pointerEvents="box-none" style={{ position: 'absolute', right: 16, bottom: 16 }}>{flottant}</View>}
    </View>
    {footer != null && <View style={{ flexShrink: 0 }}>{footer}</View>}
  </SafeAreaView>;
}
export function RecipeTitle({ children, onBack }: PropsWithChildren<{ onBack?: () => void }>) {
  return <View style={recipeStyles.titleRow}>
    {onBack && <Pressable accessibilityRole="button" accessibilityLabel="Retour" hitSlop={10} onPress={onBack}><FigmaRecipeIcon name="back" /></Pressable>}
    <Text accessibilityRole="header" style={recipeStyles.title}>{children}</Text>
  </View>;
}
export function RecipeField(props: ComponentProps<typeof Field>) {
  return <Field {...props} labelStyle={[recipeStyles.label, props.labelStyle]}
    style={[recipeStyles.input, props.multiline && { minHeight: 68, textAlignVertical: 'top' }, props.style]} />;
}
export function RecipeButton({ variant = 'primary', ...props }: ComponentProps<typeof Button> & { variant?: 'primary' | 'neutral' }) {
  return <Button {...props} style={[recipeStyles.button, variant === 'neutral' && recipeStyles.neutralButton, props.style]}
    textStyle={[recipeStyles.buttonText, variant === 'neutral' && { color: recipeColors.ink }, props.textStyle]} />;
}
export function RecipeChip({ label, selected, onPress, icon }: {
  label: string; selected?: boolean; onPress?: () => void;
  icon?: ComponentProps<typeof MaterialCommunityIcons>['name'] | 'egg-pan';
}) {
  if (icon && onPress) return <Pressable accessibilityRole="button" accessibilityLabel={label}
    accessibilityState={{ selected: !!selected }} onPress={onPress} style={recipeStyles.iconFilter}>
    <View style={[recipeStyles.filterCircle, selected && { backgroundColor: recipeColors.green }]}>
      {icon === 'egg-pan'
        ? <Image source={require('../assets/icons/egg-pan.svg')} style={{ width: 28, height: 28 }}
          contentFit="contain" tintColor={selected ? 'white' : recipeColors.green} accessible={false} />
        : <MaterialCommunityIcons name={icon} size={28} color={selected ? 'white' : recipeColors.green} accessible={false} />}
    </View>
    <Text style={[recipeStyles.filterLabel, selected && { fontFamily: 'DMSans_700Bold', color: recipeColors.green }]}
      numberOfLines={2} maxFontSizeMultiplier={1.3}>{label}</Text>
  </Pressable>;
  const content = <Text style={[recipeStyles.chipText, selected && { color: 'white' }]}>{label}</Text>;
  return onPress ? <Pressable accessibilityRole="button" accessibilityState={{ selected: !!selected }}
    onPress={onPress} hitSlop={4} style={[recipeStyles.chip, selected && { backgroundColor: recipeColors.green }]}>{content}</Pressable>
       : <View style={[recipeStyles.chip, selected && { backgroundColor: recipeColors.green }]}>{content}</View>;
}
export function showRecipeComingSoon(title: string) {
  Alert.alert(title, 'Disponible prochainement.');
}
export function RecipeChoice({ title, description, icon, onPress, spacious = false }: {
  title: string; description: string; icon: 'book' | 'search' | 'leaf'; onPress: () => void; spacious?: boolean;
}) {
  return <Pressable accessibilityRole="button" onPress={onPress} style={[recipeStyles.choice, spacious && { paddingVertical: 20, gap: 12 }]}>
    <FigmaRecipeIcon name={icon} />
    <Text style={recipeStyles.sectionTitle}>{title}</Text><Text style={recipeStyles.body}>{description}</Text>
  </Pressable>;
}

export const recipeStyles = StyleSheet.create({
  floatingAction: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 48, paddingHorizontal: 16, borderRadius: 24,
    backgroundColor: recipeColors.green, shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 8, shadowOffset: { width: 0, height: 4 }, elevation: 6 },
  floatingActionMini: { width: 48, paddingHorizontal: 0, justifyContent: 'center' },
  floatingActionText: { fontFamily: 'DMSans_700Bold', fontSize: 14, lineHeight: 18, color: 'white' },
  screen: { padding: 20, paddingBottom: 32, gap: 20, backgroundColor: recipeColors.background },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  title: { flex: 1, fontFamily: 'DMSans_700Bold', fontSize: 26, lineHeight: 35, color: recipeColors.ink },
  subtitle: { fontFamily: 'DMSans_400Regular', fontSize: 14, lineHeight: 19, color: recipeColors.muted },
  intro: { fontFamily: 'DMSans_400Regular', fontSize: 17, lineHeight: 23, color: recipeColors.muted },
  body: { fontFamily: 'DMSans_400Regular', fontSize: 14, lineHeight: 19, color: recipeColors.muted },
  note: { fontFamily: 'DMSans_400Regular', fontSize: 13, lineHeight: 18, color: recipeColors.muted },
  sectionTitle: { fontFamily: 'DMSans_700Bold', fontSize: 19, lineHeight: 26, color: recipeColors.ink },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  chips: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  chip: { padding: 10, minHeight: 36, borderRadius: 10, backgroundColor: recipeColors.light },
  chipText: { fontFamily: 'DMSans_500Medium', fontSize: 12, lineHeight: 16, color: recipeColors.green },
  iconFilter: { width: 76, alignItems: 'center', gap: 6 },
  filterCircle: { width: 60, height: 60, borderRadius: 30, alignItems: 'center', justifyContent: 'center', backgroundColor: recipeColors.light },
  filterLabel: { fontFamily: 'DMSans_500Medium', fontSize: 12, lineHeight: 15, color: recipeColors.ink, textAlign: 'center' },
  count: { fontFamily: 'DMSans_700Bold', fontSize: 13, lineHeight: 18, color: recipeColors.green },
  label: { fontFamily: 'DMSans_700Bold', fontSize: 13, lineHeight: 18, color: recipeColors.ink, marginBottom: 7 },
  input: { fontFamily: 'DMSans_400Regular', fontSize: 15, lineHeight: 20, color: recipeColors.ink,
    padding: 14, minHeight: 48, borderRadius: 10, borderColor: recipeColors.border, backgroundColor: 'white' },
  button: { minHeight: 50, justifyContent: 'center', padding: 14, borderRadius: 12, backgroundColor: recipeColors.green },
  buttonText: { fontFamily: 'DMSans_700Bold', fontWeight: 'normal', fontSize: 15, lineHeight: 22 },
  neutralButton: { backgroundColor: 'white', borderWidth: 1, borderColor: recipeColors.border },
  choice: { borderRadius: 16, backgroundColor: 'white', paddingHorizontal: 16, paddingVertical: 12, gap: 6 },
  // Carte blanche : ressort sur le fond menthe (avant : fond vert pâle)
  notice: { backgroundColor: 'white', padding: 16, borderRadius: 14, gap: 5 },
  requiredNotice: { backgroundColor: recipeColors.warningBackground, borderWidth: 1,
    borderColor: recipeColors.warningBorder, borderRadius: 12, padding: 14, gap: 8 },
  requiredTitle: { fontFamily: 'DMSans_700Bold', fontSize: 14, lineHeight: 20, color: recipeColors.warning },
  requiredItem: { fontFamily: 'DMSans_400Regular', fontSize: 14, lineHeight: 20, color: recipeColors.warning },
  remove: { fontFamily: 'DMSans_500Medium', fontSize: 13, lineHeight: 18, color: recipeColors.green, paddingVertical: 8 },
});
