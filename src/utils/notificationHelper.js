import { Platform, NativeModules } from 'react-native';
import Constants from 'expo-constants';

let ExpoNotifications = null;
try {
  if (NativeModules.ExpoTopicSubscriptionModule || NativeModules.ExpoPushTokenManager) {
    ExpoNotifications = require('expo-notifications');
  } else {
    console.log('[notificationHelper] Native modules for expo-notifications not found. Skipping.');
  }
} catch (e) {
  console.log('[notificationHelper] Skipped loading expo-notifications');
}

export const AndroidImportance = ExpoNotifications?.AndroidImportance || {
  UNKNOWN: 0,
  UNSPECIFIED: -1000,
  NONE: 0,
  MIN: 1,
  LOW: 2,
  DEFAULT: 3,
  HIGH: 4,
  MAX: 5,
};

export const AndroidNotificationPriority = ExpoNotifications?.AndroidNotificationPriority || {
  MIN: 'min',
  LOW: 'low',
  DEFAULT: 'default',
  HIGH: 'high',
  MAX: 'max',
};

const Notifications = ExpoNotifications || {
  setNotificationHandler: () => {},
  getPermissionsAsync: async () => ({ status: 'granted' }),
  requestPermissionsAsync: async () => ({ status: 'granted' }),
  getExpoPushTokenAsync: async () => ({ data: null }),
  scheduleNotificationAsync: async () => {},
  setNotificationChannelAsync: async () => {}
};

try {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowAlert: true,
      shouldPlaySound: true,
      shouldSetBadge: true,
    }),
  });
} catch (error) {
  // Silently ignore
}

// ─── ANDROID CHANNELS ──────────────────────────────────────────────────────────
async function setupNotificationChannels() {
  if (Platform.OS !== 'android') return;
  try {
    await Notifications.setNotificationChannelAsync('booking', {
      name: 'Bookings',
      importance: AndroidImportance.MAX,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: '#0ea5e9',
    });
    await Notifications.setNotificationChannelAsync('payment', {
      name: 'Payments',
      importance: AndroidImportance.MAX,
      vibrationPattern: [0, 300, 150, 300],
      lightColor: '#10b981',
    });
  } catch (e) {
    console.warn('[staffNotification] Channel setup error:', e);
  }
}

// ─── PERMISSIONS ───────────────────────────────────────────────────────────────
export async function registerForPushNotificationsAsync() {
  if (Platform.OS === 'web') return null;
  try {
    await setupNotificationChannels();
    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;
    if (existingStatus !== 'granted') {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }
    if (finalStatus !== 'granted') return null;
  } catch (error) {
    console.warn('[staffNotification] Permission error:', error);
  }
}

// ─── INTERNAL FIRE HELPER ──────────────────────────────────────────────────────
async function fire(title, body, channelId = 'booking', data = {}) {
  try {
    await Notifications.scheduleNotificationAsync({
      content: {
        title,
        body,
        sound: true,
        priority: AndroidNotificationPriority.MAX,
        data,
        ...(Platform.OS === 'android' ? { channelId } : {}),
      },
      trigger: null,
    });
  } catch (e) {
    console.warn('[staffNotification] fire error:', e);
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// STAFF APP NOTIFICATIONS
// ─────────────────────────────────────────────────────────────────────────────

/** Walk-in appointment booked */
export async function scheduleWalkInBookingNotification(patientName, doctorName, dateStr, timeSlot) {
  await fire(
    '📋 Walk-in Appointment Booked',
    `${patientName} booked with Dr. ${doctorName} on ${dateStr} at ${timeSlot}.`,
    'booking',
    { type: 'walkin_booking' }
  );
}

/** Walk-in payment collected at reception */
export async function scheduleWalkInPaymentNotification(patientName, amount, method) {
  await fire(
    '💰 Payment Collected',
    `₹${amount} collected from ${patientName} via ${(method || 'cash').toUpperCase()}.`,
    'payment',
    { type: 'walkin_payment' }
  );
}

/** Payment request sent to patient from reception */
export async function schedulePaymentSentToPatientNotification(patientName, amount) {
  await fire(
    '📤 Payment Request Sent',
    `₹${amount} fee request sent to ${patientName}. Waiting for patient to pay via app.`,
    'payment',
    { type: 'payment_request_sent' }
  );
}

/** Patient has paid (detected via QR polling or Firestore update) */
export async function schedulePatientPaidNotification(patientName, amount, method) {
  await fire(
    '✅ Patient Paid',
    `${patientName} paid ₹${amount} via ${(method || 'online').toUpperCase()}. Appointment confirmed!`,
    'payment',
    { type: 'patient_paid' }
  );
}
