import React from 'react';
import {
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import { GroupDocumentRow } from '../../services/database';
import { useTheme } from '../../theme/ThemeContext';
import { Radius, Spacing, Typography } from '../../theme/tokens';
import { PickedFile } from '../../utils/documentPicker';

interface ReceiptAttachmentSectionProps {
  groupDocs: GroupDocumentRow[];
  attachedDoc: GroupDocumentRow | null;
  pendingUpload: PickedFile | null;
  showDocPicker: boolean;
  onToggleDocPicker: () => void;
  onPickGallery: () => void;
  onCaptureCamera: () => void;
  onPickPdf: () => void;
  onSelectExistingDoc: (doc: GroupDocumentRow) => void;
  onRemoveReceipt: () => void;
}

export const ReceiptAttachmentSection: React.FC<ReceiptAttachmentSectionProps> = ({
  groupDocs,
  attachedDoc,
  pendingUpload,
  showDocPicker,
  onToggleDocPicker,
  onPickGallery,
  onCaptureCamera,
  onPickPdf,
  onSelectExistingDoc,
  onRemoveReceipt,
}) => {
  const { colors, isDark } = useTheme();

  return (
    <>
      <View style={styles.header}>
        <Text style={[styles.sectionLabel, { color: colors.textSecondary }]}>
          Receipt / Bill (Optional)
        </Text>
        {(attachedDoc || pendingUpload) && (
          <TouchableOpacity onPress={onRemoveReceipt} style={styles.detachBtn}>
            <Feather name="trash-2" size={14} color={colors.negative} />
            <Text style={[styles.detachBtnText, { color: colors.negative }]}>Remove</Text>
          </TouchableOpacity>
        )}
      </View>

      {pendingUpload ? (
        <View
          style={[
            styles.attachedCard,
            {
              backgroundColor: isDark ? colors.surfaceElevated : '#F8FAFC',
              borderColor: colors.borderLight,
            },
          ]}
        >
          {pendingUpload.mimeType.startsWith('image/') ? (
            <Image source={{ uri: pendingUpload.uri }} style={styles.thumbnail} />
          ) : (
            <View
              style={[
                styles.pdfThumb,
                { backgroundColor: isDark ? 'rgba(239, 68, 68, 0.2)' : '#FEE2E2' },
              ]}
            >
              <Feather name="file-text" size={24} color="#EF4444" />
            </View>
          )}
          <View style={styles.meta}>
            <Text style={[styles.title, { color: colors.text }]} numberOfLines={1}>
              {pendingUpload.name}
            </Text>
            <Text style={[styles.sub, { color: colors.textTertiary }]}>
              Ready to upload on save • {(pendingUpload.size / 1024).toFixed(0)} KB
            </Text>
          </View>
        </View>
      ) : attachedDoc ? (
        <View
          style={[
            styles.attachedCard,
            {
              backgroundColor: isDark ? colors.surfaceElevated : '#F8FAFC',
              borderColor: colors.borderLight,
            },
          ]}
        >
          {attachedDoc.mime_type.startsWith('image/') ? (
            <Image source={{ uri: attachedDoc.storage_path }} style={styles.thumbnail} />
          ) : (
            <View
              style={[
                styles.pdfThumb,
                { backgroundColor: isDark ? 'rgba(239, 68, 68, 0.2)' : '#FEE2E2' },
              ]}
            >
              <Feather name="file-text" size={24} color="#EF4444" />
            </View>
          )}
          <View style={styles.meta}>
            <Text style={[styles.title, { color: colors.text }]} numberOfLines={1}>
              {attachedDoc.title}
            </Text>
            <Text style={[styles.sub, { color: colors.textTertiary }]}>
              Existing Group Doc • {attachedDoc.category}
            </Text>
          </View>
        </View>
      ) : (
        <View style={styles.actionsRow}>
          <TouchableOpacity
            activeOpacity={0.7}
            onPress={onPickGallery}
            style={[styles.actionBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}
          >
            <Feather name="image" size={16} color={colors.primary} />
            <Text style={[styles.actionText, { color: colors.text }]}>Gallery</Text>
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.7}
            onPress={onCaptureCamera}
            style={[styles.actionBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}
          >
            <Feather name="camera" size={16} color={colors.primary} />
            <Text style={[styles.actionText, { color: colors.text }]}>Camera</Text>
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.7}
            onPress={onPickPdf}
            style={[styles.actionBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}
          >
            <Feather name="file" size={16} color={colors.primary} />
            <Text style={[styles.actionText, { color: colors.text }]}>PDF</Text>
          </TouchableOpacity>

          {groupDocs.length > 0 && (
            <TouchableOpacity
              activeOpacity={0.7}
              onPress={onToggleDocPicker}
              style={[styles.actionBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}
            >
              <Feather name="folder" size={16} color={colors.teal} />
              <Text style={[styles.actionText, { color: colors.text }]}>Group Docs</Text>
            </TouchableOpacity>
          )}
        </View>
      )}

      {showDocPicker && !attachedDoc && !pendingUpload && (
        <View
          style={[
            styles.existingDocsBox,
            { backgroundColor: colors.surface, borderColor: colors.borderLight },
          ]}
        >
          <Text style={[styles.existingDocsHeader, { color: colors.textSecondary }]}>
            Select from Group Documents ({groupDocs.length}):
          </Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: Spacing.sm }}
          >
            {groupDocs.map((doc) => (
              <TouchableOpacity
                key={doc.id}
                activeOpacity={0.8}
                onPress={() => onSelectExistingDoc(doc)}
                style={[
                  styles.existingDocCard,
                  {
                    backgroundColor: isDark ? colors.surfaceElevated : '#F1F5F9',
                    borderColor: colors.border,
                  },
                ]}
              >
                <Feather
                  name={doc.mime_type.startsWith('image/') ? 'image' : 'file-text'}
                  size={20}
                  color={colors.primary}
                />
                <Text style={[styles.existingDocTitle, { color: colors.text }]} numberOfLines={1}>
                  {doc.title}
                </Text>
                <Text style={[styles.existingDocCat, { color: colors.textTertiary }]}>
                  {doc.category}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>
      )}
    </>
  );
};

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: Spacing.md,
    marginBottom: Spacing.xs,
  },
  sectionLabel: {
    ...Typography.caption,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  detachBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  detachBtnText: {
    ...Typography.caption,
    fontWeight: '600',
  },
  attachedCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: Spacing.sm,
    borderRadius: Radius.md,
    borderWidth: 1,
    gap: Spacing.sm,
  },
  thumbnail: {
    width: 48,
    height: 48,
    borderRadius: Radius.sm,
  },
  pdfThumb: {
    width: 48,
    height: 48,
    borderRadius: Radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  meta: {
    flex: 1,
  },
  title: {
    ...Typography.bodyBold,
  },
  sub: {
    ...Typography.tiny,
    marginTop: 2,
  },
  actionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.xs,
  },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: Radius.md,
    borderWidth: 1,
  },
  actionText: {
    ...Typography.caption,
    fontWeight: '600',
  },
  existingDocsBox: {
    marginTop: Spacing.sm,
    padding: Spacing.sm,
    borderRadius: Radius.md,
    borderWidth: 1,
  },
  existingDocsHeader: {
    ...Typography.caption,
    fontWeight: '600',
    marginBottom: Spacing.xs,
  },
  existingDocCard: {
    width: 110,
    padding: Spacing.sm,
    borderRadius: Radius.sm,
    borderWidth: 1,
    alignItems: 'center',
    gap: 4,
  },
  existingDocTitle: {
    ...Typography.caption,
    fontWeight: '600',
  },
  existingDocCat: {
    ...Typography.tiny,
  },
});
