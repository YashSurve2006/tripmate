import React, { useRef, useState } from 'react';
import {
  Animated,
  Dimensions,
  Image,
  Modal,
  PanResponder,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import { ImageQualityReport } from '../../services/ocr/types';
import { useTheme } from '../../theme/ThemeContext';
import { Radius, Shadows, Spacing, Typography } from '../../theme/tokens';

interface BillImagePreviewProps {
  uri: string | null;
  fileName?: string;
  mimeType?: string;
  fileSizeBytes?: number;
  qualityReport?: ImageQualityReport | null;
  onRetake?: () => void;
  onReplace?: () => void;
  onRemove?: () => void;
  onRotate?: () => void;
  rotating?: boolean;
}

const { width: SCREEN_W, height: SCREEN_H } = Dimensions.get('window');

function touchDistance(touches: readonly { pageX: number; pageY: number }[]): number {
  if (touches.length < 2) return 0;
  const dx = touches[0].pageX - touches[1].pageX;
  const dy = touches[0].pageY - touches[1].pageY;
  return Math.sqrt(dx * dx + dy * dy);
}

export const BillImagePreview: React.FC<BillImagePreviewProps> = ({
  uri,
  fileName,
  mimeType,
  fileSizeBytes,
  qualityReport,
  onRetake,
  onReplace,
  onRemove,
  onRotate,
  rotating = false,
}) => {
  const { colors, isDark } = useTheme();
  const [fullScreenOpen, setFullScreenOpen] = useState(false);

  // Pinch-to-zoom & pan state inside full-screen viewer
  const scaleAnim = useRef(new Animated.Value(1)).current;
  const translateX = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(0)).current;

  const baseScale = useRef(1);
  const currentScale = useRef(1);
  const initialPinchDist = useRef(0);
  const baseOffset = useRef({ x: 0, y: 0 });
  const currentOffset = useRef({ x: 0, y: 0 });

  const resetZoom = () => {
    baseScale.current = 1;
    currentScale.current = 1;
    baseOffset.current = { x: 0, y: 0 };
    currentOffset.current = { x: 0, y: 0 };
    Animated.parallel([
      Animated.spring(scaleAnim, { toValue: 1, useNativeDriver: true }),
      Animated.spring(translateX, { toValue: 0, useNativeDriver: true }),
      Animated.spring(translateY, { toValue: 0, useNativeDriver: true }),
    ]).start();
  };

  const toggleDoubleTapZoom = () => {
    if (currentScale.current > 1.2) {
      resetZoom();
    } else {
      baseScale.current = 2.4;
      currentScale.current = 2.4;
      Animated.spring(scaleAnim, { toValue: 2.4, useNativeDriver: true }).start();
    }
  };

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_, g) =>
        Math.abs(g.dx) > 2 || Math.abs(g.dy) > 2 || g.numberActiveTouches >= 2,
      onPanResponderGrant: (evt) => {
        if (evt.nativeEvent.touches.length >= 2) {
          initialPinchDist.current = touchDistance(evt.nativeEvent.touches);
          baseScale.current = currentScale.current;
        }
        baseOffset.current = { ...currentOffset.current };
      },
      onPanResponderMove: (evt, gestureState) => {
        if (evt.nativeEvent.touches.length >= 2) {
          const dist = touchDistance(evt.nativeEvent.touches);
          if (initialPinchDist.current > 0) {
            const nextScale = Math.min(4.5, Math.max(1, baseScale.current * (dist / initialPinchDist.current)));
            currentScale.current = nextScale;
            scaleAnim.setValue(nextScale);
          }
        } else if (currentScale.current > 1.05) {
          const nextX = baseOffset.current.x + gestureState.dx;
          const nextY = baseOffset.current.y + gestureState.dy;
          const maxPanX = (SCREEN_W * (currentScale.current - 1)) / 2;
          const maxPanY = (SCREEN_H * 0.45 * (currentScale.current - 1));
          const clampedX = Math.max(-maxPanX, Math.min(maxPanX, nextX));
          const clampedY = Math.max(-maxPanY, Math.min(maxPanY, nextY));
          currentOffset.current = { x: clampedX, y: clampedY };
          translateX.setValue(clampedX);
          translateY.setValue(clampedY);
        }
      },
      onPanResponderRelease: () => {
        initialPinchDist.current = 0;
        baseScale.current = currentScale.current;
        if (currentScale.current < 1.05) {
          resetZoom();
        }
      },
    })
  ).current;

  const isPdf =
    mimeType === 'application/pdf' || Boolean(fileName?.toLowerCase().endsWith('.pdf'));

  if (!uri) {
    return (
      <View
        style={[
          styles.emptyCard,
          { backgroundColor: colors.surface, borderColor: colors.border },
        ]}
      >
        <Feather name="image" size={28} color={colors.textSubtle} />
        <Text style={[styles.emptyTitle, { color: colors.textSecondary }]}>
          No Bill Image Attached
        </Text>
        <Text style={[styles.emptySub, { color: colors.textMuted }]}>
          You can add or recapture a receipt image before saving.
        </Text>
        <View style={styles.emptyActions}>
          {onRetake && (
            <TouchableOpacity
              onPress={onRetake}
              style={[styles.emptyBtn, { backgroundColor: colors.primaryMuted }]}
            >
              <Feather name="camera" size={14} color={colors.primary} />
              <Text style={[styles.emptyBtnText, { color: colors.primary }]}>Camera</Text>
            </TouchableOpacity>
          )}
          {onReplace && (
            <TouchableOpacity
              onPress={onReplace}
              style={[styles.emptyBtn, { backgroundColor: colors.surfaceAlt }]}
            >
              <Feather name="upload" size={14} color={colors.text} />
              <Text style={[styles.emptyBtnText, { color: colors.text }]}>Gallery</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.surface, borderColor: colors.borderLight }]}>
      <View style={styles.topRow}>
        <View style={styles.titleRow}>
          <Feather name={isPdf ? 'file-text' : 'image'} size={15} color={colors.primary} />
          <Text style={[styles.title, { color: colors.text }]}>
            {isPdf ? 'Original PDF Receipt' : 'Original Bill Preview'}
          </Text>
        </View>
        {fileSizeBytes ? (
          <Text style={[styles.sizeText, { color: colors.textMuted }]}>
            {(fileSizeBytes / 1024).toFixed(0)} KB
          </Text>
        ) : null}
      </View>

      {/* Main Preview */}
      {isPdf ? (
        <View style={[styles.pdfBox, { backgroundColor: isDark ? 'rgba(239,68,68,0.12)' : '#FEF2F2' }]}>
          <MaterialCommunityIcons name="file-pdf-box" size={56} color="#EF4444" />
          <Text style={[styles.pdfName, { color: colors.text }]} numberOfLines={2}>
            {fileName || 'Receipt.pdf'}
          </Text>
          <Text style={[styles.pdfSub, { color: colors.textMuted }]}>
            Original PDF will be attached permanently to this expense
          </Text>
        </View>
      ) : (
        <TouchableOpacity
          activeOpacity={0.92}
          onPress={() => {
            resetZoom();
            setFullScreenOpen(true);
          }}
          style={[styles.imageFrame, { backgroundColor: isDark ? '#0F172A' : '#F1F5F9' }]}
          accessibilityLabel="Open full-screen receipt preview"
        >
          <Image source={{ uri }} style={styles.previewImage} resizeMode="contain" />
          <View style={styles.zoomHint}>
            <Feather name="maximize-2" size={12} color="#FFFFFF" />
            <Text style={styles.zoomHintText}>Tap to zoom</Text>
          </View>
        </TouchableOpacity>
      )}

      {/* Image Quality Warnings if detected */}
      {qualityReport && qualityReport.warnings.length > 0 && (
        <View
          style={[
            styles.qualityBanner,
            {
              backgroundColor: colors.warningMuted,
              borderColor: colors.warning,
            },
          ]}
        >
          <Feather name="alert-triangle" size={14} color={colors.warning} />
          <Text style={[styles.qualityText, { color: colors.warningText }]}>
            {qualityReport.warnings[0]}
          </Text>
        </View>
      )}

      {/* Action Buttons */}
      <View style={styles.actionsRow}>
        {onRotate && !isPdf && (
          <TouchableOpacity
            onPress={onRotate}
            disabled={rotating}
            style={[styles.actionBtn, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}
          >
            <Feather name="rotate-cw" size={14} color={colors.text} />
            <Text style={[styles.actionText, { color: colors.text }]}>
              {rotating ? 'Rotating...' : 'Rotate'}
            </Text>
          </TouchableOpacity>
        )}
        {onRetake && (
          <TouchableOpacity
            onPress={onRetake}
            style={[styles.actionBtn, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}
          >
            <Feather name="camera" size={14} color={colors.primary} />
            <Text style={[styles.actionText, { color: colors.primary }]}>Retake</Text>
          </TouchableOpacity>
        )}
        {onReplace && (
          <TouchableOpacity
            onPress={onReplace}
            style={[styles.actionBtn, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}
          >
            <Feather name="refresh-cw" size={14} color={colors.text} />
            <Text style={[styles.actionText, { color: colors.text }]}>Replace</Text>
          </TouchableOpacity>
        )}
        {onRemove && (
          <TouchableOpacity
            onPress={onRemove}
            style={[styles.actionBtn, { backgroundColor: colors.negativeMuted, borderColor: colors.negative + '40' }]}
          >
            <Feather name="trash-2" size={14} color={colors.negative} />
            <Text style={[styles.actionText, { color: colors.negative }]}>Remove</Text>
          </TouchableOpacity>
        )}
      </View>

      {/* Full-Screen Pinch-to-Zoom Viewer Modal */}
      {!isPdf && (
        <Modal
          visible={fullScreenOpen}
          transparent={false}
          animationType="fade"
          onRequestClose={() => setFullScreenOpen(false)}
        >
          <View style={styles.modalBg}>
            <View style={styles.modalHeader}>
              <TouchableOpacity
                onPress={() => setFullScreenOpen(false)}
                style={styles.modalIconBtn}
                accessibilityLabel="Close full-screen preview"
              >
                <Feather name="x" size={24} color="#FFFFFF" />
              </TouchableOpacity>
              <Text style={styles.modalTitle} numberOfLines={1}>
                {fileName || 'Receipt Preview'}
              </Text>
              <TouchableOpacity
                onPress={toggleDoubleTapZoom}
                style={styles.modalIconBtn}
                accessibilityLabel="Toggle zoom"
              >
                <Feather name="zoom-in" size={20} color="#FFFFFF" />
              </TouchableOpacity>
            </View>

            <View style={styles.zoomStage} {...panResponder.panHandlers}>
              <Animated.Image
                source={{ uri }}
                resizeMode="contain"
                style={[
                  styles.fullImage,
                  {
                    transform: [
                      { translateX },
                      { translateY },
                      { scale: scaleAnim },
                    ],
                  },
                ]}
              />
            </View>

            <View style={styles.modalFooter}>
              <Text style={styles.modalFooterText}>
                Pinch with two fingers to zoom • Drag to pan
              </Text>
            </View>
          </View>
        </Modal>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    borderRadius: Radius.lg,
    borderWidth: 1,
    padding: Spacing.md,
    marginBottom: Spacing.md,
    ...Shadows.sm,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.sm,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  title: {
    ...Typography.bodyBold,
    fontSize: 14,
  },
  sizeText: {
    ...Typography.tiny,
  },
  imageFrame: {
    width: '100%',
    height: 250,
    borderRadius: Radius.md,
    overflow: 'hidden',
    position: 'relative',
  },
  previewImage: {
    width: '100%',
    height: '100%',
  },
  zoomHint: {
    position: 'absolute',
    bottom: 10,
    right: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(15, 23, 42, 0.7)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radius.full,
  },
  zoomHintText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '600',
  },
  pdfBox: {
    paddingVertical: Spacing.xl,
    paddingHorizontal: Spacing.md,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pdfName: {
    ...Typography.bodyBold,
    marginTop: Spacing.xs,
    textAlign: 'center',
  },
  pdfSub: {
    ...Typography.caption,
    marginTop: 4,
    textAlign: 'center',
  },
  qualityBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: Spacing.sm,
    paddingHorizontal: Spacing.sm + 2,
    paddingVertical: Spacing.xs + 3,
    borderRadius: Radius.sm,
    borderWidth: 1,
  },
  qualityText: {
    ...Typography.caption,
    flex: 1,
    fontWeight: '600',
  },
  actionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.xs + 2,
    marginTop: Spacing.sm,
  },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: Radius.full,
    borderWidth: 1,
  },
  actionText: {
    ...Typography.caption,
    fontWeight: '600',
  },
  emptyCard: {
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderStyle: 'dashed',
    padding: Spacing.lg,
    alignItems: 'center',
    marginBottom: Spacing.md,
  },
  emptyTitle: {
    ...Typography.bodyBold,
    marginTop: Spacing.xs,
  },
  emptySub: {
    ...Typography.caption,
    textAlign: 'center',
    marginTop: 2,
  },
  emptyActions: {
    flexDirection: 'row',
    gap: Spacing.sm,
    marginTop: Spacing.md,
  },
  emptyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: Radius.full,
  },
  emptyBtnText: {
    ...Typography.caption,
    fontWeight: '700',
  },
  modalBg: {
    flex: 1,
    backgroundColor: '#020617',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 50,
    paddingHorizontal: Spacing.md,
    paddingBottom: Spacing.md,
    zIndex: 10,
  },
  modalIconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalTitle: {
    ...Typography.bodyBold,
    color: '#FFFFFF',
    flex: 1,
    textAlign: 'center',
    marginHorizontal: Spacing.sm,
  },
  zoomStage: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
  },
  fullImage: {
    width: SCREEN_W,
    height: SCREEN_H * 0.78,
  },
  modalFooter: {
    paddingVertical: Spacing.md,
    paddingBottom: 34,
    alignItems: 'center',
  },
  modalFooterText: {
    color: 'rgba(255,255,255,0.65)',
    ...Typography.caption,
  },
});
