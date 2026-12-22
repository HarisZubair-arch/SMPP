import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { COLORS } from '../theme';

// These codes match STUDENTS.program in database.sql. The labels are easier to understand in the app.
export const DEPARTMENTS = [
  { value: 'BSCS', label: 'Computer Science (BSCS)' },
  { value: 'BSSE', label: 'Software Engineering (BSSE)' },
  { value: 'BSAI', label: 'AI (Artificial Intelligence) (BSAI)' },
  { value: 'ALUMNI', label: 'Alumni' },
];

// mode: all = everyone, include = only checked departments, exclude = everyone except checked departments.
export default function DepartmentSelector({ mode, selected, onModeChange, onToggle }) {
  const modes = [
    { value: 'all', label: 'All departments' },
    { value: 'include', label: 'Only selected' },
    { value: 'exclude', label: 'All except selected' },
  ];

  return (
    <View style={styles.container}>
      <Text style={styles.help}>Who should see this notice?</Text>
      <View style={styles.modeRow}>
        {modes.map((item) => (
          <TouchableOpacity
            key={item.value}
            style={[styles.modeButton, mode === item.value && styles.activeMode]}
            onPress={() => onModeChange(item.value)}
          >
            <Text style={[styles.modeText, mode === item.value && styles.activeModeText]}>{item.label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {mode !== 'all' && DEPARTMENTS.map((department) => {
        const checked = selected.includes(department.value);
        return (
          <TouchableOpacity key={department.value} style={styles.departmentRow} onPress={() => onToggle(department.value)}>
            <Text style={[styles.checkbox, checked && styles.checked]}>{checked ? '✓' : ''}</Text>
            <Text style={styles.departmentLabel}>{department.label}</Text>
          </TouchableOpacity>
        );
      })}
      {mode === 'include' && selected.length === 0 ? (
        <Text style={styles.help}>Choose at least one department, or select All departments.</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { marginTop: 4 },
  help: { color: COLORS.textSubtitle, fontSize: 12, marginBottom: 8 },
  modeRow: { gap: 8, marginBottom: 10 },
  modeButton: { padding: 11, borderRadius: 10, backgroundColor: COLORS.cardFill, borderWidth: 1, borderColor: 'transparent' },
  activeMode: { borderColor: COLORS.primaryGreen, backgroundColor: COLORS.lightGreen },
  modeText: { color: COLORS.textPrimary, fontSize: 13 },
  activeModeText: { color: COLORS.accentGreen, fontWeight: '700' },
  departmentRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8 },
  checkbox: { width: 22, height: 22, borderWidth: 1, borderColor: COLORS.textSubtitle, borderRadius: 5, marginRight: 10, textAlignVertical: 'center', color: COLORS.white },
  checked: { backgroundColor: COLORS.primaryGreen, borderColor: COLORS.primaryGreen },
  departmentLabel: { flex: 1, fontSize: 13, color: COLORS.textPrimary },
});