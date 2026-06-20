import React, { useState } from 'react';
import { View, StyleSheet, ScrollView, TouchableOpacity, Alert } from 'react-native';
import { Text, Surface, TextInput, Button, IconButton, ActivityIndicator } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../context/AuthContext';
import { db, auth } from '../firebase';
import { collection, addDoc, serverTimestamp, query, where, getDocs, orderBy, limit } from 'firebase/firestore';
import { ChevronLeft, Calendar as CalendarIcon, FileText, Send } from 'lucide-react-native';
import { notifyBranchHRs } from '../utils/notificationService';

const COLORS = {
  primary: '#a8ce3a',
  secondary: '#258ec8',
  text: '#1e293b',
  muted: '#64748b',
  background: '#f8fafc',
  white: '#ffffff',
  border: '#e2e8f0',
};

const LeaveRequest = ({ navigation }) => {
  const { userData } = useAuth();
  const [loading, setLoading] = useState(false);
  const [formData, setFormData] = useState({
    startDate: '',
    endDate: '',
    reason: '',
    leaveType: 'Casual Leave'
  });
  const [recentLeaves, setRecentLeaves] = useState([]);
  const [fetching, setFetching] = useState(true);

  const fetchRecentLeaves = async () => {
    try {
      const q = query(
        collection(db, 'leave_requests'),
        where('staffId', '==', auth.currentUser.uid),
        limit(50)
      );
      const snap = await getDocs(q);
      const data = [];
      snap.forEach(doc => data.push({ id: doc.id, ...doc.data() }));
      
      // Sort in memory to avoid index error
      const sortedData = data.sort((a, b) => {
        const timeA = a.createdAt?.toDate() || 0;
        const timeB = b.createdAt?.toDate() || 0;
        return timeB - timeA;
      });
      
      setRecentLeaves(sortedData);
    } catch (e) {
      console.error(e);
    } finally {
      setFetching(false);
    }
  };

  React.useEffect(() => {
    fetchRecentLeaves();
  }, []);

  const handleSubmit = async () => {
    if (!formData.startDate || !formData.endDate || !formData.reason) {
      Alert.alert('Error', 'Please fill all fields');
      return;
    }

    setLoading(true);
    try {
      await addDoc(collection(db, 'leave_requests'), {
        staffId: auth.currentUser.uid,
        userId: auth.currentUser.uid, // Unified field to support HR approval push notification
        staffName: userData?.name || 'Staff Member',
        staffRole: userData?.role || 'staff',
        branchId: userData?.branchId || '',
        startDate: formData.startDate,
        endDate: formData.endDate,
        reason: formData.reason,
        leaveType: formData.leaveType,
        status: 'pending',
        createdAt: serverTimestamp()
      });

      // Notify HRs in this branch
      try {
        await notifyBranchHRs(
          userData?.branchId,
          'New Leave Request',
          `${userData?.name || 'A staff member'} has applied for ${formData.leaveType} from ${formData.startDate} to ${formData.endDate}.`,
          'leave_request',
          { branchName: userData?.branchName || '' }
        );
      } catch (notifErr) {
        console.warn('Error notifying branch HRs:', notifErr);
      }

      Alert.alert('Success', 'Leave request submitted successfully!', [
        { 
          text: 'OK', 
          onPress: () => {
            if (navigation.canGoBack()) {
              navigation.goBack();
            } else {
              navigation.navigate('Dashboard');
            }
          } 
        }
      ]);
    } catch (error) {
      console.error('Error submitting leave:', error);
      Alert.alert('Error', 'Failed to submit leave request');
    } finally {
      setLoading(false);
    }
  };

  const LeaveTypeBtn = ({ type }) => (
    <TouchableOpacity 
      style={[
        styles.typeBtn, 
        formData.leaveType === type && { backgroundColor: COLORS.primary, borderColor: COLORS.primary }
      ]}
      onPress={() => setFormData({...formData, leaveType: type})}
    >
      <Text style={[styles.typeText, formData.leaveType === type && { color: 'white' }]}>{type}</Text>
    </TouchableOpacity>
  );

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.header}>
        <TouchableOpacity 
          onPress={() => navigation.canGoBack() ? navigation.goBack() : navigation.navigate('Dashboard')} 
          style={styles.backBtn}
        >
          <ChevronLeft size={24} color={COLORS.text} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Apply Leave</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {/* Leave Balance Header */}
        <View style={styles.balanceContainer}>
          <Surface style={styles.balanceCard}>
            <Text style={styles.balanceValue}>12</Text>
            <Text style={styles.balanceLabel}>Annual</Text>
          </Surface>
          <Surface style={styles.balanceCard}>
            <Text style={[styles.balanceValue, { color: COLORS.secondary }]}>08</Text>
            <Text style={styles.balanceLabel}>Sick</Text>
          </Surface>
          <Surface style={styles.balanceCard}>
            <Text style={[styles.balanceValue, { color: '#f59e0b' }]}>05</Text>
            <Text style={styles.balanceLabel}>Casual</Text>
          </Surface>
        </View>

        <Surface style={styles.card}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 16 }}>
            <CalendarIcon size={20} color={COLORS.primary} />
            <Text style={{ fontSize: 16, fontWeight: '700', color: COLORS.text }}>Request Leave</Text>
          </View>

          <Text style={styles.label}>Leave Category</Text>
          <View style={styles.typeGrid}>
            <LeaveTypeBtn type="Casual Leave" />
            <LeaveTypeBtn type="Sick Leave" />
            <LeaveTypeBtn type="Annual Leave" />
            <LeaveTypeBtn type="Half Day" />
            <LeaveTypeBtn type="1 Hour Permission" />
            <LeaveTypeBtn type="Other" />
          </View>

          <View style={styles.row}>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>From Date</Text>
              <TextInput
                mode="flat"
                value={formData.startDate}
                onChangeText={(text) => setFormData({...formData, startDate: text})}
                placeholder="DD/MM/YYYY"
                style={styles.flatInput}
                underlineColor="transparent"
                activeUnderlineColor={COLORS.primary}
              />
            </View>
            <View style={{ width: 16 }} />
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>To Date</Text>
              <TextInput
                mode="flat"
                value={formData.endDate}
                onChangeText={(text) => setFormData({...formData, endDate: text})}
                placeholder="DD/MM/YYYY"
                style={styles.flatInput}
                underlineColor="transparent"
                activeUnderlineColor={COLORS.primary}
              />
            </View>
          </View>

          <Text style={styles.label}>Reason for Absence</Text>
          <TextInput
            mode="flat"
            value={formData.reason}
            onChangeText={(text) => setFormData({...formData, reason: text})}
            placeholder="Please provide details..."
            multiline
            numberOfLines={4}
            style={[styles.flatInput, { height: 100, paddingTop: 10 }]}
            underlineColor="transparent"
            activeUnderlineColor={COLORS.primary}
          />

          <Button
            mode="contained"
            onPress={handleSubmit}
            loading={loading}
            style={styles.submitBtn}
            contentStyle={styles.btnContent}
            buttonColor={COLORS.primary}
            textColor="white"
            icon={() => <Send size={18} color="white" />}
          >
            Apply Now
          </Button>
        </Surface>

        <View style={{ marginTop: 32, marginBottom: 12, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text style={{ fontSize: 16, fontWeight: '700', color: COLORS.text }}>Recent History</Text>
          <TouchableOpacity onPress={fetchRecentLeaves}>
             <Text style={{ fontSize: 12, color: COLORS.secondary }}>Refresh</Text>
          </TouchableOpacity>
        </View>

        {fetching ? (
          <ActivityIndicator color={COLORS.primary} />
        ) : recentLeaves.length === 0 ? (
          <Text style={styles.emptyText}>No previous leave requests found.</Text>
        ) : (
          recentLeaves.map((item) => (
            <Surface key={item.id} style={styles.historyCard}>
              <View style={{ flex: 1 }}>
                <Text style={styles.historyType}>{item.leaveType}</Text>
                <Text style={styles.historyDate}>{item.startDate} - {item.endDate}</Text>
              </View>
              <View style={[
                styles.statusBadge, 
                { backgroundColor: item.status === 'approved' ? '#f0fdf4' : item.status === 'rejected' ? '#fef2f2' : '#fefce8' }
              ]}>
                <Text style={[
                  styles.statusText,
                  { color: item.status === 'approved' ? '#166534' : item.status === 'rejected' ? '#991b1b' : '#854d0e' }
                ]}>
                  {item.status === 'approved' ? 'Accepted' : item.status === 'rejected' ? 'Rejected' : 'Pending'}
                </Text>
              </View>
            </Surface>
          ))
        )}

        <View style={{ height: 40 }} />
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
  content: { padding: 20 },
  balanceContainer: { flexDirection: 'row', gap: 12, marginBottom: 20 },
  balanceCard: { flex: 1, padding: 12, borderRadius: 16, backgroundColor: COLORS.white, alignItems: 'center', elevation: 2 },
  balanceValue: { fontSize: 18, fontWeight: '800', color: COLORS.primary },
  balanceLabel: { fontSize: 10, color: COLORS.muted, marginTop: 2 },
  card: { padding: 24, borderRadius: 24, backgroundColor: COLORS.white, elevation: 4 },
  label: { fontSize: 13, fontWeight: '700', color: COLORS.text, marginBottom: 8, marginTop: 12 },
  typeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 },
  typeBtn: { 
    paddingHorizontal: 16, 
    paddingVertical: 10, 
    borderRadius: 12, 
    borderWidth: 1, 
    borderColor: COLORS.border,
    backgroundColor: '#f1f5f9' 
  },
  typeText: { fontSize: 12, fontWeight: '600', color: COLORS.muted },
  row: { flexDirection: 'row', alignItems: 'center' },
  flatInput: { backgroundColor: '#f8fafc', fontSize: 14, borderRadius: 12, height: 50 },
  submitBtn: { marginTop: 24, borderRadius: 14, elevation: 2 },
  btnContent: { paddingVertical: 10 },
  historyCard: { 
    flexDirection: 'row', 
    alignItems: 'center', 
    padding: 16, 
    borderRadius: 18, 
    backgroundColor: COLORS.white, 
    marginBottom: 12,
    elevation: 2 
  },
  historyType: { fontSize: 14, fontWeight: '700', color: COLORS.text },
  historyDate: { fontSize: 12, color: COLORS.muted, marginTop: 2 },
  statusBadge: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8 },
  statusText: { fontSize: 10, fontWeight: '800' },
  emptyText: { textAlign: 'center', color: COLORS.muted, marginTop: 20, fontSize: 13 },
});

export default LeaveRequest;
