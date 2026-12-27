import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Image,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import {
  BillAttachmentService,
  BillScanSession,
  clearScanSession,
  consumePendingCaptureInput,
  loadPendingScanSession,
  OcrAvailability,
  OcrError,
  OCRService,
  PendingCaptureInput,
  PROCESSING_STAGE_LABELS,
  ProcessingStage,
  saveScanSession,
} from '../../src/services/ocr';
import {
  pickDocumentFile,
  pickImageFromGallery,
} from '../../src/utils/documentPicker';
import { useTheme } from '../../src/theme/ThemeContext';
import { Radius, Shadows, Spacing, Typography } from '../../src/theme/tokens';
import { Button } from '../../src/components/ui/Button';
import { FadeSlideIn, ScalePressable } from '../../src/components/ui/Motion';

const ORDERED_STAGES: ProcessingStage[] = [
  'PREPARING_IMAGE',
  'DETECTING_TEXT',
  'EXTRACTING_MERCHANT',
  'IDENTIFYING_AMOUNT',
  'DETECTING_DATETIME',
  'ANALYZING_TAX_ITEMS',
  'PREPARING_EXPENSE',
];

const USE_NATIVE_DRIVER = Platform.OS !== 'web';

type ScreenMode = 'CAPTURE' | 'PROCESSING' | 'ERROR';

