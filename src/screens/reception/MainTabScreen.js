import React, { useState, useEffect } from 'react';
import { View, StyleSheet, Keyboard, TouchableOpacity } from 'react-native';
import { Surface, Text } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../../context/AuthContext';
import { db, auth } from '../../firebase';
import { addDoc, collection, serverTimestamp, query, where, getDocs, onSnapshot } from 'firebase/firestore';
import { Home, CalendarPlus, Users, ClipboardList, LogOut, Briefcase, Lock, Package, Pill, History } from 'lucide-react-native';

// Child Screens
import Dashboard from '../Dashboard';
import RegisterPatient from './RegisterPatient';
import ReceptionPanel from './ReceptionPanel';
import HRDashboard from '../hr/HRDashboard';
import PackageMembers from './PackageMembers';
import DoctorConsultationHistory from './DoctorConsultationHistory';

const COLORS = {
  primary: '#a8ce3a',
  secondary: '#258ec8',
  muted: '#64748b',
  white: '#ffffff',
  success: '#4ade80',
  danger: '#ef4444',
};

const MainTabScreen = ({ navigation }) => {
  const { userData } = useAuth();
  const isEmailLogin = auth.currentUser?.email && !auth.currentUser.email.startsWith('dummyphone_');
  const isHR = userData?.role === 'hr';
  const isDoctor = !isEmailLogin && userData?.role === 'doctor';
  const [activeTab, setActiveTab] = useState('Dashboard');
  const [keyboardVisible, setKeyboardVisible] = useState(false);
  const [targetsSet, setTargetsSet] = useState(false);
  const [loadingTargets, setLoadingTargets] = useState(true);
  const [pendingMedReqCount, setPendingMedReqCount] = useState(0);
  const [isPunchedIn, setIsPunchedIn] = useState(true);
  const [loadingPunch, setLoadingPunch] = useState(false);
  const insets = useSafeAreaInsets();

  useEffect(() => {
    // Punch-in locks are bypassed: always unlocked
    setIsPunchedIn(true);
    setLoadingPunch(false);
  }, []);

  useEffect(() => {
    if (userData?.role === 'hr') {
      if (isPunchedIn) {
        setActiveTab('HRDashboard');
      } else {
        setActiveTab('Dashboard');
      }
    }
  }, [userData, isPunchedIn]);

  useEffect(() => {
    checkTargetsForCurrentMonth();
  }, [userData?.branchId]);

  // Real-time listener for pending medicine requests count
  useEffect(() => {
    if (!userData?.branchId) return;
    const q = query(
      collection(db, 'medicine_requests'),
      where('status', '==', 'pending')
    );
    const unsub = onSnapshot(q, (snap) => {
      let count = 0;
      snap.forEach(doc => {
        const data = doc.data();
        const requestBranchId = data.branchId || '';
        const requestBranchName = data.branchName || '';
        const staffBranchId = userData.branchId || '';
        const staffBranchName = userData.branchName || '';

        const matchesBranch = 
          !requestBranchId || 
          requestBranchId.toLowerCase() === staffBranchId.toLowerCase() ||
          (requestBranchName && staffBranchName && requestBranchName.toLowerCase() === staffBranchName.toLowerCase());

        if (matchesBranch) {
          count++;
        }
      });
      setPendingMedReqCount(count);
    }, () => {});
    return () => unsub();
  }, [userData?.branchId]);

  const checkTargetsForCurrentMonth = async () => {
    if (isHR || !userData?.branchId) {
      setLoadingTargets(false);
      return;
    }

    try {
      const today = new Date();
      const monthKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`;
      
      const targetsRef = collection(db, 'monthly_targets');
      const q = query(targetsRef, where('month', '==', monthKey), where('branchId', '==', userData?.branchId));
      const snapshot = await getDocs(q);
      
      setTargetsSet(!snapshot.empty);
    } catch (error) {
      console.error('Error checking targets:', error);
      setTargetsSet(false);
    } finally {
      setLoadingTargets(false);
    }
  };

  useEffect(() => {
    const showSubscription = Keyboard.addListener('keyboardDidShow', () => setKeyboardVisible(true));
    const hideSubscription = Keyboard.addListener('keyboardDidHide', () => setKeyboardVisible(false));
    return () => {
      showSubscription.remove();
      hideSubscription.remove();
    };
  }, []);

  const handleLogout = async () => {
    try {
      if (auth.currentUser) {
        await addDoc(collection(db, 'activity_logs'), {
          userId: auth.currentUser.uid,
          userName: userData?.name || 'Staff Member',
          userRole: userData?.role || 'staff',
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


  return (
    <View style={styles.container}>
      {/* Dynamic Screen Container */}
      <View style={styles.content}>
        <View style={{ flex: 1, display: activeTab === 'Dashboard' ? 'flex' : 'none' }}>
          <Dashboard navigation={navigation} setActiveTab={setActiveTab} activeTab={activeTab} />
        </View>
        <View style={{ flex: 1, display: activeTab === 'RegisterPatient' ? 'flex' : 'none' }}>
          <RegisterPatient navigation={navigation} setActiveTab={setActiveTab} />
        </View>
        <View style={{ flex: 1, display: activeTab === 'ReceptionPanel' ? 'flex' : 'none' }}>
          <ReceptionPanel navigation={navigation} setActiveTab={setActiveTab} activeTab={activeTab} mode="all" />
        </View>
        {isHR && (
          <View style={{ flex: 1, display: activeTab === 'HRDashboard' ? 'flex' : 'none' }}>
            <HRDashboard navigation={navigation} setActiveTab={setActiveTab} />
          </View>
        )}
        {isDoctor && (
          <View style={{ flex: 1, display: activeTab === 'PackageMembers' ? 'flex' : 'none' }}>
            <PackageMembers navigation={navigation} setActiveTab={setActiveTab} />
          </View>
        )}
        {/* History tab removed as requested
        {isDoctor && (
          <View style={{ flex: 1, display: activeTab === 'DoctorHistory' ? 'flex' : 'none' }}>
            <DoctorConsultationHistory navigation={navigation} />
          </View>
        )}
        */}
      </View>

      {/* UNIVERSAL STATIONARY BOTTOM NAVIGATION BAR */}
      {!keyboardVisible && (
        <Surface style={[
          styles.bottomNav, 
          { 
            paddingBottom: Math.max(insets.bottom, 15),
            height: 65 + Math.max(insets.bottom, 15)
          }
        ]}>
          <TouchableOpacity style={styles.navItem} activeOpacity={1} onPress={() => setActiveTab('Dashboard')}>
            <Home size={20} color={activeTab === 'Dashboard' ? COLORS.secondary : COLORS.muted} style={{ marginBottom: 4 }} />
            <Text style={[styles.navText, activeTab === 'Dashboard' && { color: COLORS.secondary }]}>Dashboard</Text>
          </TouchableOpacity>

          {!isHR && !isDoctor && !isEmailLogin && (
            <TouchableOpacity
              style={styles.navItem}
              activeOpacity={1}
              onPress={() => {
                if (!isPunchedIn) {
                  alert('Please punch in (check-in) on the Dashboard first to unlock booking.');
                  return;
                }
                if (!targetsSet && !loadingTargets) {
                  alert('Please contact HR to set monthly targets before booking appointments.');
                  return;
                }
                setActiveTab('RegisterPatient');
              }}
              disabled={loadingTargets || loadingPunch}
            >
              {!isPunchedIn ? (
                <Lock size={20} color={COLORS.danger} style={{ marginBottom: 4 }} />
              ) : targetsSet ? (
                <CalendarPlus size={20} color={activeTab === 'RegisterPatient' ? COLORS.secondary : COLORS.muted} style={{ marginBottom: 4 }} />
              ) : (
                <Lock size={20} color={COLORS.danger} style={{ marginBottom: 4 }} />
              )}
              <Text style={[styles.navText, activeTab === 'RegisterPatient' && { color: COLORS.secondary }, (!isPunchedIn || !targetsSet) && { color: COLORS.danger }]}>
                {!isPunchedIn ? 'Locked' : targetsSet ? 'Book Appt' : 'Locked'}
              </Text>
            </TouchableOpacity>
          )}

          {!isHR && !isEmailLogin && (
            <TouchableOpacity
              style={styles.navItem}
              activeOpacity={1}
              onPress={() => {
                if (!isPunchedIn) {
                  alert('Please punch in (check-in) on the Dashboard first to unlock Patient List.');
                  return;
                }
                setActiveTab('ReceptionPanel');
              }}
              disabled={loadingPunch}
            >
              {!isPunchedIn ? (
                <Lock size={20} color={COLORS.danger} style={{ marginBottom: 4 }} />
              ) : (
                <Users size={20} color={activeTab === 'ReceptionPanel' ? COLORS.secondary : COLORS.muted} style={{ marginBottom: 4 }} />
              )}
              <Text style={[styles.navText, activeTab === 'ReceptionPanel' && { color: COLORS.secondary }, !isPunchedIn && { color: COLORS.danger }]}>
                {!isPunchedIn ? 'Locked' : 'Patient List'}
              </Text>
            </TouchableOpacity>
          )}

          {!isHR && !isEmailLogin && !isDoctor && (
            <TouchableOpacity
              style={styles.navItem}
              activeOpacity={1}
              onPress={() => {
                if (!isPunchedIn) {
                  alert('Please punch in (check-in) on the Dashboard first to unlock Medicine Requests.');
                  return;
                }
                navigation.navigate('MedicineRequestList');
              }}
              disabled={loadingPunch}
            >
              <View style={{ position: 'relative' }}>
                {!isPunchedIn ? (
                  <Lock size={20} color={COLORS.danger} style={{ marginBottom: 4 }} />
                ) : (
                  <Pill size={20} color={COLORS.muted} style={{ marginBottom: 4 }} />
                )}
                {isPunchedIn && pendingMedReqCount > 0 && (
                  <View style={styles.badgeDot}>
                    <Text style={styles.badgeDotText}>
                      {pendingMedReqCount > 9 ? '9+' : pendingMedReqCount}
                    </Text>
                  </View>
                )}
              </View>
              <Text style={[styles.navText, !isPunchedIn && { color: COLORS.danger }]}>
                {!isPunchedIn ? 'Locked' : 'Med Req'}
              </Text>
            </TouchableOpacity>
          )}

          {isHR && (
            <TouchableOpacity
              style={styles.navItem}
              activeOpacity={1}
              onPress={() => {
                if (!isPunchedIn) {
                  alert('Please punch in (check-in) on the Dashboard first to unlock HR Portal.');
                  return;
                }
                setActiveTab('HRDashboard');
              }}
              disabled={loadingPunch}
            >
              {!isPunchedIn ? (
                <Lock size={20} color={COLORS.danger} style={{ marginBottom: 4 }} />
              ) : (
                <Briefcase size={20} color={activeTab === 'HRDashboard' ? COLORS.secondary : COLORS.muted} style={{ marginBottom: 4 }} />
              )}
              <Text style={[styles.navText, activeTab === 'HRDashboard' && { color: COLORS.secondary }, !isPunchedIn && { color: COLORS.danger }]}>
                {!isPunchedIn ? 'Locked' : 'HR'}
              </Text>
            </TouchableOpacity>
          )}

          {isDoctor ? (
            <TouchableOpacity style={styles.navItem} activeOpacity={1} onPress={() => setActiveTab('PackageMembers')}>
              <Package size={20} color={activeTab === 'PackageMembers' ? COLORS.secondary : COLORS.muted} style={{ marginBottom: 4 }} />
              <Text style={[styles.navText, activeTab === 'PackageMembers' && { color: COLORS.secondary }]}>Packages</Text>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity style={styles.navItem} activeOpacity={1} onPress={handleLogout}>
              <LogOut size={20} color={COLORS.danger} style={{ marginBottom: 4 }} />
              <Text style={[styles.navText, { color: COLORS.danger }]}>Logout</Text>
            </TouchableOpacity>
          )}

          {/* History tab removed as requested
          {isDoctor && (
            <TouchableOpacity style={styles.navItem} activeOpacity={1} onPress={() => setActiveTab('DoctorHistory')}>
              <History size={20} color={activeTab === 'DoctorHistory' ? COLORS.secondary : COLORS.muted} style={{ marginBottom: 4 }} />
              <Text style={[styles.navText, activeTab === 'DoctorHistory' && { color: COLORS.secondary }]}>History</Text>
            </TouchableOpacity>
          )}
          */}
        </Surface>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8fafc' },
  content: { flex: 1 },
  bottomNav: {
    backgroundColor: '#ffffff',
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    elevation: 8,
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -3 },
    shadowOpacity: 0.08,
    shadowRadius: 8
  },
  navItem: { alignItems: 'center', justifyContent: 'center' },
  navText: { fontSize: 10, fontWeight: '700', color: '#64748b' },
  badgeDot: {
    position: 'absolute',
    top: -4,
    right: -6,
    backgroundColor: '#ef4444',
    borderRadius: 8,
    minWidth: 16,
    height: 16,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 2,
  },
  badgeDotText: { fontSize: 8, fontWeight: '900', color: '#fff' },
});

export default MainTabScreen;
