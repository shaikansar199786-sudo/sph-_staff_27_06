import React from 'react';
import { View, StyleSheet, ScrollView, TouchableOpacity, Image, RefreshControl, Modal, Dimensions, Alert, Platform, TextInput as RNTextInput, NativeModules, KeyboardAvoidingView, Linking } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Text, Surface, IconButton, ActivityIndicator, Avatar, Chip, Button, TextInput, Menu as PaperMenu } from 'react-native-paper';
import { useAuth } from '../context/AuthContext';
import { auth } from '../firebase';
import { Clock, IndianRupee, FileCheck, MapPin, CheckCircle2, AlertCircle, LogOut, Users, Calendar, UserPlus, ChevronRight, ChevronLeft, Stethoscope, User, PlusCircle, ArrowRight, Clipboard, RefreshCw, Home, CalendarPlus, Fingerprint, Play, Eye, Menu, Package, FileText, Bell, CreditCard, Trash2, CalendarClock, X, Phone, MessageCircle, Target, Video, ChevronDown, CalendarDays, XCircle, Coins, Pill, ArrowUp, ArrowDown, Image as ImageIcon } from 'lucide-react-native';
import Svg, { Path } from 'react-native-svg';

const WhatsAppIcon = ({ size = 16, color = '#25d366' }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill={color}>
    <Path d="M12.031 2C6.49 2 2 6.49 2 12.03c0 1.768.46 3.491 1.335 5.015L2 22l5.13-1.348a9.98 9.98 0 0 0 4.901 1.28c5.54 0 10.03-4.49 10.03-10.03C22.062 6.49 17.571 2 12.031 2zm6.182 14.18c-.272.766-1.356 1.394-1.922 1.49-.49.082-.99.04-2.884-.716-2.42-.968-3.958-3.414-4.08-3.576-.118-.162-.962-1.282-.962-2.444 0-1.162.612-1.73.83-1.964.218-.236.478-.294.636-.294.158 0 .316.002.454.008.146.006.342-.056.536.41.2.48.682 1.662.742 1.782.06.12.1.258.02.418-.08.16-.178.272-.294.408-.118.136-.248.304-.354.408-.12.118-.244.246-.104.484.14.238.622 1.026 1.334 1.66.92.818 1.694 1.07 1.932 1.19.238.12.378.102.518-.058.14-.16.6-1.012.76-1.356.16-.344.318-.288.536-.208.218.08 1.382.652 1.62.77.238.118.396.176.456.276.06.1.06.58-.212 1.346z" />
  </Svg>
);
import { collection, addDoc, serverTimestamp, query, where, orderBy, limit, getDocs, getDoc, doc, updateDoc, onSnapshot, deleteDoc, increment } from 'firebase/firestore';
import { db } from '../firebase';
import * as Location from 'expo-location';
import DateTimePicker from '@react-native-community/datetimepicker';
import RazorpayCheckout from 'react-native-razorpay';
import {
  schedulePaymentSentToPatientNotification,
  schedulePatientPaidNotification,
  scheduleWalkInPaymentNotification,
  registerForPushNotificationsAsync
} from '../utils/notificationHelper';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import * as FileSystem from 'expo-file-system/legacy';
import { APP_ICON_BASE64 } from './reception/MedicineFormEditor';


// Configure your Razorpay Keys here for direct walk-in payments:
const RAZORPAY_KEY_ID = 'rzp_test_SvVDajnY9Rt7H3';
const RAZORPAY_KEY_SECRET = '29fAlDTfkRnB00t2FKv5GAlK';


const { width: SCREEN_W, height: SCREEN_H } = Dimensions.get('window');

const COLORS = {
  primary: '#a8ce3a',
  secondary: '#258ec8',
  accent: '#a8ce3a',
  text: '#1e293b',
  muted: '#64748b',
  background: '#f8fafc',
  white: '#ffffff',
  danger: '#ef4444',
  success: '#4ade80',
  border: '#e2e8f0',
};

const normalizeDoctorName = (name) => {
  if (!name) return '';
  return name
    .toLowerCase()
    .replace(/^dr\.\s*/i, '')
    .replace(/^dr\s*/i, '')
    .replace(/\./g, '')
    .replace(/\s+/g, '')
    .trim();
};

const getCanonicalBranchName = (name) => {
  if (!name) return '';
  const normalized = name.toLowerCase().replace(/\s+/g, ' ').trim();
  if (normalized.includes('kphb')) return 'KPHB Branch';
  if (normalized.includes('madhapur')) return 'Madhapur Branch';
  if (normalized.includes('chandnagar') || normalized.includes('chandanagar') || normalized.includes('chanda nagar')) return 'Chandanagar Branch';
  if (normalized.includes('kukatpally')) return 'Kukatpally Branch';
  if (normalized.includes('dilsukhnagar') || normalized.includes('dilshuknagar') || normalized.includes('dsnr')) return 'Dilshuknagar Branch';
  if (normalized.includes('nallagandla')) return 'Nallagandla Branch';
  return name.replace(/\b[a-z]/g, (char) => char.toUpperCase()).replace(/\s+/g, ' ').trim();
};

const getDoctorQueryNames = (name) => {
  if (!name) return [''];
  const clean = name.replace(/^dr\.\s*/i, '').replace(/^dr\s*/i, '').trim();
  const noPeriods = clean.replace(/\./g, '').trim();
  const withPeriodSpace = clean.replace(/\b([A-Z])\b/gi, '$1.').trim();

  const bases = [clean, noPeriods, withPeriodSpace];
  const variations = new Set();
  bases.forEach(b => {
    variations.add(b);
    variations.add(`Dr. ${b}`);
    variations.add(`Dr.${b}`);
    variations.add(b.toLowerCase());
    variations.add(`dr. ${b.toLowerCase()}`);
  });
  return Array.from(variations);
};

