import React, { useState, useEffect } from 'react';
import { View, StyleSheet, FlatList, TouchableOpacity, Alert } from 'react-native';
import { Text, Surface, Button, Chip, ActivityIndicator } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../../context/AuthContext';
import { db } from '../../firebase';
import { collection, query, where, getDocs, updateDoc, doc, orderBy } from 'firebase/firestore';
import { ChevronLeft, Calendar, FileText, CheckCircle, XCircle, Clock } from 'lucide-react-native';
import { createNotification } from '../../utils/notificationService';

const COLORS = {
  primary: '#a8ce3a',
  secondary: '#258ec8',
  text: '#1e293b',
  muted: '#64748b',
  background: '#f8fafc',
  white: '#ffffff',
  border: '#e2e8f0',
  danger: '#ef4444',
  success: '#10b981',
};

const LeaveApprovals = ({ navigation }) => {
  const { userData } = useAuth();
  const [leaves, setLeaves] = useState([]);
  const [loading, setLoading] = useState(true);

  const fetchLeaves = async () => {
    setLoading(true);
    try {
      // Fetching all leave requests for this branch
      const q = query(
        collection(db, 'leave_requests'),
        where('branchId', '==', userData.branchId)
      );
      const querySnapshot = await getDocs(q);
      const data = [];
      querySnapshot.forEach((doc) => {
        data.push({ id: doc.id, ...doc.data() });
      });
      
      // Sort in memory to avoid Firestore index error
      const sortedData = data.sort((a, b) => {
        const timeA = (a.createdAt && typeof a.createdAt.toDate === 'function') ? a.createdAt.toDate() : (a.createdAt ? new Date(a.createdAt) : 0);
        const timeB = (b.createdAt && typeof b.createdAt.toDate === 'function') ? b.createdAt.toDate() : (b.createdAt ? new Date(b.createdAt) : 0);
        return timeB - timeA;
      });
      
      setLeaves(sortedData);
    } catch (error) {
      console.error('Error fetching leaves:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLeaves();
  }, []);

  const handleStatusUpdate = async (leaveId, newStatus, userId, staffName) => {
    try {
      await updateDoc(doc(db, 'leave_requests', leaveId), {
        status: newStatus,
        reviewedBy: userData.name,
        reviewedAt: new Date().toISOString()
      });
      
      // Notify the user who requested the leave
      if (userId) {
        await createNotification(
          userId,
          `Leave ${newStatus === 'approved' ? 'Approved' : 'Rejected'}`,
          `Your leave request has been ${newStatus} by HR.`,
          'leave_status',
          { status: newStatus }
        );
      }
      
      Alert.alert('Success', `Leave request ${newStatus} successfully.`);
      fetchLeaves();
    } catch (error) {
      console.error('Error updating leave:', error);
      Alert.alert('Error', 'Failed to update leave status.');
    }
  };

  const renderLeaveItem = ({ item }) => (
    <Surface style={styles.leaveCard}>
      <View style={styles.cardHeader}>
        <View>
          <Text style={styles.staffName}>{item.staffName}</Text>
          <Text style={styles.staffRole}>{item.staffRole?.toUpperCase()}</Text>
        </View>
        <Chip 
          mode="flat" 
          style={[
            styles.statusChip, 
            { 
              backgroundColor: 
                item.status === 'approved' ? COLORS.success + '15' : 
                item.status === 'rejected' ? COLORS.danger + '15' : 
                'rgba(37, 142, 200, 0.15)'
            }
          ]}
          textStyle={{ 
            color: 
              item.status === 'approved' ? COLORS.success : 
              item.status === 'rejected' ? COLORS.danger : 
              COLORS.secondary,
            fontSize: 10,
            fontWeight: 'bold'
          }}
        >
          {item.status?.toUpperCase()}
        </Chip>
      </View>

      <View style={styles.cardBody}>
        <View style={styles.dateRow}>
          <Calendar size={16} color={COLORS.muted} />
          <Text style={styles.dateText}>{item.startDate} to {item.endDate}</Text>
          <Chip compact style={styles.typeChip}>{item.category || item.leaveType || 'General'}</Chip>
        </View>
        <View style={styles.reasonBox}>
          <Text style={styles.reasonLabel}>Reason:</Text>
          <Text style={styles.reasonText}>{item.reason}</Text>
        </View>
      </View>

      {item.status === 'pending' && (
        <View style={styles.cardActions}>
          <Button 
            mode="outlined" 
            onPress={() => handleStatusUpdate(item.id, 'rejected', item.userId, item.staffName)}
            style={[styles.actionBtn, { borderColor: COLORS.danger }]}
            textColor={COLORS.danger}
            icon={() => <XCircle size={16} color={COLORS.danger} />}
          >
            Reject
          </Button>
          <Button 
            mode="contained" 
            onPress={() => handleStatusUpdate(item.id, 'approved', item.userId, item.staffName)}
            style={[styles.actionBtn, { backgroundColor: COLORS.success }]}
            icon={() => <CheckCircle size={16} color="white" />}
          >
            Approve
          </Button>
        </View>
      )}
    </Surface>
  );

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <ChevronLeft size={24} color={COLORS.text} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Leave Approvals</Text>
        <View style={{ width: 40 }} />
      </View>

      <View style={styles.content}>
        {loading ? (
          <View style={styles.loader}>
            <ActivityIndicator color={COLORS.primary} size="large" />
          </View>
        ) : (
          <FlatList
            data={leaves}
            renderItem={renderLeaveItem}
            keyExtractor={item => item.id}
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator={false}
            ListEmptyComponent={
              <View style={styles.emptyContainer}>
                <Text style={{ color: COLORS.muted }}>No leave requests pending.</Text>
              </View>
            }
          />
        )}
      </View>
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
  content: { flex: 1, padding: 16 },
  listContent: { paddingBottom: 20 },
  leaveCard: { 
    padding: 16, 
    borderRadius: 20, 
    backgroundColor: COLORS.white, 
    marginBottom: 16,
    elevation: 3,
    borderWidth: 1,
    borderColor: COLORS.border,
    overflow: 'hidden'
  },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 12 },
  staffName: { fontSize: 16, fontWeight: '700', color: COLORS.text },
  staffRole: { fontSize: 10, color: COLORS.muted, fontWeight: '700', marginTop: 2 },
  statusChip: { height: 24, borderRadius: 8 },
  cardBody: { paddingVertical: 12, borderTopWidth: 1, borderTopColor: COLORS.background, borderBottomWidth: 1, borderBottomColor: COLORS.background },
  dateRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 },
  dateText: { fontSize: 14, fontWeight: '600', color: COLORS.text, flex: 1 },
  typeChip: { backgroundColor: COLORS.background, borderRadius: 6 },
  reasonBox: { marginTop: 4 },
  reasonLabel: { fontSize: 12, color: COLORS.muted, marginBottom: 2 },
  reasonText: { fontSize: 13, color: COLORS.text, lineHeight: 18 },
  cardActions: { flexDirection: 'row', gap: 12, marginTop: 16 },
  actionBtn: { flex: 1, borderRadius: 12 },
  loader: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  emptyContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', marginTop: 100 },
});

export default LeaveApprovals;
