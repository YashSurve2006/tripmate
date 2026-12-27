import React, { useEffect, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import Constants from 'expo-constants';
import { LinearGradient } from 'expo-linear-gradient';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { useRouter } from 'expo-router';
import { Feather, Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { Avatar } from '../../src/components/ui/Avatar';
import { Badge } from '../../src/components/ui/Badge';
import { Button } from '../../src/components/ui/Button';
import { ConfirmationDialog } from '../../src/components/ui/ConfirmationDialog';
import { GlassCard } from '../../src/components/ui/GlassCard';
import { FadeSlideIn } from '../../src/components/ui/Motion';
import { useAuth } from '../../src/context/AuthContext';
import { api } from '../../src/services/api';
import { NotificationCaptureService } from '../../src/services/ai';
import { ThemeMode, useTheme } from '../../src/theme/ThemeContext';
import { Radius, Shadows, Spacing, Typography } from '../../src/theme/tokens';

export default function ProfileScreen() {
  const router = useRouter();
  const { user, logout, updateProfile } = useAuth();
  const { colors, themeMode, setThemeMode, isDark } = useTheme();

  const [currencyPref, setCurrencyPref] = useState(user?.currencyPref || 'INR');
  const [logoutModalVisible, setLogoutModalVisible] = useState(false);

  // Edit Profile Modal state
  const [editModalVisible, setEditModalVisible] = useState(false);
  const [editName, setEditName] = useState(user?.name || '');
  const [editEmail, setEditEmail] = useState(user?.email || '');
  const [editUpiId, setEditUpiId] = useState(user?.upiId || '');
  const [savingProfile, setSavingProfile] = useState(false);
  const [backupBusy, setBackupBusy] = useState(false);
  const [notifOptIn, setNotifOptIn] = useState(false);
  const [notifPermGranted, setNotifPermGranted] = useState(false);

  const notifSupported = NotificationCaptureService.isSupported();

  const refreshNotifCaptureState = async () => {
    if (!notifSupported) return;
    const [opted, granted] = await Promise.all([
      NotificationCaptureService.isOptedIn(),
      NotificationCaptureService.isPermissionGranted(),
    ]);
    setNotifOptIn(opted);
    setNotifPermGranted(granted);
  };

  useEffect(() => {
    refreshNotifCaptureState();
  }, []);

  const handleToggleNotifCapture = async () => {
    const next = !notifOptIn;
    await NotificationCaptureService.setOptedIn(next);
    setNotifOptIn(next);
    if (next && !notifPermGranted) {
      Alert.alert(
        'Enable Notification Access',
        'To read bank & UPI debit alerts locally on your device, grant TripMate Notification Access in Android Settings.\n\nNo notification ever leaves your phone.',
        [
          { text: 'Later', style: 'cancel' },
          {
            text: 'Open Settings',
            onPress: () => {
              NotificationCaptureService.openSettings();
            },
          },
        ]
      );
    }
  };

  useEffect(() => {
    if (user?.currencyPref) {
      setCurrencyPref(user.currencyPref);
    }
  }, [user?.currencyPref]);

  const openEditProfile = () => {
    setEditName(user?.name || '');
    setEditEmail(user?.email || '');
    setEditUpiId(user?.upiId || '');
    setEditModalVisible(true);
  };

  const handleSaveProfile = async () => {
    if (!editName.trim()) {
      Alert.alert('Validation', 'Please enter your name.');
      return;
    }
    setSavingProfile(true);
    try {
      await updateProfile({
        name: editName.trim(),
        email: editEmail.trim() || user?.email || 'user@tripmate.app',
        upiId: editUpiId.trim() || null,
      });
      setEditModalVisible(false);
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Failed to update profile.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleCurrencyChange = async (curr: string) => {
    setCurrencyPref(curr);
    try {
      await updateProfile({ currencyPref: curr });
    } catch (err: any) {
      setCurrencyPref(user?.currencyPref || 'INR');
      Alert.alert('Error', err?.message || 'Failed to save currency preference.');
    }
  };

  const handleExportBackup = async () => {
    if (backupBusy) return;
    setBackupBusy(true);
    try {
      const snapshot = await api.exportBackupData();
      const dateStr = new Date().toISOString().split('T')[0];
      const filename = `TripMate_Backup_${dateStr}.json`;
      const jsonStr = JSON.stringify(snapshot, null, 2);

      if (Platform.OS === 'web') {
        const blob = new Blob([jsonStr], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = filename;
        link.click();
        URL.revokeObjectURL(url);
        Alert.alert('Backup Downloaded', `Saved ${filename}.`);
        return;
      }

      const uri = `${FileSystem.cacheDirectory}${filename}`;
      await FileSystem.writeAsStringAsync(uri, jsonStr, {
        encoding: FileSystem.EncodingType.UTF8,
      });
      const canShare = await Sharing.isAvailableAsync();
      if (canShare) {
        await Sharing.shareAsync(uri, {
          mimeType: 'application/json',
          dialogTitle: 'Save TripMate Backup',
        });
      } else {
        Alert.alert('Backup Created', `Saved to ${uri}`);
      }
    } catch (err: any) {
      Alert.alert('Backup Failed', err?.message || 'Could not export backup.');
    } finally {
      setBackupBusy(false);
    }
  };

  const handleRestoreBackup = async () => {
    if (backupBusy) return;
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: ['application/json', 'text/plain', '*/*'],
        copyToCacheDirectory: true,
      });
      if (res.canceled || !res.assets?.[0]?.uri) return;

      const fileUri = res.assets[0].uri;
      const raw = await FileSystem.readAsStringAsync(fileUri, {
        encoding: FileSystem.EncodingType.UTF8,
      });
      const parsed = JSON.parse(raw);
      if (parsed?.app !== 'TripMate' || !parsed?.tables) {
        Alert.alert('Invalid Backup', 'Selected file is not a valid TripMate JSON backup.');
        return;
      }

      const groupCount = parsed.counts?.groups ?? parsed.tables.groups?.length ?? 0;
      const expenseCount = parsed.counts?.expenses ?? parsed.tables.expenses?.length ?? 0;

      Alert.alert(
        'Restore Backup?',
        `Merge ${groupCount} group(s) and ${expenseCount} expense(s) into your device database?\n\nExisting unrelated data will NOT be deleted.`,
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Restore',
            onPress: async () => {
              setBackupBusy(true);
              try {
                const result = await api.restoreBackupData(parsed);
                Alert.alert(
                  'Backup Restored',
                  `Successfully restored/merged ${result.restoredRecords} record(s).`
                );
              } catch (err: any) {
                Alert.alert('Restore Failed', err?.message || 'Could not restore backup.');
              } finally {
                setBackupBusy(false);
              }
            },
          },
        ]
      );
    } catch (err: any) {
      Alert.alert('Restore Failed', err?.message || 'Could not read selected backup file.');
    }
  };

  const handleLogout = async () => {
    setLogoutModalVisible(false);
    await logout();
    router.replace('/welcome');
  };

  const appVersion = Constants.expoConfig?.version || '1.2.0';

  const themeOptions: Array<{ id: ThemeMode; label: string; icon: keyof typeof Ionicons.glyphMap }> = [
    { id: 'light', label: 'Light', icon: 'sunny-outline' },
    { id: 'dark', label: 'Dark', icon: 'moon-outline' },
    { id: 'system', label: 'System', icon: 'phone-portrait-outline' },
  ];

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      {/* Header */}
      <View style={[styles.header, { backgroundColor: colors.surface, borderBottomColor: colors.borderLight }]}>
        <Text style={[styles.title, { color: colors.text }]}>Account & Settings</Text>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent}>
        {/* Gradient User Profile Hero Card */}
        <FadeSlideIn delay={30}>
        <LinearGradient
          colors={isDark ? ['#2563EB', '#3B5BDB'] : ['#7C3AED', '#4F46E5']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.profileCard}
        >
          <View style={styles.avatarRing}>
            <Avatar name={user?.name || 'User'} size="lg" />
          </View>
          <View style={styles.profileInfo}>
            <Text style={styles.userName}>{user?.name || 'TripMate Explorer'}</Text>
            <Text style={styles.userEmail}>{user?.email || 'user@tripmate.app'}</Text>
            {user?.upiId ? (
              <View style={styles.upiBadge}>
                <MaterialCommunityIcons name="bank-transfer" size={14} color="#6EE7B7" />
                <Text style={styles.upiText}>UPI: {user.upiId}</Text>
              </View>
            ) : (
              <TouchableOpacity onPress={openEditProfile} style={styles.upiBadge}>
                <Feather name="plus-circle" size={12} color="rgba(255,255,255,0.9)" />
                <Text style={styles.upiText}>Add UPI ID for quick pay</Text>
              </TouchableOpacity>
            )}
          </View>
          <TouchableOpacity
            activeOpacity={0.75}
            onPress={openEditProfile}
            style={styles.editProfileBtn}
            accessibilityLabel="Edit profile"
          >
            <Feather name="edit-2" size={16} color="#FFFFFF" />
          </TouchableOpacity>
        </LinearGradient>
        </FadeSlideIn>

        {/* Theme Settings Selector */}
        <Text style={[styles.sectionHeader, { color: colors.textMuted }]}>Appearance & Theme</Text>
        <FadeSlideIn delay={80}>
        <GlassCard style={styles.card}>
          <View style={styles.themeHeaderRow}>
            <View style={styles.prefLeft}>
              <Ionicons
                name={isDark ? 'moon' : 'sunny'}
                size={20}
                color={colors.primary}
              />
              <View style={{ marginLeft: Spacing.sm }}>
                <Text style={[styles.prefLabel, { color: colors.text }]}>Theme Mode</Text>
                <Text style={[styles.prefSub, { color: colors.textMuted }]}>
                  {themeMode === 'system'
                    ? `Following Device System (${isDark ? 'Dark' : 'Light'})`
                    : themeMode === 'dark'
                    ? 'Permanent Dark Mode'
                    : 'Permanent Light Mode'}
                </Text>
              </View>
            </View>
          </View>

          {/* 3 Theme Segmented Buttons */}
          <View style={[styles.themeSegmentContainer, { backgroundColor: colors.surfaceAlt }]}>
            {themeOptions.map((opt) => {
              const active = themeMode === opt.id;
              return (
                <TouchableOpacity
                  key={opt.id}
                  activeOpacity={0.8}
                  onPress={() => setThemeMode(opt.id)}
                  style={[
                    styles.themeSegmentBtn,
                    active && {
                      backgroundColor: colors.surface,
                      ...Shadows.sm,
                    },
                  ]}
                >
                  <Ionicons
                    name={opt.icon}
                    size={16}
                    color={active ? colors.primary : colors.textMuted}
                  />
                  <Text
                    style={[
                      styles.themeSegmentText,
                      {
                        color: active ? colors.primary : colors.textMuted,
                        fontWeight: active ? '700' : '600',
                      },
                    ]}
                  >
                    {opt.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </GlassCard>
        </FadeSlideIn>

        {/* Offline Engine Status */}
        <Text style={[styles.sectionHeader, { color: colors.textMuted }]}>Local Persistence & Storage</Text>
        <FadeSlideIn delay={140}>
        <GlassCard style={styles.card}>
          <View style={styles.statusRow}>
            <View style={styles.statusLeft}>
              <View style={[styles.statusIndicator, { backgroundColor: colors.positive }]} />
              <View>
                <Text style={[styles.cardLabel, { color: colors.text }]}>SQLite Device Database</Text>
                <Text style={[styles.cardSub, { color: colors.textMuted }]}>
                  Active & Persistent on device • Zero server dependency
                </Text>
              </View>
            </View>
            <Badge label="100% Offline" variant="positive" size="sm" />
          </View>
          <View style={[styles.backupActionsRow, { borderTopColor: colors.borderLight }]}>
            <Button
              title={backupBusy ? 'Working...' : 'Export Backup'}
              size="sm"
              variant="outline"
              disabled={backupBusy}
              leftIcon={<Feather name="download" size={14} color={colors.primary} />}
              onPress={handleExportBackup}
              style={{ flex: 1 }}
            />
            <Button
              title="Restore JSON"
              size="sm"
              variant="outline"
              disabled={backupBusy}
              leftIcon={<Feather name="upload" size={14} color={colors.primary} />}
              onPress={handleRestoreBackup}
              style={{ flex: 1 }}
            />
          </View>
        </GlassCard>
        </FadeSlideIn>

        {/* Local AI: Opt-In UPI Notification Auto-Capture */}
        <Text style={[styles.sectionHeader, { color: colors.textMuted }]}>On-Device Smart Features</Text>
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.borderLight }]}>
          <View style={styles.statusRow}>
            <View style={styles.statusLeft}>
              <View style={[styles.statusIndicator, { backgroundColor: notifOptIn && notifPermGranted ? colors.positive : colors.textMuted }]} />
              <View style={{ flex: 1 }}>
                <Text style={[styles.cardLabel, { color: colors.text }]}>UPI Notification Auto-Capture</Text>
                <Text style={[styles.cardSub, { color: colors.textMuted }]}>
                  Opt-in • Detects bank/UPI debits locally (never leaves device)
                </Text>
              </View>
            </View>
            <Badge
              label={!notifSupported ? 'Android' : notifOptIn && notifPermGranted ? 'Active' : notifOptIn ? 'Needs Access' : 'Off'}
              variant={notifOptIn && notifPermGranted ? 'positive' : 'neutral'}
              size="sm"
            />
          </View>
          {notifSupported ? (
            <View style={[styles.backupActionsRow, { borderTopColor: colors.borderLight }]}>
              <Button
                title={notifOptIn ? 'Disable Capture' : 'Enable Opt-In'}
                size="sm"
                variant={notifOptIn ? 'outline' : 'primary'}
                leftIcon={<Feather name={notifOptIn ? 'bell-off' : 'bell'} size={14} color={notifOptIn ? colors.primary : '#FFFFFF'} />}
                onPress={handleToggleNotifCapture}
                style={{ flex: 1 }}
              />
              <Button
                title="OS Access"
                size="sm"
                variant="outline"
                leftIcon={<Feather name="settings" size={14} color={colors.primary} />}
                onPress={async () => {
                  await NotificationCaptureService.openSettings();
                  setTimeout(refreshNotifCaptureState, 1200);
                }}
                style={{ flex: 1 }}
              />
            </View>
          ) : null}
        </View>

        {/* Currency Preferences */}
        <Text style={[styles.sectionHeader, { color: colors.textMuted }]}>Currency Preferences</Text>
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.borderLight }]}>
          <View style={styles.prefRow}>
            <View style={styles.prefLeft}>
              <Feather name="globe" size={18} color={colors.primary} />
              <Text style={[styles.prefLabel, { color: colors.text }]}>Base Currency</Text>
            </View>
            <View style={[styles.currencyToggle, { backgroundColor: colors.surfaceAlt }]}>
              {['INR', 'USD', 'EUR'].map((curr) => (
                <TouchableOpacity
                  key={curr}
                  onPress={() => handleCurrencyChange(curr)}
                  style={[
                    styles.currBtn,
                    currencyPref === curr && { backgroundColor: colors.primary },
                  ]}
                >
                  <Text
                    style={[
                      styles.currBtnText,
                      {
                        color: currencyPref === curr ? '#FFFFFF' : colors.textMuted,
                        fontWeight: currencyPref === curr ? '700' : '600',
                      },
                    ]}
                  >
                    {curr}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        </View>

        {/* About App */}
        <Text style={[styles.sectionHeader, { color: colors.textMuted }]}>About TripMate</Text>
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.borderLight }]}>
          <View style={[styles.infoRow, { borderBottomColor: colors.borderLight }]}>
            <Text style={[styles.infoKey, { color: colors.textMuted }]}>Version</Text>
            <Text style={[styles.infoValue, { color: colors.text }]}>{appVersion}</Text>
          </View>
          <View style={[styles.infoRow, { borderBottomColor: colors.borderLight }]}>
            <Text style={[styles.infoKey, { color: colors.textMuted }]}>Bill & Document Manager</Text>
            <Text style={[styles.infoValue, { color: colors.text }]}>Group-Isolated Repository</Text>
          </View>
          <View style={[styles.infoRow, { borderBottomWidth: 0 }]}>
            <Text style={[styles.infoKey, { color: colors.textMuted }]}>Financial Arithmetic</Text>
            <Text style={[styles.infoValue, { color: colors.text }]}>Integer Minor Units (Paise)</Text>
          </View>
        </View>

        {/* Sign Out Button */}
        <Button
          title="Sign Out"
          size="lg"
          variant="danger"
          leftIcon={<Feather name="log-out" size={18} color="#FFFFFF" />}
          onPress={() => setLogoutModalVisible(true)}
          style={styles.logoutBtn}
        />
      </ScrollView>

      {/* Edit Profile Modal */}
      <Modal
        visible={editModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setEditModalVisible(false)}
      >
        <KeyboardAvoidingView
          style={styles.modalOverlay}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <Pressable style={styles.modalBackdrop} onPress={() => setEditModalVisible(false)} />
          <View style={[styles.modalSheet, { backgroundColor: colors.modalBg, borderColor: colors.borderLight }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>Edit Profile</Text>
              <TouchableOpacity onPress={() => setEditModalVisible(false)} style={styles.modalCloseBtn}>
                <Feather name="x" size={20} color={colors.textMuted} />
              </TouchableOpacity>
            </View>

            <Text style={[styles.inputLabel, { color: colors.textSecondary }]}>Full Name *</Text>
            <TextInput
              value={editName}
              onChangeText={setEditName}
              placeholder="Your name"
              placeholderTextColor={colors.placeholder}
              style={[styles.modalInput, { color: colors.text, backgroundColor: colors.inputBg, borderColor: colors.inputBorder }]}
            />

            <Text style={[styles.inputLabel, { color: colors.textSecondary }]}>Email</Text>
            <TextInput
              value={editEmail}
              onChangeText={setEditEmail}
              placeholder="you@example.com"
              placeholderTextColor={colors.placeholder}
              keyboardType="email-address"
              autoCapitalize="none"
              style={[styles.modalInput, { color: colors.text, backgroundColor: colors.inputBg, borderColor: colors.inputBorder }]}
            />

            <Text style={[styles.inputLabel, { color: colors.textSecondary }]}>UPI ID (Optional)</Text>
            <TextInput
              value={editUpiId}
              onChangeText={setEditUpiId}
              placeholder="yourname@okaxis"
              placeholderTextColor={colors.placeholder}
              autoCapitalize="none"
              style={[styles.modalInput, { color: colors.text, backgroundColor: colors.inputBg, borderColor: colors.inputBorder }]}
            />

            <View style={styles.modalActions}>
              <Button
                title="Cancel"
                variant="outline"
                onPress={() => setEditModalVisible(false)}
                style={{ flex: 1 }}
              />
              <Button
                title={savingProfile ? 'Saving...' : 'Save'}
                onPress={handleSaveProfile}
                disabled={savingProfile}
                style={{ flex: 1 }}
              />
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Logout Confirmation */}
      <ConfirmationDialog
        visible={logoutModalVisible}
        title="Sign Out"
        message="This only signs out the current session. All your offline groups, expenses, settlements, and receipts stay safely stored on this device."
        confirmText="Sign Out"
        isDestructive
        onConfirm={handleLogout}
        onCancel={() => setLogoutModalVisible(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    paddingHorizontal: Spacing.lg,
    paddingTop: 54,
    paddingBottom: Spacing.md,
    borderBottomWidth: 1,
  },
  title: {
    ...Typography.h1,
  },
  scrollContent: {
    padding: Spacing.lg,
    paddingBottom: 110,
  },
  profileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: Radius.xl,
    padding: Spacing.lg,
    marginBottom: Spacing.lg,
    ...Shadows.lg,
  },
  avatarRing: {
    padding: 3,
    borderRadius: 999,
    backgroundColor: 'rgba(255, 255, 255, 0.28)',
  },
  profileInfo: {
    marginLeft: Spacing.md,
    flex: 1,
  },
  userName: {
    ...Typography.h2,
    color: '#FFFFFF',
  },
  userEmail: {
    ...Typography.caption,
    color: 'rgba(255, 255, 255, 0.82)',
    marginTop: 2,
  },
  upiBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 4,
    paddingHorizontal: 9,
    borderRadius: Radius.full,
    alignSelf: 'flex-start',
    marginTop: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
  },
  upiText: {
    ...Typography.tiny,
    color: '#FFFFFF',
    fontWeight: '700',
  },
  sectionHeader: {
    ...Typography.caption,
    fontWeight: '700',
    marginBottom: Spacing.xs + 2,
    marginTop: Spacing.sm,
    textTransform: 'uppercase',
  },
  card: {
    borderRadius: Radius.lg,
    padding: Spacing.md,
    marginBottom: Spacing.md,
    borderWidth: 1,
    ...Shadows.sm,
  },
  themeHeaderRow: {
    marginBottom: Spacing.md,
  },
  prefLeft: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  prefLabel: {
    ...Typography.bodyBold,
  },
  prefSub: {
    ...Typography.caption,
    marginTop: 1,
  },
  themeSegmentContainer: {
    flexDirection: 'row',
    borderRadius: Radius.md,
    padding: 3,
  },
  themeSegmentBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 8,
    borderRadius: Radius.sm,
  },
  themeSegmentText: {
    ...Typography.caption,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  statusLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    flex: 1,
    marginRight: Spacing.sm,
  },
  statusIndicator: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  cardLabel: {
    ...Typography.bodyBold,
  },
  cardSub: {
    ...Typography.caption,
    marginTop: 1,
  },
  backupActionsRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
    marginTop: Spacing.md,
    paddingTop: Spacing.md,
    borderTopWidth: 1,
  },
  prefRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: Spacing.xs,
  },
  currencyToggle: {
    flexDirection: 'row',
    borderRadius: Radius.sm,
    padding: 2,
  },
  currBtn: {
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: Radius.xs,
  },
  currBtnText: {
    ...Typography.tiny,
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: Spacing.sm,
    borderBottomWidth: 1,
  },
  infoKey: {
    ...Typography.body,
  },
  infoValue: {
    ...Typography.bodyBold,
  },
  logoutBtn: {
    marginTop: Spacing.md,
  },
  editProfileBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: Spacing.sm,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.25)',
  },
  modalOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  modalBackdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(0,0,0,0.5)',
  },
  modalSheet: {
    borderTopLeftRadius: Radius.xl,
    borderTopRightRadius: Radius.xl,
    borderWidth: 1,
    padding: Spacing.lg,
    paddingBottom: Spacing.xl,
    ...Shadows.lg,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.md,
  },
  modalTitle: {
    ...Typography.h2,
  },
  modalCloseBtn: {
    padding: 6,
  },
  inputLabel: {
    ...Typography.caption,
    fontWeight: '700',
    marginTop: Spacing.sm,
    marginBottom: 6,
  },
  modalInput: {
    borderWidth: 1,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: 12,
    ...Typography.bodyLarge,
  },
  modalActions: {
    flexDirection: 'row',
    gap: Spacing.sm,
    marginTop: Spacing.lg,
  },
});
