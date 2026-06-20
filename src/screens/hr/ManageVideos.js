import React, { useState, useEffect, useRef } from 'react';
import { View, StyleSheet, ScrollView, TouchableOpacity, Alert, Linking } from 'react-native';
import { Text, Surface, TextInput, Button, ActivityIndicator, Divider } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';
import { db } from '../../firebase';
import { collection, addDoc, deleteDoc, doc, onSnapshot, query, orderBy, serverTimestamp } from 'firebase/firestore';
import { ChevronLeft, Trash2, Plus, Play, Info, CheckCircle2 } from 'lucide-react-native';
import Svg, { Path, Rect, Line } from 'react-native-svg';
import { useAuth } from '../../context/AuthContext';

// Custom SVG icons for brand icons not available in lucide-react-native
const YoutubeIcon = ({ size = 24, color = '#ff0000', style }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={style}>
    <Path d="M2.5 17a24.12 24.12 0 0 1 0-10 2 2 0 0 1 1.4-1.4 49.56 49.56 0 0 1 16.2 0A2 2 0 0 1 21.5 7a24.12 24.12 0 0 1 0 10 2 2 0 0 1-1.4 1.4 49.55 49.55 0 0 1-16.2 0A2 2 0 0 1 2.5 17" />
    <Path d="m10 15 5-3-5-3Z" fill={color} stroke={color} />
  </Svg>
);

const InstagramIcon = ({ size = 24, color = '#e4405f', style }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={style}>
    <Rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
    <Path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
    <Line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
  </Svg>
);

const COLORS = {
  primary: '#a8ce3a',
  secondary: '#258ec8',
  text: '#1e293b',
  muted: '#64748b',
  background: '#f8fafc',
  white: '#ffffff',
  border: '#e2e8f0',
  danger: '#ef4444',
};

