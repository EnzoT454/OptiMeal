import { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import MonthGrid, { semainesDuMois } from './MonthGrid';
import { addDays, fromISODate, getPlan, toISODate } from './planning';
import { RecipeButton, recipeColors as c, recipeStyles as s } from './recipes';
import { shoppingPeriodLabel } from '../services/shoppingPeriod';
import type { MealType } from '../types/api';
import type { ShoppingPeriod } from '../types/shoppingLists';

export default function ShoppingPeriodSheet({ initial, error, onClose, onConfirm }: {
  initial: ShoppingPeriod; error: string; onClose: () => void; onConfirm: (period: ShoppingPeriod) => Promise<boolean>;
}) {
  const [start, setStart] = useState(initial.start_date);
  const [end, setEnd] = useState<string | null>(initial.end_date);
  const [edge, setEdge] = useState<'start' | 'end'>('start');
  const [month, setMonth] = useState(() => fromISODate(initial.start_date));
  const [data, setData] = useState<{ key: string; points: Record<string, MealType[]>; error: string } | null>(null);
  const [saving, setSaving] = useState(false), [retry, setRetry] = useState(0);
  const year = month.getFullYear(), monthIndex = month.getMonth();
  const key = `${year}:${monthIndex}:${retry}`;
  const loading = data?.key !== key;
  const points = !loading && data ? data.points : {};
  const loadError = !loading && data ? data.error : '';
  useEffect(() => {
    let active = true;
    void Promise.all(semainesDuMois(new Date(year, monthIndex, 1)).map(week => getPlan(toISODate(week[0]))))
      .then(plans => {
        if (!active) return;
        const next: Record<string, MealType[]> = {};
        for (const plan of plans) for (const meal of plan.entries) next[meal.date] = [...new Set([...(next[meal.date] ?? []), meal.meal])];
        setData({ key, points: next, error: '' });
      }).catch(() => { if (active) setData({ key, points: {}, error: 'Impossible d’afficher les repas planifiés. Réessaie pour retrouver leurs points.' }); });
    return () => { active = false; };
  }, [year, monthIndex, key]);
  function choose(day: Date) {
    const iso = toISODate(day);
    if (edge === 'start') { setStart(iso); if (end && end < iso) setEnd(null); setEdge('end'); }
    else { setStart(iso < start ? iso : start); setEnd(iso < start ? start : iso); setEdge('start'); }
  }
  const close = () => { if (!saving) onClose(); };
  return <Modal visible transparent animationType="slide" onRequestClose={close}>
    <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: '#0007' }}>
      <Pressable accessibilityRole="button" accessibilityLabel="Annuler le choix de période" disabled={saving} onPress={close} style={{ flex: 1, minHeight: 24 }} />
      <SafeAreaView edges={['bottom', 'left', 'right']} accessibilityViewIsModal onAccessibilityEscape={close}
        style={{ maxHeight: '92%', backgroundColor: c.background, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 16, gap: 12 }}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 14 }}>
          <Text accessibilityRole="header" style={[s.sectionTitle, { textAlign: 'center' }]}>Choisir une période</Text>
          <Text style={[s.body, { textAlign: 'center' }]}>Sélectionne une date de début et une date de fin pour préparer ton épicerie.</Text>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            {(['start', 'end'] as const).map(value => <Pressable key={value} accessibilityRole="button"
              accessibilityLabel={`Choisir la date de ${value === 'start' ? 'début' : 'fin'}`} accessibilityState={{ selected: edge === value }}
              onPress={() => setEdge(value)} style={{ flex: 1, minHeight: 64, padding: 10, borderRadius: 12, backgroundColor: c.light, borderWidth: 1, borderColor: edge === value ? c.green : c.border }}>
              <Text style={s.note}>{value === 'start' ? 'Début' : 'Fin'}</Text>
              <Text style={s.label}>{value === 'end' && !end ? 'À choisir' : shoppingPeriodLabel({ start_date: value === 'start' ? start : end!, end_date: value === 'start' ? start : end! })}</Text>
            </Pressable>)}
          </View>
          <Text accessibilityLiveRegion="polite" style={s.note}>{edge === 'start' ? 'Choisis la date de début.' : 'Choisis la date de fin.'}</Text>
          <MonthGrid mois={month} choisi={start} points={points} ouvert selection={{ start_date: start, end_date: end }}
            onBasculer={() => {}} onMois={offset => setMonth(new Date(year, monthIndex + offset, 1))}
            onSemaine={offset => setMonth(value => addDays(value, offset * 7))} onJour={choose}
            titreSemaine="" sousTitre="" estAujourdhui={year === new Date().getFullYear() && monthIndex === new Date().getMonth()}
            onAujourdhui={() => setMonth(new Date())} />
          {loading && <ActivityIndicator accessibilityLabel="Chargement des repas planifiés" color={c.green} />}
          {!!loadError && <><Text accessibilityRole="alert" style={s.requiredItem}>{loadError}</Text><RecipeButton title="Réessayer les repas" variant="neutral" onPress={() => setRetry(value => value + 1)} /></>}
          {!!error && <Text accessibilityRole="alert" style={s.requiredItem}>{error}</Text>}
        </ScrollView>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
          <RecipeButton title="Annuler" variant="neutral" disabled={saving} style={{ flexGrow: 1 }} onPress={close} />
          <RecipeButton title={saving ? 'Préparation…' : 'Voir l’aperçu'} disabled={!end || saving} style={{ flexGrow: 2 }} onPress={() => {
            if (!end || saving) return;
            setSaving(true); void onConfirm({ start_date: start, end_date: end }).finally(() => setSaving(false));
          }} />
        </View>
      </SafeAreaView>
    </View>
  </Modal>;
}
