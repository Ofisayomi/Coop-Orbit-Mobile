import { Ionicons } from '@expo/vector-icons';
import { Stack, useRouter } from 'expo-router';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useToast } from '@/context/ToastContext';
import { useAppPalette } from '@/hooks/use-app-palette';
import { OrgFinanceService } from '@/services/org-finance-service';

const CATEGORY_SUGGESTIONS = [
  'Dues collected', 'Donations', 'Hall hire', 'Levies', 'Investment returns',
  'Rent', 'Salaries', 'Utilities', 'Supplies', 'Repairs', 'Transport', 'Bank charges', 'Other',
];

function toIsoDateInput(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export default function OrgFinanceNewScreen() {
  const router = useRouter();
  const { showToast } = useToast();
  const { colors } = useAppPalette();
  const bg = colors.bg;
  const textPrimary = colors.text;
  const textSecondary = colors.muted;
  const cardBg = colors.card;
  const inputBorder = colors.border;
  const inputBg = colors.input;
  const primary = colors.primary;

  const [isIncome, setIsIncome] = useState(true);
  const [category, setCategory] = useState('');
  const [amount, setAmount] = useState('');
  const [effectiveDate, setEffectiveDate] = useState(() => toIsoDateInput(new Date()));
  const [description, setDescription] = useState('');
  const [method, setMethod] = useState<'cash' | 'transfer'>('cash');
  const [receiptRef, setReceiptRef] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async () => {
    const parsedAmount = Number(amount);
    if (!category.trim()) {
      showToast('Enter a category.', 'error');
      return;
    }
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      showToast('Enter an amount greater than zero.', 'error');
      return;
    }
    if (!description.trim()) {
      showToast('Enter a description.', 'error');
      return;
    }
    if (!effectiveDate.trim() || Number.isNaN(Date.parse(effectiveDate))) {
      showToast('Enter a valid effective date (YYYY-MM-DD).', 'error');
      return;
    }
    setIsSubmitting(true);
    try {
      const message = await OrgFinanceService.createRequest({
        isIncome,
        category: category.trim(),
        amount: parsedAmount,
        effectiveDate: new Date(effectiveDate).toISOString(),
        description: description.trim(),
        method,
        receiptRef: receiptRef.trim() || undefined,
      });
      showToast(message || 'Entry submitted for approval.', 'success');
      router.back();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not submit entry.', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: bg }]} edges={['top', 'left', 'right', 'bottom']}>
      <Stack.Screen options={{ headerShown: false }} />
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => router.back()}
          style={[styles.headerBack, { borderColor: inputBorder, backgroundColor: cardBg }]}
          accessibilityLabel="Go back"
        >
          <Ionicons name="chevron-back" size={20} color={textPrimary} />
        </TouchableOpacity>
        <View>
          <Text style={[styles.title, { color: textPrimary }]}>New Org Entry</Text>
          <Text style={[styles.subtitle, { color: textSecondary }]}>Goes to an approver first. Nothing posts until approved.</Text>
        </View>
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
        <View style={[styles.toggleRow, { backgroundColor: cardBg, borderColor: inputBorder }]}>
          {(['income', 'expense'] as const).map((kind) => (
            <TouchableOpacity
              key={kind}
              style={[styles.toggle, (kind === 'income') === isIncome && { backgroundColor: primary }]}
              onPress={() => setIsIncome(kind === 'income')}
            >
              <Text style={[styles.toggleText, { color: (kind === 'income') === isIncome ? '#FFFFFF' : textSecondary }]}>
                {kind === 'income' ? 'Income' : 'Expenditure'}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <Text style={[styles.label, { color: textSecondary }]}>Category</Text>
        <TextInput
          style={[styles.input, { backgroundColor: cardBg, borderColor: inputBorder, color: textPrimary }]}
          value={category}
          onChangeText={setCategory}
          placeholder={isIncome ? 'e.g. Hall hire' : 'e.g. Rent'}
          placeholderTextColor={textSecondary}
        />
        <View style={styles.suggestions}>
          {CATEGORY_SUGGESTIONS.map((c) => (
            <TouchableOpacity key={c} style={[styles.suggestion, { borderColor: inputBorder }]} onPress={() => setCategory(c)}>
              <Text style={[styles.suggestionText, { color: textPrimary }]}>{c}</Text>
            </TouchableOpacity>
          ))}
        </View>

        <View style={styles.twoCol}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.label, { color: textSecondary }]}>Amount (₦)</Text>
            <TextInput
              style={[styles.input, { backgroundColor: cardBg, borderColor: inputBorder, color: textPrimary }]}
              value={amount}
              onChangeText={setAmount}
              placeholder="e.g. 50000"
              placeholderTextColor={textSecondary}
              keyboardType="numeric"
            />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.label, { color: textSecondary }]}>Effective date</Text>
            <TextInput
              style={[styles.input, { backgroundColor: cardBg, borderColor: inputBorder, color: textPrimary }]}
              value={effectiveDate}
              onChangeText={setEffectiveDate}
              placeholder="YYYY-MM-DD"
              placeholderTextColor={textSecondary}
            />
          </View>
        </View>

        <Text style={[styles.label, { color: textSecondary }]}>Description</Text>
        <TextInput
          style={[styles.input, { backgroundColor: cardBg, borderColor: inputBorder, color: textPrimary }]}
          value={description}
          onChangeText={setDescription}
          placeholder="What was this for?"
          placeholderTextColor={textSecondary}
        />

        <View style={styles.twoCol}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.label, { color: textSecondary }]}>Method</Text>
            <View style={[styles.toggleRow, { backgroundColor: cardBg, borderColor: inputBorder }]}>
              {(['cash', 'transfer'] as const).map((m) => (
                <TouchableOpacity
                  key={m}
                  style={[styles.toggle, method === m && { backgroundColor: primary }]}
                  onPress={() => setMethod(m)}
                >
                  <Text style={[styles.toggleText, { color: method === m ? '#FFFFFF' : textSecondary }]}>
                    {m === 'cash' ? 'Cash' : 'Transfer'}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.label, { color: textSecondary }]}>Receipt ref (optional)</Text>
            <TextInput
              style={[styles.input, { backgroundColor: cardBg, borderColor: inputBorder, color: textPrimary }]}
              value={receiptRef}
              onChangeText={setReceiptRef}
              placeholder="e.g. RCPT-001"
              placeholderTextColor={textSecondary}
            />
          </View>
        </View>

        <TouchableOpacity
          style={[styles.submitButton, { backgroundColor: primary }, isSubmitting && styles.disabled]}
          onPress={() => void handleSubmit()}
          disabled={isSubmitting}
        >
          {isSubmitting
            ? <ActivityIndicator size="small" color="#FFFFFF" />
            : <Text style={styles.submitText}>Submit for approval</Text>}
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingTop: 8, gap: 12 },
  headerBack: { width: 36, height: 36, borderRadius: 18, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 22, fontWeight: '700' },
  subtitle: { fontSize: 12, marginTop: 2, lineHeight: 17 },
  scrollContent: { padding: 16, paddingBottom: 32, gap: 4 },
  toggleRow: { flexDirection: 'row', borderWidth: 1, borderRadius: 12, padding: 4, gap: 4 },
  toggle: { flex: 1, borderRadius: 8, paddingVertical: 10, alignItems: 'center' },
  toggleText: { fontSize: 13, fontWeight: '700' },
  label: { fontSize: 12, fontWeight: '700', marginTop: 12, marginBottom: 6 },
  input: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 11, fontSize: 14 },
  suggestions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  suggestion: { borderWidth: 1, borderRadius: 16, paddingHorizontal: 12, paddingVertical: 7 },
  suggestionText: { fontSize: 12, fontWeight: '600' },
  twoCol: { flexDirection: 'row', gap: 12 },
  submitButton: { borderRadius: 10, paddingVertical: 14, alignItems: 'center', marginTop: 20 },
  submitText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
  disabled: { opacity: 0.6 },
});
