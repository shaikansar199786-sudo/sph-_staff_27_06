import React, { useState, useEffect } from 'react';
import { View, StyleSheet, ScrollView, TouchableOpacity, Alert, Image } from 'react-native';
import { Text, Surface, ActivityIndicator } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../../context/AuthContext';
import { db, storage } from '../../firebase';
import { collection, addDoc, serverTimestamp, query, where, getDocs, updateDoc, doc, getDoc } from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { Camera, Upload, AlertCircle, CheckCircle2, ChevronRight, ArrowLeft, Image as ImageIcon, Calendar, X, Building2 } from 'lucide-react-native';
import * as ImagePicker from 'expo-image-picker';
import DateTimePicker from '@react-native-community/datetimepicker';

const COLORS = {
  primary: '#a8ce3a',
  secondary: '#258ec8',
  text: '#0f172a',
  muted: '#64748b',
  background: '#f8fafc',
  border: '#e2e8f0',
  error: '#ef4444',
  success: '#10b981',
};

const ClinicCleaningPhotos = ({ navigation }) => {
  const { userData } = useAuth();
  const [activeTab, setActiveTab] = useState(userData?.role === 'hr' ? 'view' : 'submit'); // 'submit' or 'view'

  // Submit State
  const [selectedPhotos, setSelectedPhotos] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');

  // View State
  const [viewDate, setViewDate] = useState(new Date());
  const [showViewDatePicker, setShowViewDatePicker] = useState(false);
  const [cleaningData, setCleaningData] = useState([]);
  const [loadingReports, setLoadingReports] = useState(false);
  const [branches, setBranches] = useState([]);
  const [overrideBranchId, setOverrideBranchId] = useState(null);
  const [showOverridePicker, setShowOverridePicker] = useState(false);
  const [overrideDate, setOverrideDate] = useState(new Date());

  const getTodayStr = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };

  const todayS = getTodayStr();
  const [branchMandatoryDate, setBranchMandatoryDate] = useState(null);
  
  const effectiveMandatoryDate = branchMandatoryDate || userData?.mandatoryCleaningDate;
  const isMandatoryDay = effectiveMandatoryDate === todayS || (!effectiveMandatoryDate && new Date().getDay() === 4);

  useEffect(() => {
    if (userData?.role !== 'hr' && userData?.branchId) {
      const fetchBranchData = async () => {
        try {
          const docSnap = await getDoc(doc(db, 'users', userData.branchId));
          if (docSnap.exists() && docSnap.data().mandatoryCleaningDate) {
            setBranchMandatoryDate(docSnap.data().mandatoryCleaningDate);
          } else {
            const q = query(collection(db, 'users'), where('role', '==', 'branch'), where('name', '==', userData.branchName));
            const snap = await getDocs(q);
            if (!snap.empty && snap.docs[0].data().mandatoryCleaningDate) {
              setBranchMandatoryDate(snap.docs[0].data().mandatoryCleaningDate);
            }
          }
        } catch(e) { console.error(e); }
      };
      fetchBranchData();
    }
  }, [userData?.branchId, userData?.branchName, userData?.role]);

  useEffect(() => {
    if (userData?.role === 'hr') {
      const fetchBranches = async () => {
        try {
          const q = query(collection(db, 'users'), where('role', '==', 'branch'));
          const snap = await getDocs(q);
          const bList = [];
          snap.forEach(d => bList.push({ id: d.id, ...d.data() }));
          setBranches(bList);
        } catch (err) {
          console.error(err);
        }
      };
      fetchBranches();
    }
  }, [userData?.role]);

  const fetchReports = async () => {
    setLoadingReports(true);
    try {
      const dateStr = viewDate.toISOString().split('T')[0];
      let q;
      if (userData?.role === 'hr') {
        q = query(collection(db, 'clinic_cleaning_photos'), where('date', '==', dateStr));
      } else {
        q = query(
          collection(db, 'clinic_cleaning_photos'), 
          where('date', '==', dateStr),
          where('branchName', '==', userData?.branchName || 'Unknown')
        );
      }
      const snap = await getDocs(q);
      const data = [];
      snap.forEach(d => data.push({ id: d.id, ...d.data() }));
      setCleaningData(data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingReports(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'view') fetchReports();
  }, [activeTab, viewDate]);

  const pickImage = async (useCamera = false) => {
    if (!isMandatoryDay) {
      Alert.alert('Upload Blocked', 'You can only upload photos on your assigned mandatory day. Please contact HR for an exception.');
      return;
    }
    try {
      let result;
      if (useCamera) {
        const { status } = await ImagePicker.requestCameraPermissionsAsync();
        if (status !== 'granted') {
          Alert.alert("Permission Required", "Camera permission is needed to take photos.");
          return;
        }
        result = await ImagePicker.launchCameraAsync({
          quality: 0.7,
        });
      } else {
        const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (status !== 'granted') {
          Alert.alert("Permission Required", "Gallery permission is needed to select photos.");
          return;
        }
        result = await ImagePicker.launchImageLibraryAsync({
          allowsMultipleSelection: true,
          quality: 0.7,
        });
      }

      if (!result.canceled && result.assets) {
        setSelectedPhotos(prev => [...prev, ...result.assets]);
      }
    } catch (error) {
      console.error("Image pick error:", error);
    }
  };

  const removePhoto = (index) => {
    setSelectedPhotos(prev => prev.filter((_, i) => i !== index));
  };

  const handleUpload = async () => {
    if (selectedPhotos.length === 0) {
      Alert.alert("No Photos", "Please select or take at least one photo.");
      return;
    }

    setUploading(true);
    try {
      const branchId = userData?.branchId || 'unknown_branch';
      const branchName = userData?.branchName || 'Unknown';
      const todayStr = getTodayStr();
      const uploadedUrls = [];

      for (const photo of selectedPhotos) {
        const blob = await new Promise((resolve, reject) => {
          const xhr = new XMLHttpRequest();
          xhr.onload = function() { resolve(xhr.response); };
          xhr.onerror = function(e) { console.log(e); reject(new TypeError("Network request failed")); };
          xhr.responseType = "blob";
          xhr.open("GET", photo.uri, true);
          xhr.send(null);
        });
        
        const ext = photo.uri.split('.').pop() || 'jpg';
        const fileName = `${Date.now()}_${Math.random().toString(36).substring(7)}.${ext}`;
        const storageRef = ref(storage, `cleaning_photos/${branchId}/${todayStr}/${fileName}`);
        
        const snapshot = await uploadBytes(storageRef, blob);
        const url = await getDownloadURL(snapshot.ref);
        uploadedUrls.push(url);
      }

      await addDoc(collection(db, 'clinic_cleaning_photos'), {
        branchName: branchName,
        branchId: branchId,
        uploadedBy: userData?.uid || 'unknown',
        uploadedByName: userData?.name || 'Unknown Staff',
        date: todayStr,
        photoUrls: uploadedUrls,
        createdAt: serverTimestamp()
      });

      await addDoc(collection(db, 'notifications'), {
        targetRole: 'admin',
        title: 'Clinic Cleaning Photos',
        body: `${branchName} uploaded cleaning photos.`,
        type: 'clinic_cleaning',
        isRead: false,
        createdAt: serverTimestamp()
      });

      setSuccessMsg('Photos uploaded successfully!');
      setSelectedPhotos([]);
      setTimeout(() => setSuccessMsg(''), 4000);
      
    } catch (err) {
      console.error(err);
      Alert.alert("Upload Failed", "Could not upload photos. Please try again.");
    } finally {
      setUploading(false);
    }
  };

  const handleOverrideDate = async (event, date) => {
    setShowOverridePicker(false);
    if (event.type === 'set' && date && overrideBranchId) {
      const dateStr = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
      try {
        await updateDoc(doc(db, 'users', overrideBranchId), { mandatoryCleaningDate: dateStr });
        setBranches(prev => prev.map(b => b.id === overrideBranchId ? { ...b, mandatoryCleaningDate: dateStr } : b));
        Alert.alert("Success", "Mandatory cleaning date updated for this branch.");
      } catch (err) {
        console.error(err);
        Alert.alert("Error", "Could not update date.");
      }
    }
    setOverrideBranchId(null);
  };

  // Render logic for HR view
  const renderHRView = () => {
    const isViewThursday = viewDate.getDay() === 4;
    const viewDateStr = `${viewDate.getFullYear()}-${String(viewDate.getMonth() + 1).padStart(2, '0')}-${String(viewDate.getDate()).padStart(2, '0')}`;
    
    const branchStatus = branches.map(b => {
      const branchNameNormalized = String(b.name || '').toLowerCase().replace(/\s*branch\s*/i, '').trim();
      const uploads = cleaningData.filter(d => 
        (d.branchId === b.id) || 
        (d.branchName && String(d.branchName).toLowerCase().replace(/\s*branch\s*/i, '').trim() === branchNameNormalized)
      );
      
      const allPhotos = uploads.reduce((acc, curr) => [...acc, ...(curr.photoUrls || [])], []);
      const isCustomMandatory = b.mandatoryCleaningDate === viewDateStr;
      const isBranchMandatory = isCustomMandatory || (!b.mandatoryCleaningDate && viewDate.getDay() === 4);
      
      return {
        id: b.id,
        branchName: b.name,
        uploadedCount: allPhotos.length,
        photos: allPhotos,
        isMandatory: isBranchMandatory
      };
    });

    return (
      <View>
        <Surface style={styles.datePickerCard}>
          <Calendar size={20} color={COLORS.primary} style={{ marginRight: 12 }} />
          <Text style={{ flex: 1, fontWeight: '600', color: COLORS.text }}>Select Date:</Text>
          <TouchableOpacity style={styles.dateSelectorSmall} onPress={() => setShowViewDatePicker(true)}>
            <Text style={styles.dateTextSmall}>{viewDate.toLocaleDateString('en-GB')}</Text>
          </TouchableOpacity>
          {showViewDatePicker && (
            <DateTimePicker
              value={viewDate}
              mode="date"
              display="default"
              onValueChange={(event, date) => {
                setShowViewDatePicker(false);
                if (event.type === 'set' && date) setViewDate(date);
              }}
              onDismiss={() => setShowViewDatePicker(false)}
            />
          )}
        </Surface>

        {isViewThursday && (
          <View style={[styles.infoBox, { backgroundColor: '#eff6ff', borderColor: '#bfdbfe' }]}>
            <AlertCircle size={20} color="#1d4ed8" />
            <Text style={[styles.infoText, { color: '#1d4ed8', marginLeft: 8 }]}>Mandatory Cleaning Day</Text>
          </View>
        )}

        {showOverridePicker && (
          <DateTimePicker
            value={overrideDate}
            mode="date"
            display="default"
            onValueChange={handleOverrideDate}
            onDismiss={() => { setShowOverridePicker(false); setOverrideBranchId(null); }}
          />
        )}

        {loadingReports ? (
          <ActivityIndicator color={COLORS.primary} size="large" style={{ marginTop: 40 }} />
        ) : (
          branchStatus.map((status, idx) => (
            <Surface key={idx} style={[styles.reportCard, { borderLeftWidth: 4, borderLeftColor: status.uploadedCount > 0 ? COLORS.success : (status.isMandatory ? COLORS.error : '#f59e0b') }]}>
              <View style={styles.reportHeader}>
                <Building2 size={20} color={COLORS.secondary} style={{ marginRight: 8 }} />
                <Text style={styles.reportBranchName}>{status.branchName}</Text>
                <TouchableOpacity 
                  style={{ marginRight: 10, paddingHorizontal: 8, paddingVertical: 4, backgroundColor: '#f1f5f9', borderRadius: 6 }}
                  onPress={() => { setOverrideBranchId(status.id); setOverrideDate(viewDate); setShowOverridePicker(true); }}
                >
                  <Text style={{ fontSize: 11, color: COLORS.secondary, fontWeight: '700' }}>Change Date</Text>
                </TouchableOpacity>
                {status.uploadedCount > 0 ? (
                  <View style={styles.badgeSuccess}><Text style={styles.badgeSuccessText}>{status.uploadedCount} Photos</Text></View>
                ) : (
                  <View style={[styles.badgeSuccess, { backgroundColor: '#fee2e2' }]}><Text style={[styles.badgeSuccessText, { color: '#b91c1c' }]}>Missing</Text></View>
                )}
              </View>

              {status.uploadedCount > 0 && (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 12 }}>
                  {status.photos.map((url, i) => (
                    <Image key={i} source={{ uri: url }} style={styles.galleryImage} />
                  ))}
                </ScrollView>
              )}
            </Surface>
          ))
        )}
      </View>
    );
  };

  // Render logic for Receptionist view
  const renderReceptionView = () => {
    return (
      <View>
        {cleaningData.length === 0 ? (
          <View style={styles.emptyBox}>
            <ImageIcon size={48} color={COLORS.border} />
            <Text style={styles.emptyTitle}>No Photos</Text>
            <Text style={styles.emptyText}>No photos uploaded by your branch for this date.</Text>
          </View>
        ) : (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 12 }}>
            {cleaningData.reduce((acc, curr) => [...acc, ...(curr.photoUrls || [])], []).map((url, i) => (
              <Image key={i} source={{ uri: url }} style={styles.galleryImageLarge} />
            ))}
          </ScrollView>
        )}
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
          <ArrowLeft size={24} color={COLORS.text} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Cleaning Photos</Text>
      </View>

      <View style={styles.tabContainer}>
        {userData?.role !== 'hr' && (
          <TouchableOpacity 
            style={[styles.tabBtn, activeTab === 'submit' && styles.tabBtnActive]}
            onPress={() => setActiveTab('submit')}
          >
            <Upload size={16} color={activeTab === 'submit' ? '#fff' : COLORS.muted} />
            <Text style={[styles.tabText, activeTab === 'submit' && styles.tabTextActive]}>Upload</Text>
          </TouchableOpacity>
        )}
        <TouchableOpacity 
          style={[styles.tabBtn, activeTab === 'view' && styles.tabBtnActive]}
          onPress={() => setActiveTab('view')}
        >
          <ImageIcon size={16} color={activeTab === 'view' ? '#fff' : COLORS.muted} />
          <Text style={[styles.tabText, activeTab === 'view' && styles.tabTextActive]}>Branch View</Text>
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent}>
        {activeTab === 'submit' && userData?.role !== 'hr' && (
          <Surface style={styles.card}>
            {(() => {
              return isMandatoryDay ? (
              <View style={[styles.infoBox, { backgroundColor: '#eff6ff', borderColor: '#bfdbfe' }]}>
                <AlertCircle size={20} color="#1d4ed8" style={{ marginTop: 2 }} />
                <View style={{ flex: 1, marginLeft: 10 }}>
                  <Text style={[styles.infoTitle, { color: '#1d4ed8' }]}>Mandatory Upload Today</Text>
                  <Text style={[styles.infoText, { color: '#1e3a8a' }]}>Please ensure the clinic is completely clean and upload clear photos. HR will review these.</Text>
                </View>
              </View>
            ) : (
              <View style={[styles.infoBox, { backgroundColor: '#fee2e2', borderColor: '#fca5a5' }]}>
                <AlertCircle size={20} color="#b91c1c" style={{ marginTop: 2 }} />
                <View style={{ flex: 1, marginLeft: 10 }}>
                  <Text style={[styles.infoTitle, { color: '#b91c1c' }]}>Upload Not Allowed Today</Text>
                  <Text style={[styles.infoText, { color: '#7f1d1d' }]}>You can only upload photos on your assigned mandatory day unless HR updates your schedule.</Text>
                </View>
              </View>
            );
            })()}

            {successMsg ? (
              <View style={styles.successBox}>
                <CheckCircle2 size={20} color="#166534" />
                <Text style={styles.successText}>{successMsg}</Text>
              </View>
            ) : null}

            {isMandatoryDay && (
              <>
                <Text style={styles.sectionTitle}>Select Photos</Text>
                <View style={styles.photoGrid}>
                  {selectedPhotos.map((photo, idx) => (
                    <View key={idx} style={styles.photoContainer}>
                      <Image source={{ uri: photo.uri }} style={styles.photoPreview} />
                      <TouchableOpacity style={styles.removeBtn} onPress={() => removePhoto(idx)}>
                        <X size={14} color="#fff" />
                      </TouchableOpacity>
                    </View>
                  ))}
                  
                  <TouchableOpacity style={styles.addPhotoBtn} onPress={() => pickImage(false)}>
                    <ImageIcon size={24} color={COLORS.primary} />
                    <Text style={styles.addPhotoText}>Gallery</Text>
                  </TouchableOpacity>

                  <TouchableOpacity style={styles.addPhotoBtn} onPress={() => pickImage(true)}>
                    <Camera size={24} color={COLORS.primary} />
                    <Text style={styles.addPhotoText}>Camera</Text>
                  </TouchableOpacity>
                </View>

                <TouchableOpacity 
                  style={[styles.submitBtn, (uploading || selectedPhotos.length === 0) && { opacity: 0.6 }]} 
                  onPress={handleUpload} 
                  disabled={uploading || selectedPhotos.length === 0}
                >
                  {uploading ? <ActivityIndicator color="#fff" size="small" /> : (
                    <>
                      <Upload size={18} color="#fff" />
                      <Text style={styles.submitBtnText}>Upload {selectedPhotos.length} Photos</Text>
                    </>
                  )}
                </TouchableOpacity>
              </>
            )}
          </Surface>
        )}

        {activeTab === 'view' && (
          userData?.role === 'hr' ? renderHRView() : (
            <View>
              <Surface style={styles.datePickerCard}>
                <Calendar size={20} color={COLORS.primary} style={{ marginRight: 12 }} />
                <Text style={{ flex: 1, fontWeight: '600', color: COLORS.text }}>Select Date:</Text>
                <TouchableOpacity style={styles.dateSelectorSmall} onPress={() => setShowViewDatePicker(true)}>
                  <Text style={styles.dateTextSmall}>{viewDate.toLocaleDateString('en-GB')}</Text>
                </TouchableOpacity>
                {showViewDatePicker && (
                  <DateTimePicker
                    value={viewDate}
                    mode="date"
                    display="default"
                    onValueChange={(event, date) => {
                      setShowViewDatePicker(false);
                      if (event.type === 'set' && date) setViewDate(date);
                    }}
                    onDismiss={() => setShowViewDatePicker(false)}
                  />
                )}
              </Surface>
              {loadingReports ? <ActivityIndicator color={COLORS.primary} size="large" style={{ marginTop: 40 }} /> : renderReceptionView()}
            </View>
          )
        )}
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  header: { flexDirection: 'row', alignItems: 'center', padding: 16, backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: COLORS.border },
  backBtn: { padding: 4, marginRight: 12 },
  headerTitle: { fontSize: 18, fontWeight: '800', color: COLORS.text },
  tabContainer: { flexDirection: 'row', padding: 16, gap: 12 },
  tabBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingVertical: 12, backgroundColor: '#fff', borderRadius: 12, borderWidth: 1, borderColor: COLORS.border, gap: 8 },
  tabBtnActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  tabText: { fontSize: 13, fontWeight: '700', color: COLORS.muted },
  tabTextActive: { color: '#fff' },
  scrollContent: { padding: 16, paddingBottom: 40 },
  card: { backgroundColor: '#fff', borderRadius: 16, padding: 20, elevation: 2, marginBottom: 16 },
  infoBox: { flexDirection: 'row', padding: 16, borderRadius: 12, borderWidth: 1, marginBottom: 20, alignItems: 'center' },
  infoTitle: { fontSize: 14, fontWeight: '700', marginBottom: 4 },
  infoText: { fontSize: 12, lineHeight: 18 },
  successBox: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#dcfce7', padding: 12, borderRadius: 8, marginBottom: 20, gap: 8 },
  successText: { color: '#166534', fontWeight: '700', fontSize: 13 },
  sectionTitle: { fontSize: 15, fontWeight: '800', color: COLORS.text, marginBottom: 12 },
  photoGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginBottom: 20 },
  photoContainer: { width: 100, height: 100, borderRadius: 12, overflow: 'hidden', borderWidth: 1, borderColor: COLORS.border },
  photoPreview: { width: '100%', height: '100%' },
  removeBtn: { position: 'absolute', top: 4, right: 4, backgroundColor: 'rgba(0,0,0,0.6)', width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  addPhotoBtn: { width: 100, height: 100, borderRadius: 12, borderWidth: 2, borderColor: COLORS.primary, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(168, 206, 58, 0.05)' },
  addPhotoText: { fontSize: 12, fontWeight: '700', color: COLORS.primary, marginTop: 4 },
  submitBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.primary, paddingVertical: 14, borderRadius: 12, gap: 8 },
  submitBtnText: { fontSize: 15, fontWeight: '800', color: '#fff' },
  datePickerCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', borderRadius: 16, padding: 16, elevation: 2, marginBottom: 16 },
  dateSelectorSmall: { paddingHorizontal: 12, paddingVertical: 8, backgroundColor: '#f8fafc', borderRadius: 8, borderWidth: 1, borderColor: COLORS.border },
  dateTextSmall: { fontSize: 13, fontWeight: '700', color: COLORS.secondary },
  emptyBox: { alignItems: 'center', padding: 40, backgroundColor: '#fff', borderRadius: 16, elevation: 1 },
  emptyTitle: { fontSize: 16, fontWeight: '700', color: COLORS.text, marginTop: 16, marginBottom: 6 },
  emptyText: { fontSize: 13, color: COLORS.muted, textAlign: 'center' },
  reportCard: { backgroundColor: '#fff', borderRadius: 16, padding: 16, marginBottom: 16, elevation: 2 },
  reportHeader: { flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1, borderBottomColor: COLORS.border, paddingBottom: 12 },
  reportBranchName: { flex: 1, fontSize: 15, fontWeight: '800', color: COLORS.text },
  badgeSuccess: { backgroundColor: '#dcfce7', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12 },
  badgeSuccessText: { color: '#166534', fontSize: 11, fontWeight: '800' },
  galleryImage: { width: 80, height: 80, borderRadius: 8, marginRight: 8, backgroundColor: '#f1f5f9' },
  galleryImageLarge: { width: 150, height: 150, borderRadius: 12, marginRight: 12, backgroundColor: '#f1f5f9' }
});

export default ClinicCleaningPhotos;
