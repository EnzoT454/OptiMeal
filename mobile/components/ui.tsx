import { PropsWithChildren, type ComponentRef, type ReactNode, type Ref } from 'react';
import { AccessibilityState, NativeScrollEvent, NativeSyntheticEvent, Pressable, ScrollView, StyleProp, StyleSheet, Text, TextInput, TextInputProps, TextStyle, View, ViewStyle } from 'react-native';

// scrollRef / onScroll (facultatifs) : pour un écran qui doit défiler tout seul ou suivre le défilement
// (ex. le Calendrier : aller au jour touché, réduire la pastille « Aperçu épicerie »). Les autres écrans ne changent pas.
export function Screen({ children, contentStyle, scrollRef, onScroll }: PropsWithChildren<{
  contentStyle?: StyleProp<ViewStyle>;
  scrollRef?: Ref<ComponentRef<typeof ScrollView>>;   // (le type exact de l'instance du ScrollView)
  onScroll?: (e: NativeSyntheticEvent<NativeScrollEvent>) => void;
}>) {
  return <ScrollView ref={scrollRef} onScroll={onScroll} scrollEventThrottle={onScroll ? 32 : undefined}
    keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.screen, contentStyle]}>{children}</ScrollView>;
}
export function Heading({ children }: PropsWithChildren) { return <Text style={styles.heading}>{children}</Text>; }
export function Message({ text }: { text: string }) { return text ? <Text accessibilityLiveRegion="polite" style={styles.message}>{text}</Text> : null; }
export function Field({ label, labelStyle, containerStyle, style, ...props }: TextInputProps & { label: string; labelStyle?: StyleProp<TextStyle>; containerStyle?: StyleProp<ViewStyle> }) {
  return <View style={containerStyle}><Text style={[styles.label, labelStyle]}>{label}</Text><TextInput accessibilityLabel={label} style={[styles.input, style]} {...props} /></View>;
}
export function Button({ title, onPress, disabled = false, style, textStyle, accessibilityState, leadingIcon }: { leadingIcon?: ReactNode; accessibilityState?: AccessibilityState; title: string; onPress: () => void; disabled?: boolean; style?: StyleProp<ViewStyle>; textStyle?: StyleProp<TextStyle> }) {
  return <Pressable accessibilityRole="button" accessibilityState={{ ...accessibilityState, disabled }} disabled={disabled} onPress={onPress}
    style={[styles.button, style, disabled && { opacity: 0.5 }]}>
    {leadingIcon ? <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, maxWidth: '100%' }}>
      <View style={{ flexShrink: 0 }}>{leadingIcon}</View>
      <Text style={[styles.buttonText, textStyle, { alignSelf: 'auto' }]}>{title}</Text>
    </View> : <Text style={[styles.buttonText, textStyle]}>{title}</Text>}
  </Pressable>;
}
export const styles = StyleSheet.create({
  // Même fond menthe que recipeColors.background (écrans qui n'utilisent pas RecipeScreen : connexion, paramètres…)
  screen: { padding: 22, paddingBottom: 48, gap: 14, backgroundColor: '#eef6f1', flexGrow: 1 },
  heading: { fontSize: 27, fontWeight: '700', color: '#173d29', marginVertical: 8 },
  label: { fontSize: 15, marginBottom: 6, color: '#263a2d' },
  input: { padding: 13, borderWidth: 1, borderColor: '#b7c9bb', borderRadius: 10, backgroundColor: 'white', fontSize: 16 },
  button: { minHeight: 48, minWidth: 0, flexShrink: 1, padding: 14, borderRadius: 10,
    backgroundColor: '#25603c', alignItems: 'center', justifyContent: 'center' },
  buttonText: { color: 'white', fontWeight: '600', fontSize: 16, textAlign: 'center',
    alignSelf: 'stretch', flexShrink: 1 },
  message: { color: '#7c3021', fontSize: 15, lineHeight: 22 },
  card: { padding: 18, borderRadius: 12, backgroundColor: 'white', gap: 8, borderWidth: 1, borderColor: '#dce5db' },
});