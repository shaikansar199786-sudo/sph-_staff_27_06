import React, { useState, useEffect } from 'react';
import { View, StyleSheet, FlatList, TouchableOpacity, Modal, Alert, ScrollView } from 'react-native';
import { Text, Surface, Button, TextInput, Avatar, ActivityIndicator } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../../context/AuthContext';
import { db } from '../../firebase';
import { collection, query, where, getDocs, addDoc, serverTimestamp } from 'firebase/firestore';
import { ChevronLeft, IndianRupee, User, X, Save, AlertTriangle, Clock } from 'lucide-react-native';

const COLORS = {
  primary: '#a8ce3a',
  secondary: '#258ec8',
  text: '#1e293b',
  muted: '#64748b',
  background: '#f8fafc',
  white: '#ffffff',
  border: '#e2e8f0',
  warning: '#f59e0b',
  danger: '#ef4444',
  success: '#10b981',
};

// Deduction rule constants
const LATE_THRESHOLD_MINUTES = 15;  // late if login > scheduled + 15 min
const LATE_DAYS_PER_DEDUCTION = 3;  // every 3 late days
const DEDUCTION_PER_BLOCK = 500;    // Rs 500 per block of 3 late days

const SalaryManagement = ({ navigation }) => {
  const { userData } = useAuth();
  const [staff, setStaff] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedStaff, setSelectedStaff] = useState(null);
  const [showModal, setShowModal] = useState(false);
  const [salaryHistory, setSalaryHistory] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [activeSubTab, setActiveSubTab] = useState('process');

  // Auto-deduction state
  const [autoCalcLoading, setAutoCalcLoading] = useState(false);
  const [lateDaysCount, setLateDaysCount] = useState(0);
  const [autoDeduction, setAutoDeduction] = useState(0);
  const [lateLogDetails, setLateLogDetails] = useState([]);

  const fetchSalaryHistory = async (staffId) => {
    setHistoryLoading(true);
    try {
      const q = query(collection(db, 'salaries'), where('staffId', '==', staffId));
      const snap = await getDocs(q);
      const history = [];
      snap.forEach(doc => {
        history.push({ id: doc.id, ...doc.data() });
      });
      history.sort((a, b) => {
        const tA = a.processedAt?.toDate?.() || 0;
        const tB = b.processedAt?.toDate?.() || 0;
        return tB - tA;
      });
      setSalaryHistory(history);
    } catch (error) {
      console.error('Error fetching salary history:', error);
    } finally {
      setHistoryLoading(false);
    }
  };

  // Calculate auto deduction from activity_logs for current month
  const calculateAutoDeduction = async (staffMember) => {
    setAutoCalcLoading(true);
    setLateDaysCount(0);
    setAutoDeduction(0);
    setLateLogDetails([]);

    try {
      const today = new Date();
      const startOfMonth = new Date(today.getFullYear(), today.getMonth(), 1);

      const q = query(
        collection(db, 'activity_logs'),
        where('userId', '==', staffMember.id),
        where('action', '==', 'login')
      );
      const snap = await getDocs(q);

      const scheduledLoginTime = staffMember.loginTime || '09:00'; // HH:MM
      const [schedHr, schedMin] = scheduledLoginTime.split(':').map(Number);

      const lateDays = [];

      snap.forEach(doc => {
        const log = doc.data();
        const logDate = log.timestamp?.toDate ? log.timestamp.toDate() : null;
        if (!logDate) return;

        // Only current month
        if (logDate < startOfMonth || logDate > today) return;

        // Compare login time
        const logHr = logDate.getHours();
        const logMin = logDate.getMinutes();
        const logTotalMin = logHr * 60 + logMin;
        const schedTotalMin = schedHr * 60 + schedMin;
        const diffMin = logTotalMin - schedTotalMin;

        if (diffMin > LATE_THRESHOLD_MINUTES) {
          lateDays.push({
            date: logDate.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }),
            lateBy: diffMin,
          });
        }
      });

      const lateCount = lateDays.length;
      const deductionBlocks = Math.floor(lateCount / LATE_DAYS_PER_DEDUCTION);
      const totalDeduction = deductionBlocks * DEDUCTION_PER_BLOCK;

      setLateDaysCount(lateCount);
      setAutoDeduction(totalDeduction);
      setLateLogDetails(lateDays);
    } catch (error) {
      console.error('Error calculating deductions:', error);
    } finally {
      setAutoCalcLoading(false);
    }
  };

  useEffect(() => {
    if (selectedStaff) {
      fetchSalaryHistory(selectedStaff.id);
      calculateAutoDeduction(selectedStaff);
    }
  }, [selectedStaff]);

  const [salaryData, setSalaryData] = useState({
    amount: '',
    month: new Date().toLocaleString('default', { month: 'long' }),
    year: new Date().getFullYear().toString(),
    bonus: '0',
    deductions: '0',
    notes: '',
    amountDate: new Date().toISOString().split('T')[0],
    professionType: '',
    salaryTime: new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })
  });

  const fetchStaff = async () => {
    if (!userData) return;
    setLoading(true);
    try {
      let q;
      if (userData?.branchId) {
        q = query(collection(db, 'users'), where('branchId', '==', userData.branchId));
      } else {
        q = query(collection(db, 'users'));
      }
      const querySnapshot = await getDocs(q);
      const data = [];
      querySnapshot.forEach((doc) => {
        const d = doc.data();
        if (['doctor', 'receptionist', 'hr', 'staff'].includes(d.role)) {
          data.push({ id: doc.id, ...d });
        }
      });
      setStaff(data);
    } catch (error) {
      console.error('Error fetching staff:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (userData) fetchStaff();
  }, [userData]);

  // When auto deduction is calculated, pre-fill the deductions field
  useEffect(() => {
    if (autoDeduction > 0) {
      setSalaryData(prev => ({ ...prev, deductions: String(autoDeduction) }));
    }
  }, [autoDeduction]);

  // Pre-fill salary from staff profile if available
  useEffect(() => {
    if (selectedStaff?.salary) {
      setSalaryData(prev => ({ ...prev, amount: String(selectedStaff.salary) }));
    }
  }, [selectedStaff]);

  const handleProcessSalary = async () => {
    if (!salaryData.amount) {
      Alert.alert('Error', 'Please enter base salary amount.');
      return;
    }

    try {
      const grossSalary = parseFloat(salaryData.amount);
      const bonus = parseFloat(salaryData.bonus || 0);
      const deductions = parseFloat(salaryData.deductions || 0);
      const netSalary = grossSalary + bonus - deductions;

      await addDoc(collection(db, 'salaries'), {
        staffId: selectedStaff.id,
        staffName: selectedStaff.name,
        staffRole: selectedStaff.role,
        branchId: userData.branchId,
        amount: grossSalary,
        bonus,
        deductions,
        lateDeduction: autoDeduction,
        lateDaysCount,
        netSalary,
        month: salaryData.month,
        year: salaryData.year,
        notes: salaryData.notes,
        amountDate: salaryData.amountDate,
        professionType: salaryData.professionType,
        salaryTime: salaryData.salaryTime,
        processedBy: userData.name,
        processedAt: serverTimestamp(),
        status: 'paid'
      });

      Alert.alert('Success', `Salary of Rs ${netSalary.toLocaleString('en-IN')} processed for ${selectedStaff.name}`);
      setShowModal(false);
      setSalaryData({
        amount: '',
        month: new Date().toLocaleString('default', { month: 'long' }),
        year: new Date().getFullYear().toString(),
        bonus: '0',
        deductions: '0',
        notes: '',
        amountDate: new Date().toISOString().split('T')[0],
        professionType: '',
        salaryTime: new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })
      });
      setLateDaysCount(0);
      setAutoDeduction(0);
      setLateLogDetails([]);
    } catch (error) {
      console.error('Error processing salary:', error);
      Alert.alert('Error', 'Failed to process salary.');
    }
  };

  const openProcessModal = (item) => {
    setSelectedStaff(item);
    setSalaryData(prev => ({
      ...prev,
      professionType: item.role ? item.role.charAt(0).toUpperCase() + item.role.slice(1) : 'Staff',
      amountDate: new Date().toISOString().split('T')[0],
      salaryTime: new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }),
      amount: item.salary ? String(item.salary) : '',
      deductions: '0',
    }));
    setActiveSubTab('process');
    setShowModal(true);
  };

  const renderStaffItem = ({ item }) => (
    <TouchableOpacity onPress={() => openProcessModal(item)} activeOpacity={0.7}>
      <Surface style={styles.staffCard}>
        <View style={styles.staffInfo}>
          <Avatar.Icon size={44} icon="account" style={{ backgroundColor: COLORS.background }} color={COLORS.secondary} />
          <View style={{ flex: 1 }}>
            <Text style={styles.staffName}>{item.name}</Text>
            <Text style={styles.staffRole}>{item.role?.toUpperCase()}</Text>
            {item.salary ? (
              <Text style={styles.staffSalary}>Base: Rs {Number(item.salary).toLocaleString('en-IN')}</Text>
            ) : null}
          </View>
          <Button
            mode="contained"
            buttonColor={COLORS.primary}
            onPress={() => openProcessModal(item)}
            style={styles.payBtn}
            labelStyle={{ fontSize: 12 }}
          >
            Process
          </Button>
        </View>
      </Surface>
    </TouchableOpacity>
  );

  const netPayable = (
    parseFloat(salaryData.amount || 0) +
    parseFloat(salaryData.bonus || 0) -
    parseFloat(salaryData.deductions || 0)
  );

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <ChevronLeft size={24} color={COLORS.text} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Salary Management</Text>
        <View style={{ width: 40 }} />
      </View>

      <View style={styles.content}>
        <Text style={styles.sectionTitle}>Process Monthly Salary</Text>

        {loading ? (
          <View style={styles.loader}>
            <ActivityIndicator color={COLORS.primary} size="large" />
          </View>
        ) : (
          <FlatList
            data={staff}
            renderItem={renderStaffItem}
            keyExtractor={item => item.id}
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator={false}
          />
        )}
      </View>

      <Modal visible={showModal} animationType="slide" transparent={true}>
        <View style={styles.modalOverlay}>
          <Surface style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <View style={styles.tabHeader}>
                <TouchableOpacity
                  style={[styles.subTab, activeSubTab === 'process' && styles.activeSubTab]}
                  onPress={() => setActiveSubTab('process')}
                >
                  <Text style={[styles.subTabText, activeSubTab === 'process' && styles.activeSubTabText]}>Process Payout</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.subTab, activeSubTab === 'history' && styles.activeSubTab]}
                  onPress={() => { setActiveSubTab('history'); fetchSalaryHistory(selectedStaff?.id); }}
                >
                  <Text style={[styles.subTabText, activeSubTab === 'history' && styles.activeSubTabText]}>History ({salaryHistory.length})</Text>
                </TouchableOpacity>
              </View>
              <TouchableOpacity onPress={() => setShowModal(false)} style={{ padding: 4 }}>
                <X size={24} color={COLORS.text} />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false}>
              {/* Staff info card */}
              <View style={styles.staffSelectionCard}>
                <User size={20} color={COLORS.primary} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.selectedName}>{selectedStaff?.name}</Text>
                  <Text style={styles.selectedRole}>{selectedStaff?.role?.toUpperCase()}</Text>
                  {!!selectedStaff?.loginTime && (
                    <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 4 }}>
                      <Clock size={12} color={COLORS.muted} style={{ marginRight: 4 }} />
                      <Text style={styles.shiftText}>{selectedStaff.loginTime} – {selectedStaff.logoutTime}</Text>
                    </View>
                  )}
                </View>
              </View>

              {activeSubTab === 'process' ? (
                <View style={styles.form}>

                  {/* Auto-deduction summary */}
                  {autoCalcLoading ? (
                    <View style={styles.deductionLoadingCard}>
                      <ActivityIndicator color={COLORS.warning} size="small" />
                      <Text style={styles.deductionLoadingText}>Calculating late deductions...</Text>
                    </View>
                  ) : (
                    <View style={[styles.deductionSummaryCard, lateDaysCount > 0 && styles.deductionSummaryCardAlert]}>
                      <View style={styles.deductionSummaryRow}>
                        <AlertTriangle size={16} color={lateDaysCount > 0 ? COLORS.danger : COLORS.success} />
                        <Text style={[styles.deductionSummaryTitle, lateDaysCount > 0 && { color: COLORS.danger }]}>
                          {lateDaysCount > 0
                            ? `${lateDaysCount} late day${lateDaysCount > 1 ? 's' : ''} this month`
                            : 'No late days this month'}
                        </Text>
                      </View>

                      {lateDaysCount > 0 && (
                        <>
                          <Text style={styles.deductionRule}>
                            Rule: Every {LATE_DAYS_PER_DEDUCTION} late days (15+ min) = Rs {DEDUCTION_PER_BLOCK} deduction
                          </Text>
                          <View style={styles.deductionBreakdownRow}>
                            <Text style={styles.deductionBreakdownLabel}>Late deduction blocks:</Text>
                            <Text style={styles.deductionBreakdownValue}>
                              {Math.floor(lateDaysCount / LATE_DAYS_PER_DEDUCTION)} × Rs {DEDUCTION_PER_BLOCK}
                            </Text>
                          </View>
                          <View style={styles.deductionBreakdownRow}>
                            <Text style={styles.deductionBreakdownLabel}>Auto-deducted:</Text>
                            <Text style={[styles.deductionBreakdownValue, { color: COLORS.danger, fontWeight: '800' }]}>
                              Rs {autoDeduction.toLocaleString('en-IN')}
                            </Text>
                          </View>

                          {lateLogDetails.length > 0 && (
                            <View style={styles.lateLogsList}>
                              {lateLogDetails.map((log, i) => (
                                <View key={i} style={styles.lateLogItem}>
                                  <Text style={styles.lateLogDate}>{log.date}</Text>
                                  <Text style={styles.lateLogTime}>+{log.lateBy} min late</Text>
                                </View>
                              ))}
                            </View>
                          )}
                        </>
                      )}
                    </View>
                  )}

                  {/* Salary input - pre-filled from profile */}
                  <TextInput
                    label="Base Salary (Rs)"
                    value={salaryData.amount}
                    onChangeText={text => setSalaryData({ ...salaryData, amount: text })}
                    keyboardType="numeric"
                    mode="outlined"
                    style={styles.input}
                    left={<TextInput.Icon icon="currency-inr" />}
                  />

                  <View style={{ flexDirection: 'row', gap: 12 }}>
                    <TextInput
                      label="Bonus (Rs)"
                      value={salaryData.bonus}
                      onChangeText={text => setSalaryData({ ...salaryData, bonus: text })}
                      keyboardType="numeric"
                      mode="outlined"
                      style={[styles.input, { flex: 1 }]}
                    />
                    <TextInput
                      label="Deductions (Rs)"
                      value={salaryData.deductions}
                      onChangeText={text => setSalaryData({ ...salaryData, deductions: text })}
                      keyboardType="numeric"
                      mode="outlined"
                      style={[styles.input, { flex: 1 }]}
                    />
                  </View>

                  <TextInput
                    label="Month"
                    value={salaryData.month}
                    onChangeText={text => setSalaryData({ ...salaryData, month: text })}
                    mode="outlined"
                    style={styles.input}
                  />

                  <TextInput
                    label="Notes"
                    value={salaryData.notes}
                    onChangeText={text => setSalaryData({ ...salaryData, notes: text })}
                    mode="outlined"
                    multiline
                    numberOfLines={3}
                    style={styles.input}
                  />

                  <TextInput
                    label="Profession Type"
                    value={salaryData.professionType}
                    onChangeText={text => setSalaryData({ ...salaryData, professionType: text })}
                    mode="outlined"
                    style={styles.input}
                  />

                  <View style={{ flexDirection: 'row', gap: 12 }}>
                    <TextInput
                      label="Amount Date"
                      value={salaryData.amountDate}
                      onChangeText={text => setSalaryData({ ...salaryData, amountDate: text })}
                      mode="outlined"
                      style={[styles.input, { flex: 1 }]}
                    />
                    <TextInput
                      label="Salary Time"
                      value={salaryData.salaryTime}
                      onChangeText={text => setSalaryData({ ...salaryData, salaryTime: text })}
                      mode="outlined"
                      style={[styles.input, { flex: 1 }]}
                    />
                  </View>

                  {/* Net payable summary */}
                  <View style={styles.calculationCard}>
                    <View style={styles.calcRow}>
                      <Text style={styles.calcRowLabel}>Gross Salary</Text>
                      <Text style={styles.calcRowValue}>Rs {Number(salaryData.amount || 0).toLocaleString('en-IN')}</Text>
                    </View>
                    <View style={styles.calcRow}>
                      <Text style={styles.calcRowLabel}>Bonus</Text>
                      <Text style={[styles.calcRowValue, { color: COLORS.success }]}>+ Rs {Number(salaryData.bonus || 0).toLocaleString('en-IN')}</Text>
                    </View>
                    <View style={styles.calcRow}>
                      <Text style={styles.calcRowLabel}>Total Deductions</Text>
                      <Text style={[styles.calcRowValue, { color: COLORS.danger }]}>- Rs {Number(salaryData.deductions || 0).toLocaleString('en-IN')}</Text>
                    </View>
                    <View style={styles.calcDivider} />
                    <View style={styles.calcRow}>
                      <Text style={styles.calcLabel}>Net Payable</Text>
                      <Text style={styles.calcValue}>Rs {netPayable.toLocaleString('en-IN')}</Text>
                    </View>
                  </View>

                  <Button
                    mode="contained"
                    onPress={handleProcessSalary}
                    style={styles.submitBtn}
                    buttonColor={COLORS.secondary}
                    icon={() => <Save size={20} color="white" />}
                  >
                    Generate Pay Slip & Pay
                  </Button>
                </View>
              ) : (
                <View style={styles.historyList}>
                  {historyLoading ? (
                    <ActivityIndicator color={COLORS.secondary} style={{ marginVertical: 30 }} />
                  ) : salaryHistory.length === 0 ? (
                    <View style={styles.emptyHistory}>
                      <IndianRupee size={32} color={COLORS.muted} style={{ opacity: 0.5, marginBottom: 8 }} />
                      <Text style={styles.emptyHistoryText}>No past salary history found for this staff member.</Text>
                    </View>
                  ) : (
                    salaryHistory.map((item) => (
                      <Surface key={item.id} style={styles.historyCard}>
                        <View style={styles.historyHeader}>
                          <View style={{ flex: 1 }}>
                            <Text style={styles.historyMonth}>{item.month} {item.year}</Text>
                            <Text style={styles.historyMeta}>Type: {item.professionType || 'Staff'}</Text>
                          </View>
                          <Text style={styles.historyNet}>Rs {item.netSalary?.toLocaleString('en-IN')}</Text>
                        </View>
                        <View style={styles.historyDetails}>
                          <Text style={styles.historyDetailText}>
                            Base: Rs {item.amount?.toLocaleString('en-IN')} · Bonus: Rs {item.bonus?.toLocaleString('en-IN')} · Ded: Rs {item.deductions?.toLocaleString('en-IN')}
                          </Text>
                          {item.lateDaysCount > 0 && (
                            <Text style={styles.lateDeductionNote}>
                              Late deduction: {item.lateDaysCount} days → Rs {item.lateDeduction?.toLocaleString('en-IN')}
                            </Text>
                          )}
                          <Text style={styles.historyDateText}>Paid on: {item.amountDate} at {item.salaryTime}</Text>
                          {item.notes ? <Text style={styles.historyNotes}>"{item.notes}"</Text> : null}
                        </View>
                      </Surface>
                    ))
                  )}
                </View>
              )}
            </ScrollView>
          </Surface>
        </View>
      </Modal>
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
  backBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: COLORS.background, justifyContent: 'center', alignItems: 'center' },
  headerTitle: { fontSize: 18, fontWeight: '700', color: COLORS.text },
  content: { flex: 1, padding: 16 },
  sectionTitle: { fontSize: 16, fontWeight: '600', color: COLORS.muted, marginBottom: 16 },
  listContent: { paddingBottom: 20 },
  staffCard: {
    padding: 12,
    borderRadius: 16,
    backgroundColor: COLORS.white,
    marginBottom: 12,
    elevation: 2,
    borderWidth: 1,
    borderColor: COLORS.border
  },
  staffInfo: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  staffName: { fontSize: 15, fontWeight: '600', color: COLORS.text },
  staffRole: { fontSize: 10, color: COLORS.muted, fontWeight: '700' },
  staffSalary: { fontSize: 11, color: COLORS.secondary, fontWeight: '600', marginTop: 2 },
  payBtn: { borderRadius: 8 },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  modalContent: {
    backgroundColor: COLORS.white,
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
    padding: 24,
    maxHeight: '90%'
  },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 },
  tabHeader: { flexDirection: 'row', gap: 8, flex: 1, marginRight: 12 },
  subTab: { paddingVertical: 6, paddingHorizontal: 10, borderRadius: 20, backgroundColor: COLORS.background },
  activeSubTab: { backgroundColor: COLORS.secondary + '15' },
  subTabText: { fontSize: 12, fontWeight: '700', color: COLORS.muted },
  activeSubTabText: { color: COLORS.secondary },
  staffSelectionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 16,
    backgroundColor: COLORS.background,
    borderRadius: 16,
    marginBottom: 16
  },
  selectedName: { fontSize: 16, fontWeight: '700', color: COLORS.text },
  selectedRole: { fontSize: 10, color: COLORS.muted, fontWeight: '700' },
  shiftBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.secondary + '10',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8
  },
  shiftText: { fontSize: 10, fontWeight: '700', color: COLORS.secondary },
  form: { gap: 14 },
  input: { backgroundColor: COLORS.white },

  // Auto-deduction card
  deductionLoadingCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 14,
    backgroundColor: '#fffbeb',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#fde68a'
  },
  deductionLoadingText: { fontSize: 12, color: COLORS.warning, fontWeight: '600' },
  deductionSummaryCard: {
    padding: 14,
    backgroundColor: '#f0fdf4',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#bbf7d0',
    gap: 6
  },
  deductionSummaryCardAlert: {
    backgroundColor: '#fff1f2',
    borderColor: '#fecdd3'
  },
  deductionSummaryRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  deductionSummaryTitle: { fontSize: 13, fontWeight: '700', color: COLORS.success },
  deductionRule: { fontSize: 10, color: COLORS.muted, fontStyle: 'italic' },
  deductionBreakdownRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingTop: 4 },
  deductionBreakdownLabel: { fontSize: 12, color: COLORS.muted, fontWeight: '600' },
  deductionBreakdownValue: { fontSize: 12, fontWeight: '700', color: COLORS.text },
  lateLogsList: { marginTop: 8, gap: 4 },
  lateLogItem: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4, paddingHorizontal: 8, backgroundColor: COLORS.white, borderRadius: 8 },
  lateLogDate: { fontSize: 11, fontWeight: '600', color: COLORS.text },
  lateLogTime: { fontSize: 11, fontWeight: '700', color: COLORS.danger },

  // Net calculation card
  calculationCard: {
    padding: 16,
    backgroundColor: COLORS.secondary + '08',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.secondary + '20',
    gap: 6,
    marginVertical: 4
  },
  calcRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  calcRowLabel: { fontSize: 12, color: COLORS.muted, fontWeight: '600' },
  calcRowValue: { fontSize: 12, fontWeight: '700', color: COLORS.text },
  calcDivider: { height: 1, backgroundColor: COLORS.border, marginVertical: 4 },
  calcLabel: { fontSize: 14, color: COLORS.text, fontWeight: '700' },
  calcValue: { fontSize: 20, fontWeight: '800', color: COLORS.secondary },

  submitBtn: { paddingVertical: 8, borderRadius: 12, marginTop: 10 },
  loader: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  historyList: { gap: 12, paddingBottom: 20 },
  historyCard: { padding: 14, borderRadius: 16, backgroundColor: COLORS.white, elevation: 1, borderWidth: 1, borderColor: COLORS.border, marginBottom: 8 },
  historyHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 8 },
  historyMonth: { fontSize: 14, fontWeight: '700', color: COLORS.text },
  historyMeta: { fontSize: 10, color: COLORS.muted, fontWeight: '600', marginTop: 2 },
  historyNet: { fontSize: 15, fontWeight: '800', color: COLORS.secondary },
  historyDetails: { gap: 4 },
  historyDetailText: { fontSize: 11, color: COLORS.text, fontWeight: '600' },
  lateDeductionNote: { fontSize: 11, color: COLORS.danger, fontWeight: '600' },
  historyDateText: { fontSize: 10, color: COLORS.muted, fontWeight: '500' },
  historyNotes: { fontSize: 11, color: COLORS.muted, fontStyle: 'italic', marginTop: 4 },
  emptyHistory: { padding: 24, alignItems: 'center', justifyContent: 'center' },
  emptyHistoryText: { fontSize: 12, color: COLORS.muted, fontWeight: '600', textAlign: 'center' },
});

export default SalaryManagement;
