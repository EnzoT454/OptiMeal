import { useCallback, useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { recipeColors, recipeStyles as s } from '../recipes';

export function useListFeedback(scope: string) {
  const [feedback, setFeedback] = useState<{ scope: string; message: string } | null>(null);
  const dismiss = useCallback(() => setFeedback(null), []);
  const show = useCallback((message: string) => setFeedback({ scope, message }), [scope]);
  useEffect(() => {
    if (!feedback) return;
    const timer = setTimeout(() => setFeedback(current => current === feedback ? null : current), 2000);
    return () => clearTimeout(timer);
  }, [feedback]);
  return { message: feedback?.scope === scope ? feedback.message : '', show, dismiss };
}

export default function ListFeedback({ message, onDismiss }: { message: string; onDismiss: () => void }) {
  if (!message) return null;
  return <View pointerEvents="box-none" style={{ position: 'absolute', bottom: 12, left: 16, right: 16, alignItems: 'center' }}>
    <Pressable accessibilityRole="button" accessibilityLabel="Fermer la confirmation" onPress={onDismiss}
      style={{ minHeight: 48, maxWidth: '100%', justifyContent: 'center', paddingHorizontal: 18, paddingVertical: 12,
        backgroundColor: recipeColors.green, borderRadius: 12 }}>
      <Text accessibilityLiveRegion="polite" style={[s.body, { color: 'white', textAlign: 'center' }]}>{message}</Text>
    </Pressable>
  </View>;
}
