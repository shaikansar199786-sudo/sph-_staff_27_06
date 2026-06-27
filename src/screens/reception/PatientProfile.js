import React, { useState, useEffect, useCallback } from 'react';
import {
  View, StyleSheet, ScrollView, TouchableOpacity,
  Image, RefreshControl, Linking, Alert, Dimensions, Modal,
  TextInput as RNTextInput
} from 'react-native';
import { Text, Surface, ActivityIndicator, Chip, Avatar, Button, TextInput, Menu as PaperMenu } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';
import { db, storage, auth } from '../../firebase';
import { doc, getDoc, collection, query, where, getDocs, updateDoc, serverTimestamp, addDoc, increment, onSnapshot } from 'firebase/firestore';
import { useAuth } from '../../context/AuthContext';
import { ref, uploadBytes, getDownloadURL, deleteObject } from 'firebase/storage';
import * as ImagePicker from 'expo-image-picker';
import {
  ChevronLeft, User, Phone, Mail, MapPin, Calendar, Clock,
  UserCheck, Clipboard, CheckCircle2, AlertCircle, IndianRupee,
  Image as ImageIcon, ChevronRight, FileText, Stethoscope, X, Plus,
  FolderOpen, FileVideo, Upload, Share2, Folder, Trash2, Eye, EyeOff
} from 'lucide-react-native';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import * as FileSystem from 'expo-file-system/legacy';

const { width: SCREEN_W } = Dimensions.get('window');

import Svg, { Path } from 'react-native-svg';
import { APP_ICON_BASE64 } from './MedicineFormEditor';

const WhatsAppIcon = ({ size = 16, color = '#25d366' }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill={color}>
    <Path d="M12.031 2C6.49 2 2 6.49 2 12.03c0 1.768.46 3.491 1.335 5.015L2 22l5.13-1.348a9.98 9.98 0 0 0 4.901 1.28c5.54 0 10.03-4.49 10.03-10.03C22.062 6.49 17.571 2 12.031 2zm6.182 14.18c-.272.766-1.356 1.394-1.922 1.49-.49.082-.99.04-2.884-.716-2.42-.968-3.958-3.414-4.08-3.576-.118-.162-.962-1.282-.962-2.444 0-1.162.612-1.73.83-1.964.218-.236.478-.294.636-.294.158 0 .316.002.454.008.146.006.342-.056.536.41.2.48.682 1.662.742 1.782.06.12.1.258.02.418-.08.16-.178.272-.294.408-.118.136-.248.304-.354.408-.12.118-.244.246-.104.484.14.238.622 1.026 1.334 1.66.92.818 1.694 1.07 1.932 1.19.238.12.378.102.518-.058.14-.16.6-1.012.76-1.356.16-.344.318-.288.536-.208.218.08 1.382.652 1.62.77.238.118.396.176.456.276.06.1.06.58-.212 1.346z" />
  </Svg>
);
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
};
// ── Status helpers ────────────────────────────────────────────────────────────
const statusConfig = {
  waiting: { color: '#f59e0b', bg: '#fffbeb', label: 'Waiting' },
  'in-consultation': { color: '#258ec8', bg: '#eff6ff', label: 'In Consultation' },
  completed: { color: '#10b981', bg: '#ecfdf5', label: 'Completed' },
  done: { color: '#10b981', bg: '#ecfdf5', label: 'Completed' },
};

const getStatus = (s) => statusConfig[s] || { color: '#64748b', bg: '#f1f5f9', label: s || 'Unknown' };

// ── Info Row helper ───────────────────────────────────────────────────────────
const InfoRow = ({ icon: Icon, label, value }) =>
  value ? (
    <View style={s.infoRow}>
      <Icon size={15} color={COLORS.muted} style={s.infoIcon} />
      <Text style={s.infoLabel}>{label}: </Text>
      <Text style={s.infoValue} numberOfLines={2}>{value}</Text>
    </View>
  ) : null;

// ── Section header helper ─────────────────────────────────────────────────────
const SectionHead = ({ title, icon: Icon, color = COLORS.secondary }) => (
  <View style={s.sectionHead}>
    <Icon size={16} color={color} style={{ marginRight: 8 }} />
    <Text style={s.sectionHeadText}>{title}</Text>
  </View>
);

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

const normalizeBranch = (branch) => {
  if (!branch) return '';
  const str = branch.toLowerCase().trim();
  if (str.includes('kphb')) return 'kphb';
  if (str.includes('chnr') || str.includes('chandanagar') || str.includes('chandnagar')) return 'chandnagar';
  if (str.includes('dsnr') || str.includes('dilsukhnagar') || str.includes('dilshuknagar')) return 'dilshuknagar';
  if (str.includes('nallagandla')) return 'nallagandla';
  return str.replace(/\s*branch\s*/i, '').trim();
};

const getDisplayBranchHelper = (userData, item) => {
  const knownBranches = ['KPHB Branch', 'Madhapur Branch', 'Chandanagar Branch', 'Kukatpally Branch', 'Dilshuknagar Branch', 'Nallagandla Branch'];

  const itemBranch = getCanonicalBranchName(item.branchName || item.branchId);
  if (knownBranches.includes(itemBranch)) {
    return itemBranch;
  }

  if (userData) {
    const userBranchName = getCanonicalBranchName(userData.branchName);
    if (knownBranches.includes(userBranchName)) return userBranchName;
    const userBranchId = getCanonicalBranchName(userData.branchId);
    if (knownBranches.includes(userBranchId)) return userBranchId;
  }
  return itemBranch || 'N/A';
};

