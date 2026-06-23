import React, { useState, useEffect } from 'react';
import { View, StyleSheet, ScrollView, TouchableOpacity, Alert, Image } from 'react-native';
import { Text, Surface, TextInput, Button, ActivityIndicator, Card } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../../context/AuthContext';
import { db } from '../../firebase';
import { collection, query, where, getDocs, doc, updateDoc } from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import * as ImagePicker from 'expo-image-picker';
import { ChevronLeft, Building2, Clock, Phone, MapPin, Save, Image as ImageIcon, Upload } from 'lucide-react-native';

const COLORS = {
  primary: '#a8ce3a',
  secondary: '#258ec8',
  text: '#1e293b',
  muted: '#64748b',
  background: '#f8fafc',
  white: '#ffffff',
  border: '#e2e8f0',
};

const ManageBranches = ({ navigation }) => {
  const { userData } = useAuth();
  const [branches, setBranches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedBranch, setSelectedBranch] = useState(null);
  const [saving, setSaving] = useState(false);

  // Form states
  const [timings, setTimings] = useState('');
  const [address, setAddress] = useState('');
  const [landmark, setLandmark] = useState('');
  const [phone, setPhone] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [uploadingImage, setUploadingImage] = useState(false);

  const fetchBranches = async () => {
    setLoading(true);
    try {
      const q = query(collection(db, 'users'), where('role', '==', 'branch'));
      const snap = await getDocs(q);
      const data = [];
      snap.forEach(doc => {
        data.push({ id: doc.id, ...doc.data() });
      });
      setBranches(data);
    } catch (error) {
      console.error('Error fetching branches:', error);
      Alert.alert('Error', 'Failed to fetch branch details');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchBranches();
  }, []);

  const selectBranchForEdit = (branch) => {
    setSelectedBranch(branch);
    setTimings(branch.timings || '');
    setAddress(branch.address || '');
    setLandmark(branch.landmark || '');
    setPhone(branch.phone || '');
    setImageUrl(branch.imageUrl || branch.image || '');
  };

  const handleImageUpload = async () => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        quality: 0.8,
      });

      if (!result.canceled) {
        setUploadingImage(true);
        const { uri } = result.assets[0];
        
        // Fetch image as blob
        const response = await fetch(uri);
        const blob = await response.blob();
        
        // Upload to storage
        const fileName = `branch_images/${selectedBranch.id}_${Date.now()}.jpg`;
        const storageRef = ref(storage, fileName);
        await uploadBytes(storageRef, blob);
        
        // Get URL
        const downloadURL = await getDownloadURL(storageRef);
        setImageUrl(downloadURL);
        Alert.alert('Success', 'Image uploaded successfully. Tap Save to apply.');
      }
    } catch (error) {
      console.error('Image upload error:', error);
      Alert.alert('Error', 'Failed to upload image');
    } finally {
      setUploadingImage(false);
    }
  };

  const handleSave = async () => {
    if (!selectedBranch) return;
    setSaving(true);
    try {
      const docRef = doc(db, 'users', selectedBranch.id);
      await updateDoc(docRef, {
        timings: timings.trim(),
        address: address.trim(),
        landmark: landmark.trim(),
        phone: phone.trim(),
        imageUrl: imageUrl.trim()
      });
      Alert.alert('Success', 'Clinic branch details updated successfully!');
      setSelectedBranch(null);
      fetchBranches();
    } catch (error) {
      console.error('Error updating branch:', error);
      Alert.alert('Error', 'Failed to update branch details.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.header}>
        <TouchableOpacity 
          onPress={() => {
            if (selectedBranch) {
              setSelectedBranch(null);
            } else {
              navigation.canGoBack() ? navigation.goBack() : navigation.navigate('Dashboard');
            }
          }} 
          style={styles.backBtn}
        >
          <ChevronLeft size={24} color={COLORS.text} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>
          {selectedBranch ? `Edit: ${selectedBranch.name}` : 'Manage Branches'}
        </Text>
        <View style={{ width: 40 }} />
      </View>

      {loading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator color={COLORS.primary} size="large" />
          <Text style={styles.loadingText}>Loading branch details...</Text>
        </View>
      ) : selectedBranch ? (
        <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
          <Surface style={styles.formCard}>
            <View style={styles.formHeader}>
              <Building2 size={24} color={COLORS.primary} />
              <Text style={styles.branchTitle}>{selectedBranch.name}</Text>
            </View>

            {/* Image Upload Section */}
            <View style={{ marginBottom: 20, padding: 16, borderRadius: 12, borderWidth: 1, borderColor: COLORS.border, backgroundColor: '#f8fafc' }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 12 }}>
                <ImageIcon size={18} color={COLORS.muted} style={{ marginRight: 8 }} />
                <Text style={{ fontSize: 14, fontWeight: '700', color: COLORS.text }}>Branch Display Image</Text>
              </View>
              
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
                {imageUrl ? (
                  <Surface style={{ borderRadius: 8, elevation: 2, overflow: 'hidden' }}>
                    <Image source={{ uri: imageUrl }} style={{ width: 100, height: 80 }} />
                  </Surface>
                ) : (
                  <View style={{ width: 100, height: 80, borderRadius: 8, backgroundColor: '#e2e8f0', justifyContent: 'center', alignItems: 'center' }}>
                    <Text style={{ fontSize: 12, color: COLORS.muted }}>No Image</Text>
                  </View>
                )}
                
                <View style={{ flex: 1 }}>
                  <Button 
                    mode="contained-tonal"
                    onPress={handleImageUpload}
                    loading={uploadingImage}
                    disabled={uploadingImage}
                    icon={() => <Upload size={16} color={COLORS.primary} />}
                    buttonColor="#eff6ff"
                    textColor={COLORS.primary}
                    style={{ borderRadius: 8 }}
                    contentStyle={{ paddingVertical: 4 }}
                    labelStyle={{ fontSize: 13, fontWeight: '700' }}
                  >
                    {uploadingImage ? 'Uploading...' : 'Upload Image'}
                  </Button>
                  <Text style={{ fontSize: 11, color: COLORS.muted, marginTop: 8, lineHeight: 14 }}>
                    Shows in Patient App "Our Branches" section
                  </Text>
                </View>
              </View>
            </View>

            <TextInput
              label="Operating Timings"
              value={timings}
              onChangeText={setTimings}
              mode="outlined"
              style={styles.input}
              outlineColor={COLORS.border}
              activeOutlineColor={COLORS.primary}
              placeholder="e.g. 10:00AM - 8:30PM"
              left={<TextInput.Icon icon={() => <Clock size={18} color={COLORS.muted} />} />}
            />

            <TextInput
              label="Contact Phone"
              value={phone}
              onChangeText={setPhone}
              keyboardType="phone-pad"
              mode="outlined"
              style={styles.input}
              outlineColor={COLORS.border}
              activeOutlineColor={COLORS.primary}
              placeholder="10-digit number"
              left={<TextInput.Icon icon={() => <Phone size={18} color={COLORS.muted} />} />}
            />

            <TextInput
              label="Clinic Address"
              value={address}
              onChangeText={setAddress}
              mode="outlined"
              multiline
              numberOfLines={3}
              style={[styles.input, { height: 80 }]}
              outlineColor={COLORS.border}
              activeOutlineColor={COLORS.primary}
              placeholder="Full address of the clinic branch"
              left={<TextInput.Icon icon={() => <MapPin size={18} color={COLORS.muted} />} />}
            />

            <TextInput
              label="Landmark"
              value={landmark}
              onChangeText={setLandmark}
              mode="outlined"
              style={styles.input}
              outlineColor={COLORS.border}
              activeOutlineColor={COLORS.primary}
              placeholder="e.g. Near Metro Station"
              left={<TextInput.Icon icon="map-marker-outline" />}
            />

            <Button
              mode="contained"
              onPress={handleSave}
              loading={saving}
              style={styles.saveBtn}
              contentStyle={styles.btnContent}
              buttonColor={COLORS.primary}
              textColor="white"
              icon={() => <Save size={18} color="white" />}
            >
              Save Details
            </Button>
          </Surface>
        </ScrollView>
      ) : (
        <ScrollView contentContainerStyle={styles.listContent}>
          {branches.map(branch => (
            <TouchableOpacity 
              key={branch.id} 
              onPress={() => selectBranchForEdit(branch)}
              activeOpacity={0.7}
            >
              <Surface style={styles.branchCard}>
                <View style={styles.cardHeader}>
                  <Building2 size={20} color={COLORS.secondary} />
                  <Text style={styles.branchName}>{branch.name}</Text>
                </View>

                <View style={styles.divider} />

                <View style={styles.infoRow}>
                  <Clock size={14} color={COLORS.muted} style={styles.infoIcon} />
                  <Text style={styles.infoText}>Timings: {branch.timings || 'Not Set'}</Text>
                </View>

                <View style={styles.infoRow}>
                  <Phone size={14} color={COLORS.muted} style={styles.infoIcon} />
                  <Text style={styles.infoText}>Phone: {branch.phone || 'Not Set'}</Text>
                </View>

                <View style={styles.infoRow}>
                  <MapPin size={14} color={COLORS.muted} style={styles.infoIcon} />
                  <Text style={styles.infoText} numberOfLines={2}>
                    Address: {branch.address || 'Not Set'}
                  </Text>
                </View>
                
                <View style={styles.infoRow}>
                  <ImageIcon size={14} color={COLORS.muted} style={styles.infoIcon} />
                  <Text style={[styles.infoText, { color: (branch.imageUrl || branch.image) ? '#10b981' : '#f59e0b', fontWeight: '600' }]}>
                    {(branch.imageUrl || branch.image) ? 'Image Uploaded' : 'No Image Set'}
                  </Text>
                </View>
              </Surface>
            </TouchableOpacity>
          ))}
        </ScrollView>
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
  backBtn: { padding: 8, borderRadius: 12, backgroundColor: COLORS.background },
  headerTitle: { fontSize: 18, fontWeight: '700', color: COLORS.text },
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  loadingText: { marginTop: 12, color: COLORS.muted, fontSize: 14 },
  listContent: { padding: 16 },
  branchCard: { 
    padding: 16, 
    borderRadius: 20, 
    backgroundColor: COLORS.white, 
    marginBottom: 16,
    elevation: 2 
  },
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  branchName: { fontSize: 16, fontWeight: '700', color: COLORS.text },
  divider: { height: 1, backgroundColor: COLORS.border, marginVertical: 12 },
  infoRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 8 },
  infoIcon: { marginRight: 8 },
  infoText: { fontSize: 12, color: COLORS.text, flex: 1 },
  scrollContent: { padding: 20 },
  formCard: { padding: 24, borderRadius: 24, backgroundColor: COLORS.white, elevation: 4 },
  formHeader: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 20 },
  branchTitle: { fontSize: 18, fontWeight: '700', color: COLORS.text },
  input: { marginBottom: 16, backgroundColor: COLORS.white },
  saveBtn: { marginTop: 16, borderRadius: 12 },
  btnContent: { paddingVertical: 10 }
});

export default ManageBranches;
