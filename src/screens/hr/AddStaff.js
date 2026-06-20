import React, { useState, useEffect } from 'react';
import { View, StyleSheet, ScrollView, TouchableOpacity, Alert, Platform } from 'react-native';
import { Text, TextInput, Button, Surface, ActivityIndicator, RadioButton } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';
import { db, auth } from '../../firebase';
import { collection, query, where, getDocs, addDoc, serverTimestamp, doc, setDoc } from 'firebase/firestore';
import { initializeApp, getApp, getApps } from 'firebase/app';
import { getAuth as getSecondaryAuth, createUserWithEmailAndPassword } from 'firebase/auth';
import { ChevronLeft, Building, PlusCircle, Check, IndianRupee, Clock, User, Phone, Mail, Lock } from 'lucide-react-native';
import DateTimePicker from '@react-native-community/datetimepicker';

const COLORS = {
  primary: '#a8ce3a',
  secondary: '#258ec8',
  text: '#1e293b',
  muted: '#64748b',
  background: '#f8fafc',
  white: '#ffffff',
  border: '#e2e8f0',
};

const AddStaff = ({ navigation }) => {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [role, setRole] = useState('staff');
  const [branches, setBranches] = useState([]);
  const [selectedBranch, setSelectedBranch] = useState(null);
  const [loading, setLoading] = useState(false);
  const [fetchingBranches, setFetchingBranches] = useState(true);

  // Salary & schedule fields
  const [salary, setSalary] = useState('');
  const [loginTime, setLoginTime] = useState(new Date(new Date().setHours(9, 0, 0, 0)));
  const [logoutTime, setLogoutTime] = useState(new Date(new Date().setHours(18, 0, 0, 0)));
  const [showLoginPicker, setShowLoginPicker] = useState(false);
  const [showLogoutPicker, setShowLogoutPicker] = useState(false);

  const formatTime = (date) => {
    return date.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });
  };

  const timeToString = (date) => {
    const h = String(date.getHours()).padStart(2, '0');
    const m = String(date.getMinutes()).padStart(2, '0');
    return `${h}:${m}`;
  };

  const fetchBranches = async () => {
    try {
      const q = query(collection(db, 'users'), where('role', '==', 'branch'));
      const querySnapshot = await getDocs(q);
      const data = [];
      querySnapshot.forEach((doc) => {
        data.push({ id: doc.id, ...doc.data() });
      });
      setBranches(data);
      if (data.length > 0) {
        setSelectedBranch(data[0]);
      }
    } catch (e) {
      console.error('Error fetching branches:', e);
    } finally {
      setFetchingBranches(false);
    }
  };

  useEffect(() => {
    fetchBranches();
  }, []);

  const handleSaveStaff = async () => {
    if (!name.trim()) {
      Alert.alert('Error', 'Please enter staff full name.');
      return;
    }
    if (!phone.trim() || phone.length < 10) {
      Alert.alert('Error', 'Please enter a valid 10-digit mobile number.');
      return;
    }
    
    const isEmailRole = ['staff', 'hr'].includes(role);
    
    if (isEmailRole) {
      if (!email.trim() || !email.includes('@')) {
        Alert.alert('Error', 'Please enter a valid email address.');
        return;
      }
      if (!password || password.trim().length < 6) {
        Alert.alert('Error', 'Please enter a password of at least 6 characters.');
        return;
      }
    } else {
      // Doctor or Receptionist: email is optional but if provided it should be valid
      if (email.trim() && !email.includes('@')) {
        Alert.alert('Error', 'Please enter a valid email address.');
        return;
      }
    }
    
    if (!selectedBranch) {
      Alert.alert('Error', 'Please select a branch.');
      return;
    }
    if (!salary.trim() || isNaN(parseFloat(salary))) {
      Alert.alert('Error', 'Please enter a valid monthly salary amount.');
      return;
    }

    setLoading(true);
    try {
      // 1. Check duplicate phone number
      const phoneCheckQ = query(collection(db, 'users'), where('phone', '==', phone.trim()));
      const phoneSnap = await getDocs(phoneCheckQ);
      if (!phoneSnap.empty) {
        Alert.alert('Duplicate Phone', 'A staff member with this phone number already exists.');
        setLoading(false);
        return;
      }

      // 2. Check duplicate email for email roles
      if (isEmailRole) {
        const emailToUse = email.trim().toLowerCase();
        const emailCheckQ = query(collection(db, 'users'), where('email', '==', emailToUse));
        const emailSnap = await getDocs(emailCheckQ);
        if (!emailSnap.empty) {
          Alert.alert('Duplicate Email', 'A staff member with this email address already exists.');
          setLoading(false);
          return;
        }

        // Secondary Auth App creation so we don't log out current HR manager
        let secondaryApp;
        if (getApps().some(app => app.name === 'SecondaryApp_Staff')) {
          secondaryApp = getApp('SecondaryApp_Staff');
        } else {
          secondaryApp = initializeApp(auth.app.options, 'SecondaryApp_Staff');
        }
        const secondaryAuth = getSecondaryAuth(secondaryApp);

        // Create Auth User
        const userCredential = await createUserWithEmailAndPassword(secondaryAuth, emailToUse, password);
        const newUserId = userCredential.user.uid;

        // Set doc in Firestore
        await setDoc(doc(db, 'users', newUserId), {
          uid: newUserId,
          name: name.trim(),
          phone: phone.trim().replace(/\D/g, '').slice(-10),
          email: emailToUse,
          role: role,
          branchId: selectedBranch.id,
          branchName: selectedBranch.name,
          status: 'active',
          salary: parseFloat(salary),
          loginTime: timeToString(loginTime),
          logoutTime: timeToString(logoutTime),
          createdAt: serverTimestamp()
        });

        // Sign out secondary auth
        await secondaryAuth.signOut();
      } else {
        // Phone-based Doctor Role
        await addDoc(collection(db, 'users'), {
          name: name.trim(),
          phone: phone.trim().replace(/\D/g, '').slice(-10),
          email: email.trim() ? email.trim().toLowerCase() : '',
          role: role,
          branchId: selectedBranch.id,
          branchName: selectedBranch.name,
          status: 'active',
          salary: parseFloat(salary),
          loginTime: timeToString(loginTime),
          logoutTime: timeToString(logoutTime),
          createdAt: serverTimestamp()
        });
      }

      Alert.alert('Success', `${name} has been added successfully!`);
      navigation.goBack();
    } catch (error) {
      console.error('Error adding staff:', error);
      if (error.code === 'auth/email-already-in-use') {
        Alert.alert('Error', 'Failed to add staff: This email address is already in use by another user account. Please use a different email address.');
      } else {
        Alert.alert('Error', 'Failed to add staff member: ' + (error.message || error));
      }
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
        <Text style={styles.headerTitle}>Add New Staff</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>

        {/* Personal Details */}
        <Surface style={styles.formCard}>
          <Text style={styles.formTitle}>Staff Personal Details</Text>
          <TextInput
            label="Full Name"
            value={name}
            onChangeText={setName}
            mode="outlined"
            style={styles.input}
            left={<TextInput.Icon icon={() => <User size={18} color={COLORS.muted} />} />}
          />
          <TextInput
            label="Phone Number"
            value={phone}
            onChangeText={setPhone}
            keyboardType="phone-pad"
            mode="outlined"
            style={styles.input}
            left={<TextInput.Icon icon={() => <Phone size={18} color={COLORS.muted} />} />}
          />
          <TextInput
            label="Email Address"
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            mode="outlined"
            style={styles.input}
            left={<TextInput.Icon icon={() => <Mail size={18} color={COLORS.muted} />} />}
          />
          {['staff', 'hr'].includes(role) && (
            <TextInput
              label="Password"
              value={password}
              onChangeText={setPassword}
              secureTextEntry={!showPassword}
              mode="outlined"
              style={styles.input}
              left={<TextInput.Icon icon={() => <Lock size={18} color={COLORS.muted} />} />}
              right={
                <TextInput.Icon
                  icon={showPassword ? 'eye-off' : 'eye'}
                  onPress={() => setShowPassword(!showPassword)}
                />
              }
            />
          )}
        </Surface>

        {/* Salary & Schedule */}
        <Surface style={[styles.formCard, { marginTop: 16 }]}>
          <Text style={styles.formTitle}>Salary & Work Schedule</Text>

          <TextInput
            label="Monthly Base Salary (Rs)"
            value={salary}
            onChangeText={setSalary}
            keyboardType="numeric"
            mode="outlined"
            style={styles.input}
            left={<TextInput.Icon icon={() => <IndianRupee size={18} color={COLORS.muted} />} />}
          />

          <Text style={styles.scheduleLabel}>Shift Timings</Text>
          <View style={styles.timeRow}>
            {/* Login Time */}
            <TouchableOpacity style={styles.timeBtn} onPress={() => setShowLoginPicker(true)}>
              <Clock size={16} color={COLORS.secondary} />
              <View style={{ flex: 1 }}>
                <Text style={styles.timeBtnLabel}>Login Time</Text>
                <Text style={styles.timeBtnValue}>{formatTime(loginTime)}</Text>
              </View>
            </TouchableOpacity>

            {/* Logout Time */}
            <TouchableOpacity style={styles.timeBtn} onPress={() => setShowLogoutPicker(true)}>
              <Clock size={16} color={COLORS.primary} />
              <View style={{ flex: 1 }}>
                <Text style={styles.timeBtnLabel}>Logout Time</Text>
                <Text style={styles.timeBtnValue}>{formatTime(logoutTime)}</Text>
              </View>
            </TouchableOpacity>
          </View>

          {/* Deduction Rule Info */}
          <View style={styles.ruleCard}>
            <Text style={styles.ruleTitle}>Deduction Rule</Text>
            <Text style={styles.ruleText}>
              Every 3 days late (more than 15 min) = Rs 500 deduction from salary
            </Text>
          </View>
        </Surface>

        {/* Role */}
        <Surface style={[styles.formCard, { marginTop: 16 }]}>
          <Text style={styles.formTitle}>Assign Staff Role</Text>
          <RadioButton.Group onValueChange={newValue => setRole(newValue)} value={role}>
            {[
              { value: 'staff', label: 'Regular Staff' },
              { value: 'receptionist', label: 'Receptionist' },
              { value: 'doctor', label: 'Doctor' },
              { value: 'hr', label: 'HR Manager' },
            ].map(r => (
              <View key={r.value} style={styles.radioRow}>
                <RadioButton.Android value={r.value} color={COLORS.secondary} />
                <TouchableOpacity onPress={() => setRole(r.value)} style={styles.radioLabelWrapper}>
                  <Text style={styles.radioLabel}>{r.label}</Text>
                </TouchableOpacity>
              </View>
            ))}
          </RadioButton.Group>
        </Surface>

        {/* Branch */}
        <Surface style={[styles.formCard, { marginTop: 16 }]}>
          <Text style={styles.formTitle}>Select Clinic Branch Assignment</Text>
          {fetchingBranches ? (
            <ActivityIndicator color={COLORS.primary} style={{ marginVertical: 12 }} />
          ) : branches.length === 0 ? (
            <Text style={styles.emptyText}>No branches available.</Text>
          ) : (
            branches.map((b) => {
              const isSelected = selectedBranch?.id === b.id;
              return (
                <TouchableOpacity
                  key={b.id}
                  style={[styles.branchOption, isSelected && styles.selectedBranchOption]}
                  onPress={() => setSelectedBranch(b)}
                >
                  <View style={styles.branchOptionLeft}>
                    <Building size={18} color={isSelected ? COLORS.secondary : COLORS.muted} />
                    <Text style={[styles.branchOptionName, isSelected && styles.selectedBranchOptionName]}>
                      {b.name}
                    </Text>
                  </View>
                  {isSelected && <Check size={18} color={COLORS.secondary} />}
                </TouchableOpacity>
              );
            })
          )}
        </Surface>

        <Button
          mode="contained"
          buttonColor={COLORS.secondary}
          onPress={handleSaveStaff}
          loading={loading}
          disabled={loading}
          style={styles.saveBtn}
          icon={() => <PlusCircle size={20} color="white" />}
        >
          Add Staff & Grant Access
        </Button>

        <View style={{ height: 40 }} />
      </ScrollView>

      {/* Login Time Picker */}
      {showLoginPicker && (
        <DateTimePicker
          value={loginTime}
          mode="time"
          is24Hour={false}
          display={Platform.OS === 'ios' ? 'spinner' : 'clock'}
          onValueChange={(event, selectedTime) => {
            setShowLoginPicker(false);
            if (selectedTime) setLoginTime(selectedTime);
          }}
          onDismiss={() => setShowLoginPicker(false)}
        />
      )}

      {/* Logout Time Picker */}
      {showLogoutPicker && (
        <DateTimePicker
          value={logoutTime}
          mode="time"
          is24Hour={false}
          display={Platform.OS === 'ios' ? 'spinner' : 'clock'}
          onValueChange={(event, selectedTime) => {
            setShowLogoutPicker(false);
            if (selectedTime) setLogoutTime(selectedTime);
          }}
          onDismiss={() => setShowLogoutPicker(false)}
        />
      )}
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
  scrollContent: { padding: 16 },
  formCard: {
    padding: 20,
    borderRadius: 24,
    backgroundColor: COLORS.white,
    elevation: 2,
    borderWidth: 1,
    borderColor: COLORS.border
  },
  formTitle: { fontSize: 15, fontWeight: '700', color: COLORS.text, marginBottom: 16 },
  input: { backgroundColor: COLORS.white, marginBottom: 12 },
  scheduleLabel: { fontSize: 13, fontWeight: '600', color: COLORS.muted, marginBottom: 10, marginTop: 4 },
  timeRow: { flexDirection: 'row', gap: 12, marginBottom: 14 },
  timeBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.background
  },
  timeBtnLabel: { fontSize: 10, color: COLORS.muted, fontWeight: '600' },
  timeBtnValue: { fontSize: 14, fontWeight: '700', color: COLORS.text, marginTop: 2 },
  ruleCard: {
    backgroundColor: '#fff7ed',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#fed7aa'
  },
  ruleTitle: { fontSize: 12, fontWeight: '700', color: '#f97316', marginBottom: 4 },
  ruleText: { fontSize: 11, color: '#c2410c', lineHeight: 16 },
  radioRow: { flexDirection: 'row', alignItems: 'center', marginVertical: 6, gap: 4 },
  radioLabelWrapper: { flex: 1, paddingVertical: 4 },
  radioLabel: { fontSize: 14, color: COLORS.text, fontWeight: '500' },
  branchOption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 8,
    backgroundColor: COLORS.background
  },
  selectedBranchOption: {
    borderColor: COLORS.secondary,
    backgroundColor: COLORS.secondary + '10'
  },
  branchOptionLeft: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  branchOptionName: { fontSize: 14, fontWeight: '500', color: COLORS.text },
  selectedBranchOptionName: { color: COLORS.secondary, fontWeight: '700' },
  saveBtn: { borderRadius: 12, paddingVertical: 6, marginTop: 24 },
  emptyText: { color: COLORS.muted, fontStyle: 'italic', marginVertical: 8 }
});

export default AddStaff;