export default function BillScannerScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ autoStart?: string }>();
  const { colors, isDark } = useTheme();

  const [mode, setMode] = useState<ScreenMode>('CAPTURE');
  const [availability, setAvailability] = useState<OcrAvailability | null>(null);
  const [currentStage, setCurrentStage] = useState<ProcessingStage>('IDLE');
  const [completedStages, setCompletedStages] = useState<ProcessingStage[]>([]);
  const [lastInput, setLastInput] = useState<PendingCaptureInput | null>(null);
  const [errorInfo, setErrorInfo] = useState<{ title: string; message: string; code?: string } | null>(null);
  const [recoverableSession, setRecoverableSession] = useState<BillScanSession | null>(null);

  const isProcessingRef = useRef(false);
  const scanLineY = useRef(new Animated.Value(0)).current;

  // Real scanning beam animation while OCR runs
  useEffect(() => {
    if (mode !== 'PROCESSING') return;
    scanLineY.setValue(0);
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(scanLineY, {
          toValue: 210,
          duration: 1400,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
        Animated.timing(scanLineY, {
          toValue: 0,
          duration: 1400,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [mode, scanLineY]);

  useEffect(() => {
    OCRService.checkAvailability().then(setAvailability);
  }, []);

  const runOcrPipeline = useCallback(
    async (input: PendingCaptureInput) => {
      if (isProcessingRef.current) return;
      isProcessingRef.current = true;
      setLastInput(input);
      setErrorInfo(null);
      setCompletedStages([]);
      setCurrentStage('PREPARING_IMAGE');
      setMode('PROCESSING');

      try {
        const session = await OCRService.scanBill(input, (stage) => {
          setCurrentStage((prev) => {
            if (prev !== 'IDLE' && prev !== stage && ORDERED_STAGES.includes(prev)) {
              setCompletedStages((list) => (list.includes(prev) ? list : [...list, prev]));
            }
            return stage;
          });
        });

        setCompletedStages(ORDERED_STAGES);
        await saveScanSession(session);
        isProcessingRef.current = false;
        router.push('/bill-scanner/review' as any);
        // Reset mode behind review screen so back press shows capture hub cleanly
        setTimeout(() => {
          setMode('CAPTURE');
          setCurrentStage('IDLE');
        }, 350);
      } catch (err: any) {
        isProcessingRef.current = false;
        const ocrErr = err instanceof OcrError ? err : null;
        setErrorInfo({
          code: ocrErr?.code,
          title:
            ocrErr?.code === 'NATIVE_MODULE_MISSING'
              ? 'Native OCR Build Required'
              : ocrErr?.code === 'NO_TEXT_DETECTED'
              ? 'No Readable Text Found'
              : 'Could Not Read Receipt',
          message:
            err?.message ||
            'An unexpected error occurred while reading this bill. You can retry, pick another image, or enter the expense manually.',
        });
        setMode('ERROR');
      }
    },
    [router]
  );

  // Check for pending capture handed off from BillCameraScreen or recoverable interrupted scan
  useFocusEffect(
    useCallback(() => {
      const pending = consumePendingCaptureInput();
      if (pending) {
        runOcrPipeline(pending);
        return;
      }

      loadPendingScanSession().then((session) => {
        setRecoverableSession(session);
      });
    }, [runOcrPipeline])
  );

  // Handle direct autoStart parameter if set
  useEffect(() => {
    if (params.autoStart === '1') {
      const pending = consumePendingCaptureInput();
      if (pending) {
        runOcrPipeline(pending);
      }
    }
  }, [params.autoStart, runOcrPipeline]);

  const handleSmartDocumentScanner = async () => {
    try {
      const scanned = await OCRService.launchSmartDocumentScanner();
      await runOcrPipeline({
        uri: scanned.uri,
        fileName: scanned.fileName,
        mimeType: 'image/jpeg',
        fileSizeBytes: scanned.fileSizeBytes,
        source: 'DOCUMENT_SCANNER',
      });
    } catch (err: any) {
      if (err?.code === 'SCANNER_CANCELLED') {
        return;
      }
      // Graceful fallback notification pointing user to Live Camera
      setErrorInfo({
        code: err?.code,
        title: 'Smart Document Scanner Unavailable',
        message:
          err?.message ||
          'Edge-detection scanner is not available on this device. Please use Live Camera or Upload from Gallery.',
      });
      setMode('ERROR');
    }
  };

  const handleGalleryUpload = async () => {
    const file = await pickImageFromGallery();
    if (!file) return;
    if (!BillAttachmentService.isSupportedReceiptFormat(file.name, file.mimeType)) {
      setErrorInfo({
        code: 'UNSUPPORTED_FORMAT',
        title: 'Unsupported File Format',
        message: 'Please select a JPEG, JPG, PNG, or WebP receipt image.',
      });
      setMode('ERROR');
      return;
    }
    await runOcrPipeline({
      uri: file.uri,
      fileName: file.name,
      mimeType: file.mimeType || 'image/jpeg',
      fileSizeBytes: file.size,
      source: 'GALLERY',
    });
  };

  const handlePdfImport = async () => {
    const file = await pickDocumentFile();
    if (!file) return;
    if (!BillAttachmentService.isSupportedReceiptFormat(file.name, file.mimeType)) {
      setErrorInfo({
        code: 'UNSUPPORTED_FORMAT',
        title: 'Unsupported File Format',
        message: 'Please choose a PDF, JPEG, JPG, or PNG bill receipt.',
      });
      setMode('ERROR');
      return;
    }
    const isPdf =
      file.mimeType === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
    await runOcrPipeline({
      uri: file.uri,
      fileName: file.name,
      mimeType: isPdf ? 'application/pdf' : file.mimeType || 'image/jpeg',
      fileSizeBytes: file.size,
      source: isPdf ? 'PDF' : 'GALLERY',
    });
  };

  const handleManualEntryWithOriginal = () => {
    router.push('/add-expense' as any);
  };

  // --- PROCESSING VIEW ---
  if (mode === 'PROCESSING') {
    const isPdf = lastInput?.mimeType === 'application/pdf';
    return (
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        <View style={[styles.header, { backgroundColor: colors.surface, borderBottomColor: colors.borderLight }]}>
          <View style={{ width: 40 }} />
          <Text style={[styles.headerTitle, { color: colors.text }]}>Scanning Receipt</Text>
          <View style={{ width: 40 }} />
        </View>

        <ScrollView contentContainerStyle={styles.processingContent}>
          {/* Animated Receipt Preview Frame */}
          <View
            style={[
              styles.scanPreviewBox,
              {
                backgroundColor: isDark ? '#0F172A' : '#1E293B',
                borderColor: colors.primary + '80',
              },
            ]}
          >
            {lastInput?.uri && !isPdf ? (
              <Image
                source={{ uri: lastInput.uri }}
                style={styles.scanPreviewImage}
                resizeMode="contain"
              />
            ) : (
              <View style={styles.pdfScanPlaceholder}>
                <MaterialCommunityIcons name="file-pdf-box" size={72} color="#F87171" />
                <Text style={{ color: '#E2E8F0', marginTop: 8, fontWeight: '600' }}>
                  {lastInput?.fileName || 'Receipt PDF'}
                </Text>
              </View>
            )}

            {/* Laser Scan Beam */}
            <Animated.View
              pointerEvents="none"
              style={[
                styles.laserLine,
                { transform: [{ translateY: scanLineY }] },
              ]}
            >
              <LinearGradient
                colors={['rgba(94,234,212,0)', 'rgba(94,234,212,0.9)', 'rgba(94,234,212,0)']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={{ flex: 1 }}
              />
            </Animated.View>
          </View>

          <Text style={[styles.processingTitle, { color: colors.text }]}>
            {PROCESSING_STAGE_LABELS[currentStage] || 'Analysing receipt...'}
          </Text>
          <Text style={[styles.processingSubtitle, { color: colors.textMuted }]}>
            Running on-device Google ML Kit OCR • 100% offline
          </Text>

          {/* Real Processing Stage Checklist (no fake percentages!) */}
          <View
            style={[
              styles.stagesCard,
              { backgroundColor: colors.surface, borderColor: colors.borderLight },
            ]}
          >
            {ORDERED_STAGES.map((stage, idx) => {
              const isDone = completedStages.includes(stage);
              const isActive = currentStage === stage && !isDone;
              return (
                <View key={stage} style={styles.stageRow}>
                  <View
                    style={[
                      styles.stageDot,
                      {
                        backgroundColor: isDone
                          ? colors.positiveMuted
                          : isActive
                          ? colors.primaryMuted
                          : colors.surfaceAlt,
                      },
                    ]}
                  >
                    {isDone ? (
                      <Feather name="check" size={13} color={colors.positive} />
                    ) : isActive ? (
                      <View style={[styles.activeInnerDot, { backgroundColor: colors.primary }]} />
                    ) : (
                      <Text style={[styles.stageNum, { color: colors.textSubtle }]}>{idx + 1}</Text>
                    )}
                  </View>
                  <Text
                    style={[
                      styles.stageLabel,
                      {
                        color: isDone
                          ? colors.text
                          : isActive
                          ? colors.primary
                          : colors.textMuted,
                        fontWeight: isActive || isDone ? '700' : '500',
                      },
                    ]}
                  >
                    {PROCESSING_STAGE_LABELS[stage]}
                  </Text>
                </View>
              );
            })}
          </View>
        </ScrollView>
      </View>
    );
  }

  // --- ERROR RECOVERY VIEW ---
  if (mode === 'ERROR') {
    return (
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        <View style={[styles.header, { backgroundColor: colors.surface, borderBottomColor: colors.borderLight }]}>
          <TouchableOpacity onPress={() => setMode('CAPTURE')} style={styles.iconBtn}>
            <Feather name="arrow-left" size={22} color={colors.text} />
          </TouchableOpacity>
          <Text style={[styles.headerTitle, { color: colors.text }]}>Scan Issue</Text>
          <View style={{ width: 40 }} />
        </View>

        <ScrollView contentContainerStyle={styles.errorContent}>
          <View style={[styles.errorIconCircle, { backgroundColor: colors.negativeMuted }]}>
            <Feather name="alert-triangle" size={34} color={colors.negative} />
          </View>

          <Text style={[styles.errorTitle, { color: colors.text }]}>
            {errorInfo?.title || 'OCR Processing Failed'}
          </Text>
          <Text style={[styles.errorMsg, { color: colors.textSecondary }]}>
            {errorInfo?.message}
          </Text>

          {lastInput?.uri && lastInput.mimeType.startsWith('image/') && (
            <View
              style={[
                styles.errorThumbWrap,
                { backgroundColor: colors.surface, borderColor: colors.borderLight },
              ]}
            >
              <Image source={{ uri: lastInput.uri }} style={styles.errorThumb} resizeMode="contain" />
              <Text style={[styles.errorThumbNote, { color: colors.textMuted }]}>
                Original receipt image preserved
              </Text>
            </View>
          )}

          <View style={styles.errorActions}>
            {lastInput && (
              <Button
                title="Retry OCR"
                fullWidth
                size="lg"
                leftIcon={<Feather name="refresh-cw" size={16} color="#FFFFFF" />}
                onPress={() => runOcrPipeline(lastInput)}
              />
            )}
            <Button
              title="Retake with Camera"
              variant="secondary"
              fullWidth
              size="md"
              leftIcon={<Feather name="camera" size={16} color={colors.primary} />}
              onPress={() => {
                setMode('CAPTURE');
                router.push('/bill-scanner/camera' as any);
              }}
            />
            <Button
              title="Choose Another Image"
              variant="outline"
              fullWidth
              size="md"
              leftIcon={<Feather name="image" size={16} color={colors.primary} />}
              onPress={handleGalleryUpload}
            />
            <Button
              title="Add Expense Manually"
              variant="ghost"
              fullWidth
              size="md"
              leftIcon={<Feather name="edit-3" size={16} color={colors.primary} />}
              onPress={handleManualEntryWithOriginal}
            />
          </View>
        </ScrollView>
      </View>
    );
  }

  // --- CAPTURE HUB VIEW ---
  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={[styles.header, { backgroundColor: colors.surface, borderBottomColor: colors.borderLight }]}>
        <TouchableOpacity onPress={() => router.back()} style={styles.iconBtn}>
          <Feather name="arrow-left" size={23} color={colors.text} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: colors.text }]}>Smart Bill Scanner</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* Recoverable Interrupted Scan Banner */}
        {recoverableSession && (
          <FadeSlideIn delay={20}>
            <View
              style={[
                styles.recoverCard,
                {
                  backgroundColor: isDark ? 'rgba(96,165,250,0.16)' : '#EFF6FF',
                  borderColor: colors.primary + '50',
                },
              ]}
            >
              <Feather name="rotate-ccw" size={18} color={colors.primary} />
              <View style={{ flex: 1 }}>
                <Text style={[styles.recoverTitle, { color: colors.text }]}>
                  Resume Last Scanned Bill
                </Text>
                <Text style={[styles.recoverSub, { color: colors.textMuted }]} numberOfLines={1}>
                  {recoverableSession.parsedReceipt.merchantName.value || 'Unfinished receipt review'}
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => router.push('/bill-scanner/review' as any)}
                style={[styles.recoverBtn, { backgroundColor: colors.primary }]}
              >
                <Text style={styles.recoverBtnText}>Resume</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={async () => {
                  await clearScanSession();
                  setRecoverableSession(null);
                }}
                style={{ padding: 4 }}
              >
                <Feather name="x" size={16} color={colors.textMuted} />
              </TouchableOpacity>
            </View>
          </FadeSlideIn>
        )}

        {/* Hero Banner */}
        <FadeSlideIn delay={40}>
          <LinearGradient
            colors={isDark ? ['#1E3A8A', '#0F766E'] : ['#4F46E5', '#7C3AED']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.heroBanner}
          >
            <View style={styles.heroIconWrap}>
              <MaterialCommunityIcons name="line-scan" size={34} color="#FFFFFF" />
            </View>
            <Text style={styles.heroHeading}>Scan Any Bill Offline</Text>
            <Text style={styles.heroSub}>
              On-device Google ML Kit reads Indian restaurant bills, hotel invoices, cafe and shopping receipts automatically.
            </Text>

            <View style={styles.engineChip}>
              <View
                style={[
                  styles.engineDot,
                  {
                    backgroundColor: availability?.mlKitText ? '#34D399' : '#FBBF24',
                  },
                ]}
              />
              <Text style={styles.engineChipText}>
                {availability === null
                  ? 'Checking on-device OCR engine...'
                  : availability.mlKitText
                  ? 'Google ML Kit On-Device OCR Ready'
                  : 'Requires Android Dev/Release Build for OCR'}
              </Text>
            </View>
          </LinearGradient>
        </FadeSlideIn>

        {/* Primary Capture Options */}
        <Text style={[styles.sectionLabel, { color: colors.textSecondary }]}>
          Capture or Import Receipt
        </Text>

        {/* Option 1: Smart Document Scanner (Edge Detection + Perspective Correction) */}
        <FadeSlideIn delay={80}>
          <ScalePressable
            scaleTo={0.97}
            onPress={handleSmartDocumentScanner}
            style={[
              styles.optionCard,
              { backgroundColor: colors.surface, borderColor: colors.primary + '55' },
            ]}
          >
            <View style={[styles.optionIcon, { backgroundColor: colors.primaryMuted }]}>
              <MaterialCommunityIcons name="crop-free" size={24} color={colors.primary} />
            </View>
            <View style={styles.optionText}>
              <View style={styles.optionTitleRow}>
                <Text style={[styles.optionTitle, { color: colors.text }]}>
                  Smart Auto-Scan
                </Text>
                <View style={[styles.recommendedPill, { backgroundColor: colors.positiveMuted }]}>
                  <Text style={[styles.recommendedText, { color: colors.positiveText }]}>
                    Edge Detection
                  </Text>
                </View>
              </View>
              <Text style={[styles.optionDesc, { color: colors.textMuted }]}>
                Auto-detects bill boundaries, crops perspective & removes shadows
              </Text>
            </View>
            <Feather name="chevron-right" size={18} color={colors.textMuted} />
          </ScalePressable>
        </FadeSlideIn>

        {/* Option 2: Live Camera Scanner */}
        <FadeSlideIn delay={120}>
          <ScalePressable
            scaleTo={0.97}
            onPress={() => router.push('/bill-scanner/camera' as any)}
            style={[
              styles.optionCard,
              { backgroundColor: colors.surface, borderColor: colors.borderLight },
            ]}
          >
            <View style={[styles.optionIcon, { backgroundColor: isDark ? 'rgba(45,212,191,0.18)' : '#CCFBF1' }]}>
              <Feather name="camera" size={22} color={colors.teal} />
            </View>
            <View style={styles.optionText}>
              <Text style={[styles.optionTitle, { color: colors.text }]}>Live Camera Capture</Text>
              <Text style={[styles.optionDesc, { color: colors.textMuted }]}>
                Full preview with flash toggle, receipt frame & rotate before OCR
              </Text>
            </View>
            <Feather name="chevron-right" size={18} color={colors.textMuted} />
          </ScalePressable>
        </FadeSlideIn>

        {/* Option 3: Upload from Gallery */}
        <FadeSlideIn delay={160}>
          <ScalePressable
            scaleTo={0.97}
            onPress={handleGalleryUpload}
            style={[
              styles.optionCard,
              { backgroundColor: colors.surface, borderColor: colors.borderLight },
            ]}
          >
            <View style={[styles.optionIcon, { backgroundColor: isDark ? 'rgba(59,130,246,0.2)' : '#DBEAFE' }]}>
              <Feather name="image" size={22} color={colors.blue} />
            </View>
            <View style={styles.optionText}>
              <Text style={[styles.optionTitle, { color: colors.text }]}>Upload from Gallery</Text>
              <Text style={[styles.optionDesc, { color: colors.textMuted }]}>
                Pick an existing JPEG, JPG, or PNG bill screenshot or photo
              </Text>
            </View>
            <Feather name="chevron-right" size={18} color={colors.textMuted} />
          </ScalePressable>
        </FadeSlideIn>

        {/* Option 4: Import PDF Receipt */}
        <FadeSlideIn delay={200}>
          <ScalePressable
            scaleTo={0.97}
            onPress={handlePdfImport}
            style={[
              styles.optionCard,
              { backgroundColor: colors.surface, borderColor: colors.borderLight },
            ]}
          >
            <View style={[styles.optionIcon, { backgroundColor: isDark ? 'rgba(239,68,68,0.18)' : '#FEE2E2' }]}>
              <MaterialCommunityIcons name="file-pdf-box" size={24} color="#EF4444" />
            </View>
            <View style={styles.optionText}>
              <Text style={[styles.optionTitle, { color: colors.text }]}>Import PDF Receipt</Text>
              <Text style={[styles.optionDesc, { color: colors.textMuted }]}>
                Extracts text offline from digital invoices (up to first 3 pages)
              </Text>
            </View>
            <Feather name="chevron-right" size={18} color={colors.textMuted} />
          </ScalePressable>
        </FadeSlideIn>

        {/* Scanning Tips */}
        <View
          style={[
            styles.tipsCard,
            { backgroundColor: colors.surface, borderColor: colors.borderLight },
          ]}
        >
          <Text style={[styles.tipsTitle, { color: colors.text }]}>Tips for Best Accuracy</Text>
          {[
            'Place the receipt flat in bright, even lighting',
            'Avoid harsh shadows or crumpled folds over the total',
            'Include the merchant header and grand total inside the frame',
          ].map((tip, i) => (
            <View key={i} style={styles.tipRow}>
              <Feather name="check-circle" size={14} color={colors.positive} />
              <Text style={[styles.tipText, { color: colors.textSecondary }]}>{tip}</Text>
            </View>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.md,
    paddingTop: 52,
    paddingBottom: Spacing.md,
    borderBottomWidth: 1,
  },
  iconBtn: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.sm,
  },
  headerTitle: {
    ...Typography.h3,
    fontSize: 17,
  },
  scrollContent: {
    padding: Spacing.lg,
    paddingBottom: 56,
  },
  recoverCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    padding: Spacing.sm + 4,
    borderRadius: Radius.lg,
    borderWidth: 1,
    marginBottom: Spacing.md,
  },
  recoverTitle: {
    ...Typography.caption,
    fontWeight: '700',
  },
  recoverSub: {
    fontSize: 11,
  },
  recoverBtn: {
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: Radius.full,
  },
  recoverBtnText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
  },
  heroBanner: {
    borderRadius: Radius.xl,
    padding: Spacing.lg,
    alignItems: 'center',
    marginBottom: Spacing.lg,
    ...Shadows.md,
  },
  heroIconWrap: {
    width: 64,
    height: 64,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.sm + 2,
  },
  heroHeading: {
    ...Typography.h2,
    color: '#FFFFFF',
    textAlign: 'center',
  },
  heroSub: {
    ...Typography.body,
    fontSize: 13,
    color: 'rgba(255,255,255,0.88)',
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 19,
  },
  engineChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: Spacing.md,
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderRadius: Radius.full,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  engineDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  engineChipText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
  },
  sectionLabel: {
    ...Typography.caption,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: Spacing.sm,
  },
  optionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    padding: Spacing.md,
    borderRadius: Radius.lg,
    borderWidth: 1.5,
    marginBottom: Spacing.sm + 2,
    ...Shadows.sm,
  },
  optionIcon: {
    width: 48,
    height: 48,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionText: {
    flex: 1,
  },
  optionTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  optionTitle: {
    ...Typography.bodyBold,
    fontSize: 15,
  },
  recommendedPill: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: Radius.full,
  },
  recommendedText: {
    fontSize: 9.5,
    fontWeight: '700',
  },
  optionDesc: {
    ...Typography.caption,
    marginTop: 2,
    lineHeight: 17,
  },
  tipsCard: {
    borderRadius: Radius.lg,
    borderWidth: 1,
    padding: Spacing.md,
    marginTop: Spacing.sm,
    gap: 8,
  },
  tipsTitle: {
    ...Typography.bodyBold,
    fontSize: 13.5,
    marginBottom: 2,
  },
  tipRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  tipText: {
    ...Typography.caption,
    flex: 1,
  },
  // Processing View
  processingContent: {
    padding: Spacing.lg,
    alignItems: 'center',
    paddingBottom: 56,
  },
  scanPreviewBox: {
    width: '100%',
    height: 230,
    borderRadius: Radius.xl,
    borderWidth: 2,
    overflow: 'hidden',
    position: 'relative',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: Spacing.lg,
  },
  scanPreviewImage: {
    width: '100%',
    height: '100%',
    opacity: 0.85,
  },
  pdfScanPlaceholder: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  laserLine: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 8,
    height: 5,
  },
  processingTitle: {
    ...Typography.h3,
    fontSize: 18,
    textAlign: 'center',
  },
  processingSubtitle: {
    ...Typography.caption,
    marginTop: 4,
    textAlign: 'center',
    marginBottom: Spacing.lg,
  },
  stagesCard: {
    width: '100%',
    borderRadius: Radius.lg,
    borderWidth: 1,
    padding: Spacing.md,
    gap: 12,
    ...Shadows.sm,
  },
  stageRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  stageDot: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  activeInnerDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  stageNum: {
    fontSize: 11,
    fontWeight: '700',
  },
  stageLabel: {
    ...Typography.body,
    fontSize: 13.5,
  },
  // Error View
  errorContent: {
    padding: Spacing.lg,
    alignItems: 'center',
    paddingBottom: 56,
  },
  errorIconCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: Spacing.md,
    marginBottom: Spacing.md,
  },
  errorTitle: {
    ...Typography.h2,
    textAlign: 'center',
  },
  errorMsg: {
    ...Typography.body,
    textAlign: 'center',
    marginTop: Spacing.xs,
    lineHeight: 20,
    marginBottom: Spacing.lg,
  },
  errorThumbWrap: {
    width: '100%',
    borderRadius: Radius.lg,
    borderWidth: 1,
    padding: Spacing.sm,
    alignItems: 'center',
    marginBottom: Spacing.lg,
  },
  errorThumb: {
    width: '100%',
    height: 150,
    borderRadius: Radius.md,
  },
  errorThumbNote: {
    ...Typography.tiny,
    marginTop: 6,
  },
  errorActions: {
    width: '100%',
    gap: Spacing.sm,
  },
});
