import { createContext, useCallback, useContext, useEffect, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

// =====================================================================
// Petit message en bas de l'écran (« toast »), au-dessus de la barre d'onglets.
// Il apparaît en glissant, reste ~2,5 s, puis disparaît tout seul.
// Optionnel : un bouton « Annuler ».
//
// Utilisation dans n'importe quel écran :
//   const afficherToast = useToast();
//   afficherToast({ message: 'Ajouté à tes suivis', annuler: () => ... });
// =====================================================================

type IconName = ComponentProps<typeof MaterialCommunityIcons>['name'];

export type ToastOptions = {
  message: string;
  icone?: IconName;
  annuler?: () => void;
};

const DUREE = 2500;               // temps d'affichage (ms)
const HAUTEUR_ONGLETS = 80;       // laisse la barre d'onglets visible sous le message

const ToastContext = createContext<(options: ToastOptions) => void>(() => {});

export function useToast() {
  return useContext(ToastContext);
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets();
  const [toast, setToast] = useState<ToastOptions | null>(null);
  const apparition = useRef(new Animated.Value(0)).current;   // 0 = caché, 1 = visible
  const minuterie = useRef<ReturnType<typeof setTimeout> | null>(null);

  const arreterMinuterie = () => { if (minuterie.current) clearTimeout(minuterie.current); };

  const masquer = useCallback(() => {
    arreterMinuterie();
    Animated.timing(apparition, { toValue: 0, duration: 180, useNativeDriver: true })
      .start(({ finished }) => { if (finished) setToast(null); });
  }, [apparition]);

  const afficher = useCallback((options: ToastOptions) => {
    arreterMinuterie();
    setToast(options);
    apparition.setValue(0);
    Animated.spring(apparition, { toValue: 1, friction: 8, tension: 80, useNativeDriver: true }).start();
    minuterie.current = setTimeout(masquer, DUREE);
  }, [apparition, masquer]);

  useEffect(() => arreterMinuterie, []);

  return (
    <ToastContext.Provider value={afficher}>
      <View style={{ flex: 1 }}>
        {children}
        {toast && (
          <Animated.View pointerEvents="box-none"
            style={[styles.zone, {
              bottom: insets.bottom + HAUTEUR_ONGLETS,
              opacity: apparition,
              transform: [{ translateY: apparition.interpolate({ inputRange: [0, 1], outputRange: [24, 0] }) }],
            }]}>
            <View style={styles.toast} accessibilityRole="alert" accessibilityLiveRegion="polite">
              <MaterialCommunityIcons name={toast.icone ?? 'check-circle'} size={20} color="#9fd9b3" accessible={false} />
              <Text style={styles.texte} numberOfLines={2} maxFontSizeMultiplier={1.2}>{toast.message}</Text>
              {toast.annuler && (
                <Pressable accessibilityRole="button" hitSlop={12}
                  onPress={() => { toast.annuler?.(); masquer(); }}
                  style={({ pressed }) => pressed && { opacity: 0.6 }}>
                  <Text style={styles.annuler} maxFontSizeMultiplier={1.2}>Annuler</Text>
                </Pressable>
              )}
            </View>
          </Animated.View>
        )}
      </View>
    </ToastContext.Provider>
  );
}

const styles = StyleSheet.create({
  zone: { position: 'absolute', left: 16, right: 16 },
  toast: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    backgroundColor: '#1a2e22', borderRadius: 14, paddingVertical: 12, paddingHorizontal: 14,
    shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 6,
  },
  texte: { flex: 1, fontFamily: 'DMSans_500Medium', fontSize: 14, lineHeight: 19, color: 'white' },
  annuler: { fontFamily: 'DMSans_700Bold', fontSize: 14, lineHeight: 19, color: '#9fd9b3' },
});