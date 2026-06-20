import { db } from '../firebase';
import { collection, addDoc, serverTimestamp, query, where, getDocs } from 'firebase/firestore';

/**
 * Creates a notification in the Firestore database
 * @param {string} userId - The user ID to receive the notification
 * @param {string} title - Notification title
 * @param {string} body - Notification body/message
 * @param {string} type - Notification type (e.g., 'leave_request', 'leave_status')
 * @param {object} metadata - Additional data
 */
export const createNotification = async (userId, title, body, type, metadata = {}) => {
  try {
    await addDoc(collection(db, 'notifications'), {
      userId,
      title,
      body,
      type,
      metadata,
      isRead: false,
      createdAt: serverTimestamp()
    });
  } catch (error) {
    console.error('Error creating notification:', error);
  }
};

/**
 * Sends a notification to all HRs in a specific branch
 */
export const notifyBranchHRs = async (branchId, title, body, type, metadata = {}) => {
  try {
    const q = query(
      collection(db, 'users'),
      where('branchId', '==', branchId),
      where('role', '==', 'hr')
    );
    const hrSnapshot = await getDocs(q);
    
    hrSnapshot.forEach(async (doc) => {
      await createNotification(doc.id, title, body, type, metadata);
    });
  } catch (error) {
    console.error('Error notifying HRs:', error);
  }
};
