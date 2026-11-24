import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import {
  Modal,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';

interface DatePickerFieldProps {
  label?: string;
  /** Selected date as YYYY-MM-DD, or '' for none. */
  value: string;
  onChange: (date: string) => void;
  /** Bounds as YYYY-MM-DD. Days outside are disabled. */
  minimumDate?: string;
  maximumDate?: string;
  accent?: string;
  dark?: boolean;
  textPrimary?: string;
  textSecondary?: string;
  inputBorder?: string;
  inputBg?: string;
}

const WEEKDAYS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];

function toISODate(year: number, month: number, day: number): string {
  const mm = String(month).padStart(2, '0');
  const dd = String(day).padStart(2, '0');
  return `${year}-${mm}-${dd}`;
}

function parseISODate(value: string): { year: number; month: number; day: number } | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [y, m, d] = value.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return null;
  return { year: y, month: m, day: d };
}

function formatDisplay(value: string): string {
  const parsed = parseISODate(value);
  if (!parsed) return 'Select date';
  const date = new Date(Date.UTC(parsed.year, parsed.month - 1, parsed.day));
  return date.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

/**
 * Date field that opens a calendar popup instead of asking the user to type.
 * Emits YYYY-MM-DD, the format the API expects.
 */
export const DatePickerField = ({
  label,
  value,
  onChange,
  minimumDate,
  maximumDate,
  accent = '#173581',
  dark = false,
  textPrimary,
  textSecondary,
  inputBorder,
  inputBg,
}: DatePickerFieldProps) => {
  const [visible, setVisible] = useState(false);
  const [viewYear, setViewYear] = useState<number>(() => new Date().getFullYear());
  const [viewMonth, setViewMonth] = useState<number>(() => new Date().getMonth() + 1);

  const primary = textPrimary ?? (dark ? '#FFFFFF' : '#1A202C');
  const secondary = textSecondary ?? (dark ? '#A0AEC0' : '#718096');
  const border = inputBorder ?? (dark ? '#2D3748' : '#E2E8F0');
  const bg = inputBg ?? (dark ? '#1E1E1E' : '#FFFFFF');

  const open = () => {
    // Start the calendar on the current value (or today) every time it opens.
    const parsed = parseISODate(value);
    const fallback = new Date();
    setViewYear(parsed ? parsed.year : fallback.getFullYear());
    setViewMonth(parsed ? parsed.month : fallback.getMonth() + 1);
    setVisible(true);
  };
  const close = () => setVisible(false);

  const shiftMonth = (delta: number) => {
    let month = viewMonth + delta;
    let year = viewYear;
    while (month < 1) { month += 12; year -= 1; }
    while (month > 12) { month -= 12; year += 1; }
    setViewMonth(month);
    setViewYear(year);
  };

  const shiftYear = (delta: number) => setViewYear((y) => y + delta);

  const daysInMonth = new Date(viewYear, viewMonth, 0).getDate();
  // Monday-first offset: JS Sunday(0)..Saturday(6) -> Monday(0)..Sunday(6).
  const leadingBlanks = (new Date(viewYear, viewMonth - 1, 1).getDay() + 6) % 7;

  const isDisabled = (day: number) => {
    const iso = toISODate(viewYear, viewMonth, day);
    if (minimumDate && iso < minimumDate) return true;
    if (maximumDate && iso > maximumDate) return true;
    return false;
  };

  const pick = (day: number) => {
    if (isDisabled(day)) return;
    onChange(toISODate(viewYear, viewMonth, day));
    close();
  };

  const monthLabel = new Date(viewYear, viewMonth - 1, 1).toLocaleDateString('en-GB', {
    month: 'long',
    year: 'numeric',
  });

  return (
    <>
      {label ? <Text style={[styles.label, { color: secondary }]}>{label}</Text> : null}
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel={label ?? 'Pick a date'}
        onPress={open}
        style={[styles.field, { backgroundColor: bg, borderColor: border }]}>
        <Text style={[styles.fieldText, { color: value ? primary : secondary }]}>
          {formatDisplay(value)}
        </Text>
        <Ionicons name="calendar-outline" size={18} color={secondary} />
      </TouchableOpacity>

      <Modal visible={visible} transparent animationType="fade" onRequestClose={close}>
        <View style={styles.overlay}>
          <TouchableOpacity style={StyleSheet.absoluteFill} onPress={close} accessibilityLabel="Close calendar" />
          <View style={[styles.popup, { backgroundColor: dark ? '#1E293B' : '#FFFFFF' }]}>
            <View style={styles.header}>
              <TouchableOpacity onPress={() => shiftYear(-1)} accessibilityLabel="Previous year" hitSlop={10} style={styles.nav}>
                <Ionicons name="play-back" size={16} color={accent} />
              </TouchableOpacity>
              <TouchableOpacity onPress={() => shiftMonth(-1)} accessibilityLabel="Previous month" hitSlop={10} style={styles.nav}>
                <Ionicons name="chevron-back" size={20} color={accent} />
              </TouchableOpacity>
              <Text style={[styles.monthLabel, { color: dark ? '#FFFFFF' : '#1A202C' }]}>{monthLabel}</Text>
              <TouchableOpacity onPress={() => shiftMonth(1)} accessibilityLabel="Next month" hitSlop={10} style={styles.nav}>
                <Ionicons name="chevron-forward" size={20} color={accent} />
              </TouchableOpacity>
              <TouchableOpacity onPress={() => shiftYear(1)} accessibilityLabel="Next year" hitSlop={10} style={styles.nav}>
                <Ionicons name="play-forward" size={16} color={accent} />
              </TouchableOpacity>
            </View>

            <View style={styles.weekRow}>
              {WEEKDAYS.map((day) => (
                <Text key={day} style={[styles.weekday, { color: secondary }]}>{day}</Text>
              ))}
            </View>
            <View style={styles.grid}>
              {Array.from({ length: leadingBlanks }).map((_, i) => (
                <View key={`blank-${i}`} style={styles.dayCell} />
              ))}
              {Array.from({ length: daysInMonth }).map((_, i) => {
                const day = i + 1;
                const iso = toISODate(viewYear, viewMonth, day);
                const selected = value === iso;
                const disabled = isDisabled(day);
                return (
                  <TouchableOpacity
                    key={day}
                    disabled={disabled}
                    onPress={() => pick(day)}
                    accessibilityRole="button"
                    accessibilityLabel={iso}
                    accessibilityState={{ selected, disabled }}
                    style={[
                      styles.dayCell,
                      selected && { backgroundColor: accent, borderRadius: 999 },
                    ]}>
                    <Text
                      style={[
                        styles.dayText,
                        { color: selected ? '#FFFFFF' : primary },
                        disabled && { color: secondary, opacity: 0.35 },
                      ]}>
                      {day}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <TouchableOpacity
              onPress={close}
              style={[styles.cancelButton, { borderColor: border }]}>
              <Text style={[styles.cancelText, { color: secondary }]}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </>
  );
};

const styles = StyleSheet.create({
  label: { fontSize: 11, fontWeight: '700', marginBottom: 4 },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 10,
  },
  fieldText: { fontSize: 13, fontWeight: '600' },
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 32,
  },
  popup: {
    width: '100%',
    maxWidth: 340,
    borderRadius: 16,
    padding: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 12,
    elevation: 8,
  },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  nav: { padding: 4 },
  monthLabel: { fontSize: 14, fontWeight: '800', flex: 1, textAlign: 'center' },
  weekRow: { flexDirection: 'row', marginBottom: 4 },
  weekday: { flex: 1, textAlign: 'center', fontSize: 11, fontWeight: '700' },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  dayCell: { width: `${100 / 7}%`, aspectRatio: 1, alignItems: 'center', justifyContent: 'center' },
  dayText: { fontSize: 13, fontWeight: '600' },
  cancelButton: { borderWidth: 1, borderRadius: 8, paddingVertical: 9, alignItems: 'center', marginTop: 12 },
  cancelText: { fontSize: 13, fontWeight: '700' },
});