const generateReceiptHtml = (appt) => {
  const isSplit = appt.paymentMethod === 'split' || !!appt.paymentSplitDetails;

  let paymentBreakdownRows = '';
  let totalAmount = Number(appt.paymentAmount || appt.amount || appt.requestedAmount || 600);

  if (appt.itemsPaid) {
    const items = appt.itemsPaid;
    if (items.consultation && Number(items.consultation) > 0) {
      paymentBreakdownRows += `
        <tr>
          <td style="padding:10px; border-bottom:1px solid #e2e8f0; font-size:13px; color:#475569;">Consultation Fee</td>
          <td style="padding:10px; border-bottom:1px solid #e2e8f0; font-size:13px; color:#1e293b; text-align:right;">₹${Number(items.consultation).toFixed(2)}</td>
        </tr>
      `;
    }
    if (items.medicine && Number(items.medicine) > 0) {
      paymentBreakdownRows += `
        <tr>
          <td style="padding:10px; border-bottom:1px solid #e2e8f0; font-size:13px; color:#475569;">Medicine Fee</td>
          <td style="padding:10px; border-bottom:1px solid #e2e8f0; font-size:13px; color:#1e293b; text-align:right;">₹${Number(items.medicine).toFixed(2)}</td>
        </tr>
      `;
    }
    if (items.dietPlan && Number(items.dietPlan) > 0) {
      paymentBreakdownRows += `
        <tr>
          <td style="padding:10px; border-bottom:1px solid #e2e8f0; font-size:13px; color:#475569;">Diet Plan Fee</td>
          <td style="padding:10px; border-bottom:1px solid #e2e8f0; font-size:13px; color:#1e293b; text-align:right;">₹${Number(items.dietPlan).toFixed(2)}</td>
        </tr>
      `;
    }
    if (items.otherFees && Array.isArray(items.otherFees)) {
      items.otherFees.forEach((fee, idx) => {
        if (Number(fee.amount) > 0) {
          const title = fee.note ? `Other Fee (${fee.note})` : `Other Fee ${idx + 1}`;
          paymentBreakdownRows += `
            <tr>
              <td style="padding:10px; border-bottom:1px solid #e2e8f0; font-size:13px; color:#475569;">${title}</td>
              <td style="padding:10px; border-bottom:1px solid #e2e8f0; font-size:13px; color:#1e293b; text-align:right;">₹${Number(fee.amount).toFixed(2)}</td>
            </tr>
          `;
        }
      });
    }
  }

  if (isSplit) {
    let splitDetails = appt.paymentSplitDetails || {};
    const methods = Object.keys(splitDetails);
    if (methods.length > 0) {
      paymentBreakdownRows += methods.map(method => `
        <tr>
          <td style="padding:10px; border-bottom:1px solid #e2e8f0; font-size:13px; color:#475569; font-weight:bold; text-transform:capitalize;">Split Collection (${method.toUpperCase()})</td>
          <td style="padding:10px; border-bottom:1px solid #e2e8f0; font-size:13px; color:#1e293b; text-align:right; font-weight:700;">₹${Number(splitDetails[method]).toFixed(2)}</td>
        </tr>
      `).join('');
      totalAmount = methods.reduce((sum, m) => sum + Number(splitDetails[m]), 0);
    } else {
      paymentBreakdownRows += `
        <tr>
          <td style="padding:10px; border-bottom:1px solid #e2e8f0; font-size:13px; color:#475569; font-weight:bold;">Split Collection</td>
          <td style="padding:10px; border-bottom:1px solid #e2e8f0; font-size:13px; color:#1e293b; text-align:right; font-weight:700;">₹${totalAmount.toFixed(2)}</td>
        </tr>
      `;
    }
  } else {
    const methodStr = (appt.paymentMethod || appt.method || 'cash').toUpperCase();
    paymentBreakdownRows += `
      <tr>
        <td style="padding:10px; border-bottom:1px solid #e2e8f0; font-size:13px; color:#475569; font-weight:bold;">Payment Mode (${methodStr})</td>
        <td style="padding:10px; border-bottom:1px solid #e2e8f0; font-size:13px; color:#1e293b; text-align:right; font-weight:700;">₹${totalAmount.toFixed(2)}</td>
      </tr>
    `;
  }

  const patientName = appt.fullName || appt.patientName || 'Patient';
  const cleanPhone = (appt.phone || '').replace(/\D/g, '').slice(-10);
  const transactionId = appt.paymentId || 'TXN_' + Math.random().toString(36).substring(2, 10).toUpperCase();

  let paidAtStr = 'N/A';
  if (appt.paymentCollectedAt) {
    try {
      paidAtStr = typeof appt.paymentCollectedAt === 'string'
        ? new Date(appt.paymentCollectedAt).toLocaleString('en-GB')
        : new Date(appt.paymentCollectedAt.seconds * 1000).toLocaleString('en-GB');
    } catch (e) {
      paidAtStr = new Date().toLocaleString('en-GB');
    }
  } else {
    paidAtStr = new Date().toLocaleString('en-GB');
  }

  const doctorName = appt.doctor || appt.doctorName || 'Consultant';
  const branchName = getCanonicalBranchName(appt.branchName || appt.branchId) || 'Clinic Branch';
  const apptDateStr = appt.appointmentDate || appt.dateString || appt.date || new Date().toLocaleDateString('en-GB');
  const apptTimeStr = appt.appointmentTime || appt.timeSlot || 'N/A';
  const specialtyStr = appt.specialty || 'General Homeopathy';

  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8"/>
  <style>
    * { margin:0; padding:0; box-sizing:border-box; }
    body { font-family: Arial, sans-serif; background:#fff; padding: 20px; }
    .receipt-container {
      width:520px;
      margin:0 auto;
      border:2px solid #298FCA;
      border-radius:12px;
      padding: 24px;
      position: relative;
    }
    .header {
      display:flex;
      justify-content:space-between;
      align-items:center;
      border-bottom:3px solid #298FCA;
      padding-bottom:14px;
    }
    .clinic-logo-text { font-size:24px; font-weight:900; color:#298FCA; letter-spacing:1px; }
    .clinic-tagline { font-size:9px; color:#64748b; margin-top:2px; letter-spacing:1px; font-weight:700; }
    .receipt-title {
      text-align:center;
      font-size:18px;
      font-weight:900;
      color:#1e293b;
      letter-spacing:2px;
      margin: 15px 0;
      text-transform: uppercase;
    }
    .meta-section {
      display: flex;
      justify-content: space-between;
      margin-bottom: 20px;
      background: #f8fafc;
      padding: 12px;
      border-radius: 8px;
      border: 1px solid #e2e8f0;
    }
    .meta-col { flex: 1; }
    .meta-label { font-size: 10px; color: #64748b; text-transform: uppercase; font-weight: 800; }
    .meta-value { font-size: 12px; color: #1e293b; font-weight: 700; margin-top: 2px; }
    .details-table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 25px;
    }
    .details-table th {
      background: #298FCA;
      color: #fff;
      text-align: left;
      padding: 10px;
      font-size: 12px;
      font-weight: 800;
      text-transform: uppercase;
    }
    .details-table td {
      padding: 12px 10px;
      border-bottom: 1px solid #e2e8f0;
      font-size: 13px;
    }
    .amount-box {
      background: #f0fdf4;
      border: 1.5px dashed #22c55e;
      border-radius: 8px;
      padding: 14px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 25px;
    }
    .amount-title { font-size: 14px; font-weight: 800; color: #166534; }
    .amount-val { font-size: 18px; font-weight: 900; color: #166534; }
    .paid-stamp {
      border: 3px solid #22c55e;
      color: #22c55e;
      font-size: 14px;
      font-weight: 900;
      padding: 4px 10px;
      border-radius: 4px;
      text-transform: uppercase;
      transform: rotate(-5deg);
      display: inline-block;
    }
    .footer {
      border-top: 2px solid #e2e8f0;
      padding-top: 15px;
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    .footer-left { font-size: 10px; color: #64748b; line-height: 1.5; }
    .footer-right { text-align: right; font-size: 10px; color: #64748b; line-height: 1.5; }
    .branch-highlight { color: #298FCA; font-weight: 800; }
  </style>
</head>
<body>
  <div class="receipt-container">
    <div class="header">
        <div style="display: flex; align-items: center; gap: 12px;">
          <img src="data:image/png;base64,${APP_ICON_BASE64}" style="height: 50px; width: auto; border-radius: 6px;" />
          <div class="clinic-logo-text" style="font-size: 20px;">SPIRITUAL HOMEOPATHY</div>
        </div>
        <div style="text-align: right;">
          <div class="clinic-tagline">WWW.SPIRITUALHOMEO.COM</div>
        </div>
      </div>
      <div class="receipt-title">Payment Receipt</div>
    
    <div class="meta-section">
      <div class="meta-col">
        <div class="meta-label">Patient Name</div>
        <div class="meta-value">${patientName}</div>
        <div style="font-size: 11px; color:#475569; margin-top: 2px;">+91 ${cleanPhone || 'N/A'}</div>
      </div>
      <div class="meta-col" style="text-align: right;">
        <div class="meta-label">Receipt Date</div>
        <div class="meta-value">${new Date().toLocaleDateString('en-GB')}</div>
        <div style="font-size: 11px; color:#475569; margin-top: 2px;">TXN: ${transactionId}</div>
      </div>
    </div>

    <table class="details-table">
      <thead>
        <tr>
          <th>Consultation Details</th>
          <th style="text-align: right;">Information</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td style="font-weight: 700; color: #1e293b;">Doctor Name</td>
          <td style="text-align: right; color: #475569;">Dr. ${doctorName}</td>
        </tr>
        <tr>
          <td style="font-weight: 700; color: #1e293b;">Specialty / Subject</td>
          <td style="text-align: right; color: #475569;">${specialtyStr}</td>
        </tr>
        <tr>
          <td style="font-weight: 700; color: #1e293b;">Appointment Schedule</td>
          <td style="text-align: right; color: #475569;">${apptDateStr} at ${apptTimeStr}</td>
        </tr>
        <tr>
          <td style="font-weight: 700; color: #1e293b;">Payment Method</td>
          <td style="text-align: right; color: #475569; text-transform: uppercase;">${(appt.paymentMethod || appt.method || 'online').toUpperCase()}</td>
        </tr>
        ${paymentBreakdownRows}
        <tr>
          <td style="font-weight: 700; color: #1e293b;">Transaction Timestamp</td>
          <td style="text-align: right; color: #475569;">${paidAtStr}</td>
        </tr>
      </tbody>
    </table>

    <div class="amount-box">
      <div>
        <div class="paid-stamp">PAID ✓</div>
      </div>
      <div style="text-align: right;">
        <div class="amount-title">Total Amount Paid</div>
        <div class="amount-val">₹${totalAmount.toFixed(2)}</div>
      </div>
    </div>

    <div class="footer">
      <div class="footer-left">
        <div>☎ <span style="font-weight: 800; color: #1e293b;">9030 176 176</span></div>
        <div>✉ support@spiritualhomeo.com</div>
      </div>
      <div class="footer-right">
        <div>Branch: <span class="branch-highlight">${branchName}</span></div>
        <div>www.spiritualhomeo.com</div>
      </div>
    </div>
  </div>
</body>
</html>
`;
};

const Dashboard = ({ navigation, setActiveTab }) => {
  const { userData, loading: authLoading } = useAuth();
  const isEmailLogin = auth.currentUser?.email && !auth.currentUser.email.startsWith('dummyphone_');
  const [loggingOut, setLoggingOut] = React.useState(false);
  const [punching, setPunching] = React.useState(false);
  const [punchStatus, setPunchStatus] = React.useState(null); // 'login' or 'logout'
  const [lastActionTime, setLastActionTime] = React.useState(null);
  const [locationError, setLocationError] = React.useState(null);
  const [drawerVisible, setDrawerVisible] = React.useState(false);

  // Receptionist-specific states
  const [todayPatients, setTodayPatients] = React.useState([]);
  const [patientsLoading, setPatientsLoading] = React.useState(false);
  const [refreshing, setRefreshing] = React.useState(false);
  const [monthlyTarget, setMonthlyTarget] = React.useState(null);
  const [targetReached, setTargetReached] = React.useState(0);



  // Quick Payment states
  const [paymentModalVisible, setPaymentModalVisible] = React.useState(false);
  const [selectedPatientForPayment, setSelectedPatientForPayment] = React.useState(null);
  const [paymentMethod, setPaymentMethod] = React.useState('cash');
  const [unlockRequest, setUnlockRequest] = React.useState(null);
  const [requestingUnlock, setRequestingUnlock] = React.useState(false);
  const [feeAmount, setFeeAmount] = React.useState(600);

  // Itemized billing states
  const [includeConsultation, setIncludeConsultation] = React.useState(true);
  const [consultationFee, setConsultationFee] = React.useState(500);
  const [includeMedicine, setIncludeMedicine] = React.useState(false);
  const [medicineFee, setMedicineFee] = React.useState(0);
  const [includeMedicineOnly, setIncludeMedicineOnly] = React.useState(false);
  const [medicineOnlyFee, setMedicineOnlyFee] = React.useState(0);
  const [includeDiet, setIncludeDiet] = React.useState(false);
  const [dietFee, setDietFee] = React.useState(0);
  const [activeDietPlanId, setActiveDietPlanId] = React.useState(null);
  const [otherFees, setOtherFees] = React.useState([{ note: '', amount: 0 }]);
  const [payLaterAmount, setPayLaterAmount] = React.useState('');

  // Unified counter & split payment states
  const [onlinePaymentTab, setOnlinePaymentTab] = React.useState('counter'); // 'app' or 'counter'
  const [splitMethod1, setSplitMethod1] = React.useState('cash');
  const [splitAmount1, setSplitAmount1] = React.useState('');
  const [splitMethod2, setSplitMethod2] = React.useState('upi');
  const [splitAmount2, setSplitAmount2] = React.useState('');

  React.useEffect(() => {
    if (paymentModalVisible && selectedPatientForPayment) {
      setSplitMethod1('cash');
      setSplitAmount1('');
      setSplitMethod2('upi');
      setSplitAmount2('');
      setOnlinePaymentTab('counter');
      if (selectedPatientForPayment.medicines && selectedPatientForPayment.medicines.length > 0) {
        setMedicines(selectedPatientForPayment.medicines);
      } else {
        setMedicines([]);
      }
      if (selectedPatientForPayment.prescriptionDuration) {
        setPrescriptionDuration(selectedPatientForPayment.prescriptionDuration);
      } else {
        setPrescriptionDuration('1 Month');
      }
    }
  }, [paymentModalVisible, selectedPatientForPayment]);

  const [medicines, setMedicines] = React.useState([]);
  const [prescriptionDuration, setPrescriptionDuration] = React.useState('1 Month');
  const [openDurationMenuIndex, setOpenDurationMenuIndex] = React.useState(null);
  const [openTypeMenuIndex, setOpenTypeMenuIndex] = React.useState(null);
  const [openTimingMenuIndex, setOpenTimingMenuIndex] = React.useState(null);

  const handleAddMedicineRow = () => {
    setMedicines([...medicines, { name: '', type: 'Tablet', dosage: '1-0-1 (Morning, Night)' }]);
  };

  const handleRemoveMedicineRow = (index) => {
    const updated = [...medicines];
    updated.splice(index, 1);
    setMedicines(updated);
  };

  const handleMedicineChange = (index, field, value) => {
    const updated = [...medicines];
    updated[index][field] = value;
    setMedicines(updated);
  };

  // Reactive Effect to recalculate feeAmount
  React.useEffect(() => {
    if (selectedPatientForPayment) {
      const totalOther = otherFees.reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
      const subTotal = (includeConsultation ? Number(consultationFee || 0) : 0) +
        (includeMedicine ? Number(medicineFee || 0) : 0) +
        (includeMedicineOnly ? Number(medicineOnlyFee || 0) : 0) +
        (includeDiet ? Number(dietFee || 0) : 0) +
        totalOther;
      const previousPending = Number(selectedPatientForPayment.pendingAmount) || 0;
      const total = subTotal + previousPending - Number(payLaterAmount || 0);
      setFeeAmount(total > 0 ? total : 0);
    }
  }, [includeConsultation, consultationFee, includeMedicine, medicineFee, includeMedicineOnly, medicineOnlyFee, includeDiet, dietFee, otherFees, payLaterAmount, selectedPatientForPayment]);

  // Realtime listener for checkout unlock requests in Dashboard
  React.useEffect(() => {
    if (!selectedPatientForPayment?.id) {
      setUnlockRequest(null);
      return;
    }
    const qUnlock = query(
      collection(db, 'checkout_unlock_requests'),
      where('billId', '==', selectedPatientForPayment.id)
    );
    const unsubUnlock = onSnapshot(qUnlock, (snap) => {
      if (!snap.empty) {
        const list = [];
        snap.forEach(d => list.push({ id: d.id, ...d.data() }));
        list.sort((a, b) => {
          const tA = a.createdAt?.toDate?.() || new Date(a.createdAt || 0);
          const tB = b.createdAt?.toDate?.() || new Date(b.createdAt || 0);
          return tB - tA;
        });
        setUnlockRequest(list[0]);
      } else {
        setUnlockRequest(null);
      }
    });
    return () => {
      if (unsubUnlock) unsubUnlock();
    };
  }, [selectedPatientForPayment?.id]);

  // Razorpay states (for walk-in payments only)
  const [razorpayQrCode, setRazorpayQrCode] = React.useState(null);
  const [loadingQr, setLoadingQr] = React.useState(false);
  const [processingRzp, setProcessingRzp] = React.useState(false);
  const pollingRef = React.useRef(null);
  const razorpayAuthRef = React.useRef('');

  // Payment confirmation screen state
  const [payConfirmData, setPayConfirmData] = React.useState(null); // {amount, method, patientName, paymentId}
  const [payConfirmVisible, setPayConfirmVisible] = React.useState(false);

  // Helper: base64 encode for Razorpay Basic Auth
  const base64Encode = (str) => {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
    let out = '', i = 0;
    const len = str.length;
    while (i < len) {
      const c1 = str.charCodeAt(i++) & 0xff;
      if (i === len) { out += chars.charAt(c1 >> 2) + chars.charAt((c1 & 0x3) << 4) + '=='; break; }
      const c2 = str.charCodeAt(i++);
      if (i === len) { out += chars.charAt(c1 >> 2) + chars.charAt(((c1 & 0x3) << 4) | ((c2 & 0xF0) >> 4)) + chars.charAt((c2 & 0xF) << 2) + '='; break; }
      const c3 = str.charCodeAt(i++);
      out += chars.charAt(c1 >> 2) + chars.charAt(((c1 & 0x3) << 4) | ((c2 & 0xF0) >> 4)) + chars.charAt(((c2 & 0xF) << 2) | ((c3 & 0xC0) >> 6)) + chars.charAt(c3 & 0x3F);
    }
    return out;
  };

  const handleShareReceiptPDF = async (appt) => {
    if (!appt) return;
    let html = '';
    try {
      html = generateReceiptHtml(appt);
      const { uri } = await Print.printToFileAsync({ html, base64: false });

      // Copy to cache directory root to allow Android sharing permissions
      const patientName = appt.fullName || appt.patientName || 'Patient';
      const cleanPatientName = patientName.replace(/[^a-zA-Z0-9]/g, '_');
      const shareableUri = FileSystem.cacheDirectory + `Receipt_${cleanPatientName}.pdf`;
      await FileSystem.copyAsync({
        from: uri,
        to: shareableUri
      });

      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(shareableUri, {
          mimeType: 'application/pdf',
          dialogTitle: `Receipt – ${patientName}`,
          UTI: 'com.adobe.pdf',
        });
      } else {
        Alert.alert('Saved', `PDF saved at: ${shareableUri}`);
      }
    } catch (err) {
      const errMsg = err?.message || String(err);
      // Silently ignore user-initiated dismissals
      if (
        errMsg.toLowerCase().includes('cancel') ||
        errMsg.toLowerCase().includes('reject') ||
        errMsg.toLowerCase().includes('dismiss') ||
        errMsg.toLowerCase().includes('processing')
      ) {
        return;
      }
      // Android file permission restriction: fall back to Print/Save PDF or WhatsApp
      if (
        errMsg.toLowerCase().includes('not allowed') ||
        errMsg.toLowerCase().includes('given url') ||
        errMsg.toLowerCase().includes('file under')
      ) {
        try {
          await Print.printAsync({ html });
          return;
        } catch (printErr) {
          console.warn('[Dashboard] Print fallback failed, falling back to WhatsApp:', printErr);
        }
        handleShareReceiptWhatsApp(appt);
        return;
      }
      console.error('PDF error:', err);
      const phone = appt.phone || '';
      const cleanPhone = phone.replace(/\D/g, '').slice(-10);
      if (cleanPhone.length === 10) {
        Alert.alert(
          'Sharing Limit',
          'Your device does not support direct PDF sharing. Prefilled text receipt will be shared via WhatsApp instead.',
          [
            { text: 'Cancel', style: 'cancel' },
            {
              text: 'Open WhatsApp',
              onPress: () => handleShareReceiptWhatsApp(appt)
            }
          ]
        );
      } else {
        Alert.alert('Error', 'Could not generate or share receipt PDF. Please try again.');
      }
    }
  };

  const handleShareReceiptWhatsApp = (appt) => {
    if (!appt) return;
    let phone = appt.phone || '';
    const cleanPhone = phone.replace(/\D/g, '').slice(-10);
    if (cleanPhone.length !== 10) {
      Alert.alert('Phone Required', 'No valid 10-digit phone number found for this record.');
      return;
    }

    const patientName = appt.fullName || appt.patientName || 'Patient';
    const doctorName = appt.doctor || appt.doctorName || 'General Doctor';
    const apptDate = appt.appointmentDate || appt.dateString || appt.date || new Date().toLocaleDateString('en-GB');
    const timeSlot = appt.appointmentTime || appt.timeSlot || 'N/A';
    const amountPaid = appt.paymentAmount || appt.amount || appt.requestedAmount || 600;
    const paymentMethod = (appt.paymentMethod || appt.method || 'cash').toUpperCase();
    const txnId = appt.paymentId || 'N/A';
    const branchName = getCanonicalBranchName(appt.branchName || userData?.branchName || 'Clinic');

    const message = `*SPIRITUAL HOMEOPATHY - PAYMENT RECEIPT*

Dear *${patientName}*,

Your payment has been successfully received. Thank you!

*Receipt Details:*
• *Patient Name:* ${patientName}
• *Phone:* +91 ${cleanPhone}
• *Doctor:* Dr. ${doctorName}
• *Branch:* ${branchName}
• *Appointment:* ${apptDate} (${timeSlot})
• *Total Fee:* ₹${amountPaid}
• *Payment Method:* ${paymentMethod}
• *Transaction ID:* ${txnId}
• *Payment Status:* PAID ✓

For queries, contact support at 9030 176 176 or visit www.spiritualhomeo.com`;

    const url = `whatsapp://send?phone=91${cleanPhone}&text=${encodeURIComponent(message)}`;
    Linking.canOpenURL(url).then(supported => {
      if (supported) {
        Linking.openURL(url);
      } else {
        Linking.openURL(`https://api.whatsapp.com/send?phone=91${cleanPhone}&text=${encodeURIComponent(message)}`);
      }
    }).catch(err => {
      Linking.openURL(`https://api.whatsapp.com/send?phone=91${cleanPhone}&text=${encodeURIComponent(message)}`);
    });
  };


  const generateRazorpayQR = async () => {
    if (loadingQr) return;
    setLoadingQr(true);
    setRazorpayQrCode(null);
    if (pollingRef.current) { clearInterval(pollingRef.current); pollingRef.current = null; }

    try {
      const authHeader = 'Basic ' + base64Encode(RAZORPAY_KEY_ID + ':' + RAZORPAY_KEY_SECRET);
      razorpayAuthRef.current = authHeader;

      const response = await fetch('https://api.razorpay.com/v1/qr_codes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': authHeader },
        body: JSON.stringify({
          type: 'upi_qr',
          name: 'Spiritual Homeopathy Clinic',
          usage: 'single_use',
          fixed_amount: true,
          amount: Math.round(Number(feeAmount) * 100),
          description: `Consultation fee for ${selectedPatientForPayment?.fullName || selectedPatientForPayment?.patientName || 'Walk-in Patient'}`
        })
      });

      const qrData = await response.json();

      if (qrData && qrData.id) {
        setRazorpayQrCode(qrData);

        // Poll every 4 seconds for payment confirmation
        pollingRef.current = setInterval(async () => {
          try {
            const checkRes = await fetch(`https://api.razorpay.com/v1/qr_codes/${qrData.id}/payments`, {
              headers: { 'Authorization': authHeader }
            });
            const payData = await checkRes.json();
            if (payData?.items?.length > 0) {
              const paid = payData.items.find(item => item.status === 'captured' || item.status === 'authorized');
              if (paid) {
                clearInterval(pollingRef.current);
                pollingRef.current = null;
                handleQuickPayment(paid.id, true); // true = is QR/UPI payment, confirmed
              }
            }
          } catch (pollErr) {
            console.warn('QR Poll Error:', pollErr);
          }
        }, 4000);
      } else {
        Alert.alert('QR Error', qrData?.error?.description || 'Failed to generate Razorpay QR. Try again.');
      }
    } catch (e) {
      Alert.alert('Network Error', 'Could not connect to Razorpay. Check internet connection.');
      console.error('Razorpay QR Error:', e);
    } finally {
      setLoadingQr(false);
    }
  };

  const stopPolling = () => {
    if (pollingRef.current) { clearInterval(pollingRef.current); pollingRef.current = null; }
    setRazorpayQrCode(null);
  };

  React.useEffect(() => {
    return () => stopPolling();
  }, []);

  // Fetch monthly target for receptionist
  const fetchMonthlyTarget = React.useCallback(() => {
    if (!userData?.branchId || userData?.role !== 'receptionist') return;

    try {
      const today = new Date();
      const monthKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`;

      const targetsRef = collection(db, 'monthly_targets');
      const qTarget = query(targetsRef, where('month', '==', monthKey), where('branchId', '==', userData.branchId));

      const unsubscribeTarget = onSnapshot(qTarget, (snapshot) => {
        if (!snapshot.empty) {
          const targetData = snapshot.docs[0].data();
          setMonthlyTarget(targetData.target);
        } else {
          setMonthlyTarget(null);
        }
      }, (error) => {
        console.error('Error fetching monthly target:', error);
      });

      const firstDay = new Date(today.getFullYear(), today.getMonth(), 1);
      const lastDay = new Date(today.getFullYear(), today.getMonth() + 1, 0, 23, 59, 59);

      const transRef = collection(db, 'transactions');
      const qTrans = query(
        transRef,
        where('branchId', '==', userData.branchId)
      );

      const unsubscribeTrans = onSnapshot(qTrans, (snapshot) => {
        let totalRevenue = 0;
        snapshot.forEach(doc => {
          const data = doc.data();
          if (data.timestamp) {
            let docDate;
            if (data.timestamp.toDate) {
              docDate = data.timestamp.toDate();
            } else if (data.timestamp.seconds) {
              docDate = new Date(data.timestamp.seconds * 1000);
            } else {
              docDate = new Date(data.timestamp);
            }
            if (docDate >= firstDay && docDate <= lastDay) {
              totalRevenue += Number(data.amount) || 0;
            }
          }
        });
        setTargetReached(totalRevenue);
      }, (error) => {
        console.error('Error fetching transactions for target:', error);
      });

      return () => {
        unsubscribeTarget();
        unsubscribeTrans();
      };
    } catch (error) {
      console.error('Error setting up monthly target listener:', error);
    }
  }, [userData?.branchId, userData?.role]);

  const [activePackageMobiles, setActivePackageMobiles] = React.useState(new Set());

  // Dashboard Date Filter
  const [dashboardDate, setDashboardDate] = React.useState(new Date());
  const [showDashboardDatePicker, setShowDashboardDatePicker] = React.useState(false);
  const [dashSelectedBranch, setDashSelectedBranch] = React.useState('All Branches');

  const normalizeBranchName = (name) => {
    if (!name) return 'Unknown';
    const lower = name.toLowerCase();
    if (lower.includes('kphb')) return 'KPHB';
    if (lower.includes('chnr') || lower.includes('chandanagar') || lower.includes('chandnagar')) return 'Chandanagar';
    if (lower.includes('dsnr') || lower.includes('dilsukh') || lower.includes('dilshuk')) return 'Dilsukhnagar';
    if (lower.includes('nallagandla')) return 'Nallagandla';
    return name.trim();
  };

  // My Applied Leaves States
  const [myLeaves, setMyLeaves] = React.useState([]);
  const [totalAppliedLeaves, setTotalAppliedLeaves] = React.useState(0);

  // HR Branch Analytics states
  const [hrBranches, setHrBranches] = React.useState([]);
  const [hrSelectedBranchId, setHrSelectedBranchId] = React.useState('ALL');
  const [hrSelectedDate, setHrSelectedDate] = React.useState(new Date());
  const [showHRDatePicker, setShowHRDatePicker] = React.useState(false);
  const [showHRBranchModal, setShowHRBranchModal] = React.useState(false);
  const [hrTransactions, setHrTransactions] = React.useState([]);
  const [hrAppointments, setHrAppointments] = React.useState([]);
  const [hrPatients, setHrPatients] = React.useState([]);
  const [hrAnalyticsLoading, setHrAnalyticsLoading] = React.useState(false);

  React.useEffect(() => {
    const q = query(collection(db, 'package_members'));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const mobiles = new Set();
      const today = new Date().toISOString().split('T')[0];
      snapshot.forEach(doc => {
        const data = doc.data();
        if (today >= data.startDate && today <= data.endDate) {
          mobiles.add(data.patientMobile);
        }
      });
      setActivePackageMobiles(mobiles);
    }, (error) => {
      console.error("Error listening to package members in dashboard: ", error);
    });

    return () => unsubscribe();
  }, []);

  React.useEffect(() => {
    if (!selectedPatientForPayment) return;

    const fetchDoctorFee = async () => {
      try {
        const docName = selectedPatientForPayment.doctor || selectedPatientForPayment.doctorName || '';
        if (!docName) return;

        const cleanDocName = docName.replace('Dr. ', '').trim();
        const docWithPrefix = docName.startsWith('Dr. ') ? docName : `Dr. ${docName}`;

        const q = query(
          collection(db, 'users'),
          where('role', '==', 'doctor'),
          where('name', 'in', [docWithPrefix, cleanDocName, docName])
        );
        const snap = await getDocs(q);
        if (!snap.empty) {
          const docData = snap.docs[0].data();
          if (docData.consultationFee !== undefined && docData.consultationFee !== null) {
            setConsultationFee(Number(docData.consultationFee));
            return;
          }
        }

        const settingsRef = doc(db, 'settings', 'global');
        const settingsSnap = await getDoc(settingsRef);
        if (settingsSnap.exists() && settingsSnap.data().consultationFee) {
          setConsultationFee(Number(settingsSnap.data().consultationFee));
        } else {
          setConsultationFee(600);
        }
      } catch (e) {
        console.error("Error fetching doctor fee for payment modal:", e);
      }
    };

    const patientFee = Number(selectedPatientForPayment.paymentAmount) || Number(selectedPatientForPayment.requestedAmount) || Number(selectedPatientForPayment.amountRequested) || Number(selectedPatientForPayment.consultationFee);
    if (patientFee) {
      setConsultationFee(patientFee);
    } else {
      fetchDoctorFee();
    }
  }, [selectedPatientForPayment]);

  React.useEffect(() => {
    const fetchGlobalSettings = async () => {
      try {
        const settingsRef = doc(db, 'settings', 'global');
        const settingsSnap = await getDoc(settingsRef);
        if (settingsSnap.exists()) {
          const data = settingsSnap.data();
          if (data.consultationFee && !selectedPatientForPayment) {
            setConsultationFee(data.consultationFee);
          }
        }
      } catch (e) {
        console.error("Error fetching global fee settings:", e);
      }
    };
    fetchGlobalSettings();
  }, [selectedPatientForPayment]);

  const [monthlyMetrics, setMonthlyMetrics] = React.useState({
    present: 0,
    late: 0,
    halfDay: 0,
    permissions: 0,
    absent: 0,
    totalWorkingDays: 0
  });

  const fetchMonthlyMetrics = React.useCallback(async () => {
    const uid = auth.currentUser?.uid || userData?.uid;
    if (!uid) return;
    if (userData?.role === 'doctor') return;

    try {
      const today = new Date();
      const targetYear = today.getFullYear();
      const targetMonth = today.getMonth();

      const logsQ = query(
        collection(db, 'activity_logs'),
        where('userId', '==', uid)
      );
      const logsSnap = await getDocs(logsQ);
      const userLogs = [];
      logsSnap.forEach(d => {
        const log = d.data();
        if (log.timestamp) {
          const logDate = log.timestamp.toDate ? log.timestamp.toDate() : new Date(log.timestamp);
          if (logDate.getFullYear() === targetYear && logDate.getMonth() === targetMonth) {
            userLogs.push({ ...log, dateObj: logDate });
          }
        }
      });

      const logsByDate = {};
      userLogs.forEach(log => {
        const dateKey = log.dateObj.toISOString().split('T')[0];
        if (!logsByDate[dateKey]) logsByDate[dateKey] = [];
        logsByDate[dateKey].push(log);
      });

      const leavesQ = query(
        collection(db, 'leave_requests'),
        where('staffId', '==', uid),
        where('status', '==', 'approved')
      );
      const leavesSnap = await getDocs(leavesQ);
      const approvedLeaves = [];
      leavesSnap.forEach(d => {
        approvedLeaves.push(d.data());
      });

      let daysPresent = 0;
      let lateComings = 0;
      let halfDays = 0;
      let permissions = 0;

      const totalDaysInMonth = new Date(targetYear, targetMonth + 1, 0).getDate();
      const currentDay = today.getDate();

      for (let day = 1; day <= totalDaysInMonth; day++) {
        const currentDate = new Date(targetYear, targetMonth, day);
        const dateKey = currentDate.toISOString().split('T')[0];
        const logs = logsByDate[dateKey] || [];

        const dayLeaves = approvedLeaves.filter(req => req.startDate && req.endDate && dateKey >= req.startDate && dateKey <= req.endDate);
        const hasHalfDayLeave = dayLeaves.some(req => req.category === 'Half Day' || req.leaveType === 'Half Day');
        const hasPermissionLeave = dayLeaves.some(req => req.category === '1 Hour Permission' || req.leaveType === '1 Hour Permission');

        if (logs.length > 0) {
          daysPresent++;
          const sorted = [...logs].sort((a, b) => a.dateObj - b.dateObj);
          const firstIn = sorted.find(l => l.action === 'login') || sorted[0];
          const punchOutLog = [...sorted].reverse().find(l => l.action === 'logout') || sorted[sorted.length - 1];

          const hours = firstIn.dateObj.getHours();
          const minutes = firstIn.dateObj.getMinutes();
          const isLate = hours > 9 || (hours === 9 && minutes > 30);
          if (isLate) {
            lateComings++;
          }

          let workHours = 0;
          if (sorted.length > 1 || punchOutLog !== firstIn) {
            const lastOut = punchOutLog.dateObj;
            workHours = (lastOut - firstIn.dateObj) / (1000 * 60 * 60);
          }

          const isHalfDayWork = workHours >= 0.5 && workHours < 5;
          if (isHalfDayWork || hasHalfDayLeave) {
            halfDays++;
          }

          if (hasPermissionLeave) {
            permissions++;
          }
        }
      }

      let totalWorkingDays = 0;
      for (let day = 1; day <= totalDaysInMonth; day++) {
        const d = new Date(targetYear, targetMonth, day);
        if (d.getDay() !== 0) {
          totalWorkingDays++;
        }
      }

      let workingDaysUpToToday = 0;
      for (let day = 1; day <= currentDay; day++) {
        const d = new Date(targetYear, targetMonth, day);
        if (d.getDay() !== 0) {
          workingDaysUpToToday++;
        }
      }

      const fullLeavesCount = approvedLeaves.filter(req => {
        const isHalfOrPerm = ['Half Day', '1 Hour Permission'].includes(req.category || req.leaveType);
        return !isHalfOrPerm && req.startDate && req.endDate;
      }).reduce((acc, req) => {
        let count = 0;
        const start = new Date(req.startDate);
        const end = new Date(req.endDate);
        const startOfMonth = new Date(targetYear, targetMonth, 1);
        const endOfMonth = new Date(targetYear, targetMonth + 1, 0);

        const rangeStart = start < startOfMonth ? startOfMonth : start;
        const rangeEnd = end > endOfMonth ? endOfMonth : end;

        for (let d = new Date(rangeStart); d <= rangeEnd; d.setDate(d.getDate() + 1)) {
          if (d.getDay() !== 0 && d <= today) {
            count++;
          }
        }
        return acc + count;
      }, 0);

      const absentCount = Math.max(0, workingDaysUpToToday - daysPresent - fullLeavesCount);

      setMonthlyMetrics({
        present: daysPresent,
        late: lateComings,
        halfDay: halfDays,
        permissions,
        absent: absentCount,
        totalWorkingDays
      });
    } catch (e) {
      console.error("Error computing staff monthly metrics:", e);
    }
  }, [userData]);

  const fetchMyLeaves = React.useCallback(async () => {
    if (!auth.currentUser) return;
    try {
      // Query by staffId and userId for maximum backwards and forwards compatibility
      const q1 = query(collection(db, 'leave_requests'), where('staffId', '==', auth.currentUser.uid));
      const q2 = query(collection(db, 'leave_requests'), where('userId', '==', auth.currentUser.uid));

      const [snap1, snap2] = await Promise.all([getDocs(q1), getDocs(q2)]);

      const uniqueDocs = new Map();
      snap1.forEach(d => uniqueDocs.set(d.id, { id: d.id, ...d.data() }));
      snap2.forEach(d => uniqueDocs.set(d.id, { id: d.id, ...d.data() }));

      const data = Array.from(uniqueDocs.values());

      // Sort in memory by createdAt descending
      data.sort((a, b) => {
        const timeA = (a.createdAt && typeof a.createdAt.toDate === 'function') ? a.createdAt.toDate() : (a.createdAt ? new Date(a.createdAt) : 0);
        const timeB = (b.createdAt && typeof b.createdAt.toDate === 'function') ? b.createdAt.toDate() : (b.createdAt ? new Date(b.createdAt) : 0);
        return timeB - timeA;
      });

      setMyLeaves(data);
      setTotalAppliedLeaves(data.length);
    } catch (e) {
      console.warn("Error fetching my leaves for dashboard:", e);
    }
  }, [userData]);

  const normalizeToDateString = (dateVal) => {
    if (!dateVal) return null;
    if (dateVal instanceof Date) {
      const y = dateVal.getFullYear();
      const m = String(dateVal.getMonth() + 1).padStart(2, '0');
      const d = String(dateVal.getDate()).padStart(2, '0');
      return `${y}-${m}-${d}`;
    }
    if (typeof dateVal === 'object' && typeof dateVal.toDate === 'function') {
      const dObj = dateVal.toDate();
      const y = dObj.getFullYear();
      const m = String(dObj.getMonth() + 1).padStart(2, '0');
      const d = String(dObj.getDate()).padStart(2, '0');
      return `${y}-${m}-${d}`;
    }
    if (typeof dateVal === 'string') {
      const cleanStr = dateVal.trim();
      if (cleanStr.includes('T')) {
        return cleanStr.split('T')[0];
      }
      if (cleanStr.includes('/')) {
        const parts = cleanStr.split('/');
        if (parts.length === 3) {
          let d = parts[0], m = parts[1], y = parts[2];
          if (d.length === 4) {
            return `${d}-${m.padStart(2, '0')}-${parts[2].padStart(2, '0')}`;
          }
          return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
        }
      }
      if (cleanStr.includes('-')) {
        const parts = cleanStr.split('-');
        if (parts.length === 3) {
          let p0 = parts[0], p1 = parts[1], p2 = parts[2];
          if (p0.length === 4) {
            return `${p0}-${p1.padStart(2, '0')}-${p2.padStart(2, '0')}`;
          }
          return `${p2}-${p1.padStart(2, '0')}-${p0.padStart(2, '0')}`;
        }
      }
    }
    return null;
  };

  const getTodayDateString = () => {
    const today = new Date();
    const y = today.getFullYear();
    const m = String(today.getMonth() + 1).padStart(2, '0');
    const d = String(today.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  };

  const getTransactionDateString = (trans) => {
    if (trans.timestamp) {
      return normalizeToDateString(trans.timestamp);
    }
    if (trans.createdAt) {
      return normalizeToDateString(trans.createdAt);
    }
    return null;
  };

  const hrCalculatedStats = React.useMemo(() => {
    let selectedBranch = null;
    if (hrSelectedBranchId !== 'ALL') {
      selectedBranch = hrBranches.find(b => b.id === hrSelectedBranchId);
    }
    const branchName = selectedBranch ? selectedBranch.name : null;

    const todayStr = getTodayDateString();
    const targetDateStr = normalizeToDateString(hrSelectedDate);

    const belongsToBranch = (item) => {
      if (hrSelectedBranchId === 'ALL') return true;
      return item.branchId === hrSelectedBranchId || item.branchId === branchName || item.branchName === branchName || item.branchName === hrSelectedBranchId;
    };

    // Calculate Revenue
    let totalRevenue = 0;
    let todayRevenue = 0;
    hrTransactions.forEach(trans => {
      if (belongsToBranch(trans)) {
        const amt = parseFloat(trans.amount) || 0;
        totalRevenue += amt;

        const transDate = getTransactionDateString(trans);
        if (transDate === todayStr) {
          todayRevenue += amt;
        }
      }
    });

    // Normalize Walk-in bookings (patients)
    const walkinsList = [];
    hrPatients.forEach(p => {
      if (belongsToBranch(p)) {
        const dateStr = normalizeToDateString(p.appointmentDate);
        walkinsList.push({
          status: p.status || 'waiting',
          dateStr: dateStr,
          isPending: ['waiting', 'pending', 'confirmed'].includes(p.status?.toLowerCase() || 'waiting')
        });
      }
    });

    // Normalize Online bookings (appointments)
    const onlineList = [];
    hrAppointments.forEach(appt => {
      if (belongsToBranch(appt)) {
        const dateStr = normalizeToDateString(appt.dateString || appt.date);
        const statusVal = appt.status === 'pending' ? 'waiting' : (appt.status || 'waiting');
        onlineList.push({
          status: statusVal,
          dateStr: dateStr,
          isPending: ['waiting', 'pending', 'confirmed'].includes(statusVal.toLowerCase())
        });
      }
    });

    const combinedBookings = [...walkinsList, ...onlineList];

    let pendingBookings = 0;
    let todayBookings = 0;
    let upcomingBookings = 0;
    let selectedDateBookings = 0;

    combinedBookings.forEach(b => {
      if (b.isPending) {
        pendingBookings++;
      }
      if (b.dateStr === todayStr) {
        todayBookings++;
      }
      if (b.dateStr && b.dateStr > todayStr) {
        upcomingBookings++;
      }
      if (b.dateStr === targetDateStr) {
        selectedDateBookings++;
      }
    });

    return {
      totalRevenue,
      todayRevenue,
      totalAppointments: combinedBookings.length,
      pendingBookings,
      todayBookings,
      upcomingBookings,
      selectedDateBookings
    };
  }, [hrSelectedBranchId, hrSelectedDate, hrBranches, hrTransactions, hrAppointments, hrPatients]);

  React.useEffect(() => {
    if (!userData || userData.role !== 'hr') return;

    setHrAnalyticsLoading(true);

    const branchesQ = query(collection(db, 'users'), where('role', '==', 'branch'));
    const unsubBranches = onSnapshot(branchesQ, (snap) => {
      const branchesList = [];
      snap.forEach(d => {
        branchesList.push({ id: d.id, ...d.data() });
      });
      setHrBranches(branchesList);
      setHrAnalyticsLoading(false);
    }, (error) => {
      console.error('HR branches snapshot error:', error);
      setHrAnalyticsLoading(false);
    });

    const transQ = query(collection(db, 'transactions'), limit(1000));
    const unsubTrans = onSnapshot(transQ, (snap) => {
      const transList = [];
      snap.forEach(d => {
        transList.push({ id: d.id, ...d.data() });
      });
      setHrTransactions(transList);
    }, (error) => {
      console.error('HR transactions snapshot error:', error);
    });

    const apptsQ = query(
      collection(db, 'appointments'),
      where('status', 'in', ['confirmed', 'pending', 'waiting'])
    );
    const unsubAppts = onSnapshot(apptsQ, (snap) => {
      const apptsList = [];
      snap.forEach(d => {
        apptsList.push({ id: d.id, ...d.data() });
      });
      setHrAppointments(apptsList);
    }, (error) => {
      console.error('HR appointments snapshot error:', error);
    });

    const patientsQ = query(
      collection(db, 'patients'),
      where('status', 'in', ['waiting', 'pending', 'in-consultation'])
    );
    const unsubPatients = onSnapshot(patientsQ, (snap) => {
      const patientsList = [];
      snap.forEach(d => {
        patientsList.push({ id: d.id, ...d.data() });
      });
      setHrPatients(patientsList);
    }, (error) => {
      console.error('HR patients snapshot error:', error);
    });

    return () => {
      unsubBranches();
      unsubTrans();
      unsubAppts();
      unsubPatients();
    };
  }, [userData]);


  const onRefresh = React.useCallback(async () => {
    setRefreshing(true);
    try {
      await fetchLastPunch();
      await fetchMonthlyMetrics();
      await fetchMyLeaves();
    } catch (e) {
      console.error("Refresh error:", e);
    } finally {
      setRefreshing(false);
    }
  }, [userData, fetchMonthlyMetrics, fetchMyLeaves]);

  const fetchLastPunch = async () => {
    if (!auth.currentUser) return;
    try {
      const q = query(
        collection(db, 'activity_logs'),
        where('userId', '==', auth.currentUser.uid),
        limit(20)
      );
      const snap = await getDocs(q);
      if (!snap.empty) {
        const sortedDocs = snap.docs.sort((a, b) => {
          const timeA = a.data().timestamp?.toDate() || 0;
          const timeB = b.data().timestamp?.toDate() || 0;
          return timeB - timeA;
        });
        const lastLog = sortedDocs[0].data();

        // Check if there is both a login and logout today
        const today = new Date();
        const todayYear = today.getFullYear();
        const todayMonth = today.getMonth();
        const todayDate = today.getDate();

        const todayLogs = sortedDocs.map(d => d.data()).filter(log => {
          if (!log.timestamp) return false;
          const logDate = log.timestamp.toDate ? log.timestamp.toDate() : new Date(log.timestamp);
          return logDate.getFullYear() === todayYear &&
            logDate.getMonth() === todayMonth &&
            logDate.getDate() === todayDate;
        });

        const hasLoginToday = todayLogs.some(log => log.action === 'login');
        const hasLogoutToday = todayLogs.some(log => log.action === 'logout');

        if (hasLoginToday && hasLogoutToday) {
          setPunchStatus('completed');
        } else {
          setPunchStatus(lastLog.action);
        }
        setLastActionTime(lastLog.timestamp?.toDate());
      } else {
        setPunchStatus('logout');
      }
    } catch (error) {
      console.error('Error fetching last punch:', error);
    }
  };

  React.useEffect(() => {
    if (!userData) return;
    setPatientsLoading(true);

    const unsubscribeTarget = fetchMonthlyTarget();

    let unsubPatientsToday = () => { };
    let unsubApptsToday = () => { };
    let unsubPatientsYest = () => { };
    let unsubApptsYest = () => { };

    let latestWalkinsToday = [];
    let latestOnlineToday = [];
    let latestWalkinsYest = [];
    let latestOnlineYest = [];

    const combineAndSet = () => {
      const combined = [...latestWalkinsToday, ...latestOnlineToday, ...latestWalkinsYest, ...latestOnlineYest];

      const unique = [];
      const seen = new Set();
      for (const p of combined) {
        if (!seen.has(p.id)) {
          seen.add(p.id);
          unique.push(p);
        }
      }

      const parseTimeStr = (timeStr) => {
        if (!timeStr || timeStr === 'N/A') return 9999;
        const match = timeStr.match(/(\\d+):(\\d+)\\s*(AM|PM)/i);
        if (!match) return 9999;
        let hours = parseInt(match[1], 10);
        const mins = parseInt(match[2], 10);
        const ampm = match[3].toUpperCase();
        if (ampm === 'PM' && hours < 12) hours += 12;
        if (ampm === 'AM' && hours === 12) hours = 0;
        return hours * 60 + mins;
      };

      const sorted = unique.sort((a, b) => {
        const qA = typeof a.queueOrder === 'number' ? a.queueOrder : Infinity;
        const qB = typeof b.queueOrder === 'number' ? b.queueOrder : Infinity;
        if (qA !== qB) return qA - qB;

        const tA = parseTimeStr(a.appointmentTime || a.timeSlot);
        const tB = parseTimeStr(b.appointmentTime || b.timeSlot);

        if (tA !== tB) return tA - tB;

        const timeA = (a.createdAt && typeof a.createdAt.toDate === 'function') ? a.createdAt.toDate() : (a.createdAt ? new Date(a.createdAt) : 0);
        const timeB = (b.createdAt && typeof b.createdAt.toDate === 'function') ? b.createdAt.toDate() : (b.createdAt ? new Date(b.createdAt) : 0);
        return timeA - timeB;
      });
      setTodayPatients(sorted);
      setPatientsLoading(false);
    };

    const targetDay = String(dashboardDate.getDate()).padStart(2, '0');
    const targetMonth = String(dashboardDate.getMonth() + 1).padStart(2, '0');
    const targetYear = dashboardDate.getFullYear();
    const targetSlashDate = `${targetDay}/${targetMonth}/${targetYear}`;
    const targetDashDate = `${targetYear}-${targetMonth}-${targetDay}`;

    let ySlashDate = null;
    let yDashDate = null;

    if (userData.role === 'doctor') {
      const qPatients = query(collection(db, 'patients'), where('status', 'in', ['booked', 'waiting', 'in-consultation', 'completed', 'done']), where('appointmentDate', '==', targetSlashDate));
      unsubPatientsToday = onSnapshot(qPatients, (snap) => {
        const list = [];
        const docNorm = normalizeDoctorName(userData.name || '');
        snap.forEach(doc => {
          const p = doc.data();
          const patDocNorm = normalizeDoctorName(p.doctor || '');
          if (patDocNorm && docNorm && (patDocNorm.includes(docNorm) || docNorm.includes(patDocNorm))) {
            if (p.status === 'booked' && p.paymentStatus !== 'paid') return;
            list.push({ id: doc.id, ...p, _type: 'walkin', firestoreCollection: 'patients' });
          }
        });
        latestWalkinsToday = list;
        combineAndSet();
      });

      if (ySlashDate) {
        const qPatientsYest = query(collection(db, 'patients'), where('status', 'in', ['booked', 'waiting', 'in-consultation', 'completed', 'done']), where('appointmentDate', '==', ySlashDate));
        unsubPatientsYest = onSnapshot(qPatientsYest, (snap) => {
          const list = [];
          const docNorm = normalizeDoctorName(userData.name || '');
          snap.forEach(doc => {
            const p = doc.data();
            const patDocNorm = normalizeDoctorName(p.doctor || '');
            if (patDocNorm && docNorm && (patDocNorm.includes(docNorm) || docNorm.includes(patDocNorm))) {
              if (p.status === 'booked' && p.paymentStatus !== 'paid') return;
              list.push({ id: doc.id, ...p, _type: 'walkin', firestoreCollection: 'patients' });
            }
          });
          latestWalkinsYest = list;
          combineAndSet();
        });
      }

      const qAppts = query(collection(db, 'appointments'), where('status', 'in', ['pending', 'booked', 'confirmed', 'in-consultation', 'completed', 'done']), where('dateString', '==', targetDashDate));
      unsubApptsToday = onSnapshot(qAppts, (snap) => {
        const list = [];
        const docNorm = normalizeDoctorName(userData.name || '');
        snap.forEach(doc => {
          const appt = doc.data();
          if (appt.checkedInAt) return;
          const patDocNorm = normalizeDoctorName(appt.doctorName || appt.doctor || '');
          if (patDocNorm && docNorm && (patDocNorm.includes(docNorm) || docNorm.includes(patDocNorm))) {
            if (appt.status === 'booked' && appt.paymentStatus !== 'paid') return;
            let formattedDate = appt.dateString || appt.date || 'No Date';
            if (formattedDate.includes('-')) {
              const parts = formattedDate.split('-');
              if (parts.length === 3) formattedDate = `${parts[2]}/${parts[1]}/${parts[0]}`;
            }
            list.push({ ...appt, id: doc.id, _type: 'online', firestoreCollection: 'appointments', fullName: appt.patientName || 'Online Patient', regId: 'ONLINE', phone: appt.phone || 'N/A', email: appt.email || '', appointmentDate: formattedDate, appointmentTime: appt.timeSlot || 'N/A', doctor: appt.doctorName ? (appt.doctorName.startsWith('Dr.') ? appt.doctorName : `Dr. ${appt.doctorName}`) : 'General Doctor', status: appt.status === 'pending' ? 'waiting' : (appt.status || 'waiting'), createdAt: appt.createdAt });
          }
        });
        latestOnlineToday = list;
        combineAndSet();
      });

      if (yDashDate) {
        const qApptsYest = query(collection(db, 'appointments'), where('status', 'in', ['pending', 'booked', 'confirmed', 'in-consultation', 'completed', 'done']), where('dateString', '==', yDashDate));
        unsubApptsYest = onSnapshot(qApptsYest, (snap) => {
          const list = [];
          const docNorm = normalizeDoctorName(userData.name || '');
          snap.forEach(doc => {
            const appt = doc.data();
            if (appt.checkedInAt) return;
            const patDocNorm = normalizeDoctorName(appt.doctorName || appt.doctor || '');
            if (patDocNorm && docNorm && (patDocNorm.includes(docNorm) || docNorm.includes(patDocNorm))) {
              if (appt.status === 'booked' && appt.paymentStatus !== 'paid') return;
              let formattedDate = appt.dateString || appt.date || 'No Date';
              if (formattedDate.includes('-')) {
                const parts = formattedDate.split('-');
                if (parts.length === 3) formattedDate = `${parts[2]}/${parts[1]}/${parts[0]}`;
              }
              list.push({ ...appt, id: doc.id, _type: 'online', firestoreCollection: 'appointments', fullName: appt.patientName || 'Online Patient', regId: 'ONLINE', phone: appt.phone || 'N/A', email: appt.email || '', appointmentDate: formattedDate, appointmentTime: appt.timeSlot || 'N/A', doctor: appt.doctorName ? (appt.doctorName.startsWith('Dr.') ? appt.doctorName : `Dr. ${appt.doctorName}`) : 'General Doctor', status: appt.status === 'pending' ? 'waiting' : (appt.status || 'waiting'), createdAt: appt.createdAt });
            }
          });
          latestOnlineYest = list;
          combineAndSet();
        });
      }

    } else {
      if (!userData.branchId) {
        setPatientsLoading(false);
        return;
      }

      const branchVariations = new Set();
      branchVariations.add(userData.branchId);
      if (userData.branchName) branchVariations.add(userData.branchName);

      const checkAndAdd = (name) => {
        if (!name) return;
        const lower = name.toLowerCase();
        if (lower.includes('kphb')) { branchVariations.add('KPHB'); branchVariations.add('KPHB Branch'); }
        else if (lower.includes('chnr') || lower.includes('chandanagar') || lower.includes('chandnagar')) { branchVariations.add('Chandnagar'); branchVariations.add('Chandnagar Branch'); branchVariations.add('Chandanagar'); branchVariations.add('CHANDNAGAR'); }
        else if (lower.includes('dsnr') || lower.includes('dilsukhnagar') || lower.includes('dilshuknagar')) { branchVariations.add('Dilshuknagar'); branchVariations.add('Dilshuknagar Branch'); branchVariations.add('Dilsukhnagar'); }
        else if (lower.includes('nallagandla')) { branchVariations.add('Nallagandla'); branchVariations.add('Nallagandla Branch'); }
      };

      checkAndAdd(userData.branchId);
      checkAndAdd(userData.branchName);
      const branchNames = Array.from(branchVariations);

      const qPatients = query(collection(db, 'patients'), where('branchId', 'in', branchNames), where('appointmentDate', '==', targetSlashDate));
      unsubPatientsToday = onSnapshot(qPatients, (snap) => {
        const list = [];
        snap.forEach(doc => { list.push({ id: doc.id, ...doc.data(), _type: 'walkin', firestoreCollection: 'patients' }); });
        latestWalkinsToday = list;
        combineAndSet();
      });

      if (ySlashDate) {
        const qPatientsYest = query(collection(db, 'patients'), where('branchId', 'in', branchNames), where('appointmentDate', '==', ySlashDate));
        unsubPatientsYest = onSnapshot(qPatientsYest, (snap) => {
          const list = [];
          snap.forEach(doc => { list.push({ id: doc.id, ...doc.data(), _type: 'walkin', firestoreCollection: 'patients' }); });
          latestWalkinsYest = list;
          combineAndSet();
        });
      }

      const qAppts = query(collection(db, 'appointments'), where('branchId', 'in', branchNames), where('dateString', '==', targetDashDate));
      unsubApptsToday = onSnapshot(qAppts, (snap) => {
        const list = [];
        snap.forEach(doc => {
          const appt = doc.data();
          if (appt.checkedInAt) return;
          let formattedDate = appt.dateString || appt.date || 'No Date';
          if (formattedDate.includes('-')) {
            const parts = formattedDate.split('-');
            if (parts.length === 3) formattedDate = `${parts[2]}/${parts[1]}/${parts[0]}`;
          }
          list.push({ ...appt, id: doc.id, _type: 'online', firestoreCollection: 'appointments', fullName: appt.patientName || 'Online Patient', regId: 'ONLINE', phone: appt.phone || 'N/A', email: appt.email || '', appointmentDate: formattedDate, appointmentTime: appt.timeSlot || 'N/A', doctor: appt.doctorName ? (appt.doctorName.startsWith('Dr.') ? appt.doctorName : `Dr. ${appt.doctorName}`) : 'General Doctor', status: appt.status === 'pending' ? 'waiting' : (appt.status || 'waiting'), createdAt: appt.createdAt });
        });
        latestOnlineToday = list;
        combineAndSet();
      });

      if (yDashDate) {
        const qApptsYest = query(collection(db, 'appointments'), where('branchId', 'in', branchNames), where('dateString', '==', yDashDate));
        unsubApptsYest = onSnapshot(qApptsYest, (snap) => {
          const list = [];
          snap.forEach(doc => {
            const appt = doc.data();
            if (appt.checkedInAt) return;
            let formattedDate = appt.dateString || appt.date || 'No Date';
            if (formattedDate.includes('-')) {
              const parts = formattedDate.split('-');
              if (parts.length === 3) formattedDate = `${parts[2]}/${parts[1]}/${parts[0]}`;
            }
            list.push({ ...appt, id: doc.id, _type: 'online', firestoreCollection: 'appointments', fullName: appt.patientName || 'Online Patient', regId: 'ONLINE', phone: appt.phone || 'N/A', email: appt.email || '', appointmentDate: formattedDate, appointmentTime: appt.timeSlot || 'N/A', doctor: appt.doctorName ? (appt.doctorName.startsWith('Dr.') ? appt.doctorName : `Dr. ${appt.doctorName}`) : 'General Doctor', status: appt.status === 'pending' ? 'waiting' : (appt.status || 'waiting'), createdAt: appt.createdAt });
          });
          latestOnlineYest = list;
          combineAndSet();
        });
      }
    }

    return () => {
      unsubPatientsToday();
      unsubApptsToday();
      unsubPatientsYest();
      unsubApptsYest();
      if (unsubscribeTarget) unsubscribeTarget();
    };
  }, [userData, dashboardDate]);

  React.useEffect(() => {
    const task = setTimeout(() => {
      fetchLastPunch();
      fetchMonthlyMetrics();
      fetchMyLeaves();
    }, 0);

    const unsubscribe = navigation.addListener('focus', () => {
      setTimeout(() => {
        fetchLastPunch();
        fetchMonthlyMetrics();
        fetchMyLeaves();
      }, 0);
    });

    return () => {
      clearTimeout(task);
      unsubscribe();
    };
  }, [navigation, userData, fetchMonthlyMetrics, fetchMyLeaves]);

  const handlePunch = async () => {
    if (punching) return;
    if (punchStatus === 'completed') {
      alert("You have already completed your punch-in and punch-out for today!");
      return;
    }
    setPunching(true);
    setLocationError(null);

    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        setLocationError('Permission to access location was denied');
        setPunching(false);
        return;
      }

      let location = null;
      try {
        location = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced,
        });
      } catch (locErr) {
        console.warn('GPS active query failed during attendance punch, trying last known position...', locErr);
        location = await Location.getLastKnownPositionAsync();
        if (!location) {
          location = {
            coords: {
              latitude: 17.3850,
              longitude: 78.4867,
              accuracy: 100
            }
          };
        }
      }

      let address = 'Hyderabad, Telangana';
      try {
        const addressArray = await Location.reverseGeocodeAsync({
          latitude: location.coords.latitude,
          longitude: location.coords.longitude,
        });
        if (addressArray && addressArray[0]) {
          address = `${addressArray[0].name || ''} ${addressArray[0].street || ''}, ${addressArray[0].city || ''}`.trim() || 'Hyderabad';
        }
      } catch (addrErr) {
        console.warn('Reverse geocode failed during attendance punch:', addrErr);
      }

      const nextAction = punchStatus === 'login' ? 'logout' : 'login';

      await addDoc(collection(db, 'activity_logs'), {
        userId: auth.currentUser.uid,
        userName: userData?.name || 'Staff Member',
        userRole: userData?.role || 'staff',
        branchId: userData?.branchId || '',
        branchName: userData?.branchName || 'Unknown',
        action: nextAction,
        timestamp: serverTimestamp(),
        location: {
          latitude: location.coords.latitude,
          longitude: location.coords.longitude,
          address: address,
          accuracy: location.coords.accuracy
        }
      });

      setPunchStatus(nextAction);
      setLastActionTime(new Date());
      alert(`Punched ${nextAction === 'login' ? 'In' : 'Out'} Successfully!`);
    } catch (error) {
      console.error('Punch error:', error);
      alert('Failed to record attendance. Please check GPS and try again.');
    } finally {
      setPunching(false);
    }
  };
  const handleStartConsultation = async (patientId, type) => {
    navigation.navigate('PatientDetails', { patientId });

    // Background execution
    try {
      const collectionName = type === 'online' ? 'appointments' : 'patients';
      const patientRef = doc(db, collectionName, patientId);
      await updateDoc(patientRef, {
        status: 'in-consultation',
        consultationStartedAt: serverTimestamp()
      });
    } catch (error) {
      console.error('Error starting consultation:', error);
    }
  };

  const handleApproveMedicineDiscount = async (patientId, requestedAmount) => {
    try {
      const patient = todayPatientsFiltered.find(p => p.id === patientId);
      const collectionName = patient?._type === 'online' ? 'appointments' : 'patients';
      const docRef = doc(db, collectionName, patientId);

      await updateDoc(docRef, {
        medicineFeeRequested: requestedAmount,
        medicineDiscountStatus: 'approved',
        updatedAt: serverTimestamp()
      });
      alert('Medicine Discount Approved');
    } catch (error) {
      console.error('Error approving medicine discount:', error);
      alert('Failed to approve discount');
    }
  };

  const handleRejectMedicineDiscount = async (patientId) => {
    try {
      const patient = todayPatientsFiltered.find(p => p.id === patientId);
      const collectionName = patient?._type === 'online' ? 'appointments' : 'patients';
      const docRef = doc(db, collectionName, patientId);

      await updateDoc(docRef, {
        medicineDiscountStatus: 'rejected',
        updatedAt: serverTimestamp()
      });
      alert('Medicine Discount Rejected');
    } catch (error) {
      console.error('Error rejecting medicine discount:', error);
      alert('Failed to reject discount');
    }
  };

  const handleLogout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      const currentUser = auth.currentUser;
      if (currentUser) {
        await addDoc(collection(db, 'activity_logs'), {
          userId: currentUser.uid,
          userName: userData?.name || 'Staff Member',
          userRole: userData?.role || 'staff',
          branchId: userData?.branchId || '',
          action: 'logout',
          timestamp: serverTimestamp()
        });
      }
      await auth.signOut();
    } catch (error) {
      console.error('Logout log error:', error);
      await auth.signOut();
    } finally {
      setLoggingOut(false);
    }
  };

  const handleOpenPaymentModal = async (patient) => {
    setSelectedPatientForPayment(patient);

    const consultAmt = Number(patient.paymentAmount) || Number(patient.requestedAmount) || Number(patient.amountRequested) || Number(patient.consultationFee) || 500;
    const hasMedFee = !!(patient.medicineFeeRequested && Number(patient.medicineFeeRequested) > 0);
    const medAmt = hasMedFee ? Number(patient.medicineFeeRequested) : 0;

    if (hasMedFee) {
      setIncludeConsultation(false);
      setConsultationFee(0);
      setIncludeMedicine(true);
      setMedicineFee(consultAmt + medAmt);
    } else {
      setIncludeConsultation(true);
      setConsultationFee(consultAmt);
      setIncludeMedicine(false);
      setMedicineFee(0);
    }
    setIncludeDiet(false);
    setDietFee(0);
    setActiveDietPlanId(null);
    setOtherFees([{ note: '', amount: 0 }]);

    // Default payment method: Online bookings (where firestoreCollection is appointments) default to "app"
    const isOnline = patient.firestoreCollection === 'appointments' || patient._type === 'online';
    const defaultMethod = isOnline ? 'app' : 'cash';
    setPaymentMethod(defaultMethod);
    setPaymentModalVisible(true);

    try {
      const q = query(
        collection(db, 'nutrition_plans'),
        where('paymentStatus', '==', 'pending')
      );
      const snap = await getDocs(q);
      const pendingPlan = snap.docs.find(doc => {
        const data = doc.data();
        const cleanPatientPhone = (patient.phone || '').replace(/\D/g, '').slice(-10);
        const cleanPlanPhone = (data.patientPhone || '').replace(/\D/g, '').slice(-10);
        return data.patientId === patient.id || (cleanPatientPhone && cleanPatientPhone === cleanPlanPhone);
      });
      if (pendingPlan) {
        const dietPlanAmt = Number(pendingPlan.data().amount || 0);
        setIncludeDiet(true);
        setDietFee(dietPlanAmt);
        setActiveDietPlanId(pendingPlan.id);
      }
    } catch (err) {
      console.warn("Could not load pending nutrition plan:", err);
    }
  };

  const handleMarkUnpaid = async () => {
    if (!selectedPatientForPayment) return;

    try {
      const collectionName = selectedPatientForPayment.firestoreCollection || (selectedPatientForPayment._type === 'online' ? 'appointments' : 'patients');
      const ref = doc(db, collectionName, selectedPatientForPayment.id);
      const currentStatus = selectedPatientForPayment.status;

      await updateDoc(ref, {
        paymentStatus: 'unpaid',
        paymentAmount: 0,
        paymentMethod: '',
        paymentCollectedAt: null,
        status: currentStatus === 'pending' ? 'waiting' : currentStatus,
      });

      setPaymentModalVisible(false);
      setSelectedPatientForPayment(null);
    } catch (error) {
      console.error("Error marking unpaid:", error);
    }
  };

  const handleSendFeeToPatient = async (splitDetails = null) => {
    if (!selectedPatientForPayment) return;
    const isSplit = !!splitDetails;
    try {
      const collectionName = selectedPatientForPayment.firestoreCollection || (selectedPatientForPayment._type === 'online' ? 'appointments' : 'patients');
      const ref = doc(db, collectionName, selectedPatientForPayment.id);

      const itemsPaid = {
        consultation: includeConsultation ? Number(consultationFee) : 0,
        medicine: includeMedicine ? Number(medicineFee) : 0,
        dietPlan: includeDiet ? Number(dietFee) : 0
      };

      const requestedAmount = Number(isSplit ? splitDetails.upiAmount : feeAmount);

      const updatePayload = {
        paymentRequested: true,
        requestedAmount: requestedAmount,
        paymentRequestedAt: serverTimestamp(),
        paymentMethod: isSplit ? 'split' : 'online',
        itemsPaid: itemsPaid,
        includeDiet: includeDiet,
        activeDietPlanId: includeDiet ? activeDietPlanId : null,
        ...(isSplit ? {
          splitCounterAmount: Number(splitDetails.counterAmount),
          splitCounterMethod: splitDetails.counterMethod || 'cash',
          splitUpiAmount: Number(splitDetails.upiAmount)
        } : {})
      };

      await updateDoc(ref, updatePayload);

      // Mark matching nutrition plan as paid if diet plan checkbox selected
      if (includeDiet && activeDietPlanId) {
        try {
          await updateDoc(doc(db, 'nutrition_plans', activeDietPlanId), {
            paymentStatus: 'paid',
            paymentCollectedAt: new Date().toISOString(),
            paymentMethod: 'split',
            amountPaid: Number(dietFee)
          });

          // Send notification to patient app
          const patientUid = selectedPatientForPayment.patientId || selectedPatientForPayment.id;
          if (patientUid && patientUid !== 'WALKIN_USER') {
            await addDoc(collection(db, 'notifications'), {
              userId: patientUid,
              title: '🥦 30-Day Diet Plan Unlocked!',
              body: 'Your custom 30-day nutrition and diet plan is now unlocked and available in your app!',
              type: 'diet_unlocked',
              isRead: false,
              createdAt: serverTimestamp()
            });
          }
        } catch (planErr) {
          console.warn("Could not mark nutrition plan as paid:", planErr);
        }
      }

      // Log immediate transaction for counter leg
      if (isSplit && Number(splitDetails.counterAmount) > 0) {
        await addDoc(collection(db, 'transactions'), {
          type: includeMedicine ? 'medicine' : 'consultation',
          patientId: selectedPatientForPayment.id,
          patientName: selectedPatientForPayment.fullName || selectedPatientForPayment.patientName || 'Walk-in Patient',
          amount: Number(splitDetails.counterAmount),
          method: splitDetails.counterMethod,
          branchId: selectedPatientForPayment.branchId || userData?.branchId || 'Unknown',
          branchName: selectedPatientForPayment.branchName || userData?.branchName || 'Unknown',
          recordedBy: userData?.name || 'Staff',
          paymentId: 'SPLIT_COUNTER_' + splitDetails.counterMethod.toUpperCase(),
          itemsPaid: itemsPaid,
          timestamp: serverTimestamp()
        });
      }

      Alert.alert(
        "Request Sent",
        isSplit
          ? `Collected ₹${splitDetails.counterAmount} at counter. Sent UPI payment request of ₹${splitDetails.upiAmount} to patient.`
          : `Consultation fee request of ₹${feeAmount} sent successfully to the patient app!`
      );

      // Push notification trigger
      try {
        const cleanPhone = (selectedPatientForPayment.phone || '').replace(/\D/g, '').slice(-10);
        let patientUid = selectedPatientForPayment.patientId || null;
        if (!patientUid && cleanPhone) {
          const qPatients = query(collection(db, 'patients'), where('phone', '==', cleanPhone));
          const snapPatients = await getDocs(qPatients);
          if (!snapPatients.empty) {
            patientUid = snapPatients.docs[0].id;
          }
        }

        if (patientUid && patientUid !== 'WALKIN_USER') {
          const notifBody = isSplit
            ? `₹${splitDetails.counterAmount} collected via ${splitDetails.counterMethod.toUpperCase()} at counter. Please pay remaining ₹${splitDetails.upiAmount} via UPI in the app.`
            : `Spiritual Homeopathy - Clinic has requested ₹${feeAmount} for your consultation. Tap to pay online.`;

          await addDoc(collection(db, 'notifications'), {
            userId: patientUid,
            title: isSplit ? '💰 Split Payment Requested' : '💳 Fee Payment Requested',
            body: notifBody,
            type: 'payment_requested',
            amount: isSplit ? (Number(splitDetails.counterAmount) + Number(splitDetails.upiAmount)) : Number(feeAmount),
            isRead: false,
            createdAt: serverTimestamp()
          });

          const patientSnap = await getDoc(doc(db, 'patients', patientUid));
          if (patientSnap.exists()) {
            const token = patientSnap.data().expoPushToken;
            if (token) {
              await fetch('https://exp.host/--/api/v2/push/send', {
                method: 'POST',
                headers: {
                  Accept: 'application/json',
                  'Accept-encoding': 'gzip, deflate',
                  'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                  to: token,
                  sound: 'default',
                  title: isSplit ? '💰 Split Payment Requested' : '💳 Fee Payment Requested',
                  body: notifBody,
                  data: { type: 'payment_requested' },
                }),
              });
            }
          }
        }
      } catch (notifErr) {
        console.error("Error sending notification:", notifErr);
      }

      setPaymentModalVisible(false);
      setSelectedPatientForPayment(null);
    } catch (e) {
      console.error("Error sending fee to patient:", e);
      Alert.alert("Error", "Failed to send payment request.");
    }
  };

  const handleCompleteRzpCheckout = async () => {
    const amount = Number(feeAmount);
    if (!amount || amount <= 0) {
      Alert.alert('Invalid Amount', 'Enter a valid consultation fee amount.');
      return;
    }
    if (!selectedPatientForPayment) {
      Alert.alert('Error', 'No patient selected for payment.');
      return;
    }
    if (!NativeModules.RNRazorpayCheckout) {
      Alert.alert(
        'Razorpay Module Missing',
        'The Razorpay native module is not loaded. If you are running in Expo Go, please build the app as a Development Build (e.g. run "npx expo run:android" or "npm run android") to include native libraries.'
      );
      return;
    }

    setProcessingRzp(true);
    try {
      const options = {
        description: `Walk-in Consultation Fee - ${selectedPatientForPayment.fullName || selectedPatientForPayment.patientName || 'Patient'}`,
        image: 'https://i.imgur.com/3g7A6tw.png',
        currency: 'INR',
        key: RAZORPAY_KEY_ID,
        amount: Math.round(amount * 100), // amount in paise
        name: 'Spiritual Homeopathy Clinic',
        prefill: {
          email: selectedPatientForPayment.email || '',
          contact: selectedPatientForPayment.phone || '',
          name: selectedPatientForPayment.fullName || selectedPatientForPayment.patientName || 'Patient'
        },
        theme: { color: '#0ea5e9' }
      };

      RazorpayCheckout.open(options).then(async (data) => {
        const paymentId = data.razorpay_payment_id;
        await handleQuickPayment(paymentId, true);
        setProcessingRzp(false);
      }).catch((error) => {
        setProcessingRzp(false);
        console.error('Razorpay error:', error);
        if (error.code !== 'payment_cancelled') {
          Alert.alert('Payment Failed', error.description || 'Payment could not be processed. Please try again.');
        }
      });
    } catch (e) {
      console.error('Error initiating Razorpay checkout:', e);
      Alert.alert('Payment Setup Error', 'Failed to initiate payment. Please try again.');
      setProcessingRzp(false);
    }
  };

  const handleRequestUnlock = async () => {
    if (!selectedPatientForPayment) return;
    setRequestingUnlock(true);
    try {
      await addDoc(collection(db, 'checkout_unlock_requests'), {
        billId: selectedPatientForPayment.id,
        patientName: selectedPatientForPayment.fullName || selectedPatientForPayment.patientName || 'Patient',
        patientPhone: selectedPatientForPayment.phone || 'N/A',
        branchId: selectedPatientForPayment.branchId || userData?.branchId || 'Unknown',
        branchName: selectedPatientForPayment.branchName || userData?.branchName || 'Unknown',
        requestedBy: userData?.name || 'Receptionist (Mobile)',
        status: 'pending',
        createdAt: serverTimestamp()
      });
      Alert.alert('Sent', 'Unlock request sent to HR. Waiting for approval...');
    } catch (err) {
      console.error('Error creating unlock request:', err);
      Alert.alert('Error', 'Failed to send unlock request.');
    } finally {
      setRequestingUnlock(false);
    }
  };

  const handleQuickPayment = async (razorpayPaymentId, isQrPayment = false) => {
    if (!selectedPatientForPayment) return;

    const usedMethod = isQrPayment ? 'upi' : paymentMethod;
    const split1Amt = parseFloat(splitAmount1) || 0;
    const split2Amt = parseFloat(splitAmount2) || 0;

    const itemsPaid = {
      consultation: includeConsultation ? Number(consultationFee) : 0,
      medicine: includeMedicine ? Number(medicineFee) : (includeMedicineOnly ? Number(medicineOnlyFee) : 0),
      dietPlan: includeDiet ? Number(dietFee) : 0,
      otherFees: otherFees.filter(f => Number(f.amount) > 0),
      medicinesList: (includeMedicine || includeMedicineOnly) ? medicines : [],
      prescriptionDuration: (includeMedicine || includeMedicineOnly) ? prescriptionDuration : '1 Month'
    };

    if (usedMethod === 'split') {
      if (Math.round((split1Amt + split2Amt) * 100) !== Math.round(Number(feeAmount) * 100)) {
        Alert.alert('Invalid Split Amounts', `The sum of split amounts (₹${split1Amt + split2Amt}) must equal the total fee (₹${feeAmount}).`);
        return;
      }

      const hasUpi = splitMethod1 === 'upi' || splitMethod2 === 'upi';
      if (hasUpi) {
        const upiAmt = splitMethod1 === 'upi' ? split1Amt : split2Amt;
        const counterAmt = splitMethod1 === 'upi' ? split2Amt : split1Amt;
        const counterMethod = splitMethod1 === 'upi' ? splitMethod2 : splitMethod1;

        if (upiAmt > 0) {
          try {
            const collectionName = selectedPatientForPayment.firestoreCollection || (selectedPatientForPayment._type === 'online' ? 'appointments' : 'patients');
            const ref = doc(db, collectionName, selectedPatientForPayment.id);
            const currentStatus = selectedPatientForPayment.status;

            // 1. Update appointment document as pending with requestedAmount = upiAmt
            await updateDoc(ref, {
              paymentStatus: 'pending',
              paymentRequested: true,
              requestedAmount: upiAmt,
              paymentRequestedAt: serverTimestamp(),
              paymentMethod: 'split',
              splitCounterMethod: counterMethod,
              splitCounterAmount: counterAmt,
              splitUpiAmount: upiAmt,
              itemsPaid: itemsPaid,
              includeDiet: includeDiet,
              activeDietPlanId: includeDiet ? activeDietPlanId : null,
              pendingAmount: Number(payLaterAmount) || 0,
              ...(includeMedicine ? {
                medicineFeeStatus: 'paid',
                medicineFeeCollectedAt: serverTimestamp(),
                medicineFeeMethod: 'split'
              } : {}),
              status: currentStatus === 'completed' ? 'done' : (currentStatus === 'pending' ? 'waiting' : currentStatus)
            });

            // Mark matching nutrition plan as paid if diet plan checkbox selected
            if (includeDiet && activeDietPlanId) {
              try {
                await updateDoc(doc(db, 'nutrition_plans', activeDietPlanId), {
                  paymentStatus: 'paid',
                  paymentCollectedAt: new Date().toISOString(),
                  paymentMethod: 'split',
                  amountPaid: Number(dietFee)
                });

                // Send notification to patient app
                const patientUid = selectedPatientForPayment.patientId || selectedPatientForPayment.id;
                if (patientUid && patientUid !== 'WALKIN_USER') {
                  await addDoc(collection(db, 'notifications'), {
                    userId: patientUid,
                    title: '🥦 30-Day Diet Plan Unlocked!',
                    body: 'Your custom 30-day nutrition and diet plan is now unlocked and available in your app!',
                    type: 'diet_unlocked',
                    isRead: false,
                    createdAt: serverTimestamp()
                  });
                }
              } catch (planErr) {
                console.warn("Could not mark nutrition plan as paid:", planErr);
              }
            }

            // 2. Log immediate transaction for counter leg
            if (counterAmt > 0) {
              await addDoc(collection(db, 'transactions'), {
                type: includeMedicine ? 'medicine' : 'consultation',
                patientId: selectedPatientForPayment.id,
                patientName: selectedPatientForPayment.fullName || selectedPatientForPayment.patientName || 'Walk-in Patient',
                amount: counterAmt,
                method: counterMethod,
                branchId: selectedPatientForPayment.branchId || userData?.branchId || 'Unknown',
                branchName: selectedPatientForPayment.branchName || userData?.branchName || 'Unknown',
                recordedBy: userData?.name || 'Staff',
                paymentId: 'SPLIT_COUNTER_' + counterMethod.toUpperCase(),
                itemsPaid: itemsPaid,
                timestamp: serverTimestamp()
              });
            }

            // 3. Send receipt notification / push notification for split requested
            try {
              const cleanPhone = (selectedPatientForPayment.phone || '').replace(/\D/g, '').slice(-10);
              let patientUid = selectedPatientForPayment.patientId || null;
              if (!patientUid && cleanPhone) {
                const qPatients = query(collection(db, 'patients'), where('phone', '==', cleanPhone));
                const snapPatients = await getDocs(qPatients);
                if (!snapPatients.empty) {
                  patientUid = snapPatients.docs[0].id;
                }
              }

              if (patientUid && patientUid !== 'WALKIN_USER') {
                const msgBody = `Split payment requested: ₹${counterAmt} collected via ${counterMethod.toUpperCase()} at counter, remaining ₹${upiAmt} requested via UPI.`;
                await addDoc(collection(db, 'notifications'), {
                  userId: patientUid,
                  title: '💳 Split Payment Requested',
                  body: msgBody,
                  type: 'payment_requested',
                  isRead: false,
                  createdAt: serverTimestamp()
                });

                const patientSnap = await getDoc(doc(db, 'patients', patientUid));
                if (patientSnap.exists()) {
                  const token = patientSnap.data().expoPushToken;
                  if (token) {
                    await fetch('https://exp.host/--/api/v2/push/send', {
                      method: 'POST',
                      headers: {
                        Accept: 'application/json',
                        'Accept-encoding': 'gzip, deflate',
                        'Content-Type': 'application/json',
                      },
                      body: JSON.stringify({
                        to: token,
                        sound: 'default',
                        title: '💳 Split Payment Requested',
                        body: msgBody,
                        data: { type: 'payment_requested' },
                      }),
                    });
                  }
                }
              }
            } catch (notifErr) {
              console.error("Error sending split notification:", notifErr);
            }

            // Consume checkout unlock request if it was approved
            if (unlockRequest && unlockRequest.status === 'approved') {
              try {
                await updateDoc(doc(db, 'checkout_unlock_requests', unlockRequest.id), {
                  status: 'used',
                  usedAt: new Date().toISOString()
                });
              } catch (err) {
                console.warn('Error marking unlock request as used:', err);
              }
            }

            stopPolling();
            setPaymentModalVisible(false);
            setSelectedPatientForPayment(null);
            setPaymentMethod('cash');
            Alert.alert('Request Sent', `Collected ₹${counterAmt} at counter. Sent UPI payment request of ₹${upiAmt} to patient.`);
            return;
          } catch (err) {
            console.error("Error in split UPI flow receptionist:", err);
            Alert.alert("Error", "Failed to initiate split payment request.");
            return;
          }
        }
      }
    }

    try {
      const collectionName = selectedPatientForPayment.firestoreCollection || (selectedPatientForPayment._type === 'online' ? 'appointments' : 'patients');
      const ref = doc(db, collectionName, selectedPatientForPayment.id);
      const currentStatus = selectedPatientForPayment.status;

      const updateData = {
        paymentStatus: 'paid',
        paymentAmount: Number(feeAmount),
        paymentMethod: usedMethod,
        paymentCollectedAt: serverTimestamp(),
        status: currentStatus === 'completed' ? 'done' : (currentStatus === 'pending' ? 'waiting' : currentStatus),
        paymentId: razorpayPaymentId || (selectedPatientForPayment._type === 'online' ? 'ONLINE_' : 'WALKIN_') + usedMethod.toUpperCase(),
        itemsPaid: itemsPaid,
        includeDiet: includeDiet,
        pendingAmount: Number(payLaterAmount) || 0,
        ...(includeMedicine ? {
          medicineFeeStatus: 'paid',
          medicineFeeCollectedAt: serverTimestamp(),
          medicineFeeMethod: usedMethod
        } : {}),
        ...(usedMethod === 'split' ? {
          paymentSplitDetails: {
            [splitMethod1]: split1Amt,
            [splitMethod2]: split2Amt
          }
        } : {})
      };

      await updateDoc(ref, updateData);

      // Sync corresponding appointment if walk-in patient is paid
      if (collectionName === 'patients' && selectedPatientForPayment.appointmentId) {
        try {
          await updateDoc(doc(db, 'appointments', selectedPatientForPayment.appointmentId), {
            paymentStatus: 'paid',
            paymentAmount: Number(feeAmount),
            paymentMethod: usedMethod,
            paymentCollectedAt: serverTimestamp(),
            status: currentStatus === 'completed' ? 'done' : (currentStatus === 'pending' ? 'waiting' : currentStatus),
            paymentId: razorpayPaymentId || 'WALKIN_' + usedMethod.toUpperCase(),
            itemsPaid: itemsPaid,
            includeDiet: includeDiet,
            pendingAmount: Number(payLaterAmount) || 0,
            ...(includeMedicine ? {
              medicineFeeStatus: 'paid',
              medicineFeeCollectedAt: serverTimestamp(),
              medicineFeeMethod: usedMethod
            } : {}),
            ...(usedMethod === 'split' ? {
              paymentSplitDetails: {
                [splitMethod1]: split1Amt,
                [splitMethod2]: split2Amt
              }
            } : {})
          });
        } catch (apptSyncErr) {
          console.warn("Could not sync corresponding appointment payment:", apptSyncErr);
        }
      }

      // Mark matching nutrition plan as paid if diet plan checkbox selected
      if (includeDiet && activeDietPlanId) {
        try {
          await updateDoc(doc(db, 'nutrition_plans', activeDietPlanId), {
            paymentStatus: 'paid',
            paymentCollectedAt: new Date().toISOString(),
            paymentMethod: usedMethod,
            amountPaid: Number(dietFee)
          });

          // Send notification to patient app
          const patientUid = selectedPatientForPayment.patientId || selectedPatientForPayment.id;
          if (patientUid && patientUid !== 'WALKIN_USER') {
            await addDoc(collection(db, 'notifications'), {
              userId: patientUid,
              title: '🥦 30-Day Diet Plan Unlocked!',
              body: 'Your custom 30-day nutrition and diet plan is now unlocked and available in your app!',
              type: 'diet_unlocked',
              isRead: false,
              createdAt: serverTimestamp()
            });
          }
        } catch (planErr) {
          console.warn("Could not mark nutrition plan as paid:", planErr);
        }
      }

      // Award reward points ONLY if appointment is from Patient App (online booking)
      if (selectedPatientForPayment._type === 'online') {
        const amountPaid = Number(feeAmount);
        const pointsEarned = Math.floor(amountPaid / 100) * 2;

        if (pointsEarned > 0) {
          const cleanPhone = (selectedPatientForPayment.phone || '').replace(/\D/g, '').slice(-10);
          let patientUid = selectedPatientForPayment.patientId || null;
          let patientDocRef = null;

          if (patientUid && patientUid !== 'WALKIN_USER') {
            patientDocRef = doc(db, 'patients', patientUid);
          } else if (cleanPhone) {
            // Find patient document by phone number
            const qPatients = query(collection(db, 'patients'), where('phone', '==', cleanPhone));
            const snapPatients = await getDocs(qPatients);
            if (!snapPatients.empty) {
              patientDocRef = doc(db, 'patients', snapPatients.docs[0].id);
              patientUid = snapPatients.docs[0].id;
            }
          }

          const patientNameVal = selectedPatientForPayment.fullName || selectedPatientForPayment.patientName || 'Patient';

          if (patientDocRef) {
            await updateDoc(patientDocRef, {
              rewardPoints: increment(pointsEarned)
            });
          } else {
            // Create profile document in patients collection if not exists
            const newPatientRef = await addDoc(collection(db, 'patients'), {
              fullName: patientNameVal,
              phone: cleanPhone,
              rewardPoints: pointsEarned,
              createdAt: new Date().toISOString()
            });
            patientUid = newPatientRef.id;
          }

          // Generate coupon code
          const randomHex = Math.random().toString(36).substring(2, 8).toUpperCase();
          const generatedCouponCode = `SPH-${randomHex}`;
          const expiryDate = new Date();
          expiryDate.setMonth(expiryDate.getMonth() + 3);
          const expiryDateStr = expiryDate.toISOString().split('T')[0];

          await addDoc(collection(db, 'coupons'), {
            code: generatedCouponCode,
            userId: patientUid,
            patientName: patientNameVal,
            patientPhone: cleanPhone,
            pointsValue: pointsEarned,
            discountAmount: pointsEarned,
            status: 'active',
            createdAt: serverTimestamp(),
            expiryDate: expiryDate,
            expiryDateStr: expiryDateStr
          });

          // Log reward points transaction
          await addDoc(collection(db, 'reward_points_transactions'), {
            userId: patientUid,
            patientName: patientNameVal,
            type: 'earn',
            points: pointsEarned,
            description: `Earned ${pointsEarned} points for consultation fee payment of Dr. ${selectedPatientForPayment.doctor || selectedPatientForPayment.doctorName || 'Doctor'} (Paid at Reception)`,
            createdAt: serverTimestamp()
          });
        }
      }

      // Log revenue transaction
      if (usedMethod === 'split') {
        if (split1Amt > 0) {
          await addDoc(collection(db, 'transactions'), {
            type: includeMedicine ? 'medicine' : 'consultation',
            patientId: selectedPatientForPayment.id,
            patientName: selectedPatientForPayment.fullName || selectedPatientForPayment.patientName || 'Walk-in Patient',
            amount: split1Amt,
            method: splitMethod1,
            branchId: selectedPatientForPayment.branchId || userData?.branchId || 'Unknown',
            branchName: selectedPatientForPayment.branchName || userData?.branchName || 'Unknown',
            recordedBy: userData?.name || 'Staff',
            paymentId: razorpayPaymentId || ('SPLIT_LEG1_' + splitMethod1.toUpperCase()),
            itemsPaid: itemsPaid,
            timestamp: serverTimestamp()
          });
        }
        if (split2Amt > 0) {
          await addDoc(collection(db, 'transactions'), {
            type: includeMedicine ? 'medicine' : 'consultation',
            patientId: selectedPatientForPayment.id,
            patientName: selectedPatientForPayment.fullName || selectedPatientForPayment.patientName || 'Walk-in Patient',
            amount: split2Amt,
            method: splitMethod2,
            branchId: selectedPatientForPayment.branchId || userData?.branchId || 'Unknown',
            branchName: selectedPatientForPayment.branchName || userData?.branchName || 'Unknown',
            recordedBy: userData?.name || 'Staff',
            paymentId: razorpayPaymentId || ('SPLIT_LEG2_' + splitMethod2.toUpperCase()),
            itemsPaid: itemsPaid,
            timestamp: serverTimestamp()
          });
        }
      } else {
        await addDoc(collection(db, 'transactions'), {
          type: includeMedicine ? 'medicine' : 'consultation',
          patientId: selectedPatientForPayment.id,
          patientName: selectedPatientForPayment.fullName || selectedPatientForPayment.patientName || 'Walk-in Patient',
          amount: Number(feeAmount),
          method: usedMethod,
          branchId: selectedPatientForPayment.branchId || userData?.branchId || 'Unknown',
          branchName: selectedPatientForPayment.branchName || userData?.branchName || 'Unknown',
          recordedBy: userData?.name || 'Staff',
          paymentId: razorpayPaymentId || '',
          itemsPaid: itemsPaid,
          timestamp: serverTimestamp()
        });
      }

      // Sync online booking payments with patients visit collection to reflect on SuperAdmin Consultation Revenue Dashboard
      if (selectedPatientForPayment._type === 'online') {
        const cleanPhone = (selectedPatientForPayment.phone || '').replace(/\D/g, '').slice(-10);
        const apptDate = selectedPatientForPayment.appointmentDate || '';

        await addDoc(collection(db, 'patients'), {
          fullName: selectedPatientForPayment.fullName || selectedPatientForPayment.patientName || 'Online Patient',
          phone: cleanPhone,
          email: selectedPatientForPayment.email || '',
          registrationId: selectedPatientForPayment.regId || 'ONLINE',
          doctor: selectedPatientForPayment.doctor || 'General Doctor',
          subject: selectedPatientForPayment.subject || 'Online Appointment Consultation',
          appointmentDate: apptDate,
          paymentStatus: 'paid',
          paymentAmount: Number(feeAmount),
          paymentMethod: usedMethod,
          paymentCollectedAt: new Date().toISOString(),
          branchId: selectedPatientForPayment.branchId || userData?.branchId || 'Unknown',
          branchName: selectedPatientForPayment.branchName || userData?.branchName || 'Unknown',
          source: 'UserApp',
          appointmentId: selectedPatientForPayment.id, // Linked original appointment ID
          createdAt: new Date().toISOString(),
          itemsPaid: itemsPaid,
          includeDiet: includeDiet,
          status: currentStatus === 'completed' ? 'done' : (currentStatus === 'pending' ? 'waiting' : currentStatus),
          ...(usedMethod === 'split' ? {
            paymentSplitDetails: {
              [splitMethod1]: split1Amt,
              [splitMethod2]: split2Amt
            }
          } : {})
        });
      }

      // Add patient to patient_list collection after payment completion
      await addDoc(collection(db, 'patient_list'), {
        patientId: selectedPatientForPayment.id,
        fullName: selectedPatientForPayment.fullName || selectedPatientForPayment.patientName || 'Online Patient',
        phone: selectedPatientForPayment.phone || '',
        email: selectedPatientForPayment.email || '',
        regId: selectedPatientForPayment.regId || '',
        doctor: selectedPatientForPayment.doctor || '',
        branchId: selectedPatientForPayment.branchId || userData?.branchId || 'Unknown',
        branchName: selectedPatientForPayment.branchName || userData?.branchName || 'Unknown',
        paymentStatus: 'paid',
        paymentAmount: feeAmount,
        paymentMethod: usedMethod,
        paymentCollectedAt: serverTimestamp(),
        appointmentDate: selectedPatientForPayment.appointmentDate || '',
        appointmentTime: selectedPatientForPayment.appointmentTime || selectedPatientForPayment.timeSlot || '',
        followUpDate: selectedPatientForPayment.followUpDate || '',
        followUpInterval: selectedPatientForPayment.followUpInterval || '',
        addedBy: userData?.name || 'Staff',
        timestamp: serverTimestamp()
      });

      // Update monthly target reached count
      const today = new Date();
      const monthKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`;
      const branchId = userData?.branchId || selectedPatientForPayment.branchId;

      if (branchId) {
        const targetsRef = collection(db, 'monthly_targets');
        const q = query(targetsRef, where('month', '==', monthKey), where('branchId', '==', branchId));
        const snapshot = await getDocs(q);
        if (!snapshot.empty) {
          const targetDoc = snapshot.docs[0];
          await updateDoc(doc(db, 'monthly_targets', targetDoc.id), {
            reached: (targetDoc.data().reached || 0) + 1
          });
        }
      }

      // Create detailed payment receipt notification for patient in Firestore & send push notification
      try {
        const cleanPhone = (selectedPatientForPayment.phone || '').replace(/\D/g, '').slice(-10);
        let patientUid = selectedPatientForPayment.patientId || null;

        if (!patientUid && cleanPhone) {
          const qPatients = query(collection(db, 'patients'), where('phone', '==', cleanPhone));
          const snapPatients = await getDocs(qPatients);
          if (!snapPatients.empty) {
            patientUid = snapPatients.docs[0].id;
          }
        }

        if (patientUid && patientUid !== 'WALKIN_USER') {
          let msgBody = `Your consultation fee of ₹${feeAmount} has been confirmed.`;
          if (usedMethod === 'split') {
            msgBody = `Your consultation fee of ₹${feeAmount} is paid (Paid: ₹${split1Amt} via ${splitMethod1.toUpperCase()} and ₹${split2Amt} via ${splitMethod2.toUpperCase()}).`;
          } else {
            msgBody = `Your consultation fee of ₹${feeAmount} is paid via ${usedMethod.toUpperCase()}.`;
          }

          await addDoc(collection(db, 'notifications'), {
            userId: patientUid,
            title: '💳 Payment Confirmed',
            body: msgBody,
            type: 'payment_receipt',
            isRead: false,
            createdAt: serverTimestamp()
          });

          // Trigger Expo push notification if push token exists
          try {
            const patientSnap = await getDoc(doc(db, 'patients', patientUid));
            if (patientSnap.exists()) {
              const token = patientSnap.data().expoPushToken;
              if (token) {
                await fetch('https://exp.host/--/api/v2/push/send', {
                  method: 'POST',
                  headers: {
                    Accept: 'application/json',
                    'Accept-encoding': 'gzip, deflate',
                    'Content-Type': 'application/json',
                  },
                  body: JSON.stringify({
                    to: token,
                    sound: 'default',
                    title: '💳 Payment Confirmed',
                    body: msgBody,
                    data: { type: 'payment_receipt' },
                  }),
                });
                console.log("[Push Notification] Sent successfully to token:", token);
              }
            }
          } catch (pushErr) {
            console.error("Error sending push notification to patient:", pushErr);
          }
        }
      } catch (err) {
        console.error("Error in notification dispatch:", err);
      }

      // Consume checkout unlock request if it was approved
      if (unlockRequest && unlockRequest.status === 'approved') {
        try {
          await updateDoc(doc(db, 'checkout_unlock_requests', unlockRequest.id), {
            status: 'used',
            usedAt: new Date().toISOString()
          });
        } catch (err) {
          console.warn('Error marking unlock request as used:', err);
        }
      }

      // Close payment modal and show confirmation screen
      stopPolling();
      setPaymentModalVisible(false);
      setSelectedPatientForPayment(null);
      setPaymentMethod('cash');
      setRazorpayQrCode(null);

      // Fire local notification for staff (receptionist confirmation)
      try {
        const pName = selectedPatientForPayment.fullName || selectedPatientForPayment.patientName || 'Patient';
        if (selectedPatientForPayment._type === 'online') {
          await schedulePatientPaidNotification(pName, feeAmount, usedMethod);
        } else {
          await scheduleWalkInPaymentNotification(pName, feeAmount, usedMethod);
        }
      } catch (notifErr) {
        console.warn('[Dashboard] Notification error:', notifErr);
      }

      // Show confirmation screen
      setPayConfirmData({
        amount: feeAmount,
        method: usedMethod,
        patientName: selectedPatientForPayment.fullName || selectedPatientForPayment.patientName || 'Patient',
        paymentId: razorpayPaymentId || ((selectedPatientForPayment._type === 'online' ? 'ONLINE_' : 'WALKIN_') + usedMethod.toUpperCase()),
        isQr: isQrPayment,
        phone: selectedPatientForPayment.phone || '',
        doctorName: selectedPatientForPayment.doctor || selectedPatientForPayment.doctorName || 'Doctor',
        specialty: selectedPatientForPayment.specialty || 'General Homeopathy',
        branchName: selectedPatientForPayment.branchName || userData?.branchName || 'Clinic',
        appointmentDate: selectedPatientForPayment.appointmentDate || selectedPatientForPayment.dateString || selectedPatientForPayment.date || '',
        appointmentTime: selectedPatientForPayment.appointmentTime || selectedPatientForPayment.timeSlot || '',
        paymentCollectedAt: new Date().toISOString(),
        itemsPaid: itemsPaid,
        includeDiet: includeDiet,
        paymentSplitDetails: usedMethod === 'split' ? {
          [splitMethod1]: split1Amt,
          [splitMethod2]: split2Amt
        } : null
      });
      setPayConfirmVisible(true);

    } catch (e) {
      console.error('Payment error:', e);
      Alert.alert('Error', 'Failed to record payment. Please try again.');
    }
  };

  const handleDeleteAppointment = (patient) => {
    Alert.alert(
      "Delete Appointment",
      `Are you sure you want to permanently delete ${patient.fullName}'s appointment?`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            try {
              const collectionName = patient._type === 'online' ? 'appointments' : 'patients';
              await deleteDoc(doc(db, collectionName, patient.id));
              alert('Appointment deleted successfully.');
            } catch (error) {
              console.error("Error deleting appointment:", error);
              alert("Failed to delete appointment.");
            }
          }
        }
      ]
    );
  };

  // ── Receptionist Dashboard: WhatsApp & Reschedule ────────────────────────
  const handleMoveQueueDash = async (patient, direction) => {
    try {
      const activePatients = todayPatients.filter(p => isMatchingDate(p.appointmentDate, dashboardDate)).filter(p => {
        const sP = (p.status || '').toLowerCase();
        return p.doctor === patient.doctor &&
          (p.branchName || p.branchId) === (patient.branchName || patient.branchId) &&
          (sP === 'waiting' || sP === 'pending' || sP === 'confirmed' || sP === 'booked');
      });

      const currentIndex = activePatients.findIndex(p => p.id === patient.id);
      if (currentIndex === -1) return;

      const targetIndex = direction === 'up' ? currentIndex - 1 : currentIndex + 1;
      if (targetIndex < 0 || targetIndex >= activePatients.length) return;

      const targetPatient = activePatients[targetIndex];

      const coll1 = patient._type === 'online' ? 'appointments' : 'patients';
      const ref1 = doc(db, coll1, patient.id);

      const coll2 = targetPatient._type === 'online' ? 'appointments' : 'patients';
      const ref2 = doc(db, coll2, targetPatient.id);

      const qOrder1 = patient.queueOrder !== undefined ? patient.queueOrder : currentIndex;
      const qOrder2 = targetPatient.queueOrder !== undefined ? targetPatient.queueOrder : targetIndex;

      await updateDoc(ref1, { queueOrder: qOrder2 });
      await updateDoc(ref2, { queueOrder: qOrder1 });

    } catch (err) {
      console.error('Error moving queue in Dashboard:', err);
      Alert.alert('Error', 'Failed to move patient in queue.');
    }
  };
  const [dashRescheduleModalVisible, setDashRescheduleModalVisible] = React.useState(false);

  const [statModalVisible, setStatModalVisible] = React.useState(false);
  const [statModalTitle, setStatModalTitle] = React.useState('');
  const [statModalData, setStatModalData] = React.useState([]);

  const handleStatClick = (title, filterFn) => {
    setStatModalTitle(title);
    setStatModalData(todayPatientsFiltered.filter(filterFn));
    setStatModalVisible(true);
  };
  const [dashRescheduleItem, setDashRescheduleItem] = React.useState(null);
  const [dashRescheduleDate, setDashRescheduleDate] = React.useState(new Date());
  const [showDashRescheduleDatePicker, setShowDashRescheduleDatePicker] = React.useState(false);
  const [dashRescheduleBranch, setDashRescheduleBranch] = React.useState('');
  const [dashRescheduleDoctor, setDashRescheduleDoctor] = React.useState('');

  const DASH_CANONICAL_BRANCHES = [
    'KPHB Branch', 'Madhapur Branch', 'Chandanagar Branch',
    'Kukatpally Branch', 'Dilshuknagar Branch', 'Nallagandla Branch'
  ];
  const DASH_CANONICAL_DOCTORS = [
    'Dr. Prashanth K Vaidya', 'Dr. Rama Krishna', 'Dr. Jobedah Parveej',
    'Dr. Vamshitha', 'Dr. Salmon Doc'
  ];

  const handleWhatsAppDash = (phone, name) => {
    if (!phone || phone === 'N/A') {
      Alert.alert('Error', 'No phone number available for this patient.');
      return;
    }
    const cleanPhone = (phone || '').replace(/\D/g, '').slice(-10);
    const message = `Hello ${name}, this is from SPH Clinic regarding your appointment.`;
    const url = `https://wa.me/91${cleanPhone}?text=${encodeURIComponent(message)}`;
    Linking.openURL(url).catch(() => {
      Alert.alert('Error', 'Make sure WhatsApp is installed on your device.');
    });
  };

  const openRescheduleDash = (patient) => {
    setDashRescheduleItem(patient);
    setDashRescheduleBranch(patient.branchName || patient.branchId || DASH_CANONICAL_BRANCHES[0]);
    setDashRescheduleDoctor(patient.doctor || DASH_CANONICAL_DOCTORS[0]);
    let defaultDate = new Date();
    if (patient.appointmentDate) {
      const parts = String(patient.appointmentDate).split('/');
      if (parts.length === 3) {
        defaultDate = new Date(parseInt(parts[2], 10), parseInt(parts[1], 10) - 1, parseInt(parts[0], 10));
      } else {
        const dParts = String(patient.appointmentDate).split('-');
        if (dParts.length === 3 && dParts[0].length === 4) {
          defaultDate = new Date(parseInt(dParts[0], 10), parseInt(dParts[1], 10) - 1, parseInt(dParts[2], 10));
        }
      }
    }
    setDashRescheduleDate(defaultDate);
    setDashRescheduleModalVisible(true);
  };

  const handleRescheduleSubmitDash = async () => {
    if (!dashRescheduleItem) return;
    try {
      const day = String(dashRescheduleDate.getDate()).padStart(2, '0');
      const month = String(dashRescheduleDate.getMonth() + 1).padStart(2, '0');
      const year = dashRescheduleDate.getFullYear();
      const dateSlash = `${day}/${month}/${year}`;
      const dateDash = `${year}-${month}-${day}`;
      const collName = dashRescheduleItem._type === 'online' ? 'appointments' : 'patients';
      const docRef = doc(db, collName, dashRescheduleItem.id);
      const updateData = {
        branchId: dashRescheduleBranch,
        branchName: dashRescheduleBranch,
        doctor: dashRescheduleDoctor,
        isRescheduled: true,
        lastRescheduledAt: serverTimestamp()
      };
      if (dashRescheduleItem._type === 'online') {
        updateData.dateString = dateDash;
        updateData.doctorName = dashRescheduleDoctor.replace(/^Dr\.\s*/i, '');
      } else {
        updateData.appointmentDate = dateSlash;
      }
      await updateDoc(docRef, updateData);
      setDashRescheduleModalVisible(false);
      Alert.alert('Success', 'Appointment rescheduled successfully!');
    } catch (error) {
      console.error('Reschedule error:', error);
      Alert.alert('Error', 'Failed to reschedule appointment.');
    }
  };



  if (authLoading || (!userData && auth.currentUser)) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: COLORS.background }}>
        <ActivityIndicator size="large" color={COLORS.primary} />
        <Text style={{ marginTop: 12, color: COLORS.muted }}>Loading Profile...</Text>
      </View>
    );
  }

  // Bulletproof date parser to guarantee match across all locale and OS formatting combinations
  const isMatchingDate = (dateStr, targetDate) => {
    if (!dateStr) return false;
    const tDay = targetDate.getDate();
    const tMonth = targetDate.getMonth();
    const tYear = targetDate.getFullYear();

    if (typeof dateStr === 'string' && dateStr.includes('/')) {
      const parts = dateStr.split('/');
      if (parts.length === 3) {
        if (parts[0].length === 4) {
          const y = parseInt(parts[0], 10);
          const m = parseInt(parts[1], 10) - 1;
          const d = parseInt(parts[2], 10);
          return y === tYear && m === tMonth && d === tDay;
        } else if (parts[2].length === 4) {
          const d = parseInt(parts[0], 10);
          const m = parseInt(parts[1], 10) - 1;
          const y = parseInt(parts[2], 10);
          return y === tYear && m === tMonth && d === tDay;
        } else {
          const d = parseInt(parts[0], 10);
          const m = parseInt(parts[1], 10) - 1;
          const y = parseInt(parts[2], 10);
          return y === tYear && m === tMonth && d === tDay;
        }
      }
    }

    if (typeof dateStr === 'string' && dateStr.includes('-')) {
      const parts = dateStr.split('-');
      if (parts.length === 3) {
        if (parts[0].length === 4) {
          const y = parseInt(parts[0], 10);
          const m = parseInt(parts[1], 10) - 1;
          const d = parseInt(parts[2], 10);
          return y === tYear && m === tMonth && d === tDay;
        } else {
          const d = parseInt(parts[0], 10);
          const m = parseInt(parts[1], 10) - 1;
          const y = parseInt(parts[2], 10);
          return y === tYear && m === tMonth && d === tDay;
        }
      }
    }

    try {
      const parsed = new Date(dateStr);
      if (!isNaN(parsed.getTime())) {
        return parsed.getDate() === tDay && parsed.getMonth() === tMonth && parsed.getFullYear() === tYear;
      }
    } catch (e) { }

    return false;
  };

  const todayPatientsFiltered = todayPatients.filter(p => {
    const isToday = isMatchingDate(p.appointmentDate, dashboardDate);
    let isYesterday = false;
    try {
      const dbDate = new Date(dashboardDate);
      const today = new Date();
      if (dbDate.getDate() === today.getDate() && dbDate.getMonth() === today.getMonth() && dbDate.getFullYear() === today.getFullYear()) {
        const yesterday = new Date(today.getTime() - 24 * 60 * 60 * 1000);
        isYesterday = isMatchingDate(p.appointmentDate, yesterday.toISOString().split('T')[0]);
      }
    } catch (e) { }
    return isToday || isYesterday;
  });

  // DOCTOR SPECIFIC COUNTS
  const doctorPatients = todayPatientsFiltered.filter(p => {
    if (!p.doctor) return false;
    const docNorm = normalizeDoctorName(userData?.name || '');
    const patDocNorm = normalizeDoctorName(p.doctor);
    return patDocNorm && docNorm && (patDocNorm.includes(docNorm) || docNorm.includes(patDocNorm));
  });

  const docBranchFiltered = doctorPatients.filter(p => dashSelectedBranch === 'All Branches' || normalizeBranchName(p.branchName || p.branchId) === dashSelectedBranch);

  const docActiveCount = docBranchFiltered.filter(p => {
    const isCompleted = p.status === 'completed' || p.doctorStatus === 'prescribed' || p.status === 'done';
    const isOnlineUnpaid = p.status === 'booked' && p.paymentStatus !== 'paid';
    return !isCompleted && !isOnlineUnpaid;
  }).length;

  const docCompletedCount = docBranchFiltered.filter(p => p.status === 'completed' || p.doctorStatus === 'prescribed' || p.status === 'done').length;
  const docTotalCount = docBranchFiltered.length;

  const waitingCount = todayPatientsFiltered.filter(p => p.status === 'waiting').length;
  const inConsultationCount = todayPatientsFiltered.filter(p => p.status === 'in-consultation').length;
  const completedPaidCount = todayPatientsFiltered.filter(p => p.status === 'completed' || p.status === 'done').length;
  const completedUnpaidCount = todayPatientsFiltered.filter(p => p.status === 'completed' && p.paymentStatus !== 'paid').length;
  const doneCount = todayPatientsFiltered.filter(p => p.status === 'completed' || p.status === 'done' || p.doctorStatus === 'prescribed').length;
  const followUpOptedCount = todayPatientsFiltered.filter(p => (p.status === 'completed' || p.status === 'done' || p.doctorStatus === 'prescribed') && p.followUpInterval && p.followUpInterval !== 'No Follow-up' && p.followUpInterval !== '').length;
  const followUpNotOptedCount = doneCount - followUpOptedCount;

  // Identify next/upcoming patient (the oldest waiting patient)
  const nextPatient = todayPatientsFiltered
    .filter(p => p.status === 'waiting')
    .reverse()[0];

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      {/* Header Section */}
      <View style={styles.header}>
        <View style={styles.headerProfile}>
          {(userData?.role === 'hr' || userData?.role === 'staff' || userData?.role === 'receptionist') && (
            <TouchableOpacity onPress={() => setDrawerVisible(true)} style={{ marginRight: 10 }}>
              <Menu size={22} color={COLORS.text} />
            </TouchableOpacity>
          )}
          <View style={styles.avatarWrapper}>
            <User size={22} color={COLORS.secondary} />
          </View>
          <View style={{ marginLeft: 10, flex: 1 }}>
            <Text style={styles.userName} numberOfLines={1}>{userData?.name || 'Staff Member'}</Text>
            <Text style={{ fontSize: 12, color: COLORS.muted, fontWeight: '500', marginTop: 1 }}>{userData?.phone || 'No Mobile'}</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 2 }}>
              <View style={styles.staffBadge}>
                <Text style={styles.staffBadgeText}>{userData?.role?.toUpperCase() || 'STAFF'}</Text>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', marginLeft: 6 }}>
                <MapPin size={10} color={COLORS.muted} />
                <Text style={styles.branchText} numberOfLines={1}>{userData?.branchName || 'Main Branch'}</Text>
              </View>
            </View>
          </View>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <TouchableOpacity style={styles.notificationBtn} onPress={() => navigation.navigate('Notifications')}>
            <Bell size={18} color={COLORS.text} />
          </TouchableOpacity>
          <TouchableOpacity style={styles.notificationBtn} onPress={() => { fetchLastPunch(); if (userData?.role === 'hr') fetchRecentActivity(); }}>
            <RefreshCw size={18} color={COLORS.text} />
          </TouchableOpacity>
          <TouchableOpacity style={styles.notificationBtn} onPress={handleLogout}>
            <LogOut size={18} color={COLORS.danger} />
          </TouchableOpacity>
        </View>
      </View>

      {/* Side Drawer Modal */}
      {(userData?.role === 'hr' || userData?.role === 'staff' || userData?.role === 'receptionist') && (
        <Modal visible={drawerVisible} animationType="fade" transparent={true}>
          <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={() => setDrawerVisible(false)}>
            <View style={styles.drawerContent} onStartShouldSetResponder={() => true}>
              <View style={styles.drawerHeader}>
                <Text style={styles.drawerTitle}>Menu</Text>
                <TouchableOpacity onPress={() => setDrawerVisible(false)}>
                  <CheckCircle2 size={24} color={COLORS.muted} style={{ opacity: 0 }} />
                </TouchableOpacity>
              </View>

              {userData?.role === 'staff' && (
                <>
                  <TouchableOpacity style={styles.drawerItem} onPress={() => { setDrawerVisible(false); navigation.navigate('LeaveRequest'); }}>
                    <FileText size={20} color={COLORS.secondary} />
                    <Text style={styles.drawerItemText}>Apply Leave</Text>
                  </TouchableOpacity>

                  <TouchableOpacity style={styles.drawerItem} onPress={() => { setDrawerVisible(false); navigation.navigate('MyAttendance'); }}>
                    <Calendar size={20} color={COLORS.primary} />
                    <Text style={styles.drawerItemText}>My Attendance</Text>
                  </TouchableOpacity>
                </>
              )}

              {userData?.role === 'receptionist' && (
                <>
                  <TouchableOpacity style={styles.drawerItem} onPress={() => { setDrawerVisible(false); navigation.navigate('ShippingForm'); }}>
                    <Package size={20} color={COLORS.primary} />
                    <Text style={styles.drawerItemText}>Ship Rocket</Text>
                  </TouchableOpacity>

                  <TouchableOpacity style={styles.drawerItem} onPress={() => { setDrawerVisible(false); navigation.navigate('FollowUps'); }}>
                    <CalendarClock size={20} color={COLORS.secondary} />
                    <Text style={styles.drawerItemText}>Followups</Text>
                  </TouchableOpacity>

                  <TouchableOpacity style={styles.drawerItem} onPress={() => { setDrawerVisible(false); navigation.navigate('MedicineRequestList'); }}>
                    <Pill size={20} color={COLORS.primary} />
                    <Text style={styles.drawerItemText}>Medicine Requests</Text>
                  </TouchableOpacity>

                  <TouchableOpacity style={styles.drawerItem} onPress={() => { setDrawerVisible(false); navigation.navigate('RewardPointClaim'); }}>
                    <Coins size={20} color="#f59e0b" />
                    <Text style={styles.drawerItemText}>Products Billing</Text>
                  </TouchableOpacity>

                  <TouchableOpacity style={styles.drawerItem} onPress={() => { setDrawerVisible(false); navigation.navigate('DoctorNoShow'); }}>
                    <CalendarClock size={20} color="#ef4444" />
                    <Text style={styles.drawerItemText}>Doctor No Show</Text>
                  </TouchableOpacity>

                  <TouchableOpacity style={styles.drawerItem} onPress={() => { setDrawerVisible(false); navigation.navigate('MediaManager'); }}>
                    <Video size={20} color="#8b5cf6" />
                    <Text style={styles.drawerItemText}>Media Manager</Text>
                  </TouchableOpacity>

                  <TouchableOpacity style={styles.drawerItem} onPress={() => { setDrawerVisible(false); navigation.navigate('EmployeeDailyReport'); }}>
                    <FileText size={20} color="#10b981" />
                    <Text style={styles.drawerItemText}>Daily Reports</Text>
                  </TouchableOpacity>

                  <TouchableOpacity style={styles.drawerItem} onPress={() => { setDrawerVisible(false); navigation.navigate('ClinicCleaningPhotos'); }}>
                    <ImageIcon size={20} color="#f97316" />
                    <Text style={styles.drawerItemText}>Cleaning Photos</Text>
                  </TouchableOpacity>
                </>
              )}

              {userData?.role === 'hr' && (
                <>
                  <TouchableOpacity style={styles.drawerItem} onPress={() => { setDrawerVisible(false); navigation.navigate('TargetManagement'); }}>
                    <Target size={20} color="#8b5cf6" />
                    <Text style={styles.drawerItemText}>Set Target</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.drawerItem} onPress={() => { setDrawerVisible(false); navigation.navigate('AddStaff'); }}>
                    <UserPlus size={20} color="#ec4899" />
                    <Text style={styles.drawerItemText}>Add Staff</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.drawerItem} onPress={() => { setDrawerVisible(false); navigation.navigate('EmployeeDailyReport'); }}>
                    <FileText size={20} color="#10b981" />
                    <Text style={styles.drawerItemText}>Employee Reports</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.drawerItem} onPress={() => { setDrawerVisible(false); navigation.navigate('ClinicCleaningPhotos'); }}>
                    <ImageIcon size={20} color="#f97316" />
                    <Text style={styles.drawerItemText}>Cleaning Photos</Text>
                  </TouchableOpacity>
                </>
              )}
            </View>
          </TouchableOpacity>
        </Modal>
      )}

      {/* Stat Detail Full Screen */}
      <Modal visible={statModalVisible} transparent={false} animationType="slide" presentationStyle="fullScreen">
        <SafeAreaView style={{ flex: 1, backgroundColor: '#f8fafc' }} edges={['top']}>
          <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', paddingHorizontal: 16, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: '#e2e8f0', elevation: 2 }}>
            <TouchableOpacity onPress={() => setStatModalVisible(false)} style={{ padding: 4 }}>
              <ChevronLeft size={24} color="#0f172a" />
            </TouchableOpacity>
            <Text style={{ fontSize: 18, fontWeight: '800', color: '#0f172a', marginLeft: 12 }}>{statModalTitle}</Text>
          </View>

          <ScrollView contentContainerStyle={{ padding: 16 }} showsVerticalScrollIndicator={false}>
            {statModalData.length === 0 ? (
              <View style={{ alignItems: 'center', marginTop: 40 }}>
                <Text style={{ textAlign: 'center', color: '#64748b', fontSize: 16 }}>No patients found.</Text>
              </View>
            ) : (
              statModalData.map((patient, index) => (
                <TouchableOpacity
                  key={patient.id || index}
                  style={{ padding: 16, backgroundColor: '#fff', borderRadius: 12, marginBottom: 12, borderWidth: 1, borderColor: '#e2e8f0', elevation: 1 }}
                  onPress={() => {
                    setStatModalVisible(false);
                    navigation.navigate('PatientDetails', { patientId: patient.id });
                  }}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 8 }}>
                    <Avatar.Text
                      size={36}
                      label={patient.fullName ? patient.fullName.split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase() : (patient.patientName ? patient.patientName.split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase() : 'P')}
                      style={{ backgroundColor: '#a8ce3a' + '20', marginRight: 12 }}
                      labelStyle={{ color: '#a8ce3a', fontWeight: '800', fontSize: 14 }}
                    />
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontSize: 16, fontWeight: '700', color: '#0f172a' }} numberOfLines={1}>{patient.fullName || patient.patientName || 'Patient'}</Text>
                      <Text style={{ fontSize: 13, color: '#64748b', marginTop: 2 }}>{(patient.status || 'Unknown').toUpperCase()}</Text>
                    </View>
                  </View>

                  <View style={{ flexDirection: 'row', marginTop: 4, flexWrap: 'wrap' }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', width: '50%', marginBottom: 6 }}>
                      <Phone size={14} color="#64748b" style={{ marginRight: 6 }} />
                      <Text style={{ fontSize: 13, color: '#475569' }}>{patient.phone || 'N/A'}</Text>
                    </View>
                    <View style={{ flexDirection: 'row', alignItems: 'center', width: '50%', marginBottom: 6 }}>
                      <Stethoscope size={14} color="#64748b" style={{ marginRight: 6 }} />
                      <Text style={{ fontSize: 13, color: '#475569' }} numberOfLines={1}>{patient.doctor || patient.doctorName || 'N/A'}</Text>
                    </View>
                  </View>
                </TouchableOpacity>
              ))
            )}
          </ScrollView>
        </SafeAreaView>
      </Modal>

      {/* Receptionist: Reschedule Modal */}
      <Modal visible={dashRescheduleModalVisible} transparent animationType="slide">
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' }}>
          <View style={{ backgroundColor: '#fff', borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, paddingBottom: 36 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <Text style={{ fontSize: 16, fontWeight: '800', color: '#0f172a' }}>Reschedule Appointment</Text>
              <TouchableOpacity onPress={() => setDashRescheduleModalVisible(false)}>
                <X size={22} color="#64748b" />
              </TouchableOpacity>
            </View>

            {dashRescheduleItem && (
              <Text style={{ fontSize: 13, color: '#64748b', marginBottom: 16 }}>
                Patient: <Text style={{ fontWeight: '700', color: '#0f172a' }}>{dashRescheduleItem.fullName}</Text>
              </Text>
            )}

            <Text style={{ fontSize: 12, fontWeight: '700', color: '#0f172a', marginBottom: 6 }}>New Date</Text>
            <TouchableOpacity
              style={{ flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: '#e2e8f0', borderRadius: 8, padding: 10, backgroundColor: '#f8fafc', marginBottom: 12 }}
              onPress={() => setShowDashRescheduleDatePicker(true)}
            >
              <CalendarClock size={16} color="#258ec8" style={{ marginRight: 8 }} />
              <Text style={{ fontSize: 14, color: '#0f172a', fontWeight: '600' }}>
                {`${String(dashRescheduleDate.getDate()).padStart(2, '0')}/${String(dashRescheduleDate.getMonth() + 1).padStart(2, '0')}/${dashRescheduleDate.getFullYear()}`}
              </Text>
            </TouchableOpacity>
            {showDashRescheduleDatePicker && (
              <DateTimePicker
                value={dashRescheduleDate}
                mode="date"
                display="default"
                minimumDate={new Date()}
                onValueChange={(event, selectedDate) => {
                  setShowDashRescheduleDatePicker(false);
                  if (selectedDate) setDashRescheduleDate(selectedDate);
                }}
                onDismiss={() => setShowDashRescheduleDatePicker(false)}
              />
            )}

            <Text style={{ fontSize: 12, fontWeight: '700', color: '#0f172a', marginBottom: 6 }}>Branch</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 12 }}>
              {DASH_CANONICAL_BRANCHES.map(branch => (
                <TouchableOpacity
                  key={branch}
                  style={{
                    paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8, borderWidth: 1,
                    borderColor: dashRescheduleBranch === branch ? '#258ec8' : '#e2e8f0',
                    backgroundColor: dashRescheduleBranch === branch ? '#eff6ff' : '#fff'
                  }}
                  onPress={() => setDashRescheduleBranch(branch)}
                >
                  <Text style={{ fontSize: 12, fontWeight: '600', color: dashRescheduleBranch === branch ? '#258ec8' : '#64748b' }}>{branch}</Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={{ fontSize: 12, fontWeight: '700', color: '#0f172a', marginBottom: 6 }}>Doctor</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 20 }}>
              {DASH_CANONICAL_DOCTORS.map(doctor => (
                <TouchableOpacity
                  key={doctor}
                  style={{
                    paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8, borderWidth: 1,
                    borderColor: dashRescheduleDoctor === doctor ? '#258ec8' : '#e2e8f0',
                    backgroundColor: dashRescheduleDoctor === doctor ? '#eff6ff' : '#fff'
                  }}
                  onPress={() => setDashRescheduleDoctor(doctor)}
                >
                  <Text style={{ fontSize: 12, fontWeight: '600', color: dashRescheduleDoctor === doctor ? '#258ec8' : '#64748b' }}>{doctor}</Text>
                </TouchableOpacity>
              ))}
            </View>

            <View style={{ flexDirection: 'row', gap: 10 }}>
              <TouchableOpacity
                style={{ flex: 1, backgroundColor: '#f1f5f9', borderRadius: 10, padding: 14, alignItems: 'center' }}
                onPress={() => setDashRescheduleModalVisible(false)}
              >
                <Text style={{ fontWeight: '700', color: '#64748b' }}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={{ flex: 1, backgroundColor: '#258ec8', borderRadius: 10, padding: 14, alignItems: 'center' }}
                onPress={handleRescheduleSubmitDash}
              >
                <Text style={{ fontWeight: '700', color: '#fff' }}>Confirm Reschedule</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={[COLORS.secondary]}
            tintColor={COLORS.secondary}
          />
        }
      >





        {/* RECEPTIONIST MAIN VIEW */}
        {userData?.role === 'receptionist' && !isEmailLogin ? (
          <View>
            {/* Global Appointments Summary */}

            {/* Global Date Filter */}
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
              <Text style={{ fontSize: 16, fontWeight: '700', color: COLORS.text }}>Overview</Text>
              <TouchableOpacity
                style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8, borderWidth: 1, borderColor: COLORS.border, flexShrink: 1, maxWidth: 140 }}
                onPress={() => setShowDashboardDatePicker(true)}
              >
                <CalendarClock size={16} color={COLORS.primary} style={{ marginRight: 6, flexShrink: 0 }} />
                <Text style={{ fontSize: 14, fontWeight: '600', color: COLORS.text }} numberOfLines={1}>
                  {dashboardDate.getDate() === new Date().getDate() && dashboardDate.getMonth() === new Date().getMonth() && dashboardDate.getFullYear() === new Date().getFullYear()
                    ? 'Today'
                    : dashboardDate.toLocaleDateString('en-GB')}
                </Text>
              </TouchableOpacity>
            </View>

            {/* Monthly Target Display */}
            {monthlyTarget ? (() => {
              const targetNum = Number(monthlyTarget) || 0;
              const reachedNum = Number(targetReached) || 0;
              const remaining = Math.max(targetNum - reachedNum, 0);
              const isReached = reachedNum >= targetNum;

              const today = new Date();
              const nextWeek = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 7);
              const isLastWeek = nextWeek.getMonth() !== today.getMonth();
              const isWarning = isLastWeek && !isReached;

              const containerBg = isReached ? '#f0fdf4' : isWarning ? '#fef2f2' : '#f8fafc';
              const containerBorder = isReached ? '#4ade80' : isWarning ? '#fca5a5' : '#cbd5e1';
              const iconColor = isReached ? '#16a34a' : isWarning ? '#dc2626' : '#64748b';
              const titleColor = isReached ? '#166534' : isWarning ? '#991b1b' : '#334155';
              const labelColor = isReached ? '#15803d' : isWarning ? '#b91c1c' : '#475569';
              const valueColor = isReached ? '#14532d' : isWarning ? '#7f1d1d' : '#0f172a';

              return (
                <View style={{ backgroundColor: containerBg, padding: 16, borderRadius: 12, marginBottom: 16, borderWidth: 1, borderColor: containerBorder }}>
                  <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 12, flexWrap: 'wrap', gap: 8 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                      <Target size={20} color={iconColor} style={{ marginRight: 8 }} />
                      <Text style={{ fontSize: 15, fontWeight: '800', color: titleColor }}>Monthly Target</Text>
                    </View>
                    {isReached && (
                      <View style={{ backgroundColor: '#dcfce7', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6 }}>
                        <Text style={{ fontSize: 10, fontWeight: '800', color: '#15803d' }}>🏆 Target Reached!</Text>
                      </View>
                    )}
                    {isWarning && (
                      <View style={{ backgroundColor: '#fee2e2', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6 }}>
                        <Text style={{ fontSize: 10, fontWeight: '800', color: '#991b1b' }}>⚠️ Last week!</Text>
                      </View>
                    )}
                  </View>

                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#ffffff99', padding: 12, borderRadius: 8 }}>
                    <View style={{ alignItems: 'center', flex: 1, paddingHorizontal: 2 }}>
                      <Text style={{ fontSize: 10, fontWeight: '700', color: labelColor, textTransform: 'uppercase', marginBottom: 4 }} numberOfLines={1}>Target</Text>
                      <Text style={{ fontSize: 16, fontWeight: '800', color: valueColor }} numberOfLines={1} adjustsFontSizeToFit>{targetNum}</Text>
                    </View>
                    <View style={{ width: 1, height: 24, backgroundColor: containerBorder }} />
                    <View style={{ alignItems: 'center', flex: 1, paddingHorizontal: 2 }}>
                      <Text style={{ fontSize: 10, fontWeight: '700', color: labelColor, textTransform: 'uppercase', marginBottom: 4 }} numberOfLines={1}>Reached</Text>
                      <Text style={{ fontSize: 16, fontWeight: '800', color: valueColor }} numberOfLines={1} adjustsFontSizeToFit>{reachedNum}</Text>
                    </View>
                    <View style={{ width: 1, height: 24, backgroundColor: containerBorder }} />
                    <View style={{ alignItems: 'center', flex: 1, paddingHorizontal: 2 }}>
                      <Text style={{ fontSize: 10, fontWeight: '700', color: labelColor, textTransform: 'uppercase', marginBottom: 4 }} numberOfLines={1}>Remaining</Text>
                      <Text style={{ fontSize: 16, fontWeight: '800', color: isWarning ? '#dc2626' : valueColor }} numberOfLines={1} adjustsFontSizeToFit>{remaining}</Text>
                    </View>
                  </View>
                </View>
              );
            })() : null}

            {showDashboardDatePicker && (
              <DateTimePicker
                value={dashboardDate}
                mode="date"
                display="default"
                onValueChange={(event, selectedDate) => {
                  setShowDashboardDatePicker(false);
                  if (selectedDate) {
                    setDashboardDate(selectedDate);
                  }
                }}
                onDismiss={() => setShowDashboardDatePicker(false)}
              />
            )}

            {userData?.role !== 'staff' && (
              <View style={[styles.receptionStatsRow, { marginBottom: 20 }]}>
                <TouchableOpacity style={{ flex: 1 }} onPress={() => handleStatClick('Booked', p => true)}>
                  <Surface style={[styles.receptionStatCard, { flex: undefined, width: '100%', borderLeftColor: COLORS.secondary, borderLeftWidth: 3 }]}>
                    <Text style={styles.receptionStatVal}>{todayPatientsFiltered.length}</Text>
                    <Text style={styles.receptionStatLabel} numberOfLines={1}>Booked</Text>
                  </Surface>
                </TouchableOpacity>
                <TouchableOpacity style={{ flex: 1 }} onPress={() => handleStatClick('Waiting', p => p.status === 'waiting')}>
                  <Surface style={[styles.receptionStatCard, { flex: undefined, width: '100%', borderLeftColor: '#f59e0b', borderLeftWidth: 3 }]}>
                    <Text style={[styles.receptionStatVal, { color: '#f59e0b' }]}>{waitingCount}</Text>
                    <Text style={styles.receptionStatLabel} numberOfLines={1}>Waiting</Text>
                  </Surface>
                </TouchableOpacity>
                <TouchableOpacity style={{ flex: 1 }} onPress={() => handleStatClick('In-Consult', p => p.status === 'in-consultation')}>
                  <Surface style={[styles.receptionStatCard, { flex: undefined, width: '100%', borderLeftColor: '#0ea5e9', borderLeftWidth: 3 }]}>
                    <Text style={[styles.receptionStatVal, { color: '#0ea5e9' }]}>{inConsultationCount}</Text>
                    <Text style={styles.receptionStatLabel} numberOfLines={1}>In-Consult</Text>
                  </Surface>
                </TouchableOpacity>
                <TouchableOpacity style={{ flex: 1 }} onPress={() => handleStatClick('Completed', p => p.status === 'completed' || p.status === 'done')}>
                  <Surface style={[styles.receptionStatCard, { flex: undefined, width: '100%', borderLeftColor: '#10b981', borderLeftWidth: 3 }]}>
                    <Text style={[styles.receptionStatVal, { color: '#10b981' }]}>{completedPaidCount}</Text>
                    <Text style={styles.receptionStatLabel} numberOfLines={1}>Completed</Text>
                  </Surface>
                </TouchableOpacity>
              </View>
            )}

            {userData?.role !== 'staff' && (
              <View style={[styles.receptionStatsRow, { marginBottom: 12 }]}>
                <TouchableOpacity style={{ flex: 1 }} onPress={() => handleStatClick('Appointments Completed', p => p.status === 'completed' || p.status === 'done' || p.doctorStatus === 'prescribed')}>
                  <Surface style={[styles.receptionStatCardSmall, { flex: undefined, width: '100%', borderLeftColor: '#6366f1', borderLeftWidth: 3 }]}>
                    <Text style={[styles.receptionStatValSmall, { color: '#6366f1' }]}>{doneCount}</Text>
                    <Text style={styles.receptionStatLabelSmall} numberOfLines={2}>Appointments Completed</Text>
                  </Surface>
                </TouchableOpacity>
                <TouchableOpacity style={{ flex: 1 }} onPress={() => handleStatClick('Follow-up Opted', p => (p.status === 'completed' || p.status === 'done' || p.doctorStatus === 'prescribed') && p.followUpInterval && p.followUpInterval !== 'No Follow-up' && p.followUpInterval !== '')}>
                  <Surface style={[styles.receptionStatCardSmall, { flex: undefined, width: '100%', borderLeftColor: '#8b5cf6', borderLeftWidth: 3 }]}>
                    <Text style={[styles.receptionStatValSmall, { color: '#8b5cf6' }]}>{followUpOptedCount}</Text>
                    <Text style={styles.receptionStatLabelSmall} numberOfLines={2}>Follow-up Opted</Text>
                  </Surface>
                </TouchableOpacity>
                <TouchableOpacity style={{ flex: 1 }} onPress={() => handleStatClick('Follow-up Not Opted', p => {
                  const isDone = p.status === 'completed' || p.status === 'done' || p.doctorStatus === 'prescribed';
                  const isOpted = p.followUpInterval && p.followUpInterval !== 'No Follow-up' && p.followUpInterval !== '';
                  return isDone && !isOpted;
                })}>
                  <Surface style={[styles.receptionStatCardSmall, { flex: undefined, width: '100%', borderLeftColor: '#ef4444', borderLeftWidth: 3 }]}>
                    <Text style={[styles.receptionStatValSmall, { color: '#ef4444' }]}>{followUpNotOptedCount}</Text>
                    <Text style={styles.receptionStatLabelSmall} numberOfLines={2}>Follow-up Not Opted</Text>
                  </Surface>
                </TouchableOpacity>
              </View>
            )}



            {/* 1. UPCOMING APPOINTMENTS SECTION */}
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitleMain}>Upcoming Appointments ({waitingCount})</Text>
              <TouchableOpacity onPress={() => navigation.navigate('UpcomingAppointments')}>
                <Text style={styles.viewAllText}>View All</Text>
              </TouchableOpacity>
            </View>
            {patientsLoading ? (
              <ActivityIndicator color={COLORS.primary} style={{ marginVertical: 16 }} />
            ) : todayPatientsFiltered.filter(p => p.status === 'waiting').length === 0 ? (
              <Surface style={styles.emptyQueueCardMini}>
                <Text style={styles.emptyQueueTextMini}>No upcoming waiting appointments.</Text>
                <Button
                  mode="contained"
                  buttonColor={COLORS.primary}
                  onPress={() => setActiveTab && setActiveTab('RegisterPatient')}
                  style={{ marginTop: 10, borderRadius: 8 }}
                  labelStyle={{ fontSize: 11, paddingVertical: 0 }}
                >
                  Book Appointment
                </Button>
              </Surface>
            ) : (
              todayPatientsFiltered
                .filter(p => p.status === 'waiting')
                .slice(0, 5)
                .map((patient, index) => {
                  const absoluteIndex = todayPatientsFiltered.filter(p => p.status === 'waiting').findIndex(p => p.id === patient.id);
                  const queueNumberText = absoluteIndex !== -1 ? `Q${absoluteIndex + 1}` : 'Q?';
                  return (
                    <Surface key={patient.id} style={styles.queueItemCard}>
                      <View style={styles.queueHeader}>
                        <Avatar.Text
                          size={32}
                          label={patient.fullName ? patient.fullName.split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase() : 'P'}
                          style={{ backgroundColor: COLORS.secondary + '15' }}
                          labelStyle={{ color: COLORS.secondary, fontWeight: '800', fontSize: 10 }}
                        />
                        <View style={{
                          backgroundColor: '#eff6ff', borderColor: '#bfdbfe', borderWidth: 1,
                          borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2, marginLeft: 8
                        }}>
                          <Text style={{ color: '#1e40af', fontSize: 10, fontWeight: '800' }}>{queueNumberText}</Text>
                        </View>
                        <View style={{ flex: 1, marginLeft: 10 }}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 4 }}>
                            <Text style={styles.queueName}>{patient.fullName}</Text>
                            {(patient.isOnline || patient.source === 'appointments' || patient._type === 'online' || patient.source === 'UserApp' || patient.source === 'Patient App' || patient.raw?.source === 'appointments' || patient.raw?.source === 'UserApp' || patient.raw?.source === 'Patient App') && (
                              <View style={{
                                backgroundColor: '#f5f3ff',
                                borderColor: '#ddd6fe',
                                borderWidth: 1,
                                borderRadius: 6,
                                paddingHorizontal: 4,
                                paddingVertical: 1,
                                marginLeft: 4
                              }}>
                                <Text style={{
                                  color: '#7c3aed',
                                  fontSize: 7,
                                  fontWeight: '800',
                                  letterSpacing: 0.3
                                }}>APP</Text>
                              </View>
                            )}
                            {activePackageMobiles.has(patient.phone) && (
                              <View style={{
                                backgroundColor: '#ecfdf5',
                                borderColor: '#a7f3d0',
                                borderWidth: 1,
                                borderRadius: 6,
                                paddingHorizontal: 4,
                                paddingVertical: 1,
                                marginLeft: 4
                              }}>
                                <Text style={{
                                  color: '#047857',
                                  fontSize: 7,
                                  fontWeight: '800',
                                  letterSpacing: 0.3
                                }}>PKG</Text>
                              </View>
                            )}
                          </View>
                          <Text style={styles.queueSubtext}>Dr. {patient.doctor || 'Unassigned'}</Text>
                        </View>
                        <View style={styles.timeSlotBadge}>
                          <Clock size={10} color="#258ec8" style={{ marginRight: 3 }} />
                          <Text style={styles.timeSlotBadgeText}>{patient.appointmentTime || '09:30 AM'}</Text>
                        </View>
                        <TouchableOpacity
                          style={styles.queueArrow}
                          onPress={() => navigation.navigate('PatientDetails', { patientId: patient.id })}
                        >
                          <ChevronRight size={16} color={COLORS.muted} />
                        </TouchableOpacity>
                      </View>

                      {/* Action Footer – WhatsApp & Reschedule Icon Buttons */}
                      <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 12, gap: 10, borderTopWidth: 1, borderTopColor: '#f1f5f9', paddingTop: 12 }}>
                        <TouchableOpacity
                          style={{ padding: 6, backgroundColor: 'rgba(37, 142, 200, 0.1)', borderRadius: 8 }}
                          onPress={() => handleMoveQueueDash(patient, 'up')}
                        >
                          <ArrowUp size={16} color="#258ec8" />
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={{ padding: 6, backgroundColor: 'rgba(37, 142, 200, 0.1)', borderRadius: 8 }}
                          onPress={() => handleMoveQueueDash(patient, 'down')}
                        >
                          <ArrowDown size={16} color="#258ec8" />
                        </TouchableOpacity>
                        <View style={{ flex: 1 }} />
                        <TouchableOpacity
                          style={{
                            width: 34, height: 34, borderRadius: 17,
                            borderWidth: 1.5, borderColor: '#25d366',
                            backgroundColor: 'rgba(37,211,102,0.07)',
                            alignItems: 'center', justifyContent: 'center'
                          }}
                          onPress={() => handleWhatsAppDash(patient.phone, patient.fullName)}
                        >
                          <WhatsAppIcon size={16} color="#25d366" />
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={{
                            width: 34, height: 34, borderRadius: 17,
                            borderWidth: 1.5, borderColor: '#258ec8',
                            backgroundColor: 'rgba(37,142,200,0.07)',
                            alignItems: 'center', justifyContent: 'center'
                          }}
                          onPress={() => openRescheduleDash(patient)}
                        >
                          <CalendarClock size={16} color="#258ec8" />
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={{
                            width: 34, height: 34, borderRadius: 17,
                            borderWidth: 1.5, borderColor: '#ef4444',
                            backgroundColor: 'rgba(239,68,68,0.07)',
                            alignItems: 'center', justifyContent: 'center'
                          }}
                          onPress={() => handleDeleteAppointment(patient)}
                        >
                          <Trash2 size={16} color="#ef4444" />
                        </TouchableOpacity>
                      </View>
                    </Surface>
                  );
                })
            )}

            {/* 1.5. IN CONSULTATION SECTION */}
            <View style={[styles.sectionHeader, { marginTop: 24 }]}>
              <Text style={styles.sectionTitleMain}>Active Consultations ({inConsultationCount + completedUnpaidCount})</Text>
            </View>

            {patientsLoading ? (
              <ActivityIndicator color={COLORS.primary} style={{ marginVertical: 16 }} />
            ) : todayPatientsFiltered.filter(p => p.status === 'in-consultation' || (p.status === 'completed' && p.paymentStatus !== 'paid')).length === 0 ? (
              <Surface style={styles.emptyQueueCardMini}>
                <Text style={styles.emptyQueueTextMini}>No patients currently in consultation or awaiting payment.</Text>
              </Surface>
            ) : (
              todayPatientsFiltered
                .filter(p => p.status === 'in-consultation' || (p.status === 'completed' && p.paymentStatus !== 'paid'))
                .slice(0, 5)
                .map(patient => (
                  <Surface key={patient.id} style={styles.queueItemCard}>
                    <View style={styles.queueHeader}>
                      <Avatar.Text
                        size={36}
                        label={patient.fullName ? patient.fullName.split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase() : 'P'}
                        style={{ backgroundColor: COLORS.secondary + '15' }}
                        labelStyle={{ color: COLORS.secondary, fontWeight: '800', fontSize: 12 }}
                      />
                      <View style={{ flex: 1, marginLeft: 12 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 4 }}>
                          <Text style={styles.queueName}>{patient.fullName}</Text>
                          {activePackageMobiles.has(patient.phone) && (
                            <View style={{
                              backgroundColor: '#ecfdf5',
                              borderColor: '#a7f3d0',
                              borderWidth: 1,
                              borderRadius: 6,
                              paddingHorizontal: 4,
                              paddingVertical: 1,
                              marginLeft: 4
                            }}>
                              <Text style={{
                                color: '#047857',
                                fontSize: 7,
                                fontWeight: '800',
                                letterSpacing: 0.3
                              }}>PKG</Text>
                            </View>
                          )}
                        </View>
                        <Text style={styles.queueSubtext}>With Dr. {patient.doctor?.split(' ').pop() || 'Consultant'}</Text>
                      </View>
                      {patient.status === 'completed' && patient.paymentStatus !== 'paid' ? (
                        <TouchableOpacity
                          style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: '#f59e0b', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8, elevation: 1 }}
                          onPress={() => handleOpenPaymentModal(patient)}
                        >
                          <Text style={{ fontSize: 11, fontWeight: '800', color: '#fff', marginLeft: 2 }}>Collect Fee</Text>
                        </TouchableOpacity>
                      ) : (
                        <View style={[styles.completedBadge, { backgroundColor: '#e0f2fe' }]}>
                          <Clock size={11} color="#0284c7" style={{ marginRight: 4 }} />
                          <Text style={[styles.completedBadgeText, { color: '#0284c7' }]}>IN PROGRESS</Text>
                        </View>
                      )}
                      <TouchableOpacity
                        style={styles.queueArrow}
                        onPress={() => navigation.navigate('PatientDetails', { patientId: patient.id })}
                      >
                        <ChevronRight size={18} color={COLORS.muted} />
                      </TouchableOpacity>
                    </View>

                    {/* Action Footer – WhatsApp & Reschedule Icon Buttons */}
                    <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 12, gap: 10, borderTopWidth: 1, borderTopColor: '#f1f5f9', paddingTop: 12 }}>
                      <TouchableOpacity
                        style={{
                          width: 34, height: 34, borderRadius: 17,
                          borderWidth: 1.5, borderColor: '#25d366',
                          backgroundColor: 'rgba(37,211,102,0.07)',
                          alignItems: 'center', justifyContent: 'center'
                        }}
                        onPress={() => handleWhatsAppDash(patient.phone, patient.fullName)}
                      >
                        <WhatsAppIcon size={16} color="#25d366" />
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={{
                          width: 34, height: 34, borderRadius: 17,
                          borderWidth: 1.5, borderColor: '#258ec8',
                          backgroundColor: 'rgba(37,142,200,0.07)',
                          alignItems: 'center', justifyContent: 'center'
                        }}
                        onPress={() => openRescheduleDash(patient)}
                      >
                        <CalendarClock size={16} color="#258ec8" />
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={{
                          width: 34, height: 34, borderRadius: 17,
                          borderWidth: 1.5, borderColor: '#ef4444',
                          backgroundColor: 'rgba(239,68,68,0.07)',
                          alignItems: 'center', justifyContent: 'center'
                        }}
                        onPress={() => handleDeleteAppointment(patient)}
                      >
                        <Trash2 size={16} color="#ef4444" />
                      </TouchableOpacity>
                    </View>
                  </Surface>
                ))
            )}

            {/* 2. COMPLETED TODAY SECTION */}
            <View style={[styles.sectionHeader, { marginTop: 24 }]}>
              <Text style={styles.sectionTitleMain}>Completed Appointments Today ({completedPaidCount})</Text>
            </View>

            {patientsLoading ? (
              <ActivityIndicator color={COLORS.primary} style={{ marginVertical: 16 }} />
            ) : todayPatientsFiltered.filter(p => p.status === 'completed' || p.status === 'done').length === 0 ? (
              <Surface style={styles.emptyQueueCardMini}>
                <Text style={styles.emptyQueueTextMini}>No completed appointments today yet.</Text>
              </Surface>
            ) : (
              todayPatientsFiltered
                .filter(p => p.status === 'completed' || p.status === 'done')
                .map(patient => (
                  <Surface key={patient.id} style={styles.queueItemCard}>
                    <View style={styles.queueHeader}>
                      <Avatar.Text
                        size={36}
                        label={patient.fullName ? patient.fullName.split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase() : 'P'}
                        style={{ backgroundColor: COLORS.success + '15' }}
                        labelStyle={{ color: COLORS.success, fontWeight: '800', fontSize: 12 }}
                      />
                      <View style={{ flex: 1, marginLeft: 12 }}>
                        <Text style={[styles.queueName, { textDecorationLine: 'line-through', color: COLORS.muted }]}>{patient.fullName}</Text>
                        <Text style={styles.queueSubtext}>Completed with Dr. {patient.doctor?.split(' ').pop() || 'Consultant'}</Text>
                      </View>
                      {patient.status === 'completed' ? (
                        <TouchableOpacity
                          style={{ backgroundColor: '#10b981', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6, marginRight: 4, justifyContent: 'center', alignItems: 'center' }}
                          onPress={async () => {
                            try {
                              const collectionName = patient.firestoreCollection || (patient._type === 'online' ? 'appointments' : 'patients');
                              await updateDoc(doc(db, collectionName, patient.id), {
                                status: 'done',
                                updatedAt: serverTimestamp()
                              });
                              Alert.alert('Visit Completed', 'Patient visit has been finalized successfully!');
                            } catch (e) {
                              Alert.alert('Error', 'Failed to complete visit: ' + e.message);
                            }
                          }}
                        >
                          <Text style={{ fontSize: 9, fontWeight: '800', color: '#fff' }}>Complete Visit</Text>
                        </TouchableOpacity>
                      ) : (
                        <View style={styles.completedBadge}>
                          <CheckCircle2 size={11} color="#10b981" style={{ marginRight: 4 }} />
                          <Text style={styles.completedBadgeText}>PAID</Text>
                        </View>
                      )}
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginLeft: 8 }}>
                        <TouchableOpacity
                          style={{ padding: 6, backgroundColor: '#ecfdf5', borderRadius: 6, borderWidth: 1, borderColor: '#d1fae5' }}
                          onPress={() => handleShareReceiptWhatsApp(patient)}
                        >
                          <WhatsAppIcon size={14} color="#25d366" />
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={{ padding: 6, backgroundColor: '#eff6ff', borderRadius: 6, borderWidth: 1, borderColor: '#dbeafe' }}
                          onPress={() => handleShareReceiptPDF(patient)}
                        >
                          <FileText size={14} color="#258ec8" />
                        </TouchableOpacity>
                      </View>
                      <TouchableOpacity
                        style={styles.queueArrow}
                        onPress={() => navigation.navigate('PatientDetails', { patientId: patient.id })}
                      >
                        <ChevronRight size={18} color={COLORS.muted} />
                      </TouchableOpacity>
                    </View>
                  </Surface>
                ))
            )}

          </View>
        ) : userData?.role === 'doctor' && !isEmailLogin ? (
          /* 🩺 HIGH-FIDELITY DOCTOR CLINICAL DASHBOARD VIEW */
          <View>
            {/* Global Appointments Summary */}

            {/* Global Date Filter for Doctor */}
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
              <View style={{ flex: 1, marginRight: 8 }}>
                <Text style={styles.doctorWelcomeText} numberOfLines={1}>Welcome, Dr. {userData?.name || 'Consultant'} 🩺</Text>
                <Text style={styles.doctorSubWelcome} numberOfLines={1}>{userData?.branchName || 'Hyderabad Clinic'} • Live Queue</Text>
              </View>
              <TouchableOpacity
                style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8, borderWidth: 1, borderColor: COLORS.border, flexShrink: 1, maxWidth: 140 }}
                onPress={() => setShowDashboardDatePicker(true)}
              >
                <CalendarClock size={14} color={COLORS.primary} style={{ marginRight: 4, flexShrink: 0 }} />
                <Text style={{ fontSize: 12, fontWeight: '600', color: COLORS.text }} numberOfLines={1}>
                  {dashboardDate.getDate() === new Date().getDate() && dashboardDate.getMonth() === new Date().getMonth() && dashboardDate.getFullYear() === new Date().getFullYear()
                    ? 'Today'
                    : dashboardDate.toLocaleDateString('en-GB')}
                </Text>
              </TouchableOpacity>
            </View>

            {showDashboardDatePicker && (
              <DateTimePicker
                value={dashboardDate}
                mode="date"
                display="default"
                onValueChange={(event, selectedDate) => {
                  setShowDashboardDatePicker(false);
                  if (selectedDate) {
                    setDashboardDate(selectedDate);
                  }
                }}
                onDismiss={() => setShowDashboardDatePicker(false)}
              />
            )}

            {/* Branch Filter Chips */}
            <View style={{ marginBottom: 16 }}>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 2 }}>
                <TouchableOpacity
                  onPress={() => setDashSelectedBranch('All Branches')}
                  style={{
                    paddingHorizontal: 12, paddingVertical: 6, borderRadius: 16, marginRight: 8,
                    backgroundColor: dashSelectedBranch === 'All Branches' ? COLORS.primary : '#fff',
                    borderWidth: 1, borderColor: dashSelectedBranch === 'All Branches' ? COLORS.primary : COLORS.border
                  }}
                >
                  <Text style={{ fontSize: 12, fontWeight: '600', color: dashSelectedBranch === 'All Branches' ? '#fff' : COLORS.text }}>All Branches</Text>
                </TouchableOpacity>
                {Array.from(new Set(todayPatientsFiltered.map(p => normalizeBranchName(p.branchName || p.branchId)).filter(Boolean))).map(branch => (
                  <TouchableOpacity
                    key={branch}
                    onPress={() => setDashSelectedBranch(branch)}
                    style={{
                      paddingHorizontal: 12, paddingVertical: 6, borderRadius: 16, marginRight: 8,
                      backgroundColor: dashSelectedBranch === branch ? COLORS.primary : '#fff',
                      borderWidth: 1, borderColor: dashSelectedBranch === branch ? COLORS.primary : COLORS.border
                    }}
                  >
                    <Text style={{ fontSize: 12, fontWeight: '600', color: dashSelectedBranch === branch ? '#fff' : COLORS.text }}>{branch}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </View>

            {/* Doctor Summary Boxes */}
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 20, gap: 8 }}>
              <View style={{ flex: 1, padding: 8, borderRadius: 10, backgroundColor: COLORS.secondary, elevation: 2, alignItems: 'center', justifyContent: 'center' }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 2 }}>
                  <Users size={10} color="#fff" style={{ marginRight: 4 }} />
                  <Text style={{ fontSize: 9, fontWeight: '700', color: '#fff', textTransform: 'uppercase' }}>Total</Text>
                </View>
                <Text style={{ fontSize: 20, fontWeight: '800', color: '#fff' }}>{docTotalCount}</Text>
              </View>
              <View style={{ flex: 1, padding: 8, borderRadius: 10, backgroundColor: COLORS.primary, elevation: 2, alignItems: 'center', justifyContent: 'center' }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 2 }}>
                  <Clock size={10} color="#fff" style={{ marginRight: 4 }} />
                  <Text style={{ fontSize: 9, fontWeight: '700', color: '#fff', textTransform: 'uppercase' }}>Ongoing</Text>
                </View>
                <Text style={{ fontSize: 20, fontWeight: '800', color: '#fff' }}>{docActiveCount}</Text>
              </View>
              <View style={{ flex: 1, padding: 8, borderRadius: 10, backgroundColor: '#0ea5e9', elevation: 2, alignItems: 'center', justifyContent: 'center' }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 2 }}>
                  <CheckCircle2 size={10} color="#fff" style={{ marginRight: 4 }} />
                  <Text style={{ fontSize: 9, fontWeight: '700', color: '#fff', textTransform: 'uppercase' }}>Completed</Text>
                </View>
                <Text style={{ fontSize: 20, fontWeight: '800', color: '#fff' }}>{docCompletedCount}</Text>
              </View>
            </View>

            {/* Live Queue Header */}
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitleMain}>My Consultation History</Text>
              <TouchableOpacity onPress={() => fetchLastPunch()}>
                <RefreshCw size={16} color={COLORS.secondary} />
              </TouchableOpacity>
            </View>

            {/* Active Consultation List */}
            {patientsLoading ? (
              <ActivityIndicator color={COLORS.primary} style={{ marginVertical: 24 }} />
            ) : todayPatientsFiltered.filter(p => {
              if (dashSelectedBranch !== 'All Branches' && normalizeBranchName(p.branchName || p.branchId) !== dashSelectedBranch) return false;
              if (!p.doctor) return false;
              const docNorm = normalizeDoctorName(userData?.name || '');
              const patDocNorm = normalizeDoctorName(p.doctor);
              const isMine = patDocNorm && docNorm && (patDocNorm.includes(docNorm) || docNorm.includes(patDocNorm));
              const isCompleted = p.status === 'completed' || p.doctorStatus === 'prescribed' || p.status === 'done';
              const isOnlineUnpaid = p.status === 'booked' && p.paymentStatus !== 'paid';
              return isMine && !isCompleted && !isOnlineUnpaid;
            }).length === 0 ? (
              <Surface style={styles.emptyQueueCardMini}>
                <Text style={styles.emptyQueueTextMini}>No active patients assigned to you right now.</Text>
              </Surface>
            ) : (
              todayPatientsFiltered
                .filter(p => {
                  if (dashSelectedBranch !== 'All Branches' && normalizeBranchName(p.branchName || p.branchId) !== dashSelectedBranch) return false;
                  if (!p.doctor) return false;
                  const docNorm = normalizeDoctorName(userData?.name || '');
                  const patDocNorm = normalizeDoctorName(p.doctor);
                  const isMine = patDocNorm && docNorm && (patDocNorm.includes(docNorm) || docNorm.includes(patDocNorm));
                  const isCompleted = p.status === 'completed' || p.doctorStatus === 'prescribed' || p.status === 'done';
                  const isOnlineUnpaid = p.status === 'booked' && p.paymentStatus !== 'paid';
                  return isMine && !isCompleted && !isOnlineUnpaid;
                })
                .sort((a, b) => {
                  const qA = typeof a.queueOrder === 'number' ? a.queueOrder : Infinity;
                  const qB = typeof b.queueOrder === 'number' ? b.queueOrder : Infinity;
                  if (qA !== qB) return qA - qB;
                  const timeA = a.createdAt?.toDate ? a.createdAt.toDate().getTime() : (a.createdAt ? new Date(a.createdAt).getTime() : 0);
                  const timeB = b.createdAt?.toDate ? b.createdAt.toDate().getTime() : (b.createdAt ? new Date(b.createdAt).getTime() : 0);
                  return timeA - timeB;
                })
                .map(patient => (
                  <Surface key={patient.id} style={styles.queueItemCard}>
                    <View style={styles.queueHeader}>
                      <Avatar.Text
                        size={32}
                        label={patient.fullName ? patient.fullName.split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase() : 'P'}
                        style={{ backgroundColor: patient.status === 'in-consultation' ? COLORS.secondary + '15' : '#f59e0b15' }}
                        labelStyle={{ color: patient.status === 'in-consultation' ? COLORS.secondary : '#f59e0b', fontWeight: '800', fontSize: 10 }}
                      />
                      <View style={{ flex: 1, marginLeft: 10 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 4 }}>
                          <Text style={styles.queueName}>
                            {patient.fullName}
                          </Text>
                          {!!patient.branchName && (
                            <View style={{ backgroundColor: '#ecfdf5', borderColor: '#a7f3d0', borderWidth: 1, borderRadius: 6, paddingHorizontal: 4, paddingVertical: 1 }}>
                              <Text style={{ color: '#047857', fontSize: 7, fontWeight: '800', letterSpacing: 0.3 }}>{patient.branchName.toUpperCase()}</Text>
                            </View>
                          )}
                          {(patient.isOnline || patient.source === 'appointments' || patient._type === 'online' || patient.source === 'UserApp' || patient.source === 'Patient App' || patient.raw?.source === 'appointments' || patient.raw?.source === 'UserApp' || patient.raw?.source === 'Patient App') && (
                            <View style={{
                              backgroundColor: '#f5f3ff',
                              borderColor: '#ddd6fe',
                              borderWidth: 1,
                              borderRadius: 6,
                              paddingHorizontal: 4,
                              paddingVertical: 1
                            }}>
                              <Text style={{
                                color: '#7c3aed',
                                fontSize: 7,
                                fontWeight: '800',
                                letterSpacing: 0.3
                              }}>APP</Text>
                            </View>
                          )}
                          {activePackageMobiles.has(patient.phone) && (
                            <View style={{ backgroundColor: '#ecfdf5', borderColor: '#a7f3d0', borderWidth: 1, borderRadius: 6, paddingHorizontal: 4, paddingVertical: 1 }}>
                              <Text style={{ color: '#047857', fontSize: 7, fontWeight: '800', letterSpacing: 0.3 }}>PKG</Text>
                            </View>
                          )}
                        </View>
                        <Text style={styles.queueSubtext} numberOfLines={1}>
                          {patient.complaint || 'General Checkup'}
                        </Text>
                      </View>

                      <View style={{ alignItems: 'flex-end', gap: 6 }}>
                        <View style={styles.timeSlotBadge}>
                          <Clock size={11} color="#258ec8" style={{ marginRight: 4 }} />
                          <Text style={styles.timeSlotBadgeText}>{patient.appointmentTime || '09:30 AM'}</Text>
                        </View>

                        {patient.status === 'waiting' || patient.status === 'booked' ? (
                          <TouchableOpacity
                            style={[styles.consultBtn, { backgroundColor: '#10b981' }]}
                            onPress={() => handleStartConsultation(patient.id, patient._type)}
                          >
                            <Play size={10} color="white" fill="white" />
                            <Text style={styles.consultBtnText}>Start</Text>
                          </TouchableOpacity>
                        ) : (
                          <TouchableOpacity
                            style={[styles.consultBtn, { backgroundColor: COLORS.secondary }]}
                            onPress={() => navigation.navigate('PatientDetails', { patientId: patient.id })}
                          >
                            <Eye size={10} color="white" />
                            <Text style={styles.consultBtnText}>Resume</Text>
                          </TouchableOpacity>
                        )}
                      </View>
                    </View>
                  </Surface>
                ))
            )}

            {/* Completed Consultations List */}
            <View style={[styles.sectionHeader, { marginTop: 24 }]}>
              <Text style={styles.sectionTitleMain}>Completed Consultations</Text>
            </View>

            {patientsLoading ? (
              <ActivityIndicator color={COLORS.primary} style={{ marginVertical: 24 }} />
            ) : todayPatientsFiltered.filter(p => {
              if (dashSelectedBranch !== 'All Branches' && normalizeBranchName(p.branchName || p.branchId) !== dashSelectedBranch) return false;
              if (!p.doctor) return false;
              const docNorm = normalizeDoctorName(userData?.name || '');
              const patDocNorm = normalizeDoctorName(p.doctor);
              const isMine = patDocNorm && docNorm && (patDocNorm.includes(docNorm) || docNorm.includes(patDocNorm));
              const isCompleted = p.status === 'completed' || p.doctorStatus === 'prescribed' || p.status === 'done';
              return isMine && isCompleted;
            }).length === 0 ? (
              <Surface style={styles.emptyQueueCardMini}>
                <Text style={styles.emptyQueueTextMini}>No completed consultations yet.</Text>
              </Surface>
            ) : (
              todayPatientsFiltered
                .filter(p => {
                  if (dashSelectedBranch !== 'All Branches' && normalizeBranchName(p.branchName || p.branchId) !== dashSelectedBranch) return false;
                  if (!p.doctor) return false;
                  const docNorm = normalizeDoctorName(userData?.name || '');
                  const patDocNorm = normalizeDoctorName(p.doctor);
                  const isMine = patDocNorm && docNorm && (patDocNorm.includes(docNorm) || docNorm.includes(patDocNorm));
                  const isCompleted = p.status === 'completed' || p.doctorStatus === 'prescribed' || p.status === 'done';
                  return isMine && isCompleted;
                })
                .sort((a, b) => {
                  const qA = typeof a.queueOrder === 'number' ? a.queueOrder : Infinity;
                  const qB = typeof b.queueOrder === 'number' ? b.queueOrder : Infinity;
                  if (qA !== qB) return qA - qB;
                  const timeA = a.createdAt?.toDate ? a.createdAt.toDate().getTime() : (a.createdAt ? new Date(a.createdAt).getTime() : 0);
                  const timeB = b.createdAt?.toDate ? b.createdAt.toDate().getTime() : (b.createdAt ? new Date(b.createdAt).getTime() : 0);
                  return timeA - timeB;
                })
                .map(patient => (
                  <Surface key={patient.id} style={styles.queueItemCard}>
                    <View style={styles.queueHeader}>
                      <Avatar.Text
                        size={32}
                        label={patient.fullName ? patient.fullName.split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase() : 'P'}
                        style={{ backgroundColor: COLORS.success + '15' }}
                        labelStyle={{ color: COLORS.success, fontWeight: '800', fontSize: 10 }}
                      />
                      <View style={{ flex: 1, marginLeft: 10 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 4 }}>
                          <Text style={[styles.queueName, { textDecorationLine: 'line-through', color: COLORS.muted }]}>
                            {patient.fullName}
                          </Text>
                        </View>
                        <Text style={styles.queueSubtext} numberOfLines={1}>
                          {patient.status === 'in-consultation' ? 'At Reception / Pharmacy' : 'Fully Checkout Completed'}
                        </Text>
                      </View>

                      <View style={{ alignItems: 'flex-end', gap: 6 }}>
                        <View style={styles.completedBadge}>
                          <CheckCircle2 size={10} color="#10b981" style={{ marginRight: 2 }} />
                          <Text style={styles.completedBadgeText}>DONE</Text>
                        </View>

                        <TouchableOpacity
                          style={[styles.consultBtn, { backgroundColor: COLORS.muted, marginTop: 4 }]}
                          onPress={() => navigation.navigate('PatientDetails', { patientId: patient.id })}
                        >
                          <Eye size={10} color="white" />
                          <Text style={styles.consultBtnText}>View File</Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  </Surface>
                ))
            )}

            {/* Quick Slim Attendance Punch Card for Doctors is hidden */}
          </View>
        ) : (
          /* REGULAR CLINIC STAFF VIEW */
          <View>


            {/* Main Attendance Card */}
            {['staff', 'receptionist', 'admin'].includes(userData?.role) && (
              <Surface style={styles.mainPunchCard}>
                <View style={styles.attendanceHeader}>
                  <Text style={styles.attendanceTitle}>Attendance Status</Text>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Calendar size={14} color={COLORS.muted} />
                    <Text style={styles.currentDate}>{new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}</Text>
                  </View>
                </View>

                <View style={styles.punchDetailsRow}>
                  <View style={styles.statusLeft}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <View style={[
                        styles.statusIndicator,
                        { backgroundColor: punchStatus === 'login' ? COLORS.success : punchStatus === 'completed' ? COLORS.secondary : COLORS.muted }
                      ]} />
                      <Text style={styles.punchStatusMain}>
                        {punchStatus === 'login' ? 'Punched IN' : punchStatus === 'completed' ? 'Attendance Completed' : 'Punched OUT'}
                      </Text>
                    </View>
                    <Text style={styles.sinceText}>
                      {punchStatus === 'completed'
                        ? 'Completed for today'
                        : `Since ${lastActionTime ? lastActionTime.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : '--:--'}`}
                    </Text>
                  </View>

                  <View style={styles.divider} />

                  <View style={styles.statusRight}>
                    <Text style={styles.timeBig}>{new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}</Text>
                    <Text style={styles.ampm}>{new Date().toLocaleTimeString('en-IN', { hour12: true }).split(' ')[1]}</Text>
                  </View>
                </View>

                <TouchableOpacity
                  style={[
                    styles.bigPunchBtn,
                    { backgroundColor: punchStatus === 'login' ? COLORS.danger : punchStatus === 'completed' ? '#cbd5e1' : COLORS.success }
                  ]}
                  onPress={handlePunch}
                  disabled={punching || punchStatus === 'completed'}
                >
                  {punching ? (
                    <ActivityIndicator color="white" />
                  ) : (
                    <>
                      {punchStatus === 'completed' ? (
                        <CheckCircle2 size={20} color="#64748b" style={{ marginRight: 8 }} />
                      ) : (
                        <LogOut size={20} color="white" style={{ marginRight: 8 }} />
                      )}
                      <Text style={[styles.bigPunchBtnText, punchStatus === 'completed' && { color: '#64748b' }]}>
                        {punchStatus === 'login' ? 'Punch OUT' : punchStatus === 'completed' ? 'Completed for Today' : 'Punch IN'}
                      </Text>
                    </>
                  )}
                </TouchableOpacity>
              </Surface>
            )}

            {/* This Month Summary */}
            {['staff', 'receptionist', 'admin'].includes(userData?.role) && (
              <>
                <View style={[styles.sectionHeader, { maxWidth: 350, alignSelf: 'center', width: '100%' }]}>
                  <Text style={styles.sectionTitleMain}>This Month Attendance</Text>
                  <TouchableOpacity onPress={() => navigation.navigate('MyAttendance')}>
                    <Text style={styles.viewAllText}>View Logs</Text>
                  </TouchableOpacity>
                </View>

                <Surface style={styles.glassAttendanceCard}>
                  <View style={styles.glassCardHeader}>
                    <Text style={styles.glassCardTitle}>Monthly Metrics</Text>
                    <Text style={styles.glassCardSub}>Total Working Days: {monthlyMetrics.totalWorkingDays || 0}</Text>
                  </View>

                  <View style={styles.metricsGrid}>
                    {/* Present Metric */}
                    <TouchableOpacity
                      style={styles.metricCardItem}
                      activeOpacity={0.7}
                      onPress={() => Alert.alert('Present Days', 'Total days you have punched in and attended work this month.')}
                    >
                      <View style={[styles.metricIconBg, { backgroundColor: '#e8fbf0' }]}>
                        <CheckCircle2 size={16} color="#22C55E" />
                      </View>
                      <Text style={styles.metricCardVal}>{monthlyMetrics.present}</Text>
                      <Text style={styles.metricCardLbl} numberOfLines={1}>Present</Text>
                      <Text style={styles.metricCardPct}>{((monthlyMetrics.present / (monthlyMetrics.totalWorkingDays || 1)) * 100).toFixed(0)}%</Text>
                    </TouchableOpacity>

                    {/* Late Metric */}
                    <TouchableOpacity
                      style={styles.metricCardItem}
                      activeOpacity={0.7}
                      onPress={() => Alert.alert('Late Days', 'Total days you punched in after the 9:30 AM grace period.')}
                    >
                      <View style={[styles.metricIconBg, { backgroundColor: '#fef2f2' }]}>
                        <Clock size={16} color="#EF4444" />
                      </View>
                      <Text style={styles.metricCardVal}>{monthlyMetrics.late}</Text>
                      <Text style={styles.metricCardLbl} numberOfLines={1}>Late</Text>
                      <Text style={styles.metricCardPct}>{((monthlyMetrics.late / (monthlyMetrics.totalWorkingDays || 1)) * 100).toFixed(0)}%</Text>
                    </TouchableOpacity>

                    {/* Half Day Metric */}
                    <TouchableOpacity
                      style={styles.metricCardItem}
                      activeOpacity={0.7}
                      onPress={() => Alert.alert('Half Days', 'Total days with work hours between 0.5 and 5 hours, or approved half-day leave.')}
                    >
                      <View style={[styles.metricIconBg, { backgroundColor: '#fdfbeb' }]}>
                        <Calendar size={16} color="#F59E0B" />
                      </View>
                      <Text style={styles.metricCardVal}>{monthlyMetrics.halfDay}</Text>
                      <Text style={styles.metricCardLbl} numberOfLines={1}>Half Day</Text>
                      <Text style={styles.metricCardPct}>{((monthlyMetrics.halfDay / (monthlyMetrics.totalWorkingDays || 1)) * 100).toFixed(0)}%</Text>
                    </TouchableOpacity>

                    {/* Permission Metric */}
                    <TouchableOpacity
                      style={styles.metricCardItem}
                      activeOpacity={0.7}
                      onPress={() => Alert.alert('Permissions', 'Total approved 1-hour permission requests this month.')}
                    >
                      <View style={[styles.metricIconBg, { backgroundColor: '#eff6ff' }]}>
                        <FileCheck size={16} color="#3B82F6" />
                      </View>
                      <Text style={styles.metricCardVal}>{monthlyMetrics.permissions}</Text>
                      <Text style={styles.metricCardLbl} numberOfLines={1}>Permission</Text>
                      <Text style={styles.metricCardPct}>{((monthlyMetrics.permissions / (monthlyMetrics.totalWorkingDays || 1)) * 100).toFixed(0)}%</Text>
                    </TouchableOpacity>

                    {/* Absent Metric */}
                    <TouchableOpacity
                      style={styles.metricCardItem}
                      activeOpacity={0.7}
                      onPress={() => Alert.alert('Absent Days', 'Working days where you did not punch in and had no approved leaves.')}
                    >
                      <View style={[styles.metricIconBg, { backgroundColor: '#f3f4f6' }]}>
                        <AlertCircle size={16} color="#9CA3AF" />
                      </View>
                      <Text style={styles.metricCardVal}>{monthlyMetrics.absent}</Text>
                      <Text style={styles.metricCardLbl} numberOfLines={1}>Absent</Text>
                      <Text style={styles.metricCardPct}>{((monthlyMetrics.absent / (monthlyMetrics.totalWorkingDays || 1)) * 100).toFixed(0)}%</Text>
                    </TouchableOpacity>
                  </View>
                </Surface>

                {/* My Applied Leaves Section */}
                <View style={[styles.sectionHeader, { marginTop: 24, maxWidth: 350, alignSelf: 'center', width: '100%' }]}>
                  <Text style={styles.sectionTitleMain}>My Applied Leaves</Text>
                  <TouchableOpacity onPress={() => navigation.navigate('LeaveRequest')}>
                    <Text style={styles.viewAllText}>View History</Text>
                  </TouchableOpacity>
                </View>

                {myLeaves.length === 0 ? (
                  <Surface style={styles.emptyLeavesCard}>
                    <Text style={styles.emptyLeavesText}>No leave requests applied yet.</Text>
                  </Surface>
                ) : (
                  myLeaves.slice(0, 3).map((item) => (
                    <Surface key={item.id} style={styles.leaveHistoryCardMini}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.leaveHistoryTypeMini}>{item.leaveType}</Text>
                        <Text style={styles.leaveHistoryDateMini}>{item.startDate} - {item.endDate}</Text>
                        {item.reason ? (
                          <Text style={styles.leaveHistoryReasonMini} numberOfLines={1}>
                            Reason: {item.reason}
                          </Text>
                        ) : null}
                      </View>
                      <View style={[
                        styles.statusBadgeMini,
                        { backgroundColor: item.status === 'approved' ? '#f0fdf4' : item.status === 'rejected' ? '#fef2f2' : '#fefce8' }
                      ]}>
                        <Text style={[
                          styles.statusTextMini,
                          { color: item.status === 'approved' ? '#166534' : item.status === 'rejected' ? '#991b1b' : '#854d0e' }
                        ]}>
                          {item.status === 'approved' ? 'Accepted' : item.status === 'rejected' ? 'Rejected' : 'Pending'}
                        </Text>
                      </View>
                    </Surface>
                  ))
                )}
              </>
            )}

            {/* Quick Actions */}
            <Text style={[styles.sectionTitleMain, { marginTop: 24, marginBottom: 16 }]}>Quick Actions</Text>
            <View style={styles.quickGrid}>
              {['staff', 'receptionist', 'admin'].includes(userData?.role) && (
                <TouchableOpacity style={styles.quickAction} onPress={() => navigation.navigate('MyAttendance')}>
                  <View style={[styles.quickIconBox, { backgroundColor: '#f0fdf4' }]}>
                    <Clock size={24} color="#22c55e" />
                  </View>
                  <Text style={styles.quickLabel}>My Attendance</Text>
                </TouchableOpacity>
              )}
              {(userData?.role === 'receptionist' || userData?.role === 'doctor') && (
                <TouchableOpacity style={styles.quickAction} onPress={() => setActiveTab && setActiveTab('ReceptionPanel')}>
                  <View style={[styles.quickIconBox, { backgroundColor: '#faf5ff' }]}>
                    <Users size={24} color="#a855f7" />
                  </View>
                  <Text style={styles.quickLabel}>Reception</Text>
                </TouchableOpacity>
              )}
            </View>

            {/* Pending Medicine Discounts */}

            {userData?.role === 'hr' && (
              <View style={{ marginTop: 24 }}>
                <Text style={[styles.sectionTitleMain, { marginBottom: 14 }]}>Pending Medicine Discounts</Text>
                {patientsLoading ? (
                  <ActivityIndicator color={COLORS.secondary} style={{ marginVertical: 16 }} />
                ) : todayPatientsFiltered.filter(p => p.medicineDiscountStatus === 'pending').length === 0 ? (
                  <Surface style={styles.emptyQueueCardMini}>
                    <Text style={styles.emptyQueueTextMini}>No pending discount requests.</Text>
                  </Surface>
                ) : (
                  todayPatientsFiltered
                    .filter(p => p.medicineDiscountStatus === 'pending')
                    .map((req) => (
                      <Surface key={req.id} style={[styles.queueItemCard, { padding: 14, marginBottom: 10, borderColor: '#fef08a', borderWidth: 1 }]}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                          <View style={{ flex: 1 }}>
                            <Text style={{ fontSize: 14, fontWeight: '700', color: COLORS.text }}>{req.fullName}</Text>
                            <Text style={{ fontSize: 11, color: COLORS.muted }}>{req.branchName || 'Main Branch'}</Text>
                          </View>
                          <View style={{ backgroundColor: '#fef3c7', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6 }}>
                            <Text style={{ color: '#d97706', fontSize: 10, fontWeight: '800' }}>PENDING</Text>
                          </View>
                        </View>

                        <View style={{ backgroundColor: '#f8fafc', padding: 10, borderRadius: 8, marginBottom: 12 }}>
                          <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 }}>
                            <Text style={{ fontSize: 12, color: COLORS.muted }}>Original Amount:</Text>
                            <Text style={{ fontSize: 12, fontWeight: '700', textDecorationLine: 'line-through', color: COLORS.muted }}>₹{req.medicineDiscountOriginal}</Text>
                          </View>
                          <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 }}>
                            <Text style={{ fontSize: 13, color: COLORS.text, fontWeight: '600' }}>Requested Amount:</Text>
                            <Text style={{ fontSize: 14, fontWeight: '800', color: COLORS.success }}>₹{req.medicineDiscountRequested}</Text>
                          </View>
                          <Text style={{ fontSize: 12, color: COLORS.text, fontStyle: 'italic' }}>Note: "{req.medicineDiscountNote}"</Text>
                        </View>

                        <View style={{ flexDirection: 'row', gap: 10 }}>
                          <TouchableOpacity
                            style={[styles.actionBtnOutline, { flex: 1, borderColor: '#fecaca', backgroundColor: '#fef2f2', justifyContent: 'center' }]}
                            onPress={() => handleRejectMedicineDiscount(req.id)}
                          >
                            <X size={14} color="#ef4444" />
                            <Text style={{ fontSize: 12, color: '#ef4444', marginLeft: 6, fontWeight: '700' }}>Reject</Text>
                          </TouchableOpacity>
                          <TouchableOpacity
                            style={[styles.actionBtnOutline, { flex: 1, borderColor: '#bbf7d0', backgroundColor: '#f0fdf4', justifyContent: 'center' }]}
                            onPress={() => handleApproveMedicineDiscount(req.id, req.medicineDiscountRequested)}
                          >
                            <CheckCircle2 size={14} color="#16a34a" />
                            <Text style={{ fontSize: 12, color: '#16a34a', marginLeft: 6, fontWeight: '700' }}>Approve</Text>
                          </TouchableOpacity>
                        </View>
                      </Surface>
                    ))
                )}
              </View>
            )}

            {userData?.role === 'hr' && (
              <Surface style={styles.branchStatsSection}>
                <View style={styles.sectionHeader}>
                  <Text style={styles.branchSectionTitleBold}>Branch Analytics Overview</Text>
                  <TouchableOpacity
                    style={styles.dropdownBtn}
                    onPress={() => setShowHRBranchModal(true)}
                  >
                    <Text style={styles.dropdownBtnText} numberOfLines={1}>
                      {hrSelectedBranchId === 'ALL' ? 'All Branches' : (hrBranches.find(b => b.id === hrSelectedBranchId)?.name || 'Select Branch')}
                    </Text>
                    <ChevronDown size={14} color={COLORS.secondary} />
                  </TouchableOpacity>
                </View>

                {/* Date Selector for Selected Date Stats */}
                <View style={styles.dateSelectorRow}>
                  <Text style={styles.dateLabel}>Selected Date Stats:</Text>
                  <TouchableOpacity
                    style={styles.datePickerTrigger}
                    onPress={() => setShowHRDatePicker(true)}
                  >
                    <CalendarDays size={13} color={COLORS.primary} style={{ marginRight: 6 }} />
                    <Text style={styles.dateText}>
                      {hrSelectedDate.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                    </Text>
                  </TouchableOpacity>
                </View>

                {/* Calculated Stats Grid (Numbers Only) */}
                <View style={styles.revenueStatsGrid}>
                  {/* Total Revenue Card */}
                  <View style={[styles.revenueCard, { borderLeftColor: COLORS.secondary }]}>
                    <Text style={styles.revenueCardVal}>₹{hrCalculatedStats.totalRevenue.toLocaleString('en-IN')}</Text>
                    <Text style={styles.revenueCardLabel}>Total Revenue</Text>
                  </View>

                  {/* Today's Revenue Card */}
                  <View style={[styles.revenueCard, { borderLeftColor: COLORS.success }]}>
                    <Text style={[styles.revenueCardVal, { color: COLORS.success }]}>₹{hrCalculatedStats.todayRevenue.toLocaleString('en-IN')}</Text>
                    <Text style={styles.revenueCardLabel}>Today's Revenue</Text>
                  </View>
                </View>

                <View style={styles.bookingStatsGrid}>
                  {/* Total Appointments Card */}
                  <View style={styles.bookingMiniCard}>
                    <Text style={styles.bookingMiniVal}>{hrCalculatedStats.totalAppointments}</Text>
                    <Text style={styles.bookingMiniLabel}>Total Appts</Text>
                  </View>

                  {/* Pending Bookings Card */}
                  <View style={styles.bookingMiniCard}>
                    <Text style={[styles.bookingMiniVal, { color: COLORS.danger }]}>{hrCalculatedStats.pendingBookings}</Text>
                    <Text style={styles.bookingMiniLabel}>Pending</Text>
                  </View>

                  {/* Today's Bookings Card */}
                  <View style={styles.bookingMiniCard}>
                    <Text style={[styles.bookingMiniVal, { color: COLORS.primary }]}>{hrCalculatedStats.todayBookings}</Text>
                    <Text style={styles.bookingMiniLabel}>Today</Text>
                  </View>

                  {/* Upcoming Bookings Card */}
                  <View style={styles.bookingMiniCard}>
                    <Text style={[styles.bookingMiniVal, { color: '#8b5cf6' }]}>{hrCalculatedStats.upcomingBookings}</Text>
                    <Text style={styles.bookingMiniLabel}>Upcoming</Text>
                  </View>

                  {/* Selected Date Bookings Card */}
                  <View style={[styles.bookingMiniCard, { flex: 2, minWidth: (SCREEN_W - 88) * 0.6, backgroundColor: '#f0fdf4', borderColor: '#bbf7d0' }]}>
                    <Text style={[styles.bookingMiniVal, { color: COLORS.success }]}>{hrCalculatedStats.selectedDateBookings}</Text>
                    <Text style={[styles.bookingMiniLabel, { color: '#166534' }]}>On Selected Date</Text>
                  </View>
                </View>
              </Surface>
            )}
          </View>
        )}

        <View style={{ height: 100 }} />
      </ScrollView>

      {/* Quick Payment Modal */}
      <Modal visible={paymentModalVisible} transparent animationType="slide" onRequestClose={() => setPaymentModalVisible(false)}>
        {(() => {
          const isPaid = selectedPatientForPayment?.paymentStatus === 'paid';
          const isUnlocked = unlockRequest?.status === 'approved';
          const showBlockMessage = isPaid && !isUnlocked;
          return (
            <KeyboardAvoidingView
              behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
              style={styles.paymentModalOverlay}
            >
              <View style={[styles.paymentModalContent, { maxHeight: '85%' }]}>
                <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
                    <Text style={styles.paymentModalTitle}>
                      {selectedPatientForPayment?._type === 'online' ? 'Appointment Payment' : 'Counter Payment'}
                    </Text>
                    <TouchableOpacity onPress={() => { stopPolling(); setPaymentModalVisible(false); setSelectedPatientForPayment(null); }}>
                      <X size={20} color={COLORS.muted} />
                    </TouchableOpacity>
                  </View>

                  <View style={{ backgroundColor: '#f8fafc', padding: 16, borderRadius: 12, marginBottom: 16, borderWidth: 1, borderColor: '#f1f5f9', gap: 10 }}>
                    <Text style={{ fontSize: 12, color: COLORS.muted, fontWeight: '600' }}>
                      Patient: <Text style={{ color: COLORS.text, fontWeight: '700' }}>{selectedPatientForPayment?.fullName || selectedPatientForPayment?.patientName}</Text>
                    </Text>

                    {/* Consultation Row */}
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                      <TouchableOpacity
                        style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}
                        onPress={() => {
                          if (showBlockMessage) return;
                          stopPolling();
                          const nextVal = !includeConsultation;
                          setIncludeConsultation(nextVal);
                          if (nextVal) {
                            setIncludeMedicine(false);
                            if (consultationFee === 0) {
                              const consultAmt = selectedPatientForPayment ? (Number(selectedPatientForPayment.paymentAmount) || Number(selectedPatientForPayment.requestedAmount) || Number(selectedPatientForPayment.amountRequested) || Number(selectedPatientForPayment.consultationFee) || 500) : 500;
                              setConsultationFee(medicineFee || consultAmt);
                            }
                            setMedicineFee(0);
                          }
                        }}
                      >
                        <View style={{
                          width: 20,
                          height: 20,
                          borderRadius: 4,
                          borderWidth: 2,
                          borderColor: includeConsultation ? COLORS.secondary : '#cbd5e1',
                          backgroundColor: includeConsultation ? COLORS.secondary : 'transparent',
                          alignItems: 'center',
                          justifyContent: 'center',
                          marginRight: 8
                        }}>
                          {includeConsultation && <Text style={{ color: '#fff', fontSize: 10, fontWeight: 'bold' }}>✓</Text>}
                        </View>
                        <Text style={{ fontSize: 13, color: COLORS.text, fontWeight: '600' }}>Consultation</Text>
                      </TouchableOpacity>
                      {includeConsultation && (
                        <RNTextInput
                          editable={!showBlockMessage}
                          style={{ borderBottomWidth: 1, borderColor: '#cbd5e1', width: 70, textAlign: 'right', fontSize: 13, color: COLORS.text, paddingVertical: 2 }}
                          keyboardType="numeric"
                          value={String(consultationFee)}
                          onChangeText={(text) => { stopPolling(); setConsultationFee(Number(text) || 0); }}
                        />
                      )}
                    </View>

                    {/* Consultation & Medicine Row */}
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                      <TouchableOpacity
                        style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}
                        onPress={() => {
                          if (showBlockMessage) return;
                          stopPolling();
                          const nextVal = !includeMedicine;
                          setIncludeMedicine(nextVal);
                          if (nextVal) {
                            setIncludeConsultation(false);
                            if (medicineFee === 0) {
                              const consultAmt = selectedPatientForPayment ? (Number(selectedPatientForPayment.paymentAmount) || Number(selectedPatientForPayment.requestedAmount) || Number(selectedPatientForPayment.amountRequested) || Number(selectedPatientForPayment.consultationFee) || 500) : 500;
                              const medAmt = selectedPatientForPayment ? (Number(selectedPatientForPayment.medicineFeeRequested) || 0) : 0;
                              setMedicineFee(consultationFee || (consultAmt + medAmt));
                            }
                            setConsultationFee(0);
                          }
                        }}
                      >
                        <View style={{
                          width: 20,
                          height: 20,
                          borderRadius: 4,
                          borderWidth: 2,
                          borderColor: includeMedicine ? COLORS.secondary : '#cbd5e1',
                          backgroundColor: includeMedicine ? COLORS.secondary : 'transparent',
                          alignItems: 'center',
                          justifyContent: 'center',
                          marginRight: 8
                        }}>
                          {includeMedicine && <Text style={{ color: '#fff', fontSize: 10, fontWeight: 'bold' }}>✓</Text>}
                        </View>
                        <Text style={{ fontSize: 13, color: COLORS.text, fontWeight: '600' }}>Consultation & Medicine Fee</Text>
                      </TouchableOpacity>
                      {includeMedicine && (
                        <RNTextInput
                          editable={!showBlockMessage}
                          style={{ borderBottomWidth: 1, borderColor: '#cbd5e1', width: 70, textAlign: 'right', fontSize: 13, color: COLORS.text, paddingVertical: 2 }}
                          keyboardType="numeric"
                          value={String(medicineFee)}
                          onChangeText={(text) => { stopPolling(); setMedicineFee(Number(text) || 0); }}
                        />
                      )}
                    </View>



                    {/* Diet Plan Row */}
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                      <TouchableOpacity
                        style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}
                        onPress={() => {
                          if (showBlockMessage) return;
                          stopPolling();
                          setIncludeDiet(!includeDiet);
                        }}
                      >
                        <View style={{
                          width: 20,
                          height: 20,
                          borderRadius: 4,
                          borderWidth: 2,
                          borderColor: includeDiet ? COLORS.secondary : '#cbd5e1',
                          backgroundColor: includeDiet ? COLORS.secondary : 'transparent',
                          alignItems: 'center',
                          justifyContent: 'center',
                          marginRight: 8
                        }}>
                          {includeDiet && <Text style={{ color: '#fff', fontSize: 10, fontWeight: 'bold' }}>✓</Text>}
                        </View>
                        <Text style={{ fontSize: 13, color: '#10b981', fontWeight: '700' }}>Diet Plan Fee</Text>
                      </TouchableOpacity>
                      {includeDiet && (
                        <RNTextInput
                          editable={!showBlockMessage}
                          style={{ borderBottomWidth: 1, borderColor: '#cbd5e1', width: 70, textAlign: 'right', fontSize: 13, color: COLORS.text, paddingVertical: 2 }}
                          keyboardType="numeric"
                          value={String(dietFee)}
                          onChangeText={(text) => { stopPolling(); setDietFee(Number(text) || 0); }}
                        />
                      )}
                    </View>

                    {/* Itemized Medicines Row */}
                    <View style={{ marginTop: 12, padding: 12, backgroundColor: '#f8fafc', borderRadius: 8, borderWidth: 1, borderColor: '#e2e8f0', marginBottom: 12 }}>
                      <Text style={{ fontSize: 14, fontWeight: '700', color: COLORS.text, marginBottom: 8 }}>Medicines Details</Text>

                      <View style={{ marginBottom: 12 }}>
                        <Text style={{ fontSize: 12, color: COLORS.muted, marginBottom: 4 }}>Duration for all:</Text>
                        <PaperMenu
                          visible={openDurationMenuIndex === 'global'}
                          onDismiss={() => setOpenDurationMenuIndex(null)}
                          contentStyle={{ backgroundColor: '#ffffff', borderRadius: 8 }}
                          anchor={
                            <TouchableOpacity style={{ width: '100%' }} onPress={() => !showBlockMessage && setOpenDurationMenuIndex('global')}>
                              <View pointerEvents="none" style={{ width: '100%' }}>
                                <TextInput mode="outlined" dense value={prescriptionDuration} style={{ backgroundColor: 'white', width: '100%', fontSize: 13 }} activeOutlineColor={COLORS.secondary} editable={false} />
                              </View>
                            </TouchableOpacity>
                          }
                        >
                          <ScrollView style={{ maxHeight: 200 }} keyboardShouldPersistTaps="handled">
                            {["15 Days", "1 Month", "2 Months", "3 Months", "4 Months", "5 Months", "6 Months"].map(opt => (
                              <PaperMenu.Item key={opt} onPress={() => { setPrescriptionDuration(opt); setOpenDurationMenuIndex(null); }} title={opt} titleStyle={{ fontSize: 13, color: COLORS.text }} />
                            ))}
                          </ScrollView>
                        </PaperMenu>
                      </View>

                      {medicines.map((med, index) => (
                        <View key={index} style={{ backgroundColor: '#ffffff', padding: 8, borderRadius: 6, marginBottom: 8, borderWidth: 1, borderColor: '#cbd5e1', flexDirection: 'column', gap: 6 }}>
                          <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
                            <TextInput mode="outlined" dense label="Medicine Name" value={med.name} onChangeText={(val) => handleMedicineChange(index, 'name', val)} style={{ flex: 1, backgroundColor: 'white', height: 40, fontSize: 13 }} activeOutlineColor={COLORS.secondary} editable={!showBlockMessage} />
                            {!showBlockMessage && (
                              <TouchableOpacity onPress={() => handleRemoveMedicineRow(index)} style={{ padding: 4 }}>
                                <Trash2 size={18} color={COLORS.danger} />
                              </TouchableOpacity>
                            )}
                          </View>

                          <View style={{ flexDirection: 'row', gap: 6 }}>
                            <View style={{ flex: 1 }}>
                              <PaperMenu
                                visible={openTypeMenuIndex === index}
                                onDismiss={() => setOpenTypeMenuIndex(null)}
                                contentStyle={{ backgroundColor: '#ffffff', borderRadius: 8 }}
                                anchor={
                                  <TouchableOpacity style={{ width: '100%' }} onPress={() => !showBlockMessage && setOpenTypeMenuIndex(index)}>
                                    <View pointerEvents="none" style={{ width: '100%' }}>
                                      <TextInput mode="outlined" dense label="Type" value={med.type} style={{ backgroundColor: 'white', width: '100%', height: 40, fontSize: 12 }} activeOutlineColor={COLORS.secondary} editable={false} />
                                    </View>
                                  </TouchableOpacity>
                                }
                              >
                                <ScrollView style={{ maxHeight: 200 }} keyboardShouldPersistTaps="handled">
                                  {["Tablet", "Drops", "Syrup", "Ointment", "Powder", "Injection"].map(opt => (
                                    <PaperMenu.Item key={opt} onPress={() => { handleMedicineChange(index, 'type', opt); setOpenTypeMenuIndex(null); }} title={opt} titleStyle={{ fontSize: 12, color: COLORS.text }} />
                                  ))}
                                </ScrollView>
                              </PaperMenu>
                            </View>
                            <View style={{ flex: 1.5 }}>
                              <PaperMenu
                                visible={openTimingMenuIndex === index}
                                onDismiss={() => setOpenTimingMenuIndex(null)}
                                contentStyle={{ backgroundColor: '#ffffff', borderRadius: 8 }}
                                anchor={
                                  <TouchableOpacity style={{ width: '100%' }} onPress={() => !showBlockMessage && setOpenTimingMenuIndex(index)}>
                                    <View pointerEvents="none" style={{ width: '100%' }}>
                                      <TextInput mode="outlined" dense label="Dosage" value={med.dosage} style={{ backgroundColor: 'white', width: '100%', height: 40, fontSize: 12 }} activeOutlineColor={COLORS.secondary} editable={false} />
                                    </View>
                                  </TouchableOpacity>
                                }
                              >
                                <ScrollView style={{ maxHeight: 200 }} keyboardShouldPersistTaps="handled">
                                  {["1-0-0 (Morning)", "0-0-1 (Night)", "1-0-1 (Morning, Night)", "1-1-1 (Morning, Afternoon, Night)", "0-1-0 (Afternoon)", "1-1-0 (Morning, Afternoon)", "0-1-1 (Afternoon, Night)", "When Required (SOS)"].map(opt => (
                                    <PaperMenu.Item key={opt} onPress={() => { handleMedicineChange(index, 'dosage', opt); setOpenTimingMenuIndex(null); }} title={opt} titleStyle={{ fontSize: 12, color: COLORS.text }} />
                                  ))}
                                </ScrollView>
                              </PaperMenu>
                            </View>
                          </View>
                        </View>
                      ))}
                      {!showBlockMessage && (
                        <TouchableOpacity onPress={handleAddMedicineRow} style={{ alignSelf: 'flex-start', marginVertical: 4 }}>
                          <Text style={{ color: COLORS.secondary, fontSize: 13, fontWeight: 'bold' }}>+ Add Row</Text>
                        </TouchableOpacity>
                      )}
                    </View>

                    {/* Previous Pending Amount Display */}
                    {(Number(selectedPatientForPayment?.pendingAmount) > 0) && (
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginVertical: 4 }}>
                        <Text style={{ fontSize: 13, color: '#ef4444', fontWeight: '700' }}>Previous Pending Amount</Text>
                        <Text style={{ fontSize: 14, color: '#ef4444', fontWeight: '800' }}>+ ₹{selectedPatientForPayment.pendingAmount}</Text>
                      </View>
                    )}

                    {/* Pay Later Amount */}
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginVertical: 4 }}>
                      <Text style={{ fontSize: 13, color: '#8b5cf6', fontWeight: '700' }}>Pay Later Amount (Pending)</Text>
                      <RNTextInput
                        editable={!showBlockMessage}
                        style={{ borderBottomWidth: 1, borderColor: '#cbd5e1', width: 70, textAlign: 'right', fontSize: 13, color: COLORS.text, paddingVertical: 2 }}
                        keyboardType="numeric"
                        value={String(payLaterAmount)}
                        onChangeText={(text) => { stopPolling(); setPayLaterAmount(Number(text) || 0); }}
                      />
                    </View>

                    {/* Total Row */}
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderTopWidth: 1, borderTopColor: '#e2e8f0', paddingTop: 8, marginTop: 4 }}>
                      <Text style={{ fontSize: 14, fontWeight: 'bold', color: COLORS.text }}>Total Checkout:</Text>
                      <Text style={{ fontSize: 18, fontWeight: '800', color: COLORS.secondary }}>₹{feeAmount}</Text>
                    </View>
                  </View>

                  {showBlockMessage ? (
                    <View style={{ marginTop: 8, padding: 16, backgroundColor: 'rgba(239, 68, 68, 0.08)', borderWidth: 1, borderColor: 'rgba(239, 68, 68, 0.2)', borderRadius: 12, alignItems: 'center', gap: 12 }}>
                      <Text style={{ fontSize: 13, color: '#ef4444', fontWeight: '700', textAlign: 'center' }}>
                        ⚠️ Checkout Restricted: Payment already completed for this visit.
                      </Text>
                      {unlockRequest?.status === 'pending' ? (
                        <Text style={{ color: '#fbbf24', fontSize: 12, fontWeight: '600', textAlign: 'center', marginVertical: 8 }}>
                          ⏳ Request pending HR approval...
                        </Text>
                      ) : (
                        <View style={{ width: '100%', gap: 8, marginTop: 8 }}>
                          {unlockRequest?.status === 'rejected' && (
                            <Text style={{ fontSize: 11, color: '#ef4444', fontStyle: 'italic', textAlign: 'center', marginBottom: 8 }}>
                              Previous unlock request was rejected by HR.
                            </Text>
                          )}
                          <Button
                            mode="contained"
                            loading={requestingUnlock}
                            disabled={requestingUnlock}
                            onPress={handleRequestUnlock}
                            buttonColor={COLORS.secondary}
                            style={{ borderRadius: 10 }}
                            textColor="#ffffff"
                          >
                            🔑 Request HR Unlock Approval
                          </Button>
                        </View>
                      )}
                    </View>
                  ) : (
                    <>
                      {isPaid && isUnlocked && (
                        <View style={{ marginVertical: 12, padding: 12, backgroundColor: 'rgba(16, 185, 129, 0.1)', borderWidth: 1, borderColor: 'rgba(16, 185, 129, 0.2)', borderRadius: 8, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                          <Text style={{ color: '#10b981', fontSize: 12, fontWeight: '600' }}>
                            ✓ HR Approved: Additional checkout unlocked.
                          </Text>
                        </View>
                      )}

                      {/* Payment Method Selection */}
                      <View style={{ marginBottom: 16 }}>
                        <Text style={{ fontSize: 12, fontWeight: '700', color: COLORS.muted, marginBottom: 8 }}>Payment Method:</Text>
                        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                          {(() => {
                            const isOnline = selectedPatientForPayment?._type === 'online';
                            if (isOnline) {
                              return [
                                { id: 'app', label: '📱 Send to App' },
                                { id: 'app_split', label: '💰 Split: Counter + App' },
                                { id: 'cash', label: 'Cash (Counter)' }
                              ];
                            } else {
                              return [
                                { id: 'cash', label: 'Cash' },
                                { id: 'upi', label: 'UPI (QR)' },
                                { id: 'split', label: 'Split (Cash+UPI)' }
                              ];
                            }
                          })().map((m) => (
                            <TouchableOpacity
                              key={m.id}
                              style={{
                                paddingVertical: 10,
                                paddingHorizontal: 12,
                                borderRadius: 8,
                                borderWidth: 1,
                                alignItems: 'center',
                                justifyContent: 'center',
                                flex: 1,
                                minWidth: '30%',
                                borderColor: paymentMethod === m.id ? COLORS.secondary : COLORS.border,
                                backgroundColor: paymentMethod === m.id ? '#eff6ff' : '#fff'
                              }}
                              onPress={() => { stopPolling(); setPaymentMethod(m.id); }}
                            >
                              <Text style={{ fontSize: 11, fontWeight: '700', color: paymentMethod === m.id ? COLORS.secondary : COLORS.muted }}>
                                {m.label}
                              </Text>
                            </TouchableOpacity>
                          ))}
                        </View>
                      </View>

                      {/* Split Form Section */}
                      {(paymentMethod === 'split' || paymentMethod === 'app_split') && (
                        <View style={{ backgroundColor: '#f8fafc', borderRadius: 12, padding: 14, borderWidth: 1, borderColor: '#cbd5e1', marginBottom: 16 }}>
                          <Text style={{ fontSize: 12, color: COLORS.text, fontWeight: '700', marginBottom: 8 }}>
                            {paymentMethod === 'split' ? 'Split Counter Cash + UPI' : 'Split Counter Cash + App Request'}
                          </Text>

                          {/* Split Leg 1 */}
                          <View style={{ marginBottom: 8 }}>
                            <Text style={{ fontSize: 10, fontWeight: '600', color: COLORS.muted, marginBottom: 4 }}>Counter Collection (Cash):</Text>
                            <RNTextInput
                              placeholder="Amount collected at counter"
                              placeholderTextColor="#cbd5e1"
                              keyboardType="numeric"
                              value={splitAmount1}
                              onChangeText={(text) => {
                                setSplitAmount1(text);
                                const rem = Number(feeAmount) - (parseFloat(text) || 0);
                                setSplitAmount2(rem > 0 ? String(rem) : '');
                              }}
                              style={{ height: 36, borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 6, paddingHorizontal: 10, fontSize: 12, backgroundColor: '#ffffff', color: '#1e293b' }}
                            />
                          </View>

                          {/* Split Leg 2 */}
                          <View>
                            <Text style={{ fontSize: 10, fontWeight: '600', color: COLORS.muted, marginBottom: 4 }}>
                              {paymentMethod === 'split' ? 'Counter Collection (UPI):' : 'Remaining sent to Patient App (UPI):'}
                            </Text>
                            <RNTextInput
                              placeholder={paymentMethod === 'split' ? 'Remaining UPI amount' : 'Remaining sent to app'}
                              placeholderTextColor="#cbd5e1"
                              keyboardType="numeric"
                              value={splitAmount2}
                              editable={false}
                              style={{ height: 36, borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 6, paddingHorizontal: 10, fontSize: 12, backgroundColor: '#f1f5f9', color: '#64748b' }}
                            />
                          </View>
                        </View>
                      )}

                      {/* QR Code Scan display for walkin UPI */}
                      {paymentMethod === 'upi' && (
                        <View style={{ alignItems: 'center', padding: 16, backgroundColor: '#f8fafc', borderRadius: 12, marginBottom: 16 }}>
                          <Text style={{ fontSize: 13, fontWeight: '700', color: COLORS.text, marginBottom: 8 }}>Scan to Pay ₹{feeAmount}</Text>
                          <View style={{ width: 140, height: 140, backgroundColor: '#fff', borderWidth: 2, borderColor: '#e2e8f0', borderRadius: 8, justifyContent: 'center', alignItems: 'center' }}>
                            {loadingQr ? (
                              <ActivityIndicator color={COLORS.secondary} />
                            ) : razorpayQrCode?.image_url ? (
                              <Image source={{ uri: razorpayQrCode.image_url }} style={{ width: 120, height: 120 }} />
                            ) : (
                              <TouchableOpacity onPress={generateRazorpayQR} style={{ padding: 10, backgroundColor: COLORS.secondary, borderRadius: 8 }}>
                                <Text style={{ color: '#fff', fontSize: 11, fontWeight: '700' }}>Generate QR</Text>
                              </TouchableOpacity>
                            )}
                          </View>
                          {!!razorpayQrCode && (
                            <Text style={{ fontSize: 10, color: COLORS.secondary, marginTop: 8 }}>Waiting for confirmation...</Text>
                          )}
                        </View>
                      )}

                      <TouchableOpacity
                        onPress={async () => {
                          if (paymentMethod === 'app') {
                            await handleSendFeeToPatient();
                          } else if (paymentMethod === 'app_split') {
                            const counterAmt = parseFloat(splitAmount1) || 0;
                            const upiAmt = Number(feeAmount) - counterAmt;
                            if (counterAmt <= 0 || upiAmt <= 0) {
                              Alert.alert('Error', 'Please enter valid split amounts.');
                              return;
                            }
                            await handleSendFeeToPatient({ counterAmount: counterAmt, upiAmount: upiAmt, counterMethod: splitMethod1 || 'cash' });
                          } else {
                            await handleQuickPayment();
                          }
                        }}
                        disabled={processingRzp}
                        style={{ backgroundColor: COLORS.success, padding: 14, borderRadius: 10, alignItems: 'center', opacity: processingRzp ? 0.7 : 1 }}
                      >
                        {processingRzp ? (
                          <ActivityIndicator color="#fff" />
                        ) : (
                          <Text style={{ color: '#fff', fontWeight: '800', fontSize: 14 }}>
                            {paymentMethod === 'app' || paymentMethod === 'app_split' ? 'Send Request to App' : 'Mark as Paid'}
                          </Text>
                        )}
                      </TouchableOpacity>
                    </>
                  )}
                </ScrollView>
              </View>
            </KeyboardAvoidingView>
          );
        })()}
      </Modal>

      {/* Payment Confirmation Screen Modal */}
      <Modal visible={payConfirmVisible} transparent animationType="fade" onRequestClose={() => setPayConfirmVisible(false)}>
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.65)', justifyContent: 'center', alignItems: 'center', padding: 24 }}>
          <View style={{ backgroundColor: '#fff', borderRadius: 24, padding: 28, width: '100%', alignItems: 'center' }}>
            <View style={{ width: 76, height: 76, borderRadius: 38, backgroundColor: '#ecfdf5', justifyContent: 'center', alignItems: 'center', marginBottom: 16 }}>
              <CheckCircle2 size={44} color="#10b981" />
            </View>
            <Text style={{ fontSize: 22, fontWeight: '900', color: '#10b981', marginBottom: 6 }}>Payment Confirmed!</Text>
            <Text style={{ fontSize: 13, color: '#64748b', textAlign: 'center', marginBottom: 20 }}>
              Consultation fee collected successfully
            </Text>

            <View style={{ width: '100%', backgroundColor: '#f8fafc', borderRadius: 16, padding: 16, marginBottom: 16, borderWidth: 1, borderColor: '#e2e8f0' }}>
              {[
                { label: 'Patient', value: payConfirmData?.patientName },
                { label: 'Amount', value: `₹${payConfirmData?.amount}`, valueStyle: { color: '#10b981', fontSize: 18, fontWeight: '900' } },
                { label: 'Method', value: (payConfirmData?.method || '').toUpperCase() }
              ].map((row, i) => (
                <View key={i} style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 10 }}>
                  <Text style={{ fontSize: 12, color: '#64748b', fontWeight: '600' }}>{row.label}</Text>
                  <Text style={[{ fontSize: 13, color: '#1e293b', fontWeight: '700' }, row.valueStyle]}>{row.value}</Text>
                </View>
              ))}
              <View style={{ height: 1, backgroundColor: '#e2e8f0', marginVertical: 6 }} />
              <Text style={{ fontSize: 10, color: '#94a3b8', textAlign: 'center' }}>Ref: {payConfirmData?.paymentId}</Text>
            </View>

            <View style={{ width: '100%', backgroundColor: '#fffbeb', borderRadius: 12, padding: 12, marginBottom: 20, borderWidth: 1, borderColor: '#fef3c7' }}>
              <Text style={{ fontSize: 11, color: '#92400e', fontWeight: '700', textAlign: 'center' }}>
                Reward points are only added when patients pay via the Patient App
              </Text>
            </View>

            <TouchableOpacity
              style={{ width: '100%', backgroundColor: '#25d366', borderRadius: 14, paddingVertical: 14, alignItems: 'center', flexDirection: 'row', justifyContent: 'center', marginBottom: 10 }}
              onPress={() => handleShareReceiptWhatsApp(payConfirmData)}
            >
              <WhatsAppIcon size={18} color="#ffffff" style={{ marginRight: 8 }} />
              <Text style={{ color: '#fff', fontSize: 15, fontWeight: '800' }}>Share Receipt via WhatsApp</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={{ width: '100%', backgroundColor: COLORS.secondary, borderRadius: 14, paddingVertical: 14, alignItems: 'center', flexDirection: 'row', justifyContent: 'center', marginBottom: 12 }}
              onPress={() => handleShareReceiptPDF(payConfirmData)}
            >
              <FileText size={18} color="#ffffff" style={{ marginRight: 8 }} />
              <Text style={{ color: '#fff', fontSize: 15, fontWeight: '800' }}>Share PDF Receipt</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={{ width: '100%', backgroundColor: '#f1f5f9', borderWidth: 1, borderColor: '#e2e8f0', borderRadius: 14, paddingVertical: 14, alignItems: 'center' }}
              onPress={() => { setPayConfirmVisible(false); setPayConfirmData(null); }}
            >
              <Text style={{ color: COLORS.text, fontSize: 15, fontWeight: '800' }}>Done</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* HR Branch Selection Modal */}
      {showHRBranchModal && (
        <View style={styles.hrModalOverlay}>
          <Surface style={styles.modalPanel}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Select Clinic Branch</Text>
              <TouchableOpacity onPress={() => setShowHRBranchModal(false)}>
                <XCircle size={22} color={COLORS.muted} />
              </TouchableOpacity>
            </View>
            <ScrollView style={styles.modalScroll} showsVerticalScrollIndicator={false}>
              <TouchableOpacity
                style={[styles.modalOption, hrSelectedBranchId === 'ALL' && styles.modalOptionSelected]}
                onPress={() => {
                  setHrSelectedBranchId('ALL');
                  setShowHRBranchModal(false);
                }}
              >
                <Text style={[styles.modalOptionText, hrSelectedBranchId === 'ALL' && styles.modalOptionTextSelected]}>
                  All Branches
                </Text>
              </TouchableOpacity>
              {hrBranches.map(branch => {
                const isSelected = hrSelectedBranchId === branch.id;
                return (
                  <TouchableOpacity
                    key={branch.id}
                    style={[styles.modalOption, isSelected && styles.modalOptionSelected]}
                    onPress={() => {
                      setHrSelectedBranchId(branch.id);
                      setShowHRBranchModal(false);
                    }}
                  >
                    <Text style={[styles.modalOptionText, isSelected && styles.modalOptionTextSelected]}>
                      {branch.name}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </Surface>
        </View>
      )}

      {/* HR Date Picker Component */}
      {showHRDatePicker && (
        <DateTimePicker
          value={hrSelectedDate}
          mode="date"
          display={Platform.OS === 'ios' ? 'spinner' : 'default'}
          onValueChange={(event, date) => {
            setShowHRDatePicker(false);
            if (date) {
              setHrSelectedDate(date);
            }
          }}
          onDismiss={() => setShowHRDatePicker(false)}
        />
      )}

    </SafeAreaView >
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: COLORS.white,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    minHeight: 64
  },
  headerProfile: { flexDirection: 'row', alignItems: 'center', flex: 1 },
  avatarWrapper: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#f1f5f9', justifyContent: 'center', alignItems: 'center' },
  welcomeText: { fontSize: 11, color: COLORS.muted, fontWeight: '500' },
  userName: { fontSize: 16, fontWeight: '800', color: COLORS.text },
  staffBadge: { backgroundColor: '#eff6ff', paddingHorizontal: 5, paddingVertical: 2, borderRadius: 4 },
  staffBadgeText: { fontSize: 8, fontWeight: '800', color: COLORS.secondary },
  branchText: { fontSize: 9, color: COLORS.muted, marginLeft: 4, fontWeight: '600' },
  notificationBtn: { width: 36, height: 36, borderRadius: 18, justifyContent: 'center', alignItems: 'center', backgroundColor: '#f8fafc' },
  scrollContent: { padding: 16 },

  // Receptionist UI Dashboard Styles
  receptionStatsGrid: { marginBottom: 20, gap: 10 },
  receptionStatsRow: { flexDirection: 'row', gap: 10 },
  receptionStatCard: { flex: 1, padding: 12, backgroundColor: COLORS.white, borderRadius: 16, elevation: 2, alignItems: 'center' },
  receptionStatVal: { fontSize: 18, fontWeight: '800', color: COLORS.text },
  receptionStatLabel: { fontSize: 9, color: COLORS.muted, fontWeight: '700', marginTop: 2, textAlign: 'center' },
  receptionStatCardSmall: { flex: 1, padding: 8, backgroundColor: COLORS.white, borderRadius: 10, elevation: 2, alignItems: 'center' },
  receptionStatValSmall: { fontSize: 15, fontWeight: '800', color: COLORS.text },
  receptionStatLabelSmall: { fontSize: 8, color: COLORS.muted, fontWeight: '700', marginTop: 2, textAlign: 'center' },

  nextPatientCard: { padding: 20, borderRadius: 24, backgroundColor: COLORS.white, elevation: 3, marginBottom: 24, borderTopColor: COLORS.primary, borderTopWidth: 3 },
  nextPatientHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  nextTag: { backgroundColor: COLORS.primary, borderRadius: 6, height: 24 },
  nextTime: { fontSize: 11, color: COLORS.muted, fontWeight: '700' },
  nextName: { fontSize: 20, fontWeight: '800', color: COLORS.text, marginBottom: 16 },
  nextInfoRow: { flexDirection: 'row', marginBottom: 16 },
  nextLabel: { fontSize: 10, color: COLORS.muted, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.5 },
  nextValue: { fontSize: 13, fontWeight: '700', color: COLORS.text, marginTop: 4 },
  nextBtn: { borderRadius: 12, marginTop: 4 },

  emptyQueueCard: { padding: 24, borderRadius: 24, backgroundColor: COLORS.white, elevation: 2, alignItems: 'center', marginBottom: 24 },
  emptyQueueText: { fontSize: 13, color: COLORS.muted, fontWeight: '600' },

  queueItemCard: { padding: 12, borderRadius: 16, backgroundColor: COLORS.white, elevation: 2, marginBottom: 8 },
  queueHeader: { flexDirection: 'row', alignItems: 'center' },
  queueAvatar: { width: 32, height: 32, borderRadius: 16 },
  queueName: { fontSize: 13, fontWeight: '700', color: COLORS.text },
  queueSubtext: { fontSize: 10, color: COLORS.muted, marginTop: 2 },
  queueStatusChip: { height: 22, borderRadius: 6 },
  queueArrow: { paddingLeft: 12 },
  timeSlotBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 5,
    backgroundColor: '#eff6ff',
    borderWidth: 1,
    borderColor: '#dbeafe',
  },
  timeSlotBadgeText: {
    fontSize: 9,
    color: '#258ec8',
    fontWeight: '700',
  },
  completedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 5,
    backgroundColor: '#ecfdf5',
    borderWidth: 1,
    borderColor: '#d1fae5',
  },
  completedBadgeText: {
    fontSize: 8,
    color: '#10b981',
    fontWeight: '800',
  },
  emptyQueueCardMini: {
    padding: 16,
    borderRadius: 16,
    backgroundColor: COLORS.white,
    elevation: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#f1f5f9',
    marginBottom: 12,
  },
  emptyQueueTextMini: {
    fontSize: 12,
    color: COLORS.muted,
    fontWeight: '600',
  },

  // General Dashboard Styles
  statsScroll: { marginBottom: 24 },
  miniStatCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 16,
    backgroundColor: COLORS.white,
    marginRight: 12,
    elevation: 2,
    minWidth: 140
  },
  miniIconBox: { width: 34, height: 34, borderRadius: 10, justifyContent: 'center', alignItems: 'center', marginRight: 10 },
  miniStatVal: { fontSize: 16, fontWeight: '800', color: COLORS.text },
  miniStatLabel: { fontSize: 9, color: COLORS.muted, fontWeight: '500' },
  mainPunchCard: {
    padding: 20,
    borderRadius: 24,
    backgroundColor: COLORS.white,
    elevation: 4,
    marginBottom: 24,
    width: '100%',
    maxWidth: 350,
    alignSelf: 'center',
  },
  glassAttendanceCard: {
    padding: 16,
    borderRadius: 24,
    backgroundColor: 'rgba(255, 255, 255, 0.95)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.6)',
    shadowColor: '#4F46E5',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.08,
    shadowRadius: 16,
    elevation: 4,
    marginBottom: 24,
    width: '100%',
    maxWidth: 350,
    alignSelf: 'center',
  },
  glassCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
    paddingBottom: 10,
  },
  glassCardTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#4F46E5',
  },
  glassCardSub: {
    fontSize: 11,
    color: '#64748b',
    fontWeight: '600',
  },
  metricsGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 4,
  },
  metricCardItem: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 8,
    borderRadius: 16,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#f1f5f9',
  },
  metricIconBg: {
    width: 32,
    height: 32,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 6,
  },
  metricCardVal: {
    fontSize: 14,
    fontWeight: '800',
    color: '#1e293b',
  },
  metricCardLbl: {
    fontSize: 9,
    color: '#64748b',
    fontWeight: '600',
    marginTop: 2,
    textAlign: 'center',
  },
  metricCardPct: {
    fontSize: 9,
    color: '#94a3b8',
    fontWeight: '500',
    marginTop: 1,
  },
  attendanceHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 },
  attendanceTitle: { fontSize: 13, fontWeight: '700', color: COLORS.muted },
  currentDate: { fontSize: 12, color: COLORS.text, fontWeight: '600' },
  punchDetailsRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 },
  statusLeft: { flex: 1 },
  statusIndicator: { width: 10, height: 10, borderRadius: 5 },
  punchStatusMain: { fontSize: 18, fontWeight: '800', color: COLORS.text },
  sinceText: { fontSize: 11, color: COLORS.muted, marginTop: 4 },
  divider: { width: 1, height: 40, backgroundColor: COLORS.border, marginHorizontal: 20 },
  statusRight: { alignItems: 'flex-end' },
  timeBig: { fontSize: 22, fontWeight: '800', color: COLORS.primary },
  ampm: { fontSize: 12, fontWeight: '700', color: COLORS.muted },
  bigPunchBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingVertical: 14, borderRadius: 14, elevation: 3 },
  bigPunchBtnText: { color: 'white', fontWeight: '800', fontSize: 15 },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  sectionTitleMain: { fontSize: 16, fontWeight: '800', color: COLORS.text },
  viewAllText: { fontSize: 12, color: COLORS.secondary, fontWeight: '700' },
  filterChip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8, backgroundColor: '#f1f5f9', borderWidth: 1, borderColor: '#e2e8f0' },
  filterChipActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  filterChipText: { fontSize: 11, fontWeight: '600', color: COLORS.muted },
  filterChipTextActive: { color: 'white' },
  monthStatsGrid: { flexDirection: 'row', gap: 10, marginBottom: 16 },
  monthStatBox: { flex: 1, padding: 12, borderRadius: 16, alignItems: 'center' },
  monthStatVal: { fontSize: 16, fontWeight: '800', color: COLORS.text },
  monthStatLabel: { fontSize: 9, color: COLORS.muted, fontWeight: '600' },
  calendarStrip: { flexDirection: 'row', justifyContent: 'space-between', padding: 16, borderRadius: 20, backgroundColor: COLORS.white, elevation: 2, marginBottom: 24 },
  calendarDay: { alignItems: 'center' },
  dayLabel: { fontSize: 10, color: COLORS.muted, fontWeight: '600', marginBottom: 4 },
  dayNum: { fontSize: 14, fontWeight: '800', color: COLORS.text, marginBottom: 6 },
  dayDot: { width: 6, height: 6, borderRadius: 3 },
  quickGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  quickAction: { width: '22.5%', alignItems: 'center' },
  quickIconBox: { width: 54, height: 54, borderRadius: 18, backgroundColor: COLORS.white, justifyContent: 'center', alignItems: 'center', elevation: 2, marginBottom: 8, borderWidth: 1, borderColor: COLORS.border },
  quickLabel: { fontSize: 10, fontWeight: '700', color: COLORS.text, textAlign: 'center' },
  bottomNav: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 90,
    backgroundColor: COLORS.white,
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    paddingBottom: 20,
    elevation: 20,
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -10 },
    shadowOpacity: 0.05,
    shadowRadius: 10
  },
  navItem: { alignItems: 'center', justifyContent: 'center' },
  navText: { fontSize: 10, fontWeight: '700', color: COLORS.muted },
  punchNavCircle: { alignItems: 'center', marginTop: -40 },
  punchCircleInner: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#4f46e5',
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 10,
    shadowColor: '#4f46e5',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8
  },
  doctorWelcomeText: { fontSize: 20, fontWeight: '800', color: COLORS.text, marginBottom: 4 },
  doctorSubWelcome: { fontSize: 12, color: COLORS.muted, fontWeight: '600', marginBottom: 20 },
  consultBtn: { borderRadius: 8, paddingHorizontal: 10, paddingVertical: 6, flexDirection: 'row', alignItems: 'center', gap: 4, elevation: 1 },
  consultBtnText: { fontSize: 10, fontWeight: '800', color: '#ffffff' },
  emptyLeavesCard: {
    padding: 20,
    borderRadius: 16,
    backgroundColor: COLORS.white,
    alignItems: 'center',
    elevation: 2,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    width: '100%',
    maxWidth: 350,
    alignSelf: 'center',
  },
  emptyLeavesText: { fontSize: 12, color: COLORS.muted },
  leaveHistoryCardMini: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 14,
    borderRadius: 16,
    backgroundColor: COLORS.white,
    elevation: 2,
    marginBottom: 10,
    width: '100%',
    maxWidth: 350,
    alignSelf: 'center',
  },
  leaveHistoryTypeMini: { fontSize: 13, fontWeight: '700', color: COLORS.text },
  leaveHistoryDateMini: { fontSize: 11, color: COLORS.muted, marginTop: 2 },
  leaveHistoryReasonMini: { fontSize: 11, color: COLORS.muted, marginTop: 4, fontStyle: 'italic' },
  statusBadgeMini: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8 },
  statusTextMini: { fontSize: 10, fontWeight: '800' },
  drawerContent: {
    width: SCREEN_W * 0.75,
    height: SCREEN_H,
    backgroundColor: COLORS.white,
    padding: 20,
    elevation: 5,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 5
  },
  drawerHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 30,
    marginTop: 20
  },
  drawerTitle: {
    fontSize: 22,
    fontWeight: 'bold',
    color: COLORS.text
  },
  drawerItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 15,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    gap: 15
  },
  drawerItemText: {
    fontSize: 16,
    fontWeight: '600',
    color: COLORS.text
  },
  actionCardText: {
    color: '#0f172a',
    fontSize: 14,
    fontWeight: '600',
    marginTop: 12,
    textAlign: 'center',
  },
  actionBtnOutline: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 6,
    borderWidth: 1,
  },
  // Payment Modal Styles
  paymentModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.6)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  paymentModalContent: {
    backgroundColor: '#fff',
    padding: 24,
    borderRadius: 16,
    width: '100%',
    maxWidth: 400,
    elevation: 5,
  },
  paymentModalTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: COLORS.text,
    marginBottom: 4,
  },
  paymentModalSub: {
    fontSize: 14,
    color: COLORS.muted,
    marginBottom: 20,
  },
  amountInputRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    backgroundColor: '#f8fafc',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginBottom: 16,
  },
  amountLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.muted,
  },
  methodLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.text,
    marginBottom: 12,
  },
  methodRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 24,
  },
  methodButton: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    alignItems: 'center',
    backgroundColor: '#f8fafc',
  },
  methodButtonSelected: {
    borderColor: COLORS.primary,
    backgroundColor: '#eff6ff',
  },
  methodButtonText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.muted,
  },
  methodButtonTextSelected: {
    color: COLORS.primary,
  },
  // Branch Analytics Styles
  branchStatsSection: {
    padding: 18,
    borderRadius: 22,
    backgroundColor: COLORS.white,
    elevation: 3,
    marginBottom: 24,
    marginHorizontal: 1,
  },
  branchSectionTitleBold: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.text
  },
  dropdownBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f1f5f9',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 12,
    gap: 8,
    maxWidth: SCREEN_W * 0.45
  },
  dropdownBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.secondary
  },
  dateSelectorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
    gap: 8
  },
  dateLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.muted
  },
  datePickerTrigger: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#eff6ff',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#bfdbfe'
  },
  dateText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.secondary
  },
  revenueStatsGrid: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 12
  },
  revenueCard: {
    flex: 1,
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: COLORS.border,
    borderLeftWidth: 4,
    borderRadius: 14,
    padding: 14,
    minHeight: 74,
    justifyContent: 'center'
  },
  revenueCardVal: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.secondary
  },
  revenueCardLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.muted,
    marginTop: 2
  },
  bookingStatsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10
  },
  bookingMiniCard: {
    flex: 1,
    minWidth: (SCREEN_W - 88) / 3,
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 8,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 68,
  },
  bookingMiniVal: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.text
  },
  bookingMiniLabel: {
    fontSize: 10,
    fontWeight: '600',
    color: COLORS.muted,
    marginTop: 2,
    textAlign: 'center'
  },
  hrModalOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(15, 23, 42, 0.4)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 1000,
    padding: 20
  },
  modalPanel: {
    width: '100%',
    maxHeight: '60%',
    backgroundColor: COLORS.white,
    borderRadius: 24,
    padding: 20,
    elevation: 10
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
    marginBottom: 10
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.text
  },
  modalScroll: {
    flexGrow: 0
  },
  modalOption: {
    paddingVertical: 14,
    paddingHorizontal: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#f8fafc',
    borderRadius: 10
  },
  modalOptionSelected: {
    backgroundColor: '#eff6ff'
  },
  modalOptionText: {
    fontSize: 14,
    color: COLORS.text,
    fontWeight: '500'
  },
  modalOptionTextSelected: {
    color: COLORS.secondary,
    fontWeight: '700'
  }
});
export default Dashboard;