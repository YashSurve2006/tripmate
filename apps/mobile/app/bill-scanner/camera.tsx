import React, { useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Linking,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { CameraView, FlashMode, useCameraPermissions } from 'expo-camera';
import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import {
  BillImageProcessor,
  setPendingCaptureInput,
} from '../../src/services/ocr';
import { pickImageFromGallery } from '../../src/utils/documentPicker';
import { useTheme } from '../../src/theme/ThemeContext';
import { Radius, Spacing, Typography } from '../../src/theme/tokens';
import { Button } from '../../src/components/ui/Button';

export default function BillCameraScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const [permission, requestPermission] = useCameraPermissions();

  const cameraRef = useRef<CameraView | null>(null);
  const [flash, setFlash] = useState<FlashMode>('off');
  const [cameraReady, setCameraReady] = useState(false);
  const [capturing, setCapturing] = useState(false);
  const [capturedPhoto, setCapturedPhoto] = useState<{
    uri: string;
    width: number;
    height: number;
    fileName: string;
  } | null>(null);
  const [rotating, setRotating] = useState(false);

  const cycleFlash = () => {
    setFlash((prev) => (prev === 'off' ? 'on' : prev === 'on' ? 'auto' : 'off'));
  };

  const handleCapture = async () => {
    if (!cameraRef.current || !cameraReady || capturing) return;
    setCapturing(true);
    try {
      const photo = await cameraRef.current.takePictureAsync({
        quality: 0.92,
        exif: true,
        skipProcessing: false,
      });
      if (photo?.uri) {
        setCapturedPhoto({
          uri: photo.uri,
          width: photo.width,
          height: photo.height,
          fileName: `bill_${Date.now()}.jpg`,
        });
      }
    } catch (err: any) {
      Alert.alert(
        'Capture Failed',
        err?.message || 'Unable to take photo. Please try again or import from Gallery.'
      );
    } finally {
      setCapturing(false);
    }
  };

  const handleRotateCaptured = async () => {
    if (!capturedPhoto || rotating) return;
    setRotating(true);
    try {
      const rotated = await BillImageProcessor.rotateImage90(capturedPhoto.uri);
      setCapturedPhoto({
        ...capturedPhoto,
        uri: rotated.uri,
        width: rotated.width,
        height: rotated.height,
      });
    } catch {
      Alert.alert('Rotate Failed', 'Could not rotate this image.');
    } finally {
      setRotating(false);
    }
  };

  const handleConfirmPhoto = () => {
    if (!capturedPhoto) return;
    setPendingCaptureInput({
      uri: capturedPhoto.uri,
      fileName: capturedPhoto.fileName,
      mimeType: 'image/jpeg',
      fileSizeBytes: 0,
      source: 'CAMERA',
    });
    router.replace('/bill-scanner?autoStart=1' as any);
  };

  const handleGalleryShortcut = async () => {
    const file = await pickImageFromGallery();
    if (!file) return;
    setPendingCaptureInput({
      uri: file.uri,
      fileName: file.name,
      mimeType: file.mimeType || 'image/jpeg',
      fileSizeBytes: file.size,
      source: 'GALLERY',
    });
    router.replace('/bill-scanner?autoStart=1' as any);
  };

  // Loading permission state
  if (!permission) {
    return (
      <View style={[styles.centerState, { backgroundColor: '#020617' }]}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  // Permission denied / not granted yet
  if (!permission.granted) {
    return (
      <View style={[styles.permissionScreen, { backgroundColor: colors.background }]}>
        <View style={[styles.permIconCircle, { backgroundColor: colors.primaryMuted }]}>
          <Feather name="camera-off" size={34} color={colors.primary} />
        </View>
        <Text style={[styles.permTitle, { color: colors.text }]}>
          Camera Access Needed
        </Text>
        <Text style={[styles.permSub, { color: colors.textSecondary }]}>
          Allow TripMate to use your camera to capture restaurant bills, hotel invoices, and shopping receipts for on-device OCR.
        </Text>

        <View style={styles.permActions}>
          {permission.canAskAgain ? (
            <Button
              title="Grant Camera Permission"
              size="lg"
              fullWidth
              onPress={requestPermission}
            />
          ) : (
            <Button
              title="Open App Settings"
              size="lg"
              fullWidth
              onPress={() => Linking.openSettings()}
            />
          )}
          <Button
            title="Upload from Gallery Instead"
            variant="secondary"
            size="md"
            fullWidth
            leftIcon={<Feather name="image" size={16} color={colors.primary} />}
            onPress={handleGalleryShortcut}
          />
          <Button
            title="Go Back"
            variant="ghost"
            size="md"
            fullWidth
            onPress={() => router.back()}
          />
        </View>
      </View>
    );
  }

  // Capture confirmation screen (Retake / Rotate / Confirm & Scan)
  if (capturedPhoto) {
    return (
      <View style={styles.cameraRoot}>
        <View style={styles.topBar}>
          <TouchableOpacity onPress={() => setCapturedPhoto(null)} style={styles.topIconBtn}>
            <Feather name="arrow-left" size={22} color="#FFFFFF" />
          </TouchableOpacity>
          <Text style={styles.topTitle}>Check Bill Clarity</Text>
          <TouchableOpacity
            onPress={handleRotateCaptured}
            disabled={rotating}
            style={styles.topIconBtn}
            accessibilityLabel="Rotate image 90 degrees"
          >
            {rotating ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <Feather name="rotate-cw" size={20} color="#FFFFFF" />
            )}
          </TouchableOpacity>
        </View>

        <View style={styles.confirmPreviewWrap}>
          <Image
            source={{ uri: capturedPhoto.uri }}
            style={styles.confirmPreviewImg}
            resizeMode="contain"
          />
        </View>

        <View style={styles.confirmBottomBar}>
          <TouchableOpacity
            onPress={() => setCapturedPhoto(null)}
            style={styles.retakeBtn}
          >
            <Feather name="refresh-cw" size={18} color="#FFFFFF" />
            <Text style={styles.retakeText}>Retake</Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={handleConfirmPhoto}
            style={[styles.usePhotoBtn, { backgroundColor: colors.primary }]}
          >
            <MaterialCommunityIcons name="text-recognition" size={19} color="#FFFFFF" />
            <Text style={styles.usePhotoText}>Scan Bill (OCR)</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  // Live Camera Preview
  return (
    <View style={styles.cameraRoot}>
      <CameraView
        ref={cameraRef}
        style={StyleSheet.absoluteFill}
        facing="back"
        flash={flash}
        onCameraReady={() => setCameraReady(true)}
      />

      {/* Top Controls */}
      <View style={styles.topBar}>
        <TouchableOpacity onPress={() => router.back()} style={styles.topIconBtn}>
          <Feather name="x" size={24} color="#FFFFFF" />
        </TouchableOpacity>
        <Text style={styles.topTitle}>Align Receipt in Frame</Text>
        <TouchableOpacity onPress={cycleFlash} style={styles.topIconBtn}>
          <Feather
            name={flash === 'off' ? 'zap-off' : 'zap'}
            size={20}
            color={flash === 'on' ? '#FDE047' : '#FFFFFF'}
          />
        </TouchableOpacity>
      </View>

      {/* Receipt Framing Guide Overlay */}
      <View style={styles.overlayWrap} pointerEvents="none">
        <View style={styles.frameGuide}>
          <View style={[styles.corner, styles.tl]} />
          <View style={[styles.corner, styles.tr]} />
          <View style={[styles.corner, styles.bl]} />
          <View style={[styles.corner, styles.br]} />
        </View>
        <Text style={styles.guideHint}>
          Keep merchant name & total clearly visible
        </Text>
      </View>

      {/* Bottom Shutter Bar */}
      <View style={styles.bottomBar}>
        <TouchableOpacity
          onPress={handleGalleryShortcut}
          style={styles.sideActionBtn}
          accessibilityLabel="Pick from gallery"
        >
          <Feather name="image" size={22} color="#FFFFFF" />
          <Text style={styles.sideActionLabel}>Gallery</Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={handleCapture}
          disabled={!cameraReady || capturing}
          activeOpacity={0.8}
          style={styles.shutterOuter}
          accessibilityLabel="Capture receipt photo"
        >
          <View style={styles.shutterInner}>
            {capturing ? (
              <ActivityIndicator size="small" color="#0F172A" />
            ) : null}
          </View>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={cycleFlash}
          style={styles.sideActionBtn}
          accessibilityLabel="Toggle flash mode"
        >
          <Feather
            name={flash === 'off' ? 'zap-off' : 'zap'}
            size={22}
            color={flash === 'on' ? '#FDE047' : '#FFFFFF'}
          />
          <Text style={styles.sideActionLabel}>
            {flash === 'off' ? 'Flash Off' : flash === 'on' ? 'Flash On' : 'Auto'}
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  cameraRoot: {
    flex: 1,
    backgroundColor: '#020617',
  },
  centerState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 50,
    paddingHorizontal: Spacing.md,
    paddingBottom: Spacing.md,
    backgroundColor: 'rgba(2, 6, 23, 0.45)',
  },
  topIconBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  topTitle: {
    ...Typography.bodyBold,
    color: '#FFFFFF',
    fontSize: 15,
  },
  overlayWrap: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
    paddingBottom: 50,
  },
  frameGuide: {
    width: '82%',
    height: '58%',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.28)',
    borderRadius: Radius.lg,
    position: 'relative',
  },
  corner: {
    position: 'absolute',
    width: 28,
    height: 28,
    borderColor: '#5EEAD4',
  },
  tl: {
    top: -1,
    left: -1,
    borderTopWidth: 4,
    borderLeftWidth: 4,
    borderTopLeftRadius: Radius.lg,
  },
  tr: {
    top: -1,
    right: -1,
    borderTopWidth: 4,
    borderRightWidth: 4,
    borderTopRightRadius: Radius.lg,
  },
  bl: {
    bottom: -1,
    left: -1,
    borderBottomWidth: 4,
    borderLeftWidth: 4,
    borderBottomLeftRadius: Radius.lg,
  },
  br: {
    bottom: -1,
    right: -1,
    borderBottomWidth: 4,
    borderRightWidth: 4,
    borderBottomRightRadius: Radius.lg,
  },
  guideHint: {
    color: '#FFFFFF',
    ...Typography.caption,
    fontWeight: '600',
    marginTop: Spacing.md,
    backgroundColor: 'rgba(2, 6, 23, 0.65)',
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: Radius.full,
  },
  bottomBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingTop: Spacing.lg,
    paddingBottom: 40,
    backgroundColor: 'rgba(2, 6, 23, 0.72)',
  },
  sideActionBtn: {
    alignItems: 'center',
    gap: 5,
    minWidth: 68,
  },
  sideActionLabel: {
    color: '#E2E8F0',
    fontSize: 11,
    fontWeight: '600',
  },
  shutterOuter: {
    width: 76,
    height: 76,
    borderRadius: 38,
    borderWidth: 4,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  shutterInner: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Capture confirmation
  confirmPreviewWrap: {
    flex: 1,
    paddingTop: 100,
    paddingBottom: 110,
    paddingHorizontal: Spacing.md,
    justifyContent: 'center',
    alignItems: 'center',
  },
  confirmPreviewImg: {
    width: '100%',
    height: '100%',
  },
  confirmBottomBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    gap: Spacing.md,
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.md,
    paddingBottom: 38,
    backgroundColor: 'rgba(2, 6, 23, 0.9)',
  },
  retakeBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 52,
    borderRadius: Radius.lg,
    backgroundColor: 'rgba(255,255,255,0.16)',
  },
  retakeText: {
    color: '#FFFFFF',
    ...Typography.bodyBold,
  },
  usePhotoBtn: {
    flex: 1.5,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 52,
    borderRadius: Radius.lg,
  },
  usePhotoText: {
    color: '#FFFFFF',
    ...Typography.bodyBold,
  },
  // Permission screen
  permissionScreen: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.xl,
  },
  permIconCircle: {
    width: 76,
    height: 76,
    borderRadius: 38,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.md,
  },
  permTitle: {
    ...Typography.h2,
    textAlign: 'center',
  },
  permSub: {
    ...Typography.body,
    textAlign: 'center',
    marginTop: Spacing.xs,
    lineHeight: 21,
    marginBottom: Spacing.xl,
  },
  permActions: {
    width: '100%',
    gap: Spacing.sm,
  },
});
