import React, { useState, useEffect } from 'react';
import { View, StyleSheet, FlatList, TouchableOpacity } from 'react-native';
import { Text, Surface, Searchbar, ActivityIndicator, Avatar } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';
import { db } from '../../firebase';
import { collection, query, getDocs } from 'firebase/firestore';
import { ChevronLeft, User, Phone, Briefcase, MapPin } from 'lucide-react-native';

const COLORS = {
  primary: '#a8ce3a',
  secondary: '#258ec8',
  text: '#0f172a',
  muted: '#64748b',
  background: '#f8fafc',
  white: '#ffffff',
  border: '#e2e8f0',
  success: '#10b981',
  warning: '#f59e0b',
  danger: '#ef4444',
  purple: '#8b5cf6',
};

const CompleteProfiles = ({ navigation }) => {
  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('active');

  const fetchAllEmployees = async () => {
    setLoading(true);
    try {
      const q = query(collection(db, 'users'));
      const querySnapshot = await getDocs(q);
      const data = [];
      querySnapshot.forEach((docSnap) => {
        const d = docSnap.data();
        if (['doctor', 'receptionist', 'staff'].includes(d.role)) {
          const status = d.status || 'active';
          data.push({ id: docSnap.id, ...d, status });
        }
      });
      setEmployees(data);
    } catch (error) {
      console.error('Error fetching complete staff profiles:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAllEmployees();
  }, []);

  const filteredEmployees = employees.filter((emp) => {
    const queryLower = searchQuery.toLowerCase();
    const matchesSearch =
      emp.name?.toLowerCase().includes(queryLower) ||
      emp.role?.toLowerCase().includes(queryLower) ||
      emp.branchName?.toLowerCase().includes(queryLower);
    const matchesStatus = emp.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const renderEmployeeItem = ({ item }) => {
    const initials = item.name
      ? item.name
          .split(' ')
          .map((n) => n[0])
          .join('')
          .slice(0, 2)
          .toUpperCase()
      : 'ST';

    return (
      <TouchableOpacity
        activeOpacity={0.7}
        onPress={() =>
          navigation.navigate('EmployeeDetails', {
            employeeId: item.id,
            employeeName: item.name,
            employeeRole: item.role,
            employeePhone: item.phone,
          })
        }
      >
        <Surface style={styles.card}>
          <View style={styles.cardHeader}>
            <View style={styles.userInfo}>
              <Avatar.Text
                size={40}
                label={initials}
                style={[
                  styles.avatar,
                  {
                    backgroundColor:
                      item.role === 'doctor'
                        ? COLORS.primary + '20'
                        : COLORS.secondary + '20',
                  },
                ]}
                labelStyle={{
                  color:
                    item.role === 'doctor' ? COLORS.primary : COLORS.secondary,
                  fontWeight: '700',
                  fontSize: 14,
                }}
              />
              <View style={{ flex: 1, marginLeft: 12 }}>
                <Text style={styles.userName}>{item.name}</Text>
                <View style={styles.roleBadge}>
                  <Text style={styles.roleText}>{item.role?.toUpperCase()}</Text>
                </View>
              </View>
            </View>
            <View
              style={[
                styles.statusBadge,
                {
                  backgroundColor:
                    item.status === 'active'
                      ? '#10b98115'
                      : item.status === 'inactive'
                      ? '#f59e0b15'
                      : '#71717a15',
                },
              ]}
            >
              <Text
                style={[
                  styles.statusText,
                  {
                    color:
                      item.status === 'active'
                        ? '#10b981'
                        : item.status === 'inactive'
                        ? '#f59e0b'
                        : '#71717a',
                  },
                ]}
              >
                {item.status?.toUpperCase()}
              </Text>
            </View>
          </View>

          <View style={styles.divider} />

          <View style={styles.cardDetails}>
            <View style={styles.detailRow}>
              <MapPin size={13} color={COLORS.muted} style={styles.detailIcon} />
              <Text style={styles.detailText} numberOfLines={1}>
                {item.branchName || 'No Branch'}
              </Text>
            </View>
            <View style={styles.detailRow}>
              <Phone size={13} color={COLORS.muted} style={styles.detailIcon} />
              <Text style={styles.detailText}>{item.phone || 'No Phone'}</Text>
            </View>
          </View>
        </Surface>
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <ChevronLeft size={24} color={COLORS.text} />
        </TouchableOpacity>
        <View style={{ alignItems: 'center' }}>
          <Text style={styles.headerTitle}>Complete Profiles</Text>
          <Text style={{ fontSize: 11, color: COLORS.muted, fontWeight: '500', marginTop: 1 }}>
            Total Staff: {employees.length}
          </Text>
        </View>
        <View style={{ width: 40 }} />
      </View>

      <View style={styles.content}>
        {/* Search */}
        <Searchbar
          placeholder="Search name, role, or branch..."
          onChangeText={setSearchQuery}
          value={searchQuery}
          style={styles.searchBar}
          inputStyle={styles.searchInput}
          iconColor={COLORS.secondary}
          placeholderTextColor={COLORS.muted}
          elevation={0}
        />

        {/* Status Filters */}
        <View style={styles.filterRow}>
          <TouchableOpacity
            style={[styles.filterTab, statusFilter === 'active' && styles.filterTabActive]}
            onPress={() => setStatusFilter('active')}
          >
            <Text style={[styles.filterTabText, statusFilter === 'active' && styles.filterTabTextActive]}>
              Active ({employees.filter((e) => e.status === 'active').length})
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.filterTab, statusFilter === 'inactive' && styles.filterTabActive]}
            onPress={() => setStatusFilter('inactive')}
          >
            <Text style={[styles.filterTabText, statusFilter === 'inactive' && styles.filterTabTextActive]}>
              Suspended ({employees.filter((e) => e.status === 'inactive').length})
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.filterTab, statusFilter === 'deleted' && styles.filterTabActive]}
            onPress={() => setStatusFilter('deleted')}
          >
            <Text style={[styles.filterTabText, statusFilter === 'deleted' && styles.filterTabTextActive]}>
              Deleted ({employees.filter((e) => e.status === 'deleted').length})
            </Text>
          </TouchableOpacity>
        </View>

        {/* List */}
        {loading ? (
          <View style={styles.loader}>
            <ActivityIndicator color={COLORS.secondary} size="large" />
          </View>
        ) : (
          <FlatList
            data={filteredEmployees}
            renderItem={renderEmployeeItem}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator={false}
            ListEmptyComponent={
              <View style={styles.emptyContainer}>
                <Text style={{ color: COLORS.muted, fontWeight: '500' }}>No profiles match the filter.</Text>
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
    borderBottomColor: COLORS.border,
  },
  backBtn: { padding: 8, borderRadius: 12, backgroundColor: COLORS.background },
  headerTitle: { fontSize: 18, fontWeight: '800', color: COLORS.text },
  content: { flex: 1, paddingVertical: 16, paddingHorizontal: 20 },
  searchBar: {
    marginBottom: 16,
    backgroundColor: COLORS.white,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  searchInput: { fontSize: 13, minHeight: 44 },
  filterRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 16,
    gap: 8,
  },
  filterTab: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: '#f1f5f9',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  filterTabActive: {
    backgroundColor: COLORS.secondary,
    borderColor: COLORS.secondary,
  },
  filterTabText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#64748b',
  },
  filterTabTextActive: {
    color: COLORS.white,
  },
  listContent: { paddingBottom: 20 },
  card: {
    padding: 14,
    borderRadius: 18,
    backgroundColor: COLORS.white,
    marginBottom: 10,
    elevation: 2,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  userInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  avatar: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  userName: { fontSize: 14, fontWeight: '700', color: COLORS.text },
  roleBadge: {
    alignSelf: 'flex-start',
    marginTop: 3,
  },
  roleText: {
    fontSize: 9,
    color: COLORS.muted,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  statusBadge: {
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: 8,
  },
  statusText: { fontSize: 9, fontWeight: '800' },
  divider: {
    height: 1,
    backgroundColor: '#f1f5f9',
    marginVertical: 12,
  },
  cardDetails: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  detailIcon: { marginRight: 5 },
  detailText: { fontSize: 11, color: COLORS.muted, fontWeight: '500' },
  loader: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  emptyContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', marginTop: 80 },
});

export default CompleteProfiles;
