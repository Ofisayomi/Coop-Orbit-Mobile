import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import {
  Modal,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';

interface SectionInfoProps {
  title: string;
  body: string;
  iconColor?: string;
  dark?: boolean;
}

/**
 * Info button that opens a popup explaining what a configuration section
 * means and how it affects the account being set up.
 */
export const SectionInfo = ({ title, body, iconColor = '#173581', dark = false }: SectionInfoProps) => {
  const [visible, setVisible] = useState(false);
  const close = () => setVisible(false);

  return (
    <>
      <TouchableOpacity
        onPress={() => setVisible(true)}
        accessibilityLabel={`About ${title}`}
        accessibilityRole="button"
        hitSlop={10}
        style={styles.trigger}
      >
        <Ionicons name="information-circle-outline" size={18} color={iconColor} />
      </TouchableOpacity>
      <Modal visible={visible} transparent animationType="fade" onRequestClose={close}>
        <View style={styles.overlay}>
          <TouchableOpacity style={StyleSheet.absoluteFill} onPress={close} accessibilityLabel="Close" />
          <View style={[styles.popup, { backgroundColor: dark ? '#1E293B' : '#FFFFFF' }]}>
            <View style={styles.popupHeader}>
              <Ionicons name="information-circle" size={20} color={iconColor} />
              <Text style={[styles.popupTitle, { color: dark ? '#FFFFFF' : '#1A202C' }]}>{title}</Text>
            </View>
            <Text style={[styles.popupBody, { color: dark ? '#CBD5E0' : '#4A5568' }]}>{body}</Text>
            <TouchableOpacity style={[styles.popupButton, { backgroundColor: iconColor }]} onPress={close}>
              <Text style={styles.popupButtonText}>Got it</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </>
  );
};

const styles = StyleSheet.create({
  trigger: {
    padding: 2,
  },
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 32,
  },
  popup: {
    width: '100%',
    borderRadius: 16,
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 12,
    elevation: 8,
  },
  popupHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 10,
  },
  popupTitle: {
    fontSize: 15,
    fontWeight: '700',
    flexShrink: 1,
  },
  popupBody: {
    fontSize: 13.5,
    lineHeight: 20,
    marginBottom: 16,
  },
  popupButton: {
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: 'center',
  },
  popupButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
});
