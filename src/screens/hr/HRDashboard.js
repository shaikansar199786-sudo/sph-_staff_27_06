import React, { useState, useEffect, useCallback } from 'react';
import {
  View, StyleSheet, ScrollView, TouchableOpacity,
  RefreshControl, Dimensions, Platform
} from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { Text, Surface, ActivityIndicator, Avatar } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../../context/AuthContext';
import { db, auth } from '../../firebase';
import { collection, query, where, getDocs, addDoc, serverTimestamp, limit, onSnapshot } from 'firebase/firestore';
import {
  Users, Calendar, FileText, IndianRupee, Clock, CheckCircle2,
  XCircle, AlertCircle, MapPin, ChevronRight, Briefcase,
  UserCheck, UserX, LogOut, RefreshCw, BarChart3, ClipboardList, Bell, PlusCircle, Video, Target,
  ChevronDown, CalendarDays
} from 'lucide-react-native';

const { width: SCREEN_W } = Dimensions.get('window');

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
const HRDashboard = ({ navigation, setActiveTab }) => {
  const { userData } = useAuth();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Stats
  const [totalStaff, setTotalStaff] = useState(0);
  const [activeToday, setActiveToday] = useState(0);
  const [pendingLeaves, setPendingLeaves] = useState(0);
  const [totalDoctors, setTotalDoctors] = useState(0);
  const [totalReceptionists, setTotalReceptionists] = useState(0);
  const [totalHR, setTotalHR] = useState(0);
  const [pendingLeavesList, setPendingLeavesList] = useState([]);
  const [todayAppts, setTodayAppts] = useState([]);
  const [todayApptLoading, setTodayApptLoading] = useState(true);
  const [allMonthAppts, setAllMonthAppts] = useState([]);
  const [calViewDate, setCalViewDate] = useState(new Date());
  const [selectedCalDate, setSelectedCalDate] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  });

  const fetchHRData = useCallback(async () => {
    try {
      // 1. Fetch all staff in ALL branches (filtered by role at DB level)
      const usersQ = query(
        collection(db, 'users'),
        where('role', 'in', ['doctor', 'receptionist', 'hr', 'staff'])
      );
      const usersSnap = await getDocs(usersQ);
      const allStaff = [];
      usersSnap.forEach(d => {
        allStaff.push({ id: d.id, ...d.data() });
      });
      setTotalStaff(allStaff.length);
      setTotalDoctors(allStaff.filter(s => s.role === 'doctor').length);
      setTotalReceptionists(allStaff.filter(s => s.role === 'receptionist').length);
      setTotalHR(allStaff.filter(s => s.role === 'hr').length);

      // 2. Today's attendance (activity_logs with action='login' today) for ALL branches
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const logsQ = query(
        collection(db, 'activity_logs'),
        where('timestamp', '>=', today)
      );
      const logsSnap = await getDocs(logsQ);
      const todayLogins = new Set();
      logsSnap.forEach(d => {
        const log = d.data();
        const logTime = log.timestamp?.toDate?.() || new Date(0);
        if (logTime >= today && log.action === 'login') {
          todayLogins.add(log.userId);
        }
      });
      setActiveToday(todayLogins.size);

      // 3. Pending leave requests for ALL branches
      const leavesQ = query(
        collection(db, 'leave_requests'),
        where('status', '==', 'pending')
      );
      const leavesSnap = await getDocs(leavesQ);
      const pending = [];
      leavesSnap.forEach(d => {
        const l = d.data();
        pending.push({ id: d.id, ...l });
      });
      setPendingLeaves(pending.length);
      setPendingLeavesList(pending.slice(0, 3));

    } catch (e) {
      console.error('HR data fetch error:', e);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    const task = setTimeout(() => {
      fetchHRData();
    }, 0);
    return () => clearTimeout(task);
  }, [fetchHRData]);

  // ── Today's appointments — efficient limited fetch ────────────
  useEffect(() => {
    const today = new Date();
    const yyyy = today.getFullYear();
    const mm = String(today.getMonth() + 1).padStart(2, '0');
    const dd = String(today.getDate()).padStart(2, '0');
    const todayISO = `${yyyy}-${mm}-${dd}`;
    const todaySlash = `${dd}/${mm}/${yyyy}`;

    const normD = (raw) => {
      if (!raw) return '';
      if (raw?.toDate) raw = raw.toDate().toISOString();
      if (raw?.seconds) raw = new Date(raw.seconds * 1000).toISOString();
      if (typeof raw !== 'string') return '';
      if (raw.includes('T')) raw = raw.split('T')[0];
      if (raw.includes('/')) { const p = raw.split('/'); if (p.length === 3 && p[2].length === 4) return `${p[2]}-${p[1].padStart(2, '0')}-${p[0].padStart(2, '0')}`; }
      if (raw.includes('-')) { const p = raw.split('-'); if (p.length === 3 && p[0].length === 4) return raw; if (p.length === 3) return `${p[2]}-${p[1].padStart(2, '0')}-${p[0].padStart(2, '0')}`; }
      return '';
    };

    // Use targeted Firestore queries (ISO and slash format) for efficiency
    const qP = query(collection(db, 'allpatients'), where('appointmentDate', 'in', [todayISO, todaySlash]), limit(200));
    const qA = query(collection(db, 'dummy_empty_collection'), where('dateString', 'in', [todayISO, todaySlash]), limit(200));

    let pats = [], appts = [];
    const merge = () => {
      const result = [];
      pats.forEach(p => {
        if (normD(p.appointmentDate || p.date || p.createdAt) !== todayISO) return;
        result.push({
          id: p.id, name: p.fullName || 'Unknown', branch: p.branchName || '–',
          doctor: p.doctor || '–', status: p.status || 'waiting',
          amount: Number(p.paymentAmount || p.amount || 0),
          paid: p.paymentStatus === 'paid', source: 'Walk-in',
        });
      });
      appts.forEach(a => {
        if (normD(a.dateString || a.appointmentDate || a.date || a.createdAt) !== todayISO) return;
        result.push({
          id: a.id, name: a.patientName || 'Unknown', branch: a.branchName || '–',
          doctor: a.doctorName || '–', status: a.status || 'booked',
          amount: Number(a.paymentAmount || a.amount || a.fee || 0),
          paid: a.paymentStatus === 'paid', source: 'Online',
        });
      });
      setTodayAppts(result);
      setTodayApptLoading(false);
    };

    const u1 = onSnapshot(qP, snap => { pats = snap.docs.map(d => ({ id: d.id, ...d.data() })); merge(); }, () => { setTodayApptLoading(false); });
    const u2 = onSnapshot(qA, snap => { appts = snap.docs.map(d => ({ id: d.id, ...d.data() })); merge(); }, () => { setTodayApptLoading(false); });
    return () => { u1(); u2(); };
  }, []);

  // ── Monthly appointment map (for calendar heatmap) ───────────
  useEffect(() => {
    const normD2 = (raw) => {
      if (!raw) return '';
      if (raw?.toDate) raw = raw.toDate().toISOString();
      if (raw?.seconds) raw = new Date(raw.seconds * 1000).toISOString();
      if (typeof raw !== 'string') return '';
      if (raw.includes('T')) raw = raw.split('T')[0];
      if (raw.includes('/')) { const p = raw.split('/'); if (p.length === 3 && p[2].length === 4) return `${p[2]}-${p[1].padStart(2, '0')}-${p[0].padStart(2, '0')}`; }
      if (raw.includes('-')) { const p = raw.split('-'); if (p.length === 3 && p[0].length === 4) return raw; if (p.length === 3) return `${p[2]}-${p[1].padStart(2, '0')}-${p[0].padStart(2, '0')}`; }
      return '';
    };
    // Use month-range queries for efficiency
    const yr = new Date().getFullYear();
    const mo = String(new Date().getMonth() + 1).padStart(2, '0');
    const nextMo = String(new Date().getMonth() + 2).padStart(2, '0');
    const monthStart = `${yr}-${mo}-01`;
    const monthEnd = `${yr}-${nextMo}-01`;
    const qP2 = query(collection(db, 'allpatients'), where('appointmentDate', '>=', monthStart), where('appointmentDate', '<', monthEnd), limit(500));
    const qA2 = query(collection(db, 'dummy_empty_collection'), where('dateString', '>=', monthStart), where('dateString', '<', monthEnd), limit(500));
    let pats2 = [], appts2 = [];
    const merge2 = () => {
      const all = [];
      pats2.forEach(p => all.push({ id: p.id, date: normD2(p.appointmentDate || p.date || p.createdAt), status: p.status || 'waiting', amount: Number(p.paymentAmount || 0), paid: p.paymentStatus === 'paid', name: p.fullName || 'Unknown', branch: p.branchName || '–', doctor: p.doctor || '–', source: 'Walk-in' }));
      appts2.forEach(a => all.push({ id: a.id, date: normD2(a.dateString || a.appointmentDate || a.date || a.createdAt), status: a.status || 'booked', amount: Number(a.paymentAmount || a.amount || a.fee || 0), paid: a.paymentStatus === 'paid', name: a.patientName || 'Unknown', branch: a.branchName || '–', doctor: a.doctorName || '–', source: 'Online' }));
      setAllMonthAppts(all.filter(a => a.date));
    };
    const u3 = onSnapshot(qP2, snap => { pats2 = snap.docs.map(d => ({ id: d.id, ...d.data() })); merge2(); }, () => { });
    const u4 = onSnapshot(qA2, snap => { appts2 = snap.docs.map(d => ({ id: d.id, ...d.data() })); merge2(); }, () => { });
    return () => { u3(); u4(); };
  }, []);

  const onRefresh = () => { setRefreshing(true); fetchHRData(); };

  const handleLogout = async () => {
    try {
      if (auth.currentUser) {
        await addDoc(collection(db, 'activity_logs'), {
          userId: auth.currentUser.uid,
          userName: userData?.name || 'HR Staff',
          userRole: userData?.role || 'hr',
          branchId: userData?.branchId || '',
          action: 'logout',
          timestamp: serverTimestamp()
        });
      }
      await auth.signOut();
    } catch (error) {
      await auth.signOut();
    }
  };

  if (loading) {
    return (
      <SafeAreaView style={st.container} edges={['top']}>
        <View style={st.centered}>
          <ActivityIndicator size="large" color={COLORS.secondary} />
          <Text style={{ color: COLORS.muted, marginTop: 12, fontWeight: '600' }}>Loading HR Dashboard…</Text>
        </View>
      </SafeAreaView>
    );
  }

  const quickActions = [
    { label: 'Attendance', icon: Calendar, color: COLORS.secondary, bg: '#eff6ff', screen: 'BranchSelection' },
    { label: 'Leaves', icon: FileText, color: COLORS.warning, bg: '#fffbeb', screen: 'LeaveApprovals', badge: pendingLeaves },
    { label: 'Salaries', icon: IndianRupee, color: COLORS.success, bg: '#ecfdf5', screen: 'SalaryManagement' },
    { label: 'Add Staff', icon: PlusCircle, color: '#ec4899', bg: '#fdf2f8', screen: 'AddStaff' },
    { label: 'Complete Profiles', icon: UserCheck, color: '#8b5cf6', bg: '#faf5ff', screen: 'CompleteProfiles' },
    { label: 'Branches', icon: MapPin, color: COLORS.primary, bg: '#f0fdf4', screen: 'ManageBranches' },
    { label: 'Banners', icon: ClipboardList, color: COLORS.purple, bg: '#f5f3ff', screen: 'ManageBanners' },
    { label: 'Videos', icon: Video, color: COLORS.secondary, bg: '#eff6ff', screen: 'ManageVideos' },
    { label: 'Targets', icon: Target, color: '#f97316', bg: '#fff7ed', screen: 'TargetManagement' },
    { label: 'Appointments', icon: Users, color: '#0ea5e9', bg: '#f0f9ff', screen: 'ReceptionPanel' },
    { label: 'Revenue', icon: BarChart3, color: COLORS.purple, bg: '#faf5ff', screen: 'RevenueDashboard' },
  ];


  return (
    <SafeAreaView style={st.container} edges={['top']}>
      {/* Header */}
      <View style={st.header}>
        <View style={st.headerLeft}>
          <View style={st.avatarCircle}>
            <Briefcase size={22} color={COLORS.secondary} />
          </View>
          <View style={{ marginLeft: 12 }}>
            <Text style={st.userName}>{userData?.name || 'HR Manager'}</Text>
            <Text style={{ fontSize: 12, color: COLORS.muted, fontWeight: '500', marginTop: 1 }}>{userData?.phone || 'No Mobile'}</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 3 }}>
              <MapPin size={11} color={COLORS.primary} style={{ marginRight: 4 }} />
              <Text style={st.branch}>{userData?.branchName || 'Main Branch'}</Text>
            </View>
          </View>
        </View>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <TouchableOpacity style={st.headerBtn} onPress={() => navigation.navigate('Notifications')}>
            <Bell size={18} color={COLORS.text} />
          </TouchableOpacity>
          <TouchableOpacity style={st.headerBtn} onPress={onRefresh}>
            <RefreshCw size={18} color={COLORS.text} />
          </TouchableOpacity>
          <TouchableOpacity style={st.headerBtn} onPress={handleLogout}>
            <LogOut size={18} color={COLORS.danger} />
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={st.scroll}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh}
            colors={[COLORS.secondary]} tintColor={COLORS.secondary} />
        }
      >
        {/* ── Stats Grid ──────────────────────────────── */}
        <View style={st.statsGrid}>
          <Surface style={st.statCard}>
            <View style={[st.statIcon, { backgroundColor: '#eff6ff' }]}>
              <Users size={14} color={COLORS.secondary} />
            </View>
            <Text style={st.statVal}>{totalStaff}</Text>
            <Text style={st.statLabel}>Total Staff</Text>
          </Surface>
          <Surface style={st.statCard}>
            <View style={[st.statIcon, { backgroundColor: '#ecfdf5' }]}>
              <UserCheck size={14} color={COLORS.success} />
            </View>
            <Text style={[st.statVal, { color: COLORS.success }]}>{activeToday}</Text>
            <Text style={st.statLabel}>Active Today</Text>
          </Surface>
          <Surface style={st.statCard}>
            <View style={[st.statIcon, { backgroundColor: '#fffbeb' }]}>
              <Clock size={14} color={COLORS.warning} />
            </View>
            <Text style={[st.statVal, { color: COLORS.warning }]}>{pendingLeaves}</Text>
            <Text style={st.statLabel}>Pending Leaves</Text>
          </Surface>
          <Surface style={st.statCard}>
            <View style={[st.statIcon, { backgroundColor: '#faf5ff' }]}>
              <BarChart3 size={14} color={COLORS.purple} />
            </View>
            <Text style={[st.statVal, { color: COLORS.purple }]}>{totalDoctors}</Text>
            <Text style={st.statLabel}>Doctors</Text>
          </Surface>
        </View>

        {/* ── Quick Actions Grid ──────────────────────── */}
        <View style={st.sectionHeaderRow}>
          <Text style={st.sectionTitle}>Quick Actions</Text>
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={st.actionsGrid}>
          {quickActions.map((action, i) => (
            <TouchableOpacity
              key={i}
              style={st.actionCard}
              onPress={() => navigation.navigate(action.screen)}
            >
              <View style={[st.actionIconBox, { backgroundColor: action.bg, borderRadius: 12 }]}>
                <action.icon size={18} color={action.color} />
                {action.badge > 0 && (
                  <View style={st.badge}>
                    <Text style={st.badgeText}>{action.badge}</Text>
                  </View>
                )}
              </View>
              <Text style={st.actionLabel} numberOfLines={1}>{action.label}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        {/* ── Role Breakdown Bar ──────────────────────── */}
        <Surface style={st.roleBar}>
          <Text style={st.roleBarTitle}>Staff by Role</Text>
          <View style={st.roleRow}>
            <View style={st.roleItem}>
              <View style={[st.roleDot, { backgroundColor: COLORS.secondary }]} />
              <Text style={st.roleText}>Doctors: {totalDoctors}</Text>
            </View>
            <View style={st.roleItem}>
              <View style={[st.roleDot, { backgroundColor: COLORS.primary }]} />
              <Text style={st.roleText}>Receptionists: {totalReceptionists}</Text>
            </View>
            <View style={st.roleItem}>
              <View style={[st.roleDot, { backgroundColor: COLORS.purple }]} />
              <Text style={st.roleText}>HR: {totalHR}</Text>
            </View>
            <View style={st.roleItem}>
              <View style={[st.roleDot, { backgroundColor: COLORS.muted }]} />
              <Text style={st.roleText}>Others: {totalStaff - totalDoctors - totalReceptionists - totalHR}</Text>
            </View>
          </View>
        </Surface>

        {/* ── Pending Leave Requests ──────────────────── */}
        <View style={st.sectionHeaderRow}>
          <Text style={st.sectionTitle}>Pending Leave Requests</Text>
          {pendingLeaves > 0 && (
            <TouchableOpacity onPress={() => navigation.navigate('LeaveApprovals')}>
              <Text style={st.viewAll}>View All</Text>
            </TouchableOpacity>
          )}
        </View>

        {pendingLeavesList.length === 0 ? (
          <Surface style={st.emptyCard}>
            <CheckCircle2 size={24} color={COLORS.success} />
            <Text style={st.emptyText}>All caught up! No pending leave requests.</Text>
          </Surface>
        ) : (
          pendingLeavesList.map(leave => (
            <Surface key={leave.id} style={st.leaveCard}>
              <View style={st.leaveHeader}>
                <View>
                  <Text style={st.leaveName}>{leave.staffName}</Text>
                  <Text style={st.leaveRole}>{leave.staffRole?.toUpperCase()}</Text>
                </View>
                <View style={st.leavePendingBadge}>
                  <Text style={st.leavePendingText}>PENDING</Text>
                </View>
              </View>
              <View style={st.leaveMeta}>
                <Calendar size={13} color={COLORS.muted} />
                <Text style={st.leaveDate}>{leave.startDate} → {leave.endDate}</Text>
                <Text style={st.leaveType}>{leave.category || leave.leaveType || 'General'}</Text>
              </View>
              {leave.reason ? (
                <Text style={st.leaveReason} numberOfLines={2}>"{leave.reason}"</Text>
              ) : null}
            </Surface>
          ))
        )}

        {/* ── Appointment Calendar ─────────────────── */}
        {(() => {
          const yr = calViewDate.getFullYear();
          const mo = calViewDate.getMonth();
          const firstDay = new Date(yr, mo, 1).getDay();
          const daysInMonth = new Date(yr, mo + 1, 0).getDate();
          const monthStr = `${yr}-${String(mo + 1).padStart(2, '0')}`;
          const todayD = new Date();
          const todayISO = `${todayD.getFullYear()}-${String(todayD.getMonth() + 1).padStart(2, '0')}-${String(todayD.getDate()).padStart(2, '0')}`;

          // Group by date
          const dayMap = {};
          allMonthAppts.filter(a => a.date && a.date.startsWith(monthStr)).forEach(a => {
            if (!dayMap[a.date]) dayMap[a.date] = { total: 0, completed: 0, pending: 0 };
            const s = (a.status || '').toLowerCase();
            if (s === 'cancelled') return;
            dayMap[a.date].total++;
            if (s === 'done' || s === 'completed') dayMap[a.date].completed++;
            else dayMap[a.date].pending++;
          });

          const weekDays = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
          const cells = [];
          for (let i = 0; i < firstDay; i++) cells.push(null);
          for (let d = 1; d <= daysInMonth; d++) cells.push(d);

          const selAppts = allMonthAppts.filter(a => a.date === selectedCalDate && (a.status || '').toLowerCase() !== 'cancelled');
          const selCompleted = selAppts.filter(a => a.status === 'done' || a.status === 'completed').length;
          const selPending = selAppts.filter(a => a.status !== 'done' && a.status !== 'completed').length;
          const selAmount = selAppts.filter(a => a.paid).reduce((s, a) => s + a.amount, 0);

          const cellW = (SCREEN_W - 48) / 7;

          return (
            <View style={{ marginBottom: 16 }}>
              <View style={st.sectionHeaderRow}>
                <Text style={st.sectionTitle}>Appointment Calendar</Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <TouchableOpacity onPress={() => setCalViewDate(new Date(yr, mo - 1, 1))} style={{ width: 28, height: 28, borderRadius: 8, backgroundColor: '#f1f5f9', alignItems: 'center', justifyContent: 'center' }}>
                    <Text style={{ fontSize: 16, color: COLORS.text, fontWeight: '700' }}>‹</Text>
                  </TouchableOpacity>
                  <Text style={{ fontSize: 12, fontWeight: '700', color: COLORS.text, minWidth: 90, textAlign: 'center' }}>
                    {calViewDate.toLocaleDateString('en-IN', { month: 'short', year: 'numeric' })}
                  </Text>
                  <TouchableOpacity onPress={() => setCalViewDate(new Date(yr, mo + 1, 1))} style={{ width: 28, height: 28, borderRadius: 8, backgroundColor: '#f1f5f9', alignItems: 'center', justifyContent: 'center' }}>
                    <Text style={{ fontSize: 16, color: COLORS.text, fontWeight: '700' }}>›</Text>
                  </TouchableOpacity>
                </View>
              </View>

              <Surface style={[st.roleBar, { paddingHorizontal: 12 }]}>
                {/* Day headers */}
                <View style={{ flexDirection: 'row', marginBottom: 6 }}>
                  {weekDays.map((d, i) => <View key={i} style={{ width: cellW, alignItems: 'center' }}><Text style={{ fontSize: 10, fontWeight: '700', color: COLORS.muted }}>{d}</Text></View>)}
                </View>
                {/* Day cells */}
                <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
                  {cells.map((day, idx) => {
                    if (!day) return <View key={`e${idx}`} style={{ width: cellW }} />;
                    const dateKey = `${yr}-${String(mo + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
                    const info = dayMap[dateKey];
                    const isToday = dateKey === todayISO;
                    const isSelected = dateKey === selectedCalDate;
                    return (
                      <TouchableOpacity
                        key={dateKey}
                        onPress={() => setSelectedCalDate(dateKey)}
                        style={{
                          width: cellW, minHeight: 52, borderRadius: 8, marginBottom: 4,
                          backgroundColor: isSelected ? COLORS.secondary : isToday ? '#eff6ff' : info?.total ? '#f0fdf4' : 'transparent',
                          borderWidth: isToday && !isSelected ? 1.5 : 0,
                          borderColor: '#93c5fd',
                          alignItems: 'center', justifyContent: 'center', padding: 2
                        }}
                      >
                        <Text style={{ fontSize: 13, fontWeight: isToday || isSelected ? '800' : '500', color: isSelected ? '#fff' : isToday ? COLORS.secondary : COLORS.text }}>{day}</Text>
                        {info && info.total > 0 && (
                          <>                            <Text style={{ fontSize: 9, fontWeight: '700', color: isSelected ? '#bfdbfe' : '#16a34a' }}>{info.total}</Text>
                            {info.completed > 0 && <Text style={{ fontSize: 8, color: isSelected ? '#bbf7d0' : '#22c55e' }}>✓{info.completed}</Text>}
                            {info.pending > 0 && <Text style={{ fontSize: 8, color: isSelected ? '#fde68a' : '#f59e0b' }}>⏳{info.pending}</Text>}
                          </>
                        )}
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </Surface>

              {/* Selected date summary chips */}
              <View style={{ flexDirection: 'row', gap: 8, marginTop: 10, marginBottom: 6, flexWrap: 'wrap' }}>
                <Text style={{ fontSize: 12, fontWeight: '700', color: COLORS.text, alignSelf: 'center' }}>
                  {new Date(selectedCalDate + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', weekday: 'short' })}
                </Text>
                <View style={{ backgroundColor: '#eff6ff', paddingHorizontal: 10, paddingVertical: 3, borderRadius: 8 }}><Text style={{ fontSize: 11, fontWeight: '700', color: '#3b82f6' }}>{selAppts.length} Total</Text></View>
                <View style={{ backgroundColor: '#ecfdf5', paddingHorizontal: 10, paddingVertical: 3, borderRadius: 8 }}><Text style={{ fontSize: 11, fontWeight: '700', color: '#10b981' }}>✓ {selCompleted}</Text></View>
                <View style={{ backgroundColor: '#fef3c7', paddingHorizontal: 10, paddingVertical: 3, borderRadius: 8 }}><Text style={{ fontSize: 11, fontWeight: '700', color: '#d97706' }}>⏳ {selPending}</Text></View>
                {selAmount > 0 && <View style={{ backgroundColor: '#faf5ff', paddingHorizontal: 10, paddingVertical: 3, borderRadius: 8 }}><Text style={{ fontSize: 11, fontWeight: '700', color: '#8b5cf6' }}>₹{selAmount.toLocaleString('en-IN')}</Text></View>}
              </View>
            </View>
          );
        })()}

        {/* ── Today's Appointments ─────────────────────── */}
        <View style={st.sectionHeaderRow}>
          <Text style={st.sectionTitle}>Today's Appointments</Text>
          <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
            <Text style={{ fontSize: 12, color: COLORS.success, fontWeight: '700' }}>
              ₹{todayAppts.filter(a => a.paid).reduce((s, a) => s + a.amount, 0).toLocaleString('en-IN')}
            </Text>
            <Text style={{ fontSize: 11, color: COLORS.muted, fontWeight: '600' }}>
              {todayAppts.length} total
            </Text>
          </View>
        </View>

        {/* Show appointments for selected calendar date */}
        {todayApptLoading ? (
          <ActivityIndicator size="small" color={COLORS.secondary} style={{ marginVertical: 12 }} />
        ) : (() => {
          const displayAppts = allMonthAppts.filter(a => a.date === selectedCalDate && (a.status || '').toLowerCase() !== 'cancelled');
          return displayAppts.length === 0 ? (
            <Surface style={st.emptyCard}>
              <Calendar size={22} color={COLORS.muted} />
              <Text style={st.emptyText}>No appointments on this date.</Text>
            </Surface>
          ) : (
            displayAppts.slice(0, 30).map((a, i) => (
              <Surface key={a.id + i} style={[st.leaveCard, { paddingVertical: 10 }]}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <View style={{ flex: 1, marginRight: 8 }}>
                    <Text style={st.leaveName} numberOfLines={1}>{a.name}</Text>
                    <Text style={{ fontSize: 11, color: COLORS.muted, fontWeight: '500', marginTop: 2 }} numberOfLines={1}>
                      {a.branch} • {a.doctor}
                    </Text>
                  </View>
                  <View style={{ alignItems: 'flex-end', gap: 4 }}>
                    <View style={{ backgroundColor: a.source === 'Online' ? '#eff6ff' : '#f0fdf4', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 8 }}>
                      <Text style={{ fontSize: 10, fontWeight: '700', color: a.source === 'Online' ? '#3b82f6' : '#16a34a' }}>{a.source}</Text>
                    </View>
                    <Text style={{ fontSize: 13, fontWeight: '800', color: a.paid ? COLORS.success : COLORS.muted }}>
                      {a.amount > 0 ? `₹${a.amount.toLocaleString('en-IN')}` : '–'}
                    </Text>
                  </View>
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 6, gap: 6 }}>
                  <View style={{ paddingHorizontal: 8, paddingVertical: 2, borderRadius: 8, backgroundColor: (a.status === 'done' || a.status === 'completed') ? '#dcfce7' : '#fef9c3' }}>
                    <Text style={{ fontSize: 10, fontWeight: '700', color: (a.status === 'done' || a.status === 'completed') ? '#15803d' : '#854d0e' }}>{a.status}</Text>
                  </View>
                  {a.paid && <View style={{ paddingHorizontal: 8, paddingVertical: 2, borderRadius: 8, backgroundColor: '#dcfce7' }}><Text style={{ fontSize: 10, fontWeight: '700', color: '#15803d' }}>PAID</Text></View>}
                </View>
              </Surface>
            ))
          );
        })()}

        <View style={{ height: 120 }} />
      </ScrollView>
    </SafeAreaView>
  );
};

// ─────────────────────────────────────────────────────────────────
const st = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center' },

  // Header
  header: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: 20, paddingVertical: 14,
    backgroundColor: COLORS.white, borderBottomWidth: 1, borderBottomColor: '#f1f5f9'
  },
  headerLeft: { flexDirection: 'row', alignItems: 'center' },
  avatarCircle: {
    width: 48, height: 48, borderRadius: 24,
    backgroundColor: COLORS.secondary + '15',
    justifyContent: 'center', alignItems: 'center',
    borderWidth: 2, borderColor: COLORS.secondary + '30'
  },
  greeting: { fontSize: 10, fontWeight: '700', color: COLORS.muted, textTransform: 'uppercase', letterSpacing: 0.5 },
  userName: { fontSize: 18, fontWeight: '800', color: COLORS.text },
  branch: { fontSize: 11, fontWeight: '600', color: COLORS.muted },
  headerBtn: {
    width: 38, height: 38, borderRadius: 12,
    backgroundColor: '#f1f5f9', justifyContent: 'center', alignItems: 'center'
  },

  scroll: { padding: 16 },

  // Stats Grid
  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', marginBottom: 16 },
  statCard: {
    width: '48%', paddingVertical: 12, paddingHorizontal: 8, borderRadius: 12,
    backgroundColor: COLORS.white, elevation: 1, alignItems: 'center', marginBottom: 10
  },
  statIcon: {
    width: 26, height: 26, borderRadius: 6,
    justifyContent: 'center', alignItems: 'center', marginBottom: 4
  },
  statVal: { fontSize: 16, fontWeight: '900', color: COLORS.text },
  statLabel: { fontSize: 10, fontWeight: '700', color: COLORS.muted, marginTop: 2, textAlign: 'center' },

  // Role bar
  roleBar: {
    padding: 14, borderRadius: 12, backgroundColor: COLORS.white,
    elevation: 1, marginBottom: 20
  },
  roleBarTitle: { fontSize: 13, fontWeight: '800', color: COLORS.text, marginBottom: 8 },
  roleRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  roleItem: { flexDirection: 'row', alignItems: 'center' },
  roleDot: { width: 6, height: 6, borderRadius: 3, marginRight: 4 },
  roleText: { fontSize: 11, fontWeight: '600', color: COLORS.muted },

  // Sections
  sectionTitle: { fontSize: 14, fontWeight: '800', color: COLORS.text, marginBottom: 8 },
  sectionHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  viewAll: { fontSize: 11, fontWeight: '700', color: COLORS.secondary },

  // Quick actions
  actionsGrid: { paddingBottom: 8, paddingHorizontal: 2, marginBottom: 20 },
  actionCard: {
    alignItems: 'center', marginRight: 16, width: 60
  },
  actionIconBox: {
    width: 40, height: 40,
    justifyContent: 'center', alignItems: 'center', marginBottom: 4
  },
  actionLabel: { fontSize: 10, fontWeight: '700', color: COLORS.text, textAlign: 'center' },
  badge: {
    position: 'absolute', top: -4, right: -4,
    width: 16, height: 16, borderRadius: 8,
    backgroundColor: COLORS.danger, justifyContent: 'center', alignItems: 'center'
  },
  badgeText: { fontSize: 9, fontWeight: '800', color: 'white' },

  // Leave cards
  leaveCard: {
    padding: 12, borderRadius: 12, backgroundColor: COLORS.white,
    elevation: 1, marginBottom: 8
  },
  leaveHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 6 },
  leaveName: { fontSize: 13, fontWeight: '700', color: COLORS.text },
  leaveRole: { fontSize: 9, fontWeight: '700', color: COLORS.muted, marginTop: 2 },
  leavePendingBadge: {
    paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4,
    backgroundColor: COLORS.warning + '15'
  },
  leavePendingText: { fontSize: 9, fontWeight: '800', color: COLORS.warning },
  leaveMeta: { flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: 4 },
  leaveDate: { fontSize: 11, fontWeight: '600', color: COLORS.text, flex: 1 },
  leaveType: { fontSize: 9, fontWeight: '700', color: COLORS.secondary, backgroundColor: '#eff6ff', paddingHorizontal: 4, paddingVertical: 2, borderRadius: 4 },
  leaveReason: { fontSize: 11, color: COLORS.muted, fontStyle: 'italic', lineHeight: 16 },

  // Empty state
  emptyCard: {
    padding: 16, borderRadius: 12, backgroundColor: COLORS.white,
    elevation: 1, alignItems: 'center', marginBottom: 8
  },
  emptyText: { fontSize: 12, color: COLORS.muted, fontWeight: '600', marginTop: 6, textAlign: 'center' },

  // Activity list
  activityCardContainer: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 18,
    backgroundColor: COLORS.white,
    elevation: 2,
    marginBottom: 20
  },
  activityRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, gap: 10 },
  activityBorder: { borderBottomWidth: 1, borderBottomColor: '#f1f5f9' },
  activityDot: { width: 8, height: 8, borderRadius: 4 },
  activityName: { fontSize: 13, fontWeight: '700', color: COLORS.text },
  activitySub: { fontSize: 11, color: COLORS.muted, fontWeight: '500', marginTop: 1 },
  activityTime: { fontSize: 12, fontWeight: '700', color: COLORS.muted }
});
export default HRDashboard;
