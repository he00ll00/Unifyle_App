import { Ionicons } from '@expo/vector-icons';
import Constants from 'expo-constants';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Avatar } from '@/components/Avatar';
import { AuthField } from '@/components/auth';
import { BottomSheet } from '@/components/bits';
import { Group, Row, SectionTitle } from '@/components/lists';
import { useToast } from '@/components/sheets';
import { Text } from '@/components/Text';
import { Button, Chip } from '@/components/ui';
import { api, errorText, MB, toUpload } from '@/lib/api';
import { useStore } from '@/store/AppStore';
import { colors, shadow } from '@/theme';

/**
 * Profile: who you are at the top, then your account, your preferences and support, as grouped lists.
 * Settings and Help are their own screens; editing your details and password open as sheets.
 */
export function ProfileView() {
  const { online, avatarUri, user, profile, pendingCheckIns, setAvatar, updateProfile, signOut } = useStore();
  const [sheet, setSheet] = useState<'profile' | 'password' | 'photo' | null>(null);
  const [busy, setBusy] = useState(false);
  // user (name, contact) and participant_profile (sex, birth date, province, municipality)
  const [form, setForm] = useState({ firstName: '', middleName: '', lastName: '', contact: '', sex: '', birthDate: '', province: '', municipality: '' });
  const [formError, setFormError] = useState<string | null>(null);
  const [pw, setPw] = useState({ current: '', next: '', again: '' });
  const [pwError, setPwError] = useState<string | null>(null);
  const { notify, toast } = useToast();
  const version = Constants.expoConfig?.version ?? '1.0.0';
  const name = user?.name ?? '';

  // the edit sheet starts from what the server has
  const openEdit = () => {
    if (!user) return;
    setFormError(null);
    setForm({
      firstName: user.firstName, middleName: user.middleName, lastName: user.lastName, contact: user.contact,
      sex: profile?.sex ?? '', birthDate: profile?.birthDate ?? '', province: profile?.province ?? '', municipality: profile?.municipality ?? '',
    });
    setSheet('profile');
  };

  const done = (message: string) => {
    setSheet(null);
    notify(message);
  };

  // Picks a square photo from the library or the camera and uploads it as the profile photo.
  const pick = async (from: 'library' | 'camera') => {
    try {
      if (from === 'camera') {
        const ok = await ImagePicker.requestCameraPermissionsAsync();
        if (!ok.granted) return done('Allow camera access to take a photo');
      }
      const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.6, base64: true };
      const result = from === 'camera' ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
      const a = result.canceled ? undefined : result.assets[0];
      if (!a) return setSheet(null);
      if (a.fileSize && a.fileSize > 5 * MB) return done('That photo is too big. Choose one under 5 MB.');
      setSheet(null);
      setBusy(true);
      const ext = (a.mimeType ?? 'image/jpeg').includes('png') ? 'png' : 'jpg';
      await setAvatar(await toUpload(a.uri, a.fileName ?? `profile.${ext}`, a.mimeType ?? 'image/jpeg', a.base64));
      notify('Profile photo updated');
    } catch (e) {
      notify(errorText(e, 'Could not update your photo'));
    } finally {
      setBusy(false);
    }
  };

  const removePhoto = async () => {
    setSheet(null);
    try {
      await setAvatar(null);
      notify('Photo removed');
    } catch (e) {
      notify(errorText(e));
    }
  };

  const saveProfile = async () => {
    if (!form.firstName.trim() || !form.lastName.trim()) return setFormError('Enter your first and last name.');
    if (form.birthDate && !/^\d{4}-\d{2}-\d{2}$/.test(form.birthDate)) return setFormError('Write the birth date as YYYY-MM-DD, e.g. 1990-03-14.');
    setBusy(true);
    try {
      await updateProfile({
        firstName: form.firstName.trim(), middleName: form.middleName.trim(), lastName: form.lastName.trim(), contact: form.contact.trim(),
        sex: form.sex, birthDate: form.birthDate, province: form.province.trim(), municipality: form.municipality.trim(),
      });
      done('Profile updated');
    } catch (e) {
      setFormError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const changePassword = async () => {
    if (!pw.current || !pw.next) return setPwError('Fill in your current and new password.');
    if (pw.next.length < 8) return setPwError('Use at least 8 characters for the new password.');
    if (pw.next !== pw.again) return setPwError('The two new passwords don’t match.');
    setBusy(true);
    try {
      await api.post('/api/users/change-password', { current: pw.current, next: pw.next });
      setPw({ current: '', next: '', again: '' });
      setPwError(null);
      done('Password updated');
    } catch (e) {
      setPwError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const leave = async () => {
    await signOut();
    router.replace('/login');
  };

  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={s.page} showsVerticalScrollIndicator={false}>
        {/* Who you are: the photo, centered, with a camera button to change it */}
        <View style={s.who}>
          <Pressable accessibilityRole="button" accessibilityLabel="Change profile photo" onPress={() => setSheet('photo')} style={s.photoWrap}>
            <Avatar name={name} size={104} />
            <View style={s.camera}>
              <Ionicons name="camera" size={16} color="#fff" />
            </View>
          </Pressable>
          <Text style={s.name}>{name}</Text>
          <Text style={s.email} numberOfLines={1}>
            {user?.email ?? ''}
          </Text>
          <View style={s.status}>
            <View style={[s.dot, { backgroundColor: online ? colors.success : colors.warn }]} />
            <Text style={s.statusText}>
              {busy ? 'Saving…' : online ? (pendingCheckIns ? `Online · sending ${pendingCheckIns} check-in${pendingCheckIns === 1 ? '' : 's'}` : 'Online · all saved') : `Offline${pendingCheckIns ? ` · ${pendingCheckIns} waiting to sync` : ''}`}
            </Text>
          </View>
        </View>

        <SectionTitle>Account</SectionTitle>
        <Group>
          <Row icon="person-outline" label="Manage Profile" onPress={openEdit} />
          <Row icon="lock-closed-outline" label="Password & Security" onPress={() => setSheet('password')} />
          <Row icon="ribbon-outline" label="My certificates" onPress={() => router.push('/certificates')} />
        </Group>

        <SectionTitle>Preferences</SectionTitle>
        <Group>
          <Row icon="settings-outline" label="Settings" onPress={() => router.push('/settings')} />
        </Group>

        <SectionTitle>Support</SectionTitle>
        <Group>
          <Row icon="help-circle-outline" label="Help center" onPress={() => router.push('/help')} />
          <Row icon="information-circle-outline" label="About UniFyle" value={`Version ${version}`} />
        </Group>

        <Group>
          <Row icon="log-out-outline" label="Sign out" danger onPress={leave} />
        </Group>
      </ScrollView>

      <BottomSheet visible={sheet === 'photo'} onClose={() => setSheet(null)} title="Profile photo">
        <View style={{ gap: 4 }}>
          <Row icon="images-outline" label="Choose from library" onPress={() => pick('library')} />
          {Platform.OS !== 'web' && <Row icon="camera-outline" label="Take a photo" onPress={() => pick('camera')} />}
          {avatarUri ? <Row icon="trash-outline" label="Remove photo" danger onPress={removePhoto} /> : null}
        </View>
      </BottomSheet>

      <BottomSheet visible={sheet === 'profile'} onClose={() => setSheet(null)} title="Manage Profile">
        <ScrollView style={{ maxHeight: 440 }} contentContainerStyle={{ gap: 16, paddingBottom: 8 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <AuthField label="First name" value={form.firstName} onChangeText={(v) => setForm((f) => ({ ...f, firstName: v }))} autoCapitalize="words" />
          <AuthField label="Middle name" optional value={form.middleName} onChangeText={(v) => setForm((f) => ({ ...f, middleName: v }))} autoCapitalize="words" />
          <AuthField label="Last name" value={form.lastName} onChangeText={(v) => setForm((f) => ({ ...f, lastName: v }))} autoCapitalize="words" />
          <AuthField label="Mobile number" optional value={form.contact} onChangeText={(v) => setForm((f) => ({ ...f, contact: v }))} keyboardType="phone-pad" />
          <View style={{ gap: 8 }}>
            <Text style={s.groupLabel}>Sex</Text>
            <View style={s.sexRow}>
              {['Male', 'Female', 'Prefer not to say'].map((o) => (
                <Chip key={o} label={o} active={form.sex === o} onPress={() => setForm((f) => ({ ...f, sex: o }))} />
              ))}
            </View>
          </View>
          <AuthField label="Birth date (YYYY-MM-DD)" value={form.birthDate} onChangeText={(v) => setForm((f) => ({ ...f, birthDate: v }))} placeholder="1990-03-14" keyboardType="numbers-and-punctuation" />
          <AuthField label="Province" value={form.province} onChangeText={(v) => setForm((f) => ({ ...f, province: v }))} autoCapitalize="words" />
          <AuthField label="Municipality or city" value={form.municipality} onChangeText={(v) => setForm((f) => ({ ...f, municipality: v }))} autoCapitalize="words" />
          <Text style={s.hint}>Your email ({user?.email}) is your sign-in and can’t be changed here.</Text>
        </ScrollView>
        {formError ? <Text style={s.error}>{formError}</Text> : null}
        <Button label={busy ? 'Saving…' : 'Save changes'} size="lg" disabled={busy} onPress={saveProfile} />
      </BottomSheet>

      <BottomSheet visible={sheet === 'password'} onClose={() => setSheet(null)} title="Password & Security">
        <View style={{ gap: 16 }}>
          <AuthField label="Current password" secure autoCapitalize="none" value={pw.current} onChangeText={(v) => { setPw((p) => ({ ...p, current: v })); setPwError(null); }} />
          <AuthField label="New password" secure autoCapitalize="none" value={pw.next} onChangeText={(v) => { setPw((p) => ({ ...p, next: v })); setPwError(null); }} />
          <AuthField label="Type the new password again" secure autoCapitalize="none" value={pw.again} onChangeText={(v) => { setPw((p) => ({ ...p, again: v })); setPwError(null); }} />
          {pwError ? <Text style={s.error}>{pwError}</Text> : null}
          <Button label={busy ? 'Updating…' : 'Update password'} size="lg" disabled={busy} onPress={changePassword} />
        </View>
      </BottomSheet>
      {toast}
    </View>
  );
}

const s = StyleSheet.create({
  page: { padding: 16, gap: 12, paddingBottom: 40 },
  who: { alignItems: 'center', gap: 4, backgroundColor: colors.card, borderRadius: 16, paddingHorizontal: 16, paddingTop: 24, paddingBottom: 16, ...shadow },
  photoWrap: { marginBottom: 12 },
  camera: { position: 'absolute', right: 0, bottom: 0, width: 32, height: 32, borderRadius: 16, backgroundColor: colors.primary, borderWidth: 3, borderColor: colors.card, alignItems: 'center', justifyContent: 'center' },
  name: { fontSize: 20, fontWeight: '600', color: colors.text },
  email: { fontSize: 14, color: colors.muted },
  status: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  statusText: { fontSize: 13, color: colors.muted },
  groupLabel: { fontSize: 15, fontWeight: '600', color: colors.text },
  sexRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  hint: { fontSize: 13, color: colors.muted, lineHeight: 18 },
  error: { fontSize: 14, color: colors.danger, lineHeight: 20, marginBottom: 8 },
});