const ManageVideos = ({ navigation }) => {
  const { userData } = useAuth();
  const [videos, setVideos] = useState([]);
  const [loading, setLoading] = useState(false);
  const [fetching, setFetching] = useState(true);

  // Form State
  const [title, setTitle] = useState('');
  const [videoUrl, setVideoUrl] = useState('');
  const [fetchingTitle, setFetchingTitle] = useState(false);
  const [titleFetched, setTitleFetched] = useState(false);
  const [detectedPlatform, setDetectedPlatform] = useState(null); 
  const fetchTitleTimer = useRef(null);

  const detectPlatform = (url) => {
    if (!url) return null;
    if (url.includes('youtube.com') || url.includes('youtu.be')) return 'youtube';
    if (url.includes('instagram.com')) return 'instagram';
    return null;
  };

  const fetchTitleFromUrl = async (url) => {
    const platform = detectPlatform(url);
    setDetectedPlatform(platform);

    if (!platform || url.trim().length < 15) {
      setTitle('');
      setTitleFetched(false);
      return;
    }

    setFetchingTitle(true);
    setTitleFetched(false);
    try {
      let oEmbedUrl = '';
      if (platform === 'youtube') {
        oEmbedUrl = `https://www.youtube.com/oembed?url=${encodeURIComponent(url.trim())}&format=json`;
      } else if (platform === 'instagram') {
        oEmbedUrl = `https://graph.facebook.com/v18.0/instagram_oembed?url=${encodeURIComponent(url.trim())}&format=json`;
      }

      const response = await fetch(oEmbedUrl);
      if (response.ok) {
        const data = await response.json();
        const fetchedTitle = data.title || data.author_name || '';
        if (fetchedTitle) {
          setTitle(fetchedTitle);
          setTitleFetched(true);
        } else {
          setTitle('');
        }
      } else {
        setTitle('');
      }
    } catch (e) {
      setTitle('');
    } finally {
      setFetchingTitle(false);
    }
  };

  const handleUrlChange = (text) => {
    setVideoUrl(text);
    setTitleFetched(false);
    setDetectedPlatform(detectPlatform(text));

    if (fetchTitleTimer.current) clearTimeout(fetchTitleTimer.current);
    fetchTitleTimer.current = setTimeout(() => {
      fetchTitleFromUrl(text);
    }, 700);
  };

  // Fetch videos in real-time
  useEffect(() => {
    const q = query(collection(db, 'videos'), orderBy('createdAt', 'desc'));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const list = [];
      snapshot.forEach(snap => {
        list.push({ id: snap.id, ...snap.data() });
      });
      setVideos(list);
      setFetching(false);
    }, (error) => {
      console.error("Error fetching videos:", error);
      setFetching(false);
    });

    return () => unsubscribe();
  }, []);

  const handleAddVideo = async () => {
    if (!videoUrl.trim()) {
      Alert.alert('Missing URL', 'Please paste a YouTube or Instagram video link.');
      return;
    }

    const url = videoUrl.trim();
    const platform = detectPlatform(url);

    if (!platform) {
      Alert.alert('Invalid URL', 'Please enter a valid YouTube or Instagram video link.');
      return;
    }

    const finalTitle = title.trim() || (platform === 'youtube' ? 'YouTube Video' : 'Instagram Reel');

    setLoading(true);
    try {
      await addDoc(collection(db, 'videos'), {
        title: finalTitle,
        url: url,
        type: platform,
        createdAt: serverTimestamp(),
        createdBy: userData?.name || 'Administrator'
      });

      setTitle('');
      setVideoUrl('');
      setTitleFetched(false);
      setDetectedPlatform(null);
      Alert.alert('✅ Published!', 'Video link is now live in the Patient App!');
    } catch (error) {
      console.error("Error adding video:", error);
      Alert.alert('Error', 'Failed to publish video link.');
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteVideo = (video) => {
    Alert.alert(
      'Delete Video Link',
      `Are you sure you want to delete "${video.title}"?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteDoc(doc(db, 'videos', video.id));
              Alert.alert('Success', 'Video deleted.');
            } catch (error) {
              console.error("Error deleting video:", error);
              Alert.alert('Error', 'Failed to delete video.');
            }
          }
        }
      ]
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <ChevronLeft size={24} color="#1e293b" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Manage Videos</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        
        {/* Form Card */}
        <Surface style={styles.formCard}>
          <Text style={styles.sectionLabel}>📎 Add New Video Link</Text>

          {/* Step 1 — URL */}
          <View style={styles.urlRow}>
            <View style={styles.platformBadgeSmall}>
              {detectedPlatform === 'youtube' ? (
                <YoutubeIcon size={20} color="#ff0000" />
              ) : detectedPlatform === 'instagram' ? (
                <InstagramIcon size={20} color="#e4405f" />
              ) : (
                <Info size={20} color="#94a3b8" />
              )}
            </View>
            <TextInput
              mode="outlined"
              label="Paste YouTube or Instagram URL"
              placeholder="https://youtube.com/... or https://instagram.com/..."
              value={videoUrl}
              onChangeText={handleUrlChange}
              style={[styles.input, { flex: 1, marginBottom: 0 }]}
              outlineColor={detectedPlatform === 'youtube' ? '#ff000055' : detectedPlatform === 'instagram' ? '#e4405f55' : '#cbd5e1'}
              activeOutlineColor={detectedPlatform === 'youtube' ? '#ff0000' : detectedPlatform === 'instagram' ? '#e4405f' : COLORS.secondary}
              autoCapitalize="none"
              autoCorrect={false}
            />
          </View>

          {/* Auto-fetch status pill */}
          {videoUrl.trim().length > 5 && (
            <View style={styles.statusPill}>
              {fetchingTitle ? (
                <>
                  <ActivityIndicator size={12} color={COLORS.secondary} style={{ marginRight: 6 }} />
                  <Text style={[styles.statusPillText, { color: COLORS.secondary }]}>Fetching title from video...</Text>
                </>
              ) : titleFetched ? (
                <>
                  <CheckCircle2 size={13} color="#10b981" style={{ marginRight: 5 }} />
                  <Text style={[styles.statusPillText, { color: '#10b981' }]}>Title fetched automatically ✓</Text>
                </>
              ) : detectedPlatform ? (
                <Text style={[styles.statusPillText, { color: '#f59e0b' }]}>⚠ Could not auto-fetch — you can edit the title below</Text>
              ) : (
                <Text style={[styles.statusPillText, { color: '#ef4444' }]}>✗ Unsupported URL — use YouTube or Instagram</Text>
              )}
            </View>
          )}

          {/* Step 2 — Title (auto-filled, editable) */}
          {videoUrl.trim().length > 5 && (
            <TextInput
              mode="outlined"
              label="Video Title (auto-filled)"
              placeholder={fetchingTitle ? 'Fetching...' : 'Enter title manually if not auto-filled'}
              value={title}
              onChangeText={(t) => { setTitle(t); setTitleFetched(false); }}
              style={styles.input}
              outlineColor={titleFetched ? '#10b981' : '#cbd5e1'}
              activeOutlineColor={COLORS.secondary}
              right={
                fetchingTitle
                  ? <TextInput.Icon icon={() => <ActivityIndicator size={14} color={COLORS.secondary} />} />
                  : titleFetched
                    ? <TextInput.Icon icon={() => <CheckCircle2 size={14} color="#10b981" />} />
                    : null
              }
            />
          )}

          <Button
            mode="contained"
            onPress={handleAddVideo}
            loading={loading}
            disabled={loading || !videoUrl.trim() || !detectedPlatform}
            buttonColor={detectedPlatform === 'youtube' ? '#ff0000' : detectedPlatform === 'instagram' ? '#e4405f' : COLORS.secondary}
            style={styles.addBtn}
            icon={() => <Plus size={18} color="#fff" />}
          >
            Publish to Patient App
          </Button>
        </Surface>

        {/* Live List Title */}
        <Text style={styles.sectionTitle}>Active Videos on Patient App ({videos.length})</Text>

        {fetching ? (
          <ActivityIndicator color={COLORS.secondary} style={{ marginTop: 20 }} />
        ) : videos.length === 0 ? (
          <Surface style={styles.emptyCard}>
            <Info size={24} color={COLORS.muted} />
            <Text style={styles.emptyText}>No videos published yet.</Text>
            <Text style={styles.emptySubText}>Add YouTube/Instagram links above to display them live in the patient app.</Text>
          </Surface>
        ) : (
          videos.map((video) => (
            <Surface key={video.id} style={styles.videoCard}>
              <View style={styles.videoHeader}>
                <View style={[styles.platformIcon, { backgroundColor: video.type === 'youtube' ? '#ff000015' : '#e4405f15' }]}>
                  {video.type === 'youtube' ? (
                    <YoutubeIcon size={20} color="#ff0000" />
                  ) : (
                    <InstagramIcon size={20} color="#e4405f" />
                  )}
                </View>
                <View style={styles.videoInfo}>
                  <Text style={styles.videoTitle} numberOfLines={2}>{video.title}</Text>
                  <Text style={styles.videoType} numberOfLines={1}>
                    {video.type === 'youtube' ? 'YouTube Video' : 'Instagram Reels/Post'}
                  </Text>
                </View>
              </View>

              <Divider style={styles.divider} />

              <View style={styles.videoActions}>
                <Button
                  mode="outlined"
                  compact
                  textColor={COLORS.secondary}
                  style={styles.actionBtn}
                  onPress={() => Linking.openURL(video.url)}
                  icon={() => <Play size={14} color={COLORS.secondary} />}
                >
                  Preview
                </Button>
                <Button
                  mode="text"
                  compact
                  textColor={COLORS.danger}
                  style={styles.actionBtn}
                  onPress={() => handleDeleteVideo(video)}
                  icon={() => <Trash2 size={14} color={COLORS.danger} />}
                >
                  Delete
                </Button>
              </View>
            </Surface>
          ))
        )}

      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8fafc' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
    elevation: 2
  },
  backBtn: { width: 40, height: 40, justifyContent: 'center', alignItems: 'center' },
  headerTitle: { fontSize: 18, fontWeight: '800', color: '#0f172a' },
  scrollContent: { padding: 20 },
  formCard: {
    padding: 16,
    borderRadius: 16,
    backgroundColor: '#fff',
    elevation: 2,
    marginBottom: 24,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  sectionLabel: { fontSize: 15, fontWeight: '800', color: '#0f172a', marginBottom: 14 },
  urlRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 10,
  },
  platformBadgeSmall: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: '#f8fafc',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f8fafc',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  statusPillText: { fontSize: 12, fontWeight: '600' },
  input: { backgroundColor: '#fff', marginBottom: 12 },
  addBtn: { marginTop: 4, borderRadius: 12, paddingVertical: 4 },
  sectionTitle: { fontSize: 13, fontWeight: '800', color: '#64748b', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 12 },
  emptyCard: {
    padding: 30,
    borderRadius: 16,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    elevation: 1
  },
  emptyText: { fontSize: 14, fontWeight: '700', color: '#1e293b', marginTop: 12 },
  emptySubText: { fontSize: 12, color: '#64748b', marginTop: 4, textAlign: 'center', lineHeight: 18 },
  videoCard: {
    padding: 14,
    borderRadius: 16,
    backgroundColor: '#fff',
    elevation: 2,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  videoHeader: { flexDirection: 'row', alignItems: 'center' },
  platformIcon: { width: 40, height: 40, borderRadius: 10, justifyContent: 'center', alignItems: 'center' },
  videoInfo: { flex: 1, marginLeft: 12 },
  videoTitle: { fontSize: 14, fontWeight: '700', color: '#1e293b' },
  videoType: { fontSize: 11, color: '#64748b', marginTop: 2, fontWeight: '500' },
  divider: { marginVertical: 10, backgroundColor: '#f1f5f9' },
  videoActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10 },
  actionBtn: { borderRadius: 8 },
});

export default ManageVideos;