const PatientProfile = ({ route, navigation }) => {
  const { patientId } = route.params;

  const isPaid = patient?.paymentStatus === 'paid';
  const isUnlocked = unlockRequest?.status === 'approved';
  const showBlockMessage = isPaid && !isUnlocked;

  const [patient, setPatient] = useState(null);
  const [visits, setVisits] = useState([]);   // all completed visits (by phone)
  const [loading, setLoading] = useState(true);
  const [refresh, setRefresh] = useState(false);
  const [expandedVisit, setExpandedVisit] = useState(null);

  // Shared Media & Education States
  const [sharedItems, setSharedItems] = useState([]);
  const [patientFolders, setPatientFolders] = useState([]);
  const [globalFolders, setGlobalFolders] = useState([]);
  const [globalItems, setGlobalItems] = useState([]);
  const [showShareModal, setShowShareModal] = useState(false);
  const [showCreateFolderModal, setShowCreateFolderModal] = useState(false);
  const [privateFolderName, setPrivateFolderName] = useState('');
  const [selectedFolderForUpload, setSelectedFolderForUpload] = useState(null);
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [uploadProgress, setUploadProgress] = useState('');
  const [expandedSharedFolder, setExpandedSharedFolder] = useState(null);
  const [folderItems, setFolderItems] = useState({}); // Cache of folder items: { folderId: [items] }

  // Lightbox States
  const [lightboxIndex, setLightboxIndex] = useState(-1);
  const [lightboxImages, setLightboxImages] = useState([]);
  const lightboxScrollRef = React.useRef(null);

  const { userData } = useAuth();
  const [unlockRequest, setUnlockRequest] = useState(null);
  const [requestingUnlock, setRequestingUnlock] = useState(false);

  // Payment States
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState('cash');
  const [isProcessingPayment, setIsProcessingPayment] = useState(false);
  const [qrCodeGenerated, setQrCodeGenerated] = useState(false);

  // Itemized billing states
  const [includeConsultation, setIncludeConsultation] = useState(true);
  const [consultationFee, setConsultationFee] = useState('');
  const [includeMedicine, setIncludeMedicine] = useState(false);
  const [medicineFee, setMedicineFee] = useState(0);
  const [includeMedicineOnly, setIncludeMedicineOnly] = useState(false);
  const [medicineOnlyFee, setMedicineOnlyFee] = useState(0);
  const [includeDiet, setIncludeDiet] = useState(false);
  const [dietFee, setDietFee] = useState(0);
  const [activeDietPlanId, setActiveDietPlanId] = useState(null);
  const [otherFees, setOtherFees] = useState([{ note: '', amount: 0 }]);
  const [feeAmount, setFeeAmount] = useState(0);
  const [payLaterAmount, setPayLaterAmount] = useState('');

  const [medicines, setMedicines] = useState([]);
  const [prescriptionDuration, setPrescriptionDuration] = useState('1 Month');
  const [openDurationMenuIndex, setOpenDurationMenuIndex] = useState(null);
  const [openTypeMenuIndex, setOpenTypeMenuIndex] = useState(null);
  const [openTimingMenuIndex, setOpenTimingMenuIndex] = useState(null);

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

  // Unified counter & split payment states
  const [splitAmount1, setSplitAmount1] = useState('');
  const [splitAmount2, setSplitAmount2] = useState('');

  // Reactive Effect to recalculate feeAmount
  useEffect(() => {
    if (patient) {
      const totalOther = otherFees.reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
      const subTotal = (includeConsultation ? Number(consultationFee || 0) : 0) +
        (includeMedicine ? Number(medicineFee || 0) : 0) +
        (includeMedicineOnly ? Number(medicineOnlyFee || 0) : 0) +
        (includeDiet ? Number(dietFee || 0) : 0) +
        totalOther;
      const total = subTotal - Number(payLaterAmount || 0);
      setFeeAmount(total > 0 ? total : 0);
    }
  }, [includeConsultation, consultationFee, includeMedicine, medicineFee, includeMedicineOnly, medicineOnlyFee, includeDiet, dietFee, otherFees, payLaterAmount, patient]);

  useEffect(() => {
    if (showPaymentModal && patient) {
      if (patient.medicines && patient.medicines.length > 0) {
        setMedicines(patient.medicines);
      } else {
        setMedicines([]);
      }
      if (patient.prescriptionDuration) {
        setPrescriptionDuration(patient.prescriptionDuration);
      } else {
        setPrescriptionDuration('1 Month');
      }
    }
  }, [showPaymentModal, patient]);

  // PDF Receipt construction
  const generateReceiptHtml = (appt) => {
    const isSplit = appt.paymentMethod === 'split' || !!appt.paymentSplitDetails;
    let paymentBreakdownRows = '';
    let totalAmount = Number(appt.paymentAmount || appt.amount || appt.requestedAmount || 0);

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
    const branchName = appt.branchName || 'Clinic Branch';
    const apptDateStr = appt.appointmentDate || appt.dateString || appt.date || new Date().toLocaleDateString('en-GB');
    const apptTimeStr = appt.appointmentTime || appt.timeSlot || 'N/A';
    const specialtyStr = appt.specialty || 'General Homeopathy';

    let medicinesHtml = '';
    if (appt.itemsPaid && appt.itemsPaid.medicinesList && appt.itemsPaid.medicinesList.length > 0) {
      medicinesHtml = `
      <div style="font-size: 14px; font-weight: 800; color: #1e293b; text-transform: uppercase; letter-spacing: 1px; margin-bottom: 12px; margin-top: 15px;">Prescribed Medicines</div>
      <table class="details-table" style="margin-bottom: 20px;">
        <thead>
          <tr>
            <th>Medicine Name</th>
            <th>Type</th>
            <th>Dosage</th>
            <th style="text-align: right;">Price (₹)</th>
          </tr>
        </thead>
        <tbody>
          ${appt.itemsPaid.medicinesList.map(med => `
            <tr>
              <td style="font-weight: 700; color: #1e293b;">${med.name || '-'}</td>
              <td style="color: #475569;">${med.type || '-'}</td>
              <td style="color: #475569;">${med.dosage || '-'}</td>
              <td style="text-align: right; font-weight: 700; color: #1e293b;">${med.price ? '₹' + med.price : '-'}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>`;
    }

    return `
        < !DOCTYPE html >
          <html>
            <head>
              <meta charset="UTF-8" />
              <style>
                * {margin:0; padding:0; box-sizing:border-box; }
                body {font - family: Arial, sans-serif; background:#fff; padding: 20px; }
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
                .clinic-logo-text {font - size:24px; font-weight:900; color:#298FCA; letter-spacing:1px; }
                .clinic-tagline {font - size:9px; color:#64748b; margin-top:2px; letter-spacing:1px; font-weight:700; }
                .receipt-title {
                  text - align:center;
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
                .meta-col {flex: 1; }
                .meta-label {font - size: 10px; color: #64748b; text-transform: uppercase; font-weight: 800; }
                .meta-value {font - size: 12px; color: #1e293b; font-weight: 700; margin-top: 2px; }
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
                .amount-title {font - size: 14px; font-weight: 800; color: #166534; }
                .amount-val {font - size: 18px; font-weight: 900; color: #166534; }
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
                  border - top: 2px solid #e2e8f0;
                padding-top: 15px;
                display: flex;
                justify-content: space-between;
                align-items: center;
      }
                .footer-left {font - size: 10px; color: #64748b; line-height: 1.5; }
                .footer-right {text - align: right; font-size: 10px; color: #64748b; line-height: 1.5; }
                .branch-highlight {color: #298FCA; font-weight: 800; }
              </style>
            </head>
            <body>
              <div class="receipt-container">
                <div class="header">
                  <div style="display: flex; align-items: center; gap: 12px;">
                    <img src="data:image/png;base64,${APP_ICON_BASE64}" style="height: 80px; width: auto; border-radius: 6px;" />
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
                ${medicinesHtml}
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
                    <div>Thank you for choosing Spiritual Homeopathy.</div>
                    <div>For support, call: +91 9177180011</div>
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

  const handleShareReceiptPDF = async (appt) => {
    if (!appt) return;
    let html = '';
    try {
      html = generateReceiptHtml(appt);
      const { uri } = await Print.printToFileAsync({ html, base64: false });
      
      // Copy to cache directory root to allow Android sharing permissions
      const patientName = appt.fullName || appt.patientName || 'Patient';
      const cleanPatientName = patientName.replace(/[^a-zA-Z0-9]/g, '_');
      const shareableUri = FileSystem.cacheDirectory + `Receipt_${ cleanPatientName }.pdf`;
      await FileSystem.copyAsync({
        from: uri,
        to: shareableUri
      });

      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(shareableUri, {
          mimeType: 'application/pdf',
          dialogTitle: `Receipt – ${ patientName } `,
          UTI: 'com.adobe.pdf',
        });
      } else {
        Alert.alert('Saved', `PDF saved at: ${ shareableUri } `);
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
          console.warn('[PatientProfile] Print fallback failed, falling back to WhatsApp:', printErr);
        }
        handleShareReceiptWhatsApp(appt);
        return;
      }
      console.error('PDF error:', err);
      Alert.alert('Error', 'Could not generate or share receipt PDF. Please try again.');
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
    const amount = Number(appt.paymentAmount || appt.amount || appt.requestedAmount || 0);
    const method = appt.paymentMethod || appt.method || 'online';
    const transactionId = appt.paymentId || '';

    const text = `* SPIRITUAL HOMEOPATHY CLINIC *\n * Payment Receipt Confirmation *\n\nDear ${ patientName }, \nWe have successfully received payment for your consultation.\n\n * Receipt Details:*\n• * Doctor:* ${ doctorName } \n• * Date:* ${ apptDate } \n• * Amount Paid:* ₹${ amount.toFixed(2) } \n• * Payment Mode:* ${ method.toUpperCase() } \n• * Transaction ID:* ${ transactionId } \n\nThank you for choosing Spiritual Homeopathy! For queries, visit www.spiritualhomeo.com or call + 91 9177 1800 11.`;
    const url = `whatsapp://send?text=${encodeURIComponent(text)}&phone=91${cleanPhone}`;
      Linking.openURL(url).catch(() => {
        Alert.alert('Error', 'WhatsApp is not installed on this device.');
      });
    };

    const handleOpenPaymentModal = async () => {
      if (!patient) return;

      const consultAmt = '';
      const hasMedFee = !!((patient.medicineFeeRequested && Number(patient.medicineFeeRequested) > 0) || (patient.consultationFee && Number(patient.consultationFee) > 0));
      const medAmt = hasMedFee ? (Number(patient.medicineFeeRequested) || Number(patient.consultationFee) || 0) : 0;

      if (hasMedFee) {
        setIncludeConsultation(false);
        setConsultationFee('');
        setIncludeMedicine(true);
        setMedicineFee(medAmt);
      } else {
        setIncludeConsultation(true);
        setConsultationFee('');
        setIncludeMedicine(false);
        setMedicineFee(0);
      }
      setIncludeDiet(false);
      setDietFee(0);
      setActiveDietPlanId(null);
      setOtherFees([{ note: '', amount: 0 }]);

      // Default payment method: Online bookings default to "app"
      const isOnline = patient.firestoreCollection === 'appointments' || patient._type === 'online';
      const defaultMethod = isOnline ? 'app' : 'cash';
      setPaymentMethod(defaultMethod);
      setSplitAmount1('');
      setSplitAmount2('');
      setShowPaymentModal(true);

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

    const handleRequestUnlock = async () => {
      if (!patient) return;
      setRequestingUnlock(true);
      try {
        await addDoc(collection(db, 'checkout_unlock_requests'), {
          billId: patient.id,
          patientName: patient.fullName || 'Patient',
          patientPhone: patient.phone || 'N/A',
          branchId: patient.branchId || userData?.branchId || 'Unknown',
          branchName: patient.branchName || userData?.branchName || 'Unknown',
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

    const handleCollectPayment = async () => {
      if (!patient) return;
      setIsProcessingPayment(true);

      const isOnline = patient.firestoreCollection === 'appointments' || patient._type === 'online';
      const isAppRequest = paymentMethod === 'app' || paymentMethod === 'app_split';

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

      // Validation for counter splits
      if (!isAppRequest && paymentMethod === 'split') {
        if (Math.round((split1Amt + split2Amt) * 100) !== Math.round(Number(feeAmount) * 100)) {
          Alert.alert('Invalid Split Amounts', `The sum of split amounts (₹${split1Amt + split2Amt}) must equal the total fee (₹${feeAmount}).`);
          setIsProcessingPayment(false);
          return;
        }
      }

      // Validation for app splits
      if (paymentMethod === 'app_split') {
        if (!split1Amt || split2Amt <= 0) {
          Alert.alert('Invalid Amount', 'Please enter a valid counter amount. The remaining must be greater than zero.');
          setIsProcessingPayment(false);
          return;
        }
      }

      try {
        const collectionName = patient.firestoreCollection || (patient._type === 'online' ? 'appointments' : 'patients');
        const docRef = doc(db, collectionName, patient.id);
        const currentStatus = patient.status;

        if (isAppRequest) {
          // App Payment Request Flow
          const requestedAmount = Number(paymentMethod === 'app_split' ? split2Amt : feeAmount);
          const updatePayload = {
            paymentRequested: true,
            requestedAmount: requestedAmount,
            paymentRequestedAt: serverTimestamp(),
            paymentMethod: paymentMethod === 'app_split' ? 'split' : 'online',
            itemsPaid: itemsPaid,
            includeDiet: includeDiet,
            activeDietPlanId: includeDiet ? activeDietPlanId : null,
            pendingAmount: Number(payLaterAmount) || 0,
            ...(paymentMethod === 'app_split' ? {
              splitCounterAmount: Number(split1Amt),
              splitCounterMethod: 'cash',
              splitUpiAmount: Number(split2Amt)
            } : {})
          };

          await updateDoc(docRef, updatePayload);

          // Mark matching nutrition plan as paid if diet plan checkbox selected
          if (includeDiet && activeDietPlanId) {
            try {
              await updateDoc(doc(db, 'nutrition_plans', activeDietPlanId), {
                paymentStatus: 'paid',
                paymentCollectedAt: new Date().toISOString(),
                paymentMethod: 'split',
                amountPaid: Number(dietFee)
              });
            } catch (planErr) {
              console.warn("Could not mark nutrition plan as paid:", planErr);
            }
          }

          // Log immediate transaction for counter leg of app split
          if (paymentMethod === 'app_split' && split1Amt > 0) {
            await addDoc(collection(db, 'transactions'), {
              type: includeMedicine ? 'medicine' : 'consultation',
              patientId: patient.id,
              patientName: patient.fullName || 'Walk-in Patient',
              amount: split1Amt,
              method: 'cash',
              branchId: patient.branchId || 'Unknown',
              branchName: patient.branchName || 'Unknown',
              recordedBy: 'Reception',
              paymentId: 'SPLIT_COUNTER_CASH',
              itemsPaid: itemsPaid,
              timestamp: serverTimestamp()
            });
          }

          // Push notification trigger
          try {
            const cleanPhone = (patient.phone || '').replace(/\D/g, '').slice(-10);
            let patientUid = patient.patientId || null;
            if (!patientUid && cleanPhone) {
              const qPatients = query(collection(db, 'patients'), where('phone', '==', cleanPhone));
              const snapPatients = await getDocs(qPatients);
              if (!snapPatients.empty) {
                patientUid = snapPatients.docs[0].id;
              }
            }

            if (patientUid && patientUid !== 'WALKIN_USER') {
              const notifBody = paymentMethod === 'app_split'
                ? `₹${split1Amt} collected via CASH at counter. Please pay remaining ₹${split2Amt} via UPI in the app.`
                : `Spiritual Homeopathy - Clinic has requested ₹${feeAmount} for your consultation. Tap to pay online.`;

              await addDoc(collection(db, 'notifications'), {
                userId: patientUid,
                title: paymentMethod === 'app_split' ? '💰 Split Payment Requested' : '💳 Fee Payment Requested',
                body: notifBody,
                type: 'payment_requested',
                amount: paymentMethod === 'app_split' ? (Number(split1Amt) + Number(split2Amt)) : Number(feeAmount),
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
                      title: paymentMethod === 'app_split' ? '💰 Split Payment Requested' : '💳 Fee Payment Requested',
                      body: notifBody,
                      data: { type: 'payment_requested' },
                    }),
                  });
                }
              }
            }
          } catch (notifErr) {
            console.error("Error sending notification from PatientProfile:", notifErr);
          }

          Alert.alert(
            "Request Sent",
            paymentMethod === 'app_split'
              ? `Collected ₹${split1Amt} at counter. Sent UPI payment request of ₹${split2Amt} to patient.`
              : `Consultation fee request of ₹${feeAmount} sent successfully to the patient app!`
          );
        } else {
          // Immediate Counter Payment Flow (Cash, UPI, Split)
          const updateData = {
            paymentStatus: 'paid',
            paymentAmount: Number(feeAmount),
            paymentMethod: paymentMethod,
            paymentCollectedAt: serverTimestamp(),
            status: currentStatus === 'completed' ? 'done' : currentStatus,
            paymentId: (patient._type === 'online' ? 'ONLINE_' : 'WALKIN_') + paymentMethod.toUpperCase(),
            itemsPaid: itemsPaid,
            includeDiet: includeDiet,
            pendingAmount: Number(payLaterAmount) || 0,
            ...(paymentMethod === 'split' ? {
              paymentSplitDetails: {
                cash: split1Amt,
                upi: split2Amt
              }
            } : {})
          };

          await updateDoc(docRef, updateData);

          // Sync corresponding appointment if walk-in patient is paid
          if (collectionName === 'patients' && patient.appointmentId) {
            try {
              await updateDoc(doc(db, 'appointments', patient.appointmentId), {
                paymentStatus: 'paid',
                paymentAmount: Number(feeAmount),
                paymentMethod: paymentMethod,
                paymentCollectedAt: serverTimestamp(),
                status: currentStatus === 'completed' ? 'done' : currentStatus,
                paymentId: 'WALKIN_' + paymentMethod.toUpperCase(),
                itemsPaid: itemsPaid,
                includeDiet: includeDiet,
                pendingAmount: Number(payLaterAmount) || 0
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
                paymentMethod: paymentMethod,
                amountPaid: Number(dietFee)
              });
            } catch (planErr) {
              console.warn("Could not mark nutrition plan as paid:", planErr);
            }
          }

          // Reward points allocation
          if (patient._type === 'online') {
            const pointsEarned = Math.floor(Number(feeAmount) / 100) * 2;
            if (pointsEarned > 0) {
              try {
                const cleanPhone = (patient.phone || '').replace(/\D/g, '').slice(-10);
                let patientUid = patient.patientId || null;
                let patientDocRef = null;

                if (patientUid && patientUid !== 'WALKIN_USER') {
                  patientDocRef = doc(db, 'patients', patientUid);
                } else if (cleanPhone) {
                  const qPatients = query(collection(db, 'patients'), where('phone', '==', cleanPhone));
                  const snapPatients = await getDocs(qPatients);
                  if (!snapPatients.empty) {
                    patientDocRef = doc(db, 'patients', snapPatients.docs[0].id);
                    patientUid = snapPatients.docs[0].id;
                  }
                }

                const patientNameVal = patient.fullName || 'Patient';

                if (patientDocRef) {
                  await updateDoc(patientDocRef, {
                    rewardPoints: increment(pointsEarned)
                  });
                } else {
                  const newPatientRef = await addDoc(collection(db, 'patients'), {
                    fullName: patientNameVal,
                    phone: cleanPhone,
                    rewardPoints: pointsEarned,
                    createdAt: new Date().toISOString()
                  });
                  patientUid = newPatientRef.id;
                }

                const randomHex = Math.random().toString(36).substring(2, 8).toUpperCase();
                const generatedCouponCode = `SPH-${randomHex}`;
                const expiryDate = new Date();
                expiryDate.setMonth(expiryDate.getMonth() + 3);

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
                  expiryDateStr: expiryDate.toISOString().split('T')[0]
                });

                await addDoc(collection(db, 'reward_points_transactions'), {
                  userId: patientUid,
                  patientName: patientNameVal,
                  type: 'earn',
                  points: pointsEarned,
                  description: `Earned ${pointsEarned} points for consultation fee payment of Dr. ${patient.doctor || 'Dr. Doctor'} (Paid at Reception)`,
                  createdAt: serverTimestamp()
                });
              } catch (ptsErr) {
                console.warn("Could not award reward points in PatientProfile:", ptsErr);
              }
            }
          }

          // Log revenue transaction
          if (paymentMethod === 'split') {
            if (split1Amt > 0) {
              await addDoc(collection(db, 'transactions'), {
                type: includeMedicine ? 'medicine' : 'consultation',
                patientId: patient.id,
                patientName: patient.fullName || 'Walk-in Patient',
                amount: split1Amt,
                method: 'cash',
                branchId: patient.branchId || 'Unknown',
                branchName: patient.branchName || 'Unknown',
                recordedBy: 'Reception',
                paymentId: 'SPLIT_LEG1_CASH',
                itemsPaid: itemsPaid,
                timestamp: serverTimestamp()
              });
            }
            if (split2Amt > 0) {
              await addDoc(collection(db, 'transactions'), {
                type: includeMedicine ? 'medicine' : 'consultation',
                patientId: patient.id,
                patientName: patient.fullName || 'Walk-in Patient',
                amount: split2Amt,
                method: 'upi',
                branchId: patient.branchId || 'Unknown',
                branchName: patient.branchName || 'Unknown',
                recordedBy: 'Reception',
                paymentId: 'SPLIT_LEG2_UPI',
                itemsPaid: itemsPaid,
                timestamp: serverTimestamp()
              });
            }
          } else {
            await addDoc(collection(db, 'transactions'), {
              type: includeMedicine ? 'medicine' : 'consultation',
              patientId: patient.id,
              patientName: patient.fullName || 'Walk-in Patient',
              amount: Number(feeAmount),
              method: paymentMethod,
              branchId: patient.branchId || 'Unknown',
              branchName: patient.branchName || 'Unknown',
              recordedBy: 'Reception',
              paymentId: (patient._type === 'online' ? 'ONLINE_' : 'WALKIN_') + paymentMethod.toUpperCase(),
              itemsPaid: itemsPaid,
              timestamp: serverTimestamp()
            });
          }

          // Sync online booking payments with patients visit collection (for SuperAdmin Revenue Dashboard)
          if (patient._type === 'online') {
            try {
              const cleanPhone = (patient.phone || '').replace(/\D/g, '').slice(-10);
              await addDoc(collection(db, 'patients'), {
                fullName: patient.fullName || 'Online Patient',
                phone: cleanPhone,
                email: patient.email || '',
                registrationId: patient.regId || 'ONLINE',
                doctor: patient.doctor || 'General Doctor',
                subject: patient.complaint || 'Online Appointment Consultation',
                appointmentDate: patient.appointmentDate,
                paymentStatus: 'paid',
                paymentAmount: Number(feeAmount),
                paymentMethod: paymentMethod,
                paymentCollectedAt: new Date().toISOString(),
                branchId: patient.branchId || 'Unknown',
                branchName: patient.branchName || 'Unknown',
                source: 'UserApp',
                appointmentId: patient.id,
                createdAt: new Date().toISOString(),
                itemsPaid: itemsPaid,
                includeDiet: includeDiet,
                status: currentStatus === 'completed' ? 'done' : currentStatus,
                ...(paymentMethod === 'split' ? {
                  paymentSplitDetails: {
                    cash: split1Amt,
                    upi: split2Amt
                  }
                } : {})
              });
            } catch (syncErr) {
              console.warn("Could not sync online payment to patients list:", syncErr);
            }
          }

          Alert.alert('Success', 'Payment collected successfully!');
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

        setShowPaymentModal(false);
        fetchAll();
      } catch (e) {
        console.error(e);
        Alert.alert('Error', 'Failed to collect payment');
      } finally {
        setIsProcessingPayment(false);
      }
    };

    // ── fetch ───────────────────────────────────────────────────────────────────
    const fetchAll = useCallback(async () => {
      try {
        // 1. patient record (try patients, fallback to appointments for online bookings)
        let docSnap = await getDoc(doc(db, 'patients', patientId));
        let data;
        if (docSnap.exists()) {
          data = { id: docSnap.id, ...docSnap.data(), _type: 'walkin', firestoreCollection: 'patients' };
        } else {
          docSnap = await getDoc(doc(db, 'allpatients', patientId));
          if (docSnap.exists()) {
            data = { id: docSnap.id, ...docSnap.data(), _type: 'unified_appointment', firestoreCollection: 'allpatients' };
          } else {
            docSnap = await getDoc(doc(db, 'appointments', patientId));
            if (docSnap.exists()) {
            const appt = docSnap.data();

            let formattedDate = appt.dateString || appt.date || 'No Date';
            if (formattedDate.includes('-')) {
              const parts = formattedDate.split('-');
              if (parts.length === 3) {
                formattedDate = `${parts[2]}/${parts[1]}/${parts[0]}`; // DD/MM/YYYY
              }
            }

            data = {
              id: docSnap.id,
              fullName: appt.patientName || 'Online Patient',
              regId: 'ONLINE',
              phone: appt.phone || 'N/A',
              email: appt.email || '',
              appointmentDate: formattedDate,
              appointmentTime: appt.timeSlot || 'N/A',
              doctor: appt.doctorName ? (appt.doctorName.startsWith('Dr.') ? appt.doctorName : `Dr. ${appt.doctorName}`) : 'General Doctor',
              status: appt.status === 'pending' ? 'waiting' : (appt.status || 'waiting'),
              complaint: appt.subject || 'Online Consultation Intake',
              source: 'Patient App',
              createdAt: appt.createdAt,
              _type: 'online',
              firestoreCollection: 'appointments'
            };
          } else {
            Alert.alert('Not Found', 'Patient profile or booking details could not be found.');
            navigation.goBack();
            return;
          }
          }
        }
        const displayBranch = getDisplayBranchHelper(userData, data);
        data.branchName = displayBranch;
        data.branchId = displayBranch;

        setPatient(data);

        // 2. all visits for same phone number
        if (data.phone) {
          const q = query(collection(db, 'patients'), where('phone', '==', data.phone));
          const snap = await getDocs(q);
          const all = [];
          snap.forEach(d => {
            const v = d.data();
            const vDisplayBranch = getDisplayBranchHelper(userData, v);
            all.push({
              id: d.id,
              ...v,
              branchName: vDisplayBranch,
              branchId: vDisplayBranch
            });
          });
          // sort newest first
          all.sort((a, b) => {
            const ta = a.createdAt?.toDate?.() ?? (a.createdAt ? new Date(a.createdAt) : 0);
            const tb = b.createdAt?.toDate?.() ?? (b.createdAt ? new Date(b.createdAt) : 0);
            return tb - ta;
          });
          setVisits(all);
        }
      } catch (e) {
        console.error('PatientProfile fetch error:', e);
      } finally {
        setLoading(false);
        setRefresh(false);
      }
    }, [patientId]);

    useEffect(() => { fetchAll(); }, [fetchAll]);

    // ── SHARED MEDIA & EDUCATION LISTENERS ─────────────────────────
    useEffect(() => {
      if (!patient?.phone) return;
      const cleanPhone = patient.phone.replace(/\D/g, '').slice(-10);
      if (cleanPhone.length !== 10) return;

      // 1. Listen for shared_media entries for this patient
      const qShared = query(
        collection(db, 'shared_media'),
        where('patientPhone', '==', cleanPhone)
      );
      const unsubShared = onSnapshot(qShared, (snap) => {
        const list = [];
        snap.forEach(d => {
          list.push({ id: d.id, ...d.data() });
        });
        setSharedItems(list);
      }, (err) => console.error("Error listening to shared_media:", err));

      // 2. Listen for patient-specific folders
      const qFolders = query(
        collection(db, 'media_folders'),
        where('patientPhone', '==', cleanPhone)
      );
      const unsubFolders = onSnapshot(qFolders, (snap) => {
        const list = [];
        snap.forEach(d => {
          list.push({ id: d.id, ...d.data() });
        });
        setPatientFolders(list);
      }, (err) => console.error("Error listening to patient_folders:", err));

      // 3. Listen for global folders (needed for resolver and sharing selection)
      const unsubGlobalFolders = onSnapshot(collection(db, 'media_folders'), (snap) => {
        const list = [];
        snap.forEach(d => {
          const data = d.data();
          if (!data.patientPhone) {
            list.push({ id: d.id, ...data });
          }
        });
        setGlobalFolders(list);
      }, (err) => console.error("Error listening to global folders:", err));

      // 4. Listen to all media_items (needed to resolve shared items)
      const unsubAllItems = onSnapshot(collection(db, 'media_items'), (snap) => {
        const list = [];
        snap.forEach(d => {
          list.push({ id: d.id, ...d.data() });
        });
        setGlobalItems(list);
      }, (err) => console.error("Error listening to global items:", err));

      return () => {
        unsubShared();
        unsubFolders();
        unsubGlobalFolders();
        unsubAllItems();
      };
    }, [patient?.phone]);

    // Listen for items inside the currently expanded folder
    useEffect(() => {
      if (!expandedSharedFolder) return;
      const q = query(
        collection(db, 'media_items'),
        where('folderId', '==', expandedSharedFolder)
      );
      const unsub = onSnapshot(q, (snap) => {
        const list = [];
        snap.forEach(d => {
          list.push({ id: d.id, ...d.data() });
        });
        list.sort((a, b) => (b.createdAt?.toDate() || 0) - (a.createdAt?.toDate() || 0));
        setFolderItems(prev => ({ ...prev, [expandedSharedFolder]: list }));
      });
      return () => unsub();
    }, [expandedSharedFolder]);

    // Actions
    const handleCreatePrivateFolder = async () => {
      if (!privateFolderName.trim() || !patient?.phone) return;
      const cleanPhone = patient.phone.replace(/\D/g, '').slice(-10);
      try {
        const folderDoc = await addDoc(collection(db, 'media_folders'), {
          name: privateFolderName.trim(),
          patientPhone: cleanPhone,
          createdAt: serverTimestamp(),
          createdBy: auth.currentUser?.uid || 'Receptionist'
        });
        // Automatically record in shared_media
        await addDoc(collection(db, 'shared_media'), {
          patientPhone: cleanPhone,
          type: 'folder',
          folderId: folderDoc.id,
          sharedAt: serverTimestamp()
        });
        setPrivateFolderName('');
        setShowCreateFolderModal(false);
        Alert.alert('Success', 'Private media folder created.');
      } catch (err) {
        console.error(err);
        Alert.alert('Error', 'Failed to create folder.');
      }
    };

    const handleUploadPatientMedia = async (folderId) => {
      try {
        const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (status !== 'granted') {
          Alert.alert('Permission Denied', 'Gallery permission is required to upload media.');
          return;
        }
        let result = await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ImagePicker.MediaTypeOptions.All,
          quality: 0.8
        });
        if (result.canceled) return;

        setUploadingMedia(true);
        setUploadProgress('Preparing file...');
        const asset = result.assets[0];
        const mediaUri = asset.uri;
        const mediaType = asset.type === 'video' ? 'video' : 'image';
        const fileExt = mediaUri.split('.').pop() || (mediaType === 'video' ? 'mp4' : 'jpg');
        const fileName = `patient_${Date.now()}.${fileExt}`;
        const storagePath = `media_library/${folderId}/${fileName}`;

        const blob = await new Promise((resolve, reject) => {
          const xhr = new XMLHttpRequest();
          xhr.onload = function () { resolve(xhr.response); };
          xhr.onerror = function (e) { reject(new TypeError('File conversion failed')); };
          xhr.responseType = 'blob';
          xhr.open('GET', mediaUri, true);
          xhr.send(null);
        });

        setUploadProgress('Uploading to Storage...');
        const fileRef = ref(storage, storagePath);
        await uploadBytes(fileRef, blob);

        setUploadProgress('Saving to database...');
        const downloadUrl = await getDownloadURL(fileRef);

        await addDoc(collection(db, 'media_items'), {
          folderId: folderId,
          title: asset.fileName || fileName,
          type: mediaType,
          url: downloadUrl,
          storagePath: storagePath,
          createdAt: serverTimestamp(),
          sharedWithApp: false
        });

        Alert.alert('Success', 'Media uploaded successfully.');
      } catch (err) {
        console.error(err);
        Alert.alert('Upload Failed', 'Failed to upload media.');
      } finally {
        setUploadingMedia(false);
        setUploadProgress('');
      }
    };

    const handleToggleItemShare = async (item) => {
      try {
        const nextVal = !item.sharedWithApp;
        await updateDoc(doc(db, 'media_items', item.id), {
          sharedWithApp: nextVal
        });
      } catch (err) {
        console.error("Error toggling item share:", err);
      }
    };

    const handleDeletePatientFolder = (folderId, isGlobalShared, folderName) => {
      if (isGlobalShared) {
        // Unshare global folder
        Alert.alert('Unshare Folder', `Are you sure you want to stop sharing "${folderName}" with this patient?`, [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Unshare',
            style: 'destructive',
            onPress: async () => {
              try {
                const cleanPhone = patient.phone.replace(/\D/g, '').slice(-10);
                const q = query(
                  collection(db, 'shared_media'),
                  where('patientPhone', '==', cleanPhone),
                  where('folderId', '==', folderId),
                  where('type', '==', 'folder')
                );
                const snap = await getDocs(q);
                for (const d of snap.docs) {
                  await deleteDoc(doc(db, 'shared_media', d.id));
                }
                Alert.alert('Success', 'Folder unshared.');
              } catch (err) {
                console.error(err);
              }
            }
          }
        ]);
      } else {
        // Delete private folder completely
        Alert.alert('Delete Folder', `Are you sure you want to delete "${folderName}" and all of its private media files?`, [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Delete',
            style: 'destructive',
            onPress: async () => {
              try {
                const qItems = query(collection(db, 'media_items'), where('folderId', '==', folderId));
                const snapItems = await getDocs(qItems);
                for (const docSnap of snapItems.docs) {
                  const itemData = docSnap.data();
                  if (itemData.storagePath) {
                    const fileRef = ref(storage, itemData.storagePath);
                    await deleteObject(fileRef).catch(e => console.warn(e));
                  }
                  await deleteDoc(doc(db, 'media_items', docSnap.id));
                }
                // Delete shared_media entries
                const cleanPhone = patient.phone.replace(/\D/g, '').slice(-10);
                const qShared = query(
                  collection(db, 'shared_media'),
                  where('patientPhone', '==', cleanPhone),
                  where('folderId', '==', folderId)
                );
                const snapShared = await getDocs(qShared);
                for (const d of snapShared.docs) {
                  await deleteDoc(doc(db, 'shared_media', d.id));
                }
                await deleteDoc(doc(db, 'media_folders', folderId));
                Alert.alert('Success', 'Private folder deleted.');
              } catch (err) {
                console.error(err);
              }
            }
          }
        ]);
      }
    };

    const handleDeletePatientItem = (item, isGlobalShared) => {
      if (isGlobalShared) {
        Alert.alert('Unshare Video', 'Are you sure you want to unshare this video?', [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Unshare',
            style: 'destructive',
            onPress: async () => {
              try {
                const cleanPhone = patient.phone.replace(/\D/g, '').slice(-10);
                const q = query(
                  collection(db, 'shared_media'),
                  where('patientPhone', '==', cleanPhone),
                  where('itemId', '==', item.id)
                );
                const snap = await getDocs(q);
                for (const d of snap.docs) {
                  await deleteDoc(doc(db, 'shared_media', d.id));
                }
                Alert.alert('Success', 'Video unshared.');
              } catch (err) {
                console.error(err);
              }
            }
          }
        ]);
      } else {
        Alert.alert('Delete Video', 'Are you sure you want to delete this private media file?', [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Delete',
            style: 'destructive',
            onPress: async () => {
              try {
                if (item.storagePath) {
                  const fileRef = ref(storage, item.storagePath);
                  await deleteObject(fileRef).catch(e => console.warn(e));
                }
                await deleteDoc(doc(db, 'media_items', item.id));
                Alert.alert('Success', 'Video deleted.');
              } catch (err) {
                console.error(err);
              }
            }
          }
        ]);
      }
    };

    const handleShareGlobalMedia = async (type, targetId) => {
      if (!patient?.phone) return;
      const cleanPhone = patient.phone.replace(/\D/g, '').slice(-10);
      try {
        // Check if already shared
        const q = query(
          collection(db, 'shared_media'),
          where('patientPhone', '==', cleanPhone),
          where(type === 'folder' ? 'folderId' : 'itemId', '==', targetId)
        );
        const snap = await getDocs(q);
        if (!snap.empty) {
          return;
        }

        await addDoc(collection(db, 'shared_media'), {
          patientPhone: cleanPhone,
          type: type,
          ...(type === 'folder' ? { folderId: targetId } : { itemId: targetId }),
          sharedAt: serverTimestamp()
        });

      } catch (err) {
        console.error(err);
        Alert.alert('Error', 'Failed to share media.');
      }
    };

    const unshareGlobalMedia = async (type, targetId) => {
      if (!patient?.phone) return;
      const cleanPhone = patient.phone.replace(/\D/g, '').slice(-10);
      try {
        const q = query(
          collection(db, 'shared_media'),
          where('patientPhone', '==', cleanPhone),
          where(type === 'folder' ? 'folderId' : 'itemId', '==', targetId)
        );
        const snap = await getDocs(q);
        for (const d of snap.docs) {
          await deleteDoc(doc(db, 'shared_media', d.id));
        }
      } catch (err) {
        console.error(err);
      }
    };

    // Realtime listener for checkout unlock requests
    useEffect(() => {
      if (!patientId) return;
      const qUnlock = query(
        collection(db, 'checkout_unlock_requests'),
        where('billId', '==', patientId)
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
    }, [patientId]);

    const onRefresh = () => { setRefresh(true); fetchAll(); };

    const [uploadingPrescription, setUploadingPrescription] = useState(false);

    const handleUploadPrescription = async (useCamera = false) => {
      try {
        const permissionMethod = useCamera
          ? ImagePicker.requestCameraPermissionsAsync
          : ImagePicker.requestMediaLibraryPermissionsAsync;

        const { status } = await permissionMethod();
        if (status !== 'granted') {
          Alert.alert('Permission Denied', `${useCamera ? 'Camera' : 'Gallery'} permission is required.`);
          return;
        }

        const launchMethod = useCamera
          ? ImagePicker.launchCameraAsync
          : ImagePicker.launchImageLibraryAsync;

        let result = await launchMethod({
          allowsEditing: true,
          quality: 0.7,
        });

        if (result.canceled) return;

        setUploadingPrescription(true);
        const imageUri = result.assets[0].uri;
        const blob = await new Promise((resolve, reject) => {
          const xhr = new XMLHttpRequest();
          xhr.onload = function () { resolve(xhr.response); };
          xhr.onerror = function (e) { reject(new TypeError('Network request failed')); };
          xhr.responseType = 'blob';
          xhr.open('GET', imageUri, true);
          xhr.send(null);
        });

        const fileRef = ref(storage, `prescriptions/${patientId}_${Date.now()}.jpg`);
        await uploadBytes(fileRef, blob);
        const downloadUrl = await getDownloadURL(fileRef);

        const currentUrls = patient?.prescriptionUrls || (patient?.prescriptionUrl ? [patient.prescriptionUrl] : []);
        const newUrls = [...currentUrls, downloadUrl];

        const collectionName = patient?.firestoreCollection || (patient?._type === 'online' ? 'appointments' : 'patients');
        const docRef = doc(db, collectionName, patientId);
        await updateDoc(docRef, {
          prescriptionUrls: newUrls,
          prescriptionUrl: newUrls.length > 0 ? newUrls[0] : null,
          updatedAt: serverTimestamp()
        });

        Alert.alert('Success', 'Prescription photo uploaded successfully.');
        fetchAll();
      } catch (error) {
        console.error('Error uploading prescription:', error);
        Alert.alert('Error', 'Failed to upload prescription');
      } finally {
        setUploadingPrescription(false);
      }
    };

    const triggerUploadSelection = () => {
      Alert.alert(
        'Upload Prescription',
        'Choose an option:',
        [
          { text: 'Take Photo', onPress: () => handleUploadPrescription(true) },
          { text: 'Choose from Gallery', onPress: () => handleUploadPrescription(false) },
          { text: 'Cancel', style: 'cancel' }
        ]
      );
    };

    const handleDeletePrescription = async (indexToRemove) => {
      try {
        setUploadingPrescription(true);
        const currentUrls = patient?.prescriptionUrls || (patient?.prescriptionUrl ? [patient.prescriptionUrl] : []);
        const newUrls = currentUrls.filter((_, idx) => idx !== indexToRemove);

        const collectionName = patient?.firestoreCollection || (patient?._type === 'online' ? 'appointments' : 'patients');
        const docRef = doc(db, collectionName, patientId);
        await updateDoc(docRef, {
          prescriptionUrls: newUrls,
          prescriptionUrl: newUrls.length > 0 ? newUrls[0] : null,
          updatedAt: serverTimestamp()
        });

        Alert.alert('Success', 'Prescription deleted successfully.');
        fetchAll();
      } catch (error) {
        console.error('Error deleting prescription:', error);
        Alert.alert('Error', 'Failed to delete prescription');
      } finally {
        setUploadingPrescription(false);
      }
    };

    const handleImageOptionPress = (img, index) => {
      const isLocked = patient?.status === 'done' || patient?.paymentStatus === 'paid';

      // Only prescription photos are deletable by the receptionist here
      const isPrescription = img.label.startsWith('Prescription');

      if (isLocked || !isPrescription) {
        setLightboxImages(uploadedImages.map(img => img.url));
        setLightboxIndex(index);
        return;
      }

      Alert.alert(
        'Image Options',
        'Choose an action:',
        [
          {
            text: 'View Image',
            onPress: () => {
              setLightboxImages(uploadedImages.map(img => img.url));
              setLightboxIndex(index);
            }
          },
          {
            text: 'Delete Prescription',
            style: 'destructive',
            onPress: () => {
              Alert.alert(
                'Confirm Delete',
                'Are you sure you want to delete this prescription image?',
                [
                  { text: 'Cancel', style: 'cancel' },
                  {
                    text: 'Delete',
                    style: 'destructive',
                    onPress: () => handleDeletePrescription(index)
                  }
                ]
              );
            }
          },
          { text: 'Cancel', style: 'cancel' }
        ]
      );
    };

    // ── loading ─────────────────────────────────────────────────────────────────
    if (loading) {
      return (
        <SafeAreaView style={s.container} edges={['top']}>
          <View style={s.header}>
            <TouchableOpacity onPress={() => navigation.goBack()} style={s.backBtn}>
              <ChevronLeft size={22} color={COLORS.text} />
            </TouchableOpacity>
            <Text style={s.headerTitle}>Patient Profile</Text>
            <View style={{ width: 40 }} />
          </View>
          <View style={s.centered}>
            <ActivityIndicator size="large" color={COLORS.secondary} />
            <Text style={{ color: COLORS.muted, marginTop: 10, fontWeight: '600' }}>Loading profile…</Text>
          </View>
        </SafeAreaView>
      );
    }

    const st = getStatus(patient?.status);
    const initials = patient?.fullName
      ? patient.fullName.split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase()
      : 'P';

    // collect all uploaded image URLs from this patient record
    const uploadedImages = [];
    const prescUrls = patient?.prescriptionUrls || (patient?.prescriptionUrl ? [patient.prescriptionUrl] : []);
    prescUrls.forEach((url, i) => uploadedImages.push({ url, label: prescUrls.length > 1 ? `Prescription ${i + 1}` : 'Prescription' }));
    if (patient?.diagnosisDrawingUrl) uploadedImages.push({ url: patient.diagnosisDrawingUrl, label: 'Diagnosis Drawing' });
    if (patient?.patientPhoto) uploadedImages.push({ url: patient.patientPhoto, label: 'Patient Photo' });
    // additional images array if stored
    if (Array.isArray(patient?.uploadedImages)) {
      patient.uploadedImages.forEach((u, i) =>
        uploadedImages.push({ url: typeof u === 'string' ? u : u.url, label: u.label || `Image ${i + 1}` })
      );
    }

    return (
      <SafeAreaView style={s.container} edges={['top']}>
        {/* ── Header ─────────────────────────────────────────── */}
        <View style={s.header}>
          <TouchableOpacity onPress={() => navigation.goBack()} style={s.backBtn}>
            <ChevronLeft size={22} color={COLORS.text} />
          </TouchableOpacity>
          <Text style={s.headerTitle}>Patient Profile</Text>
          <View style={{ width: 40 }} />
        </View>

        <ScrollView
          contentContainerStyle={s.scroll}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl refreshing={refresh} onRefresh={onRefresh}
              colors={[COLORS.secondary]} tintColor={COLORS.secondary} />
          }
        >

          {/* ── PROFILE HERO CARD ─────────────────────────────── */}
          <Surface style={s.heroCard}>
            {/* Avatar */}
            <View style={s.heroTop}>
              {patient?.patientPhoto ? (
                <Image source={{ uri: patient.patientPhoto }} style={s.heroAvatar} />
              ) : (
                <View style={s.heroAvatarPlaceholder}>
                  <Text style={s.heroAvatarInitials}>{initials}</Text>
                </View>
              )}

              <View style={s.heroMeta}>
                <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
                  <Text style={s.heroName}>{patient?.fullName}</Text>
                  {(patient?.isOnline || patient?.source === 'appointments' || patient?._type === 'online' || patient?.source === 'UserApp' || patient?.source === 'Patient App' || patient?.raw?.source === 'appointments' || patient?.raw?.source === 'UserApp' || patient?.raw?.source === 'Patient App') && (
                    <View style={{
                      backgroundColor: '#f5f3ff',
                      borderColor: '#ddd6fe',
                      borderWidth: 1,
                      borderRadius: 6,
                      paddingHorizontal: 4,
                      paddingVertical: 1,
                    }}>
                      <Text style={{
                        color: '#7c3aed',
                        fontSize: 7,
                        fontWeight: '800',
                        letterSpacing: 0.3
                      }}>APP</Text>
                    </View>
                  )}
                  {!!patient?.packageId && (
                    <View style={{
                      backgroundColor: '#ecfdf5',
                      borderColor: '#a7f3d0',
                      borderWidth: 1,
                      borderRadius: 6,
                      paddingHorizontal: 4,
                      paddingVertical: 1,
                    }}>
                      <Text style={{
                        color: '#059669',
                        fontSize: 7,
                        fontWeight: '800',
                        letterSpacing: 0.3
                      }}>PKG</Text>
                    </View>
                  )}
                </View>
                {patient?.regId ? (
                  <Text style={s.heroRegId}>ID: {patient.regId}</Text>
                ) : null}
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
                  {patient?.gender || patient?.age ? (
                    <View style={s.heroBadge}>
                      <Text style={s.heroBadgeText}>
                        {[patient?.gender, patient?.age ? `${patient.age} yrs` : null].filter(Boolean).join(' • ')}
                      </Text>
                    </View>
                  ) : null}
                  <View style={[s.heroBadge, { backgroundColor: st.bg }]}>
                    <Text style={[s.heroBadgeText, { color: st.color }]}>{st.label}</Text>
                  </View>
                  <View style={[s.heroBadge, {
                    backgroundColor: patient?.paymentStatus === 'paid' ? '#ecfdf5' : '#fef2f2'
                  }]}>
                    <Text style={[s.heroBadgeText, {
                      color: patient?.paymentStatus === 'paid' ? COLORS.success : COLORS.danger
                    }]}>
                      {patient?.paymentStatus === 'paid'
                        ? `PAID ₹${patient.paymentAmount || ''}`
                        : 'UNPAID'}
                    </Text>
                  </View>
                </View>
              </View>
            </View>

            <View style={s.divider} />

            {/* Actions for Receptionist */}
            {patient?.status === 'completed' && patient?.paymentStatus !== 'paid' && (
              <View style={{ marginBottom: 14 }}>
                <TouchableOpacity
                  style={{
                    backgroundColor: COLORS.secondary,
                    paddingVertical: 12,
                    borderRadius: 12,
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 8,
                  }}
                  onPress={handleOpenPaymentModal}
                >
                  <IndianRupee size={18} color="#fff" />
                  <Text style={{ color: '#fff', fontWeight: 'bold', fontSize: 14 }}>Collect Payment</Text>
                </TouchableOpacity>
              </View>
            )}

            <View style={s.infoGrid}>
              <InfoRow icon={Phone} label="Phone" value={patient?.phone} />
              <InfoRow icon={Mail} label="Email" value={patient?.email} />
              <InfoRow icon={MapPin} label="Address" value={patient?.address} />
              <InfoRow icon={Calendar} label="Appt Date" value={patient?.appointmentDate} />
              <InfoRow icon={Clock} label="Appt Time" value={patient?.appointmentTime} />
              <InfoRow icon={UserCheck} label="Doctor" value={patient?.doctor} />
              <InfoRow icon={Clipboard} label="Complaint" value={patient?.complaint} />
              <InfoRow icon={Stethoscope} label="Source" value={patient?.source} />
              {patient?.followUpDate ? (
                <InfoRow icon={Calendar} label="Follow-up" value={`${patient.followUpDate} (${patient.followUpInterval || ''})`} />
              ) : null}
            </View>
          </Surface>

          {/* ── DIAGNOSIS NOTES (current visit) ──────────────── */}
          {(patient?.diagnosisNotes || patient?.prescriptionNotes || patient?.diagnosisDrawingUrl) && (
            <Surface style={s.card}>
              <SectionHead title="Diagnosis Notes" icon={FileText} color="#7c3aed" />
              {(patient?.diagnosisNotes || patient?.prescriptionNotes) ? (
                <Text style={s.diagnosisText}>{patient.diagnosisNotes || patient.prescriptionNotes}</Text>
              ) : null}
              {patient?.diagnosisDrawingUrl ? (
                <Image
                  source={{ uri: patient.diagnosisDrawingUrl }}
                  style={s.diagnosisImage}
                  resizeMode="contain"
                />
              ) : null}
            </Surface>
          )}

          {/* ── MEDICINES (current visit) ─────────────────────── */}
          {patient?.medicines?.length > 0 && (
            <Surface style={s.card}>
              <SectionHead title="Prescribed Medicines" icon={Clipboard} color={COLORS.success} />
              {patient.medicines.map((m, i) => (
                <View key={i} style={s.medRow}>
                  <View style={s.medDot} />
                  <Text style={s.medName}>{m.name}</Text>
                  <Text style={s.medMeta}>{m.dosage}  ·  {m.days} days</Text>
                  {m.price ? <Text style={s.medPrice}>₹{m.price}</Text> : null}
                </View>
              ))}
            </Surface>
          )}

          {/* ── UPLOADED IMAGES ────────────────────────────────── */}
          <Surface style={s.card}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <SectionHead title="Uploaded Images & Files" icon={ImageIcon} color="#db2777" />
                {uploadingPrescription && <ActivityIndicator size="small" color={COLORS.secondary} />}
              </View>
              {!(patient?.status === 'done' || patient?.paymentStatus === 'paid') && (
                <TouchableOpacity
                  style={{ backgroundColor: COLORS.secondary + '20', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8 }}
                  onPress={triggerUploadSelection}
                >
                  <Text style={{ color: COLORS.secondary, fontSize: 12, fontWeight: '700' }}>+ Upload</Text>
                </TouchableOpacity>
              )}
            </View>
            {uploadedImages.length > 0 ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 4 }}>
                {uploadedImages.map((img, i) => (
                  <TouchableOpacity
                    key={i}
                    style={s.imageThumb}
                    onPress={() => handleImageOptionPress(img, i)}
                  >
                    <Image source={{ uri: img.url }} style={s.thumbImg} resizeMode="cover" />
                    <Text style={s.thumbLabel} numberOfLines={1}>{img.label}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            ) : (
              <Text style={{ color: COLORS.muted, fontSize: 13, marginTop: 4 }}>No images uploaded yet.</Text>
            )}
          </Surface>


          {/* ── SHARED MEDIA & EDUCATION ────────────────────────── */}
          <Surface style={s.card}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <SectionHead title="Shared Media & Education" icon={FolderOpen} color="#8b5cf6" />
                {uploadingMedia && <ActivityIndicator size="small" color={COLORS.secondary} />}
              </View>
              <View style={{ flexDirection: 'row', gap: 6 }}>
                <TouchableOpacity
                  style={{ backgroundColor: COLORS.secondary + '20', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8 }}
                  onPress={() => setShowCreateFolderModal(true)}
                >
                  <Text style={{ color: COLORS.secondary, fontSize: 11, fontWeight: '700' }}>+ Folder</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={{ backgroundColor: COLORS.primary + '20', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8 }}
                  onPress={() => setShowShareModal(true)}
                >
                  <Text style={{ color: '#8fb82e', fontSize: 11, fontWeight: '700' }}>Share Global</Text>
                </TouchableOpacity>
              </View>
            </View>

            {uploadingMedia && (
              <View style={{ flexDirection: 'row', alignItems: 'center', padding: 10, backgroundColor: '#eff6ff', borderRadius: 8, marginBottom: 10, borderWidth: 1, borderColor: '#bfdbfe' }}>
                <ActivityIndicator color={COLORS.secondary} size="small" style={{ marginRight: 8 }} />
                <Text style={{ fontSize: 12, color: COLORS.secondary, fontWeight: '600' }}>{uploadProgress}</Text>
              </View>
            )}

            {/* Merge private patient folders and shared global folders */}
            {(() => {
              const cleanPhone = (patient?.phone || '').replace(/\D/g, '').slice(-10);
              const foldersToShow = [...patientFolders];

              sharedItems.forEach(si => {
                if (si.type === 'folder') {
                  const globalF = globalFolders.find(gf => gf.id === si.folderId);
                  if (globalF && !foldersToShow.some(f => f.id === globalF.id)) {
                    foldersToShow.push({ ...globalF, isGlobalShared: true });
                  }
                }
              });

              // Standalone items that are explicitly shared
              const standaloneItems = sharedItems
                .filter(si => si.type === 'item')
                .map(si => {
                  const gi = globalItems.find(g => g.id === si.itemId);
                  return gi ? { ...gi, isGlobalShared: true } : null;
                })
                .filter(Boolean);

              if (foldersToShow.length === 0 && standaloneItems.length === 0) {
                return <Text style={{ color: COLORS.muted, fontSize: 13, marginTop: 4 }}>No shared media or educational folders.</Text>;
              }

              return (
                <View style={{ marginTop: 4 }}>
                  {foldersToShow.map((folder) => {
                    const isExpanded = expandedSharedFolder === folder.id;
                    const fItems = folderItems[folder.id] || [];
                    return (
                      <View key={folder.id} style={{ marginBottom: 10, borderWidth: 1, borderColor: COLORS.border, borderRadius: 10, backgroundColor: COLORS.white, overflow: 'hidden' }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 12, backgroundColor: '#f8fafc' }}>
                          <TouchableOpacity
                            style={{ flexDirection: 'row', alignItems: 'center', flex: 1, gap: 10 }}
                            onPress={() => setExpandedSharedFolder(isExpanded ? null : folder.id)}
                          >
                            <Folder size={20} color={folder.isGlobalShared ? COLORS.secondary : COLORS.primary} />
                            <View style={{ flex: 1 }}>
                              <Text style={{ fontSize: 13, fontWeight: '700', color: COLORS.text }}>{folder.name}</Text>
                              <Text style={{ fontSize: 10, color: COLORS.muted }}>{folder.isGlobalShared ? 'Shared Library Folder' : 'Private Patient Folder'}</Text>
                            </View>
                          </TouchableOpacity>

                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                            {!folder.isGlobalShared && (
                              <TouchableOpacity
                                onPress={() => handleUploadPatientMedia(folder.id)}
                                style={{ backgroundColor: COLORS.secondary + '15', padding: 6, borderRadius: 6 }}
                              >
                                <Upload size={14} color={COLORS.secondary} />
                              </TouchableOpacity>
                            )}
                            <TouchableOpacity
                              onPress={() => handleDeletePatientFolder(folder.id, folder.isGlobalShared, folder.name)}
                              style={{ backgroundColor: COLORS.danger + '15', padding: 6, borderRadius: 6 }}
                            >
                              <Trash2 size={14} color={COLORS.danger} />
                            </TouchableOpacity>
                          </View>
                        </View>

                        {isExpanded && (
                          <View style={{ padding: 10, borderTopWidth: 1, borderTopColor: COLORS.border }}>
                            {fItems.length === 0 ? (
                              <Text style={{ color: COLORS.muted, fontSize: 12, paddingVertical: 6, textAlign: 'center' }}>No media files in this folder.</Text>
                            ) : (
                              fItems.map((item) => (
                                <View key={item.id} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: '#f1f5f9' }}>
                                  <TouchableOpacity
                                    style={{ flexDirection: 'row', alignItems: 'center', flex: 1, gap: 8 }}
                                    onPress={() => Linking.openURL(item.url)}
                                  >
                                    {item.type === 'video' ? <FileVideo size={16} color={COLORS.secondary} /> : <ImageIcon size={16} color={COLORS.primary} />}
                                    <Text style={{ fontSize: 12, fontWeight: '600', color: COLORS.text, flex: 1 }} numberOfLines={1}>{item.title}</Text>
                                  </TouchableOpacity>
                                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                                    {!folder.isGlobalShared && (
                                      <TouchableOpacity
                                        onPress={() => handleToggleItemShare(item)}
                                        style={{ padding: 4 }}
                                      >
                                        {item.sharedWithApp ? (
                                          <Eye size={16} color={COLORS.success} />
                                        ) : (
                                          <EyeOff size={16} color={COLORS.muted} />
                                        )}
                                      </TouchableOpacity>
                                    )}
                                    <TouchableOpacity onPress={() => handleDeletePatientItem(item, folder.isGlobalShared)}>
                                      <Trash2 size={14} color={COLORS.danger} style={{ marginLeft: 8 }} />
                                    </TouchableOpacity>
                                  </View>
                                </View>
                              ))
                            )}
                          </View>
                        )}
                      </View>
                    );
                  })}

                  {/* Standalone Shared Items */}
                  {standaloneItems.length > 0 && (
                    <View style={{ marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: COLORS.border }}>
                      <Text style={{ fontSize: 12, fontWeight: '800', color: COLORS.text, marginBottom: 8 }}>Individual Shared Media:</Text>
                      {standaloneItems.map((item) => (
                        <View key={item.id} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: '#f1f5f9' }}>
                          <TouchableOpacity
                            style={{ flexDirection: 'row', alignItems: 'center', flex: 1, gap: 8 }}
                            onPress={() => Linking.openURL(item.url)}
                          >
                            {item.type === 'video' ? <FileVideo size={16} color={COLORS.secondary} /> : <ImageIcon size={16} color={COLORS.primary} />}
                            <Text style={{ fontSize: 12, fontWeight: '600', color: COLORS.text, flex: 1 }} numberOfLines={1}>{item.title}</Text>
                          </TouchableOpacity>
                          <TouchableOpacity onPress={() => handleDeletePatientItem(item, true)}>
                            <Trash2 size={14} color={COLORS.danger} style={{ marginLeft: 8 }} />
                          </TouchableOpacity>
                        </View>
                      ))}
                    </View>
                  )}
                </View>
              );
            })()}
          </Surface>

          {/* Modal: Create Folder */}
          <Modal visible={showCreateFolderModal} transparent animationType="fade">
            <View style={{ flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.5)', justifyContent: 'center', alignItems: 'center', padding: 20 }}>
              <Surface style={{ width: '100%', backgroundColor: COLORS.white, borderRadius: 16, padding: 20, borderWidth: 1, borderColor: COLORS.border }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
                  <Text style={{ fontSize: 15, fontWeight: '800', color: COLORS.text }}>Create Private Folder</Text>
                  <TouchableOpacity onPress={() => setShowCreateFolderModal(false)}><X size={20} color={COLORS.text} /></TouchableOpacity>
                </View>
                <RNTextInput
                  style={{ borderWidth: 1, borderColor: COLORS.border, borderRadius: 8, padding: 10, fontSize: 14, color: COLORS.text, marginBottom: 20 }}
                  placeholder="e.g. Diet Plan Files"
                  value={privateFolderName}
                  onChangeText={setPrivateFolderName}
                  placeholderTextColor="#94a3b8"
                />
                <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 8 }}>
                  <Button mode="outlined" onPress={() => setShowCreateFolderModal(false)}>Cancel</Button>
                  <Button mode="contained" onPress={handleCreatePrivateFolder} style={{ backgroundColor: COLORS.secondary }}>Create</Button>
                </View>
              </Surface>
            </View>
          </Modal>

          {/* Modal: Share Global Media */}
          <Modal visible={showShareModal} transparent animationType="fade">
            <View style={{ flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.5)', justifyContent: 'center', alignItems: 'center', padding: 20 }}>
              <Surface style={{ width: '100%', maxHeight: '80%', backgroundColor: COLORS.white, borderRadius: 16, padding: 20, borderWidth: 1, borderColor: COLORS.border }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
                  <Text style={{ fontSize: 15, fontWeight: '800', color: COLORS.text }}>Share Global Library Media</Text>
                  <TouchableOpacity onPress={() => setShowShareModal(false)}><X size={20} color={COLORS.text} /></TouchableOpacity>
                </View>

                <ScrollView style={{ flex: 1, marginBottom: 20 }}>
                  <Text style={{ fontSize: 12, fontWeight: '700', color: COLORS.muted, marginBottom: 10 }}>GLOBAL LIBRARY FOLDERS:</Text>
                  {globalFolders.length === 0 ? (
                    <Text style={{ color: COLORS.muted, fontSize: 12, marginBottom: 20 }}>No global folders found.</Text>
                  ) : (
                    globalFolders.map((folder) => {
                      const isShared = sharedItems.some(si => si.type === 'folder' && si.folderId === folder.id);
                      const fItems = globalItems.filter(item => item.folderId === folder.id);

                      return (
                        <View key={folder.id} style={{ marginBottom: 10, borderWidth: 1, borderColor: COLORS.border, borderRadius: 10, overflow: 'hidden' }}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 12, backgroundColor: '#f8fafc' }}>
                            <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1, gap: 8 }}>
                              <Folder size={18} color={COLORS.secondary} />
                              <Text style={{ fontSize: 13, color: COLORS.text, fontWeight: '600', flex: 1 }} numberOfLines={1}>{folder.name}</Text>
                            </View>
                            <TouchableOpacity
                              onPress={async () => {
                                if (isShared) {
                                  await unshareGlobalMedia('folder', folder.id);
                                } else {
                                  await handleShareGlobalMedia('folder', folder.id);
                                }
                              }}
                              style={{ padding: 6, marginLeft: 10 }}
                            >
                              <View style={{ width: 22, height: 22, borderRadius: 6, borderWidth: 2, borderColor: isShared ? COLORS.secondary : COLORS.muted, alignItems: 'center', justifyContent: 'center', backgroundColor: isShared ? COLORS.secondary : 'transparent' }}>
                                {isShared && <CheckCircle2 size={14} color="white" />}
                              </View>
                            </TouchableOpacity>
                          </View>

                          <View style={{ padding: 10, borderTopWidth: 1, borderTopColor: COLORS.border, backgroundColor: COLORS.white }}>
                            {fItems.length === 0 ? (
                              <Text style={{ color: COLORS.muted, fontSize: 12, paddingVertical: 6, textAlign: 'center' }}>No media files in this folder.</Text>
                            ) : (
                              fItems.map((item) => {
                                const isItemShared = sharedItems.some(si => si.type === 'item' && si.itemId === item.id);
                                return (
                                  <View key={item.id} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: '#f1f5f9' }}>
                                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
                                      {item.type === 'video' ? <FileVideo size={16} color={COLORS.secondary} /> : <ImageIcon size={16} color={COLORS.primary} />}
                                      <Text style={{ fontSize: 12, color: COLORS.text, flex: 1 }} numberOfLines={1}>{item.title}</Text>
                                    </View>
                                    <TouchableOpacity
                                      onPress={async () => {
                                        if (isItemShared) {
                                          await unshareGlobalMedia('item', item.id);
                                        } else {
                                          await handleShareGlobalMedia('item', item.id);
                                        }
                                      }}
                                      style={{ padding: 6, marginLeft: 10 }}
                                    >
                                      <View style={{ width: 20, height: 20, borderRadius: 4, borderWidth: 2, borderColor: isItemShared ? COLORS.secondary : COLORS.muted, alignItems: 'center', justifyContent: 'center', backgroundColor: isItemShared ? COLORS.secondary : 'transparent' }}>
                                        {isItemShared && <CheckCircle2 size={12} color="white" />}
                                      </View>
                                    </TouchableOpacity>
                                  </View>
                                );
                              })
                            )}
                          </View>
                        </View>
                      );
                    })
                  )}

                  {globalItems.filter(item => !globalFolders.find(f => f.id === item.folderId)).length > 0 && (
                    <View style={{ marginTop: 15 }}>
                      <Text style={{ fontSize: 12, fontWeight: '700', color: COLORS.muted, marginBottom: 10 }}>UNFOLDERED MEDIA:</Text>
                      {globalItems.filter(item => !globalFolders.find(f => f.id === item.folderId)).map((item) => {
                        const isShared = sharedItems.some(si => si.type === 'item' && si.itemId === item.id);
                        return (
                          <View key={item.id} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '#f1f5f9' }}>
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
                              {item.type === 'video' ? <FileVideo size={16} color={COLORS.secondary} /> : <ImageIcon size={16} color={COLORS.primary} />}
                              <Text style={{ fontSize: 12, color: COLORS.text }} numberOfLines={1}>{item.title}</Text>
                            </View>
                            <TouchableOpacity
                              onPress={async () => {
                                if (isShared) {
                                  await unshareGlobalMedia('item', item.id);
                                } else {
                                  await handleShareGlobalMedia('item', item.id);
                                }
                              }}
                              style={{ padding: 10 }}
                            >
                              <View style={{ width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: isShared ? COLORS.secondary : COLORS.muted, alignItems: 'center', justifyContent: 'center', backgroundColor: isShared ? COLORS.secondary : 'transparent' }}>
                                {isShared && <CheckCircle2 size={16} color="white" />}
                              </View>
                            </TouchableOpacity>
                          </View>
                        );
                      })}
                    </View>
                  )}
                </ScrollView>

                <View style={{ flexDirection: 'row', justifyContent: 'flex-end' }}>
                  <Button mode="outlined" onPress={() => setShowShareModal(false)}>Close</Button>
                </View>
              </Surface>
            </View>
          </Modal>

          {/* ── VISIT HISTORY ─────────────────────────────────── */}
          <Surface style={s.card}>
            <SectionHead title={`Visit History (${visits.length})`} icon={Calendar} color={COLORS.primary} />

            {visits.length === 0 ? (
              <View style={s.emptyBox}>
                <AlertCircle size={28} color="#cbd5e1" />
                <Text style={s.emptyText}>No visit records found.</Text>
              </View>
            ) : (
              visits.map((visit, idx) => {
                const vst = getStatus(visit.status);
                const isExpanded = expandedVisit === visit.id;
                const isCurrentVisit = visit.id === patientId;

                // collect images for this visit
                const vImages = [];
                const vPrescUrls = visit.prescriptionUrls || (visit.prescriptionUrl ? [visit.prescriptionUrl] : []);
                vPrescUrls.forEach((url, i) => vImages.push({ url, label: vPrescUrls.length > 1 ? `Prescription ${i + 1}` : 'Prescription' }));
                if (visit.diagnosisDrawingUrl) vImages.push({ url: visit.diagnosisDrawingUrl, label: 'Diagnosis Drawing' });

                return (
                  <View key={visit.id} style={[s.visitItem, idx < visits.length - 1 && s.visitBorder]}>
                    {/* Visit summary row */}
                    <TouchableOpacity
                      style={s.visitSummaryRow}
                      onPress={() => setExpandedVisit(isExpanded ? null : visit.id)}
                    >
                      <View style={[s.visitDot, { backgroundColor: vst.color }]} />
                      <View style={{ flex: 1 }}>
                        <Text style={s.visitDate}>
                          {visit.appointmentDate || 'Unknown date'}
                          {isCurrentVisit ? ' (Current)' : ''}
                        </Text>
                        <Text style={s.visitSubLine}>
                          Dr. {visit.doctor || 'Unassigned'} · {visit.branchName || 'Branch'}
                        </Text>
                      </View>
                      <View style={[s.visitStatusBadge, { backgroundColor: vst.bg }]}>
                        <Text style={[s.visitStatusText, { color: vst.color }]}>{vst.label}</Text>
                      </View>
                      <ChevronRight
                        size={16}
                        color={COLORS.muted}
                        style={{ transform: [{ rotate: isExpanded ? '90deg' : '0deg' }] }}
                      />
                    </TouchableOpacity>

                    {/* Expanded visit details */}
                    {isExpanded && (
                      <View style={s.visitExpanded}>
                        {visit.complaint ? (
                          <Text style={s.visitDetail}>
                            <Text style={s.visitDetailLabel}>Complaint: </Text>
                            {visit.complaint}
                          </Text>
                        ) : null}
                        {visit.diagnosisNotes ? (
                          <Text style={s.visitDetail}>
                            <Text style={s.visitDetailLabel}>Diagnosis: </Text>
                            {visit.diagnosisNotes}
                          </Text>
                        ) : null}
                        {visit.medicines?.length > 0 && (
                          <View style={{ marginTop: 8 }}>
                            <Text style={s.visitDetailLabel}>Medicines:</Text>
                            {visit.medicines.map((m, mi) => (
                              <Text key={mi} style={s.visitMedItem}>
                                • {m.name}  {m.dosage}  ·  {m.days} days
                              </Text>
                            ))}
                          </View>
                        )}
                        {visit.paymentStatus === 'paid' ? (
                          <View style={{ marginTop: 6, marginBottom: 10 }}>
                            <Text style={s.visitDetail}>
                              <Text style={s.visitDetailLabel}>Payment: </Text>
                              ₹{visit.paymentAmount || visit.amountPaid || visit.amount || 0} via {visit.paymentMethod?.toUpperCase()}
                            </Text>
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6 }}>
                              <TouchableOpacity
                                style={{ paddingHorizontal: 10, paddingVertical: 6, backgroundColor: '#ecfdf5', borderRadius: 8, borderWidth: 1, borderColor: '#d1fae5', flexDirection: 'row', alignItems: 'center', gap: 4 }}
                                onPress={() => handleShareReceiptWhatsApp(visit)}
                              >
                                <WhatsAppIcon size={14} color="#25d366" />
                                <Text style={{ fontSize: 11, fontWeight: '700', color: '#0f5132' }}>WhatsApp</Text>
                              </TouchableOpacity>
                              <TouchableOpacity
                                style={{ paddingHorizontal: 10, paddingVertical: 6, backgroundColor: '#eff6ff', borderRadius: 8, borderWidth: 1, borderColor: '#dbeafe', flexDirection: 'row', alignItems: 'center', gap: 4 }}
                                onPress={() => handleShareReceiptPDF(visit)}
                              >
                                <FileText size={14} color="#258ec8" />
                                <Text style={{ fontSize: 11, fontWeight: '700', color: '#1e40af' }}>PDF Receipt</Text>
                              </TouchableOpacity>
                            </View>
                          </View>
                        ) : null}
                        {visit.followUpDate ? (
                          <Text style={s.visitDetail}>
                            <Text style={s.visitDetailLabel}>Follow-up: </Text>
                            {visit.followUpDate}
                          </Text>
                        ) : null}

                        {/* Images inside visit */}
                        {vImages.length > 0 && (
                          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 10 }}>
                            {vImages.map((img, ii) => (
                              <TouchableOpacity
                                key={ii}
                                style={s.imageThumb}
                                onPress={() => {
                                  setLightboxImages(vImages.map(img => img.url));
                                  setLightboxIndex(ii);
                                }}
                              >
                                <Image source={{ uri: img.url }} style={s.thumbImg} resizeMode="cover" />
                                <Text style={s.thumbLabel} numberOfLines={1}>{img.label}</Text>
                              </TouchableOpacity>
                            ))}
                          </ScrollView>
                        )}

                        {/* Link to full patient file if not current visit */}
                        {!isCurrentVisit && (
                          <TouchableOpacity
                            style={s.openFileBtn}
                            onPress={() => navigation.push('PatientDetails', { patientId: visit.id })}
                          >
                            <Text style={s.openFileBtnText}>Open Full File</Text>
                          </TouchableOpacity>
                        )}
                      </View>
                    )}
                  </View>
                );
              })
            )}
          </Surface>

          <View style={{ height: 50 }} />
          {/* Lightbox Modal */}
          {lightboxIndex >= 0 && lightboxImages.length > 0 && (
            <Modal
              visible={lightboxIndex >= 0}
              transparent={true}
              animationType="fade"
              onRequestClose={() => setLightboxIndex(-1)}
            >
              <View style={{
                flex: 1,
                backgroundColor: 'rgba(15, 23, 42, 0.95)',
                justifyContent: 'center',
                alignItems: 'center'
              }}>
                {/* Top Close Button and Page Counter */}
                <View style={{
                  position: 'absolute',
                  top: 40,
                  left: 20,
                  right: 20,
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  zIndex: 10
                }}>
                  <Text style={{
                    color: '#fff',
                    fontSize: 14,
                    fontWeight: 'bold',
                    backgroundColor: 'rgba(0,0,0,0.5)',
                    paddingHorizontal: 12,
                    paddingVertical: 6,
                    borderRadius: 15
                  }}>
                    {lightboxIndex + 1} of {lightboxImages.length}
                  </Text>
                  <TouchableOpacity
                    onPress={() => setLightboxIndex(-1)}
                    style={{
                      backgroundColor: 'rgba(255,255,255,0.2)',
                      borderRadius: 20,
                      width: 36,
                      height: 36,
                      justifyContent: 'center',
                      alignItems: 'center'
                    }}
                  >
                    <X size={20} color="white" />
                  </TouchableOpacity>
                </View>

                {/* Left Side Navigation Arrow */}
                {lightboxImages.length > 1 && (
                  <TouchableOpacity
                    onPress={() => {
                      const prevIdx = (lightboxIndex - 1 + lightboxImages.length) % lightboxImages.length;
                      setLightboxIndex(prevIdx);
                      lightboxScrollRef.current?.scrollTo({ x: prevIdx * SCREEN_W, animated: true });
                    }}
                    style={{
                      position: 'absolute',
                      left: 15,
                      top: '50%',
                      marginTop: -22,
                      backgroundColor: 'rgba(0,0,0,0.5)',
                      borderRadius: 22,
                      width: 44,
                      height: 44,
                      justifyContent: 'center',
                      alignItems: 'center',
                      zIndex: 20
                    }}
                  >
                    <Text style={{ color: 'white', fontSize: 28, fontWeight: '300' }}>‹</Text>
                  </TouchableOpacity>
                )}

                {/* Right Side Navigation Arrow */}
                {lightboxImages.length > 1 && (
                  <TouchableOpacity
                    onPress={() => {
                      const nextIdx = (lightboxIndex + 1) % lightboxImages.length;
                      setLightboxIndex(nextIdx);
                      lightboxScrollRef.current?.scrollTo({ x: nextIdx * SCREEN_W, animated: true });
                    }}
                    style={{
                      position: 'absolute',
                      right: 15,
                      top: '50%',
                      marginTop: -22,
                      backgroundColor: 'rgba(0,0,0,0.5)',
                      borderRadius: 22,
                      width: 44,
                      height: 44,
                      justifyContent: 'center',
                      alignItems: 'center',
                      zIndex: 20
                    }}
                  >
                    <Text style={{ color: 'white', fontSize: 28, fontWeight: '300' }}>›</Text>
                  </TouchableOpacity>
                )}

                {/* Swipable Image ScrollView */}
                <ScrollView
                  ref={lightboxScrollRef}
                  horizontal
                  pagingEnabled
                  showsHorizontalScrollIndicator={false}
                  contentOffset={{ x: lightboxIndex * SCREEN_W, y: 0 }}
                  onMomentumScrollEnd={(e) => {
                    const newIdx = Math.round(e.nativeEvent.contentOffset.x / SCREEN_W);
                    setLightboxIndex(newIdx);
                  }}
                  style={{ width: SCREEN_W, height: '100%' }}
                  contentContainerStyle={{ alignItems: 'center' }}
                >
                  {lightboxImages.map((url, index) => (
                    <View key={index} style={{ width: SCREEN_W, height: '100%', justifyContent: 'center', alignItems: 'center' }}>
                      <Image
                        source={{ uri: url }}
                        style={{
                          width: SCREEN_W - 20,
                          height: '80%',
                          resizeMode: 'contain'
                        }}
                      />
                    </View>
                  ))}
                </ScrollView>
              </View>
            </Modal>
          )}

          {/* Payment Modal */}
          <Modal visible={showPaymentModal} transparent animationType="slide">
            <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' }}>
              <View style={{ backgroundColor: '#fff', borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 24, paddingBottom: 40 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
                  <Text style={{ fontSize: 18, fontWeight: '800', color: COLORS.text }}>Collect Payment</Text>
                  <TouchableOpacity onPress={() => setShowPaymentModal(false)}>
                    <X size={24} color="#64748b" />
                  </TouchableOpacity>
                </View>

                <View style={{ backgroundColor: '#f8fafc', padding: 16, borderRadius: 12, marginBottom: 16, borderWidth: 1, borderColor: '#f1f5f9', gap: 10 }}>
                  <Text style={{ fontSize: 12, color: COLORS.muted, fontWeight: '600' }}>Patient: <Text style={{ color: COLORS.text, fontWeight: '700' }}>{patient?.fullName}</Text></Text>

                  {/* Consultation Only Item */}
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginVertical: 4 }}>
                    <TouchableOpacity
                      style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}
                      onPress={() => {
                        if (showBlockMessage) return;
                        const nextVal = !includeConsultation;
                        setIncludeConsultation(nextVal);
                        if (nextVal) {
                          setIncludeMedicine(false);
                          setIncludeMedicineOnly(false);
                          if (consultationFee === 0 || consultationFee === '') {
                            setConsultationFee('');
                          }
                          setMedicineFee(0);
                        }
                      }}
                    >
                      <View style={{
                        width: 18,
                        height: 18,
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
                      <Text style={{ fontSize: 13, color: COLORS.text, fontWeight: '600' }}>Consultation Only</Text>
                    </TouchableOpacity>
                    {includeConsultation && (
                      <RNTextInput
                        editable={!showBlockMessage}
                        style={{ borderBottomWidth: 1, borderColor: '#cbd5e1', width: 70, textAlign: 'right', fontSize: 13, color: COLORS.text, paddingVertical: 2 }}
                        keyboardType="numeric"
                        value={consultationFee !== '' ? String(consultationFee) : ''}
                        onChangeText={(text) => setConsultationFee(text === '' ? '' : Number(text))}
                      />
                    )}
                  </View>

                  {/* Consultation & Medicine Fee Item */}
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginVertical: 4 }}>
                    <TouchableOpacity
                      style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}
                      onPress={() => {
                        if (showBlockMessage) return;
                        const nextVal = !includeMedicine;
                        setIncludeMedicine(nextVal);
                        if (nextVal) {
                          setIncludeConsultation(false);
                          setIncludeMedicineOnly(false);
                          if (medicineFee === 0 || medicineFee === '') {
                            const medAmt = patient ? (Number(patient.medicineFeeRequested) || Number(patient.consultationFee) || 0) : 0;
                            setMedicineFee(medAmt || '');
                          }
                          setConsultationFee(0);
                        }
                      }}
                    >
                      <View style={{
                        width: 18,
                        height: 18,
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
                      <Text style={{ fontSize: 13, color: COLORS.text, fontWeight: '600' }}>Consultation &amp; Medicine Fee</Text>
                    </TouchableOpacity>
                    {includeMedicine && (
                      <RNTextInput
                        editable={!showBlockMessage}
                        style={{ borderBottomWidth: 1, borderColor: '#cbd5e1', width: 70, textAlign: 'right', fontSize: 13, color: COLORS.text, paddingVertical: 2 }}
                        keyboardType="numeric"
                        value={String(medicineFee)}
                        onChangeText={(text) => setMedicineFee(Number(text) || 0)}
                      />
                    )}
                  </View>



                  {/* Diet Plan Fee Item */}
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginVertical: 4 }}>
                    <TouchableOpacity
                      style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}
                      onPress={() => {
                        if (showBlockMessage) return;
                        setIncludeDiet(!includeDiet);
                      }}
                    >
                      <View style={{
                        width: 18,
                        height: 18,
                        borderRadius: 4,
                        borderWidth: 2,
                        borderColor: includeDiet ? '#10b981' : '#cbd5e1',
                        backgroundColor: includeDiet ? '#10b981' : 'transparent',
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
                        onChangeText={(text) => setDietFee(Number(text) || 0)}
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
                          <TextInput mode="outlined" dense label="Price" value={med.price || ''} onChangeText={(val) => handleMedicineChange(index, 'price', val)} style={{ width: 80, backgroundColor: 'white', height: 40, fontSize: 13 }} keyboardType="numeric" activeOutlineColor={COLORS.secondary} editable={!showBlockMessage} />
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

                  {/* Previous Pending Amount Display Removed */}

                  {/* Pay Later Amount */}
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginVertical: 4 }}>
                    <Text style={{ fontSize: 13, color: '#8b5cf6', fontWeight: '700' }}>Pay Later Amount (Pending)</Text>
                    <RNTextInput
                      editable={!showBlockMessage}
                      style={{ borderBottomWidth: 1, borderColor: '#cbd5e1', width: 70, textAlign: 'right', fontSize: 13, color: COLORS.text, paddingVertical: 2 }}
                      keyboardType="numeric"
                      value={String(payLaterAmount)}
                      onChangeText={(text) => setPayLaterAmount(Number(text) || 0)}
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
                          const isOnline = patient?.firestoreCollection === 'appointments' || patient?._type === 'online';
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
                            onPress={() => setPaymentMethod(m.id)}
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
                            placeholderTextColor="#000000"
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
                            placeholderTextColor="#000000"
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
                          <Image source={{ uri: `https://api.qrserver.com/v1/create-qr-code/?size=150x150&data=upi://pay?pa=doctor@upi&pn=Clinic&am=${feeAmount}` }} style={{ width: 120, height: 120 }} />
                        </View>
                        <Text style={{ fontSize: 10, color: COLORS.secondary, marginTop: 8 }}>Waiting for confirmation...</Text>
                      </View>
                    )}

                    <TouchableOpacity
                      onPress={handleCollectPayment}
                      disabled={isProcessingPayment}
                      style={{ backgroundColor: COLORS.success, padding: 14, borderRadius: 10, alignItems: 'center', opacity: isProcessingPayment ? 0.7 : 1 }}
                    >
                      {isProcessingPayment ? (
                        <ActivityIndicator color="#fff" />
                      ) : (
                        <Text style={{ color: '#fff', fontWeight: '800', fontSize: 14 }}>
                          {paymentMethod === 'app' || paymentMethod === 'app_split' ? 'Send Request to App' : 'Mark as Paid'}
                        </Text>
                      )}
                    </TouchableOpacity>
                  </>
                )}
              </View>
            </View>
          </Modal>

        </ScrollView>
      </SafeAreaView>
    );
  };

  // ─────────────────────────────────────────────────────────────────────────────
  const s = StyleSheet.create({
    container: { flex: 1, backgroundColor: COLORS.background },
    centered: { flex: 1, justifyContent: 'center', alignItems: 'center' },

    // Header
    header: {
      flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
      paddingHorizontal: 16, paddingVertical: 12,
      backgroundColor: COLORS.white, borderBottomWidth: 1, borderBottomColor: COLORS.border,
    },
    backBtn: { padding: 8, borderRadius: 12, backgroundColor: '#f1f5f9' },
    headerTitle: { fontSize: 17, fontWeight: '800', color: COLORS.text },
    editBtn: { paddingHorizontal: 14, paddingVertical: 6, borderRadius: 10, backgroundColor: COLORS.secondary },
    editBtnText: { color: 'white', fontWeight: '700', fontSize: 13 },

    scroll: { padding: 16, paddingBottom: 40 },
    card: { padding: 18, borderRadius: 20, backgroundColor: COLORS.white, elevation: 2, marginBottom: 14 },
    divider: { height: 1, backgroundColor: COLORS.border, marginVertical: 14 },

    // Hero card
    heroCard: { padding: 18, borderRadius: 20, backgroundColor: COLORS.white, elevation: 3, marginBottom: 14 },
    heroTop: { flexDirection: 'row', alignItems: 'flex-start' },
    heroAvatar: { width: 76, height: 76, borderRadius: 38, borderWidth: 2, borderColor: COLORS.border },
    heroAvatarPlaceholder: {
      width: 76, height: 76, borderRadius: 38,
      backgroundColor: COLORS.secondary + '18',
      justifyContent: 'center', alignItems: 'center',
      borderWidth: 2, borderColor: COLORS.secondary + '30',
    },
    heroAvatarInitials: { fontSize: 26, fontWeight: '900', color: COLORS.secondary },
    heroMeta: { flex: 1, marginLeft: 14 },
    heroName: { fontSize: 20, fontWeight: '800', color: COLORS.text, lineHeight: 24 },
    heroRegId: { fontSize: 12, fontWeight: '700', color: COLORS.secondary, marginTop: 3 },
    heroBadge: {
      paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8,
      backgroundColor: '#f1f5f9',
    },
    heroBadgeText: { fontSize: 10, fontWeight: '800', color: COLORS.muted },

    // Info rows
    infoGrid: { gap: 10 },
    infoRow: { flexDirection: 'row', alignItems: 'flex-start' },
    infoIcon: { marginRight: 8, marginTop: 1 },
    infoLabel: { fontSize: 13, fontWeight: '700', color: COLORS.muted, minWidth: 72 },
    infoValue: { flex: 1, fontSize: 13, color: COLORS.text, fontWeight: '500', lineHeight: 18 },

    // Section head
    sectionHead: { flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
    sectionHeadText: { fontSize: 14, fontWeight: '800', color: COLORS.text },

    // Diagnosis
    diagnosisText: { fontSize: 14, color: COLORS.text, lineHeight: 21, marginBottom: 8 },
    diagnosisImage: { width: '100%', height: 180, borderRadius: 12, borderWidth: 1, borderColor: COLORS.border, backgroundColor: '#f8fafc' },

    // Medicines
    medRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: '#f1f5f9' },
    medDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: COLORS.secondary, marginRight: 10 },
    medName: { flex: 1, fontSize: 13, fontWeight: '700', color: COLORS.text },
    medMeta: { fontSize: 11, color: COLORS.muted, fontWeight: '600', marginRight: 8 },
    medPrice: { fontSize: 11, fontWeight: '800', color: COLORS.success },

    // Images
    imageThumb: { marginRight: 12, alignItems: 'center', width: 100 },
    thumbImg: { width: 100, height: 100, borderRadius: 12, borderWidth: 1, borderColor: COLORS.border, backgroundColor: '#f1f5f9' },
    thumbLabel: { fontSize: 10, fontWeight: '700', color: COLORS.muted, marginTop: 4, textAlign: 'center' },

    // Visit items
    visitItem: { paddingVertical: 12 },
    visitBorder: { borderBottomWidth: 1, borderBottomColor: '#f1f5f9' },
    visitSummaryRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    visitDot: { width: 10, height: 10, borderRadius: 5 },
    visitDate: { fontSize: 13, fontWeight: '800', color: COLORS.text },
    visitSubLine: { fontSize: 11, color: COLORS.muted, marginTop: 2, fontWeight: '600' },
    visitStatusBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
    visitStatusText: { fontSize: 10, fontWeight: '800' },

    visitExpanded: { marginTop: 12, paddingLeft: 20 },
    visitDetail: { fontSize: 13, color: COLORS.text, lineHeight: 20, marginBottom: 4 },
    visitDetailLabel: { fontWeight: '700', color: COLORS.muted },
    visitMedItem: { fontSize: 12, color: COLORS.text, marginTop: 3, paddingLeft: 4 },
    openFileBtn: {
      marginTop: 12, paddingVertical: 8, paddingHorizontal: 14, borderRadius: 10,
      backgroundColor: COLORS.secondary + '15', alignSelf: 'flex-start'
    },
    openFileBtnText: { fontSize: 12, fontWeight: '700', color: COLORS.secondary },

    // Empty state
    emptyBox: { alignItems: 'center', paddingVertical: 20 },
    emptyText: { marginTop: 8, color: COLORS.muted, fontSize: 13, fontWeight: '600' },
  });

  export default PatientProfile;




