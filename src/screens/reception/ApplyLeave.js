import React, { useState } from 'react';
import { View, StyleSheet, ScrollView, TouchableOpacity, Alert, Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Text, TextInput, Button, Surface, ActivityIndicator, RadioButton, Checkbox } from 'react-native-paper';
import DateTimePicker from '@react-native-community/datetimepicker';
import { ChevronLeft, Calendar, FileText, Send, Check } from 'lucide-react-native';
import { useAuth } from '../../context/AuthContext';
import { db } from '../../firebase';
import { collection, addDoc, serverTimestamp } from 'firebase/firestore';
import { notifyBranchHRs } from '../../utils/notificationService';

const COLORS = {
  primary: '#a8ce3a',
  secondary: '#258ec8',
  text: '#1e293b',
  muted: '#64748b',
  background: '#f8fafc',
  white: '#ffffff',
  border: '#e2e8f0',
};

const ApplyLeave = ({ navigation }) => {
  const { userData, user } = useAuth();
  const [leaveType, setLeaveType] = useState('Casual');
  const [startDate, setStartDate] = useState(new Date());
  const [endDate, setEndDate] = useState(new Date());
  const [showStartPicker, setShowStartPicker] = useState(false);
  const [showEndPicker, setShowEndPicker] = useState(false);
  const [reason, setReason] = useState('');
  const [acknowledgment, setAcknowledgment] = useState(false);
  const [loading, setLoading] = useState(false);

  const onStartChange = (event, selectedDate) => {
    const currentDate = selectedDate || startDate;
    setShowStartPicker(Platform.OS === 'ios');
    setStartDate(currentDate);
  };

  const onEndChange = (event, selectedDate) => {
    const currentDate = selectedDate || endDate;
    setShowEndPicker(Platform.OS === 'ios');
    setEndDate(currentDate);
  };

  const handleSubmit = async () => {
    if (!reason) {
      Alert.alert('Error', 'Please enter a reason for leave.');
      return;
    }
    if (!acknowledgment) {
      Alert.alert('Error', 'Please acknowledge the declaration before submitting.');
      return;
    }

    setLoading(true);
    const startStr = startDate.toISOString().split('T')[0];
    const endStr = endDate.toISOString().split('T')[0];

    try {
      await addDoc(collection(db, 'leave_requests'), {
        userId: user.uid,
        staffName: userData?.name || 'Staff Member',
        staffRole: userData?.role || 'staff',
        branchId: userData?.branchId || '',
        leaveType,
        startDate: startStr,
        endDate: endStr,
        reason,
        status: 'pending',
        createdAt: serverTimestamp()
      });
      
      // Notify HRs in this branch
      await notifyBranchHRs(
        userData?.branchId,
        'New Leave Request',
        `${userData?.name || 'A staff member'} has applied for ${leaveType} leave from ${startStr} to ${endStr}.`,
        'leave_request',
        { branchName: userData?.branchName || '' }
      );
      
      Alert.alert('Success', 'Leave application submitted successfully');
      navigation.goBack();
    } catch (error) {
      console.error('Leave submission error:', error);
      Alert.alert('Error', 'Failed to submit leave request');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <ChevronLeft size={24} color={COLORS.text} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Apply Leave</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent}>
        <Surface style={styles.card}>
          <Text style={styles.label}>Leave Type</Text>
          <RadioButton.Group onValueChange={newValue => setLeaveType(newValue)} value={leaveType}>
            <View style={styles.radioRow}>
              <View style={styles.radioItem}>
                <RadioButton value="Casual" color={COLORS.secondary} />
                <Text style={styles.radioLabel}>Casual Leave</Text>
              </View>
              <View style={styles.radioItem}>
                <RadioButton value="Sick" color={COLORS.secondary} />
                <Text style={styles.radioLabel}>Sick Leave</Text>
              </View>
            </View>
            <View style={styles.radioRow}>
              <View style={styles.radioItem}>
                <RadioButton value="Earned" color={COLORS.secondary} />
                <Text style={styles.radioLabel}>Earned Leave</Text>
              </View>
              <View style={styles.radioItem}>
                <RadioButton value="Other" color={COLORS.secondary} />
                <Text style={styles.radioLabel}>Other</Text>
              </View>
            </View>
          </RadioButton.Group>

          <View style={{ height: 16 }} />

          <Text style={styles.label}>Start Date</Text>
          <TouchableOpacity 
            style={styles.datePickerBtn} 
            onPress={() => setShowStartPicker(true)}
            activeOpacity={0.7}
          >
            <Calendar size={20} color={COLORS.muted} style={{ marginRight: 10 }} />
            <Text style={styles.datePickerText}>{startDate.toLocaleDateString()}</Text>
          </TouchableOpacity>
          {showStartPicker && (
            <DateTimePicker
              value={startDate}
              mode="date"
              display="default"
              onValueChange={onStartChange}
              onDismiss={() => setShowStartPicker(false)}
            />
          )}

          <View style={{ height: 16 }} />

          <Text style={styles.label}>End Date</Text>
          <TouchableOpacity 
            style={styles.datePickerBtn} 
            onPress={() => setShowEndPicker(true)}
            activeOpacity={0.7}
          >
            <Calendar size={20} color={COLORS.muted} style={{ marginRight: 10 }} />
            <Text style={styles.datePickerText}>{endDate.toLocaleDateString()}</Text>
          </TouchableOpacity>
          {showEndPicker && (
            <DateTimePicker
              value={endDate}
              mode="date"
              display="default"
              onValueChange={onEndChange}
              onDismiss={() => setShowEndPicker(false)}
              minimumDate={startDate}
            />
          )}

          <View style={{ height: 16 }} />

          <Text style={styles.label}>Reason</Text>
          <TextInput
            mode="outlined"
            placeholder="Please enter reason for leave"
            value={reason}
            onChangeText={setReason}
            multiline
            numberOfLines={4}
            style={styles.textArea}
            activeOutlineColor={COLORS.secondary}
          />
        </Surface>

        <Surface style={styles.card}>
          <TouchableOpacity 
            style={styles.ackRow} 
            onPress={() => setAcknowledgment(!acknowledgment)}
            activeOpacity={0.8}
          >
            <View style={[styles.checkboxContainer, acknowledgment && styles.checkboxActive]}>
              {acknowledgment && <Check size={16} color="white" />}
            </View>
            <Text style={styles.ackText}>
              I acknowledge that I am responsible for notifying my manager and handing over any pending work before taking this leave.
            </Text>
          </TouchableOpacity>
        </Surface>

        <Button
          mode="contained"
          onPress={handleSubmit}
          loading={loading}
          disabled={loading}
          style={styles.submitBtn}
          icon={() => <Send size={20} color={COLORS.white} />}
        >
          Submit Application
        </Button>
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: COLORS.white,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border
  },
  backBtn: { padding: 8, borderRadius: 12, backgroundColor: COLORS.background },
  headerTitle: { fontSize: 18, fontWeight: '700', color: COLORS.text },
  scrollContent: { padding: 16 },
  card: {
    padding: 20,
    borderRadius: 16,
    backgroundColor: COLORS.white,
    elevation: 2,
    marginBottom: 20
  },
  label: { fontSize: 14, fontWeight: '700', color: COLORS.text, marginBottom: 8 },
  radioRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 8 },
  radioItem: { flexDirection: 'row', alignItems: 'center', flex: 1 },
  radioLabel: { fontSize: 14, color: COLORS.text },
  input: { backgroundColor: COLORS.white },
  textArea: { backgroundColor: COLORS.white, minHeight: 100 },
  datePickerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 8,
    backgroundColor: COLORS.white,
  },
  datePickerText: {
    fontSize: 16,
    color: COLORS.text,
  },
  ackRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 4,
  },
  checkboxContainer: {
    width: 24,
    height: 24,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: COLORS.secondary,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  checkboxActive: {
    backgroundColor: COLORS.secondary,
  },
  ackText: {
    flex: 1,
    fontSize: 13,
    color: COLORS.muted,
    lineHeight: 18,
  },
  submitBtn: {
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: COLORS.secondary,
    marginBottom: 40
  }
});

export default ApplyLeave;
