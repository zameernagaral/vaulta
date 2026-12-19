import { router } from 'expo-router';
import { useState } from 'react';
import { Keyboard, ScrollView, Text } from 'react-native';
import { firebase } from '../services/firebase';
import { AppButton, AppInput, ScreenShell } from './kit';
import { type, useColors } from '../theme/tokens';

const actions = { signIn: 'Sign in', signUp: 'Create account', reset: 'Reset password' };
export function AuthForm({ mode }: { mode: keyof typeof actions }) {
  const c = useColors();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  async function submit() {
    if (busy) return;
    Keyboard.dismiss();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim()))
      return setMessage('Enter a valid email address.');
    if (mode === 'signUp') {
      if (password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password))
        return setMessage('Use at least 8 characters with a letter and a number.');
      if (password !== confirm) return setMessage('Passwords do not match.');
    }
    setBusy(true);
    setMessage('');
    try {
      const client = firebase();
      if (mode === 'reset') {
        await client.reset(email);
        setMessage('Check your inbox for a reset link.');
      } else await client[mode](email, password);
    } catch {
      setMessage('Check your email, password and connection. Try again.');
    } finally {
      setBusy(false);
      setPassword('');
      setConfirm('');
    }
  }
  return (
    <ScreenShell>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', gap: 16 }}
      >
        <Text style={[type.title, { color: c.champagne }]}>Vaulta</Text>
        {mode !== 'signIn' && (
          <Text accessibilityRole="header" style={[type.section, { color: c.ink }]}>
            {actions[mode]}
          </Text>
        )}
        <Text style={[type.body, { color: c.secondary }]}>
          Your private ledger, synced offline and on.
        </Text>
        <AppInput
          label="Email"
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          keyboardType="email-address"
        />
        {mode !== 'reset' && (
          <AppInput label="Password" value={password} secureTextEntry onChangeText={setPassword} />
        )}
        {mode === 'signUp' && (
          <AppInput
            label="Confirm password"
            value={confirm}
            secureTextEntry
            onChangeText={setConfirm}
          />
        )}
        {!!message && (
          <Text accessibilityRole="alert" style={{ color: c.ink }}>
            {message}
          </Text>
        )}
        <AppButton
          label={actions[mode]}
          disabled={
            busy ||
            !email.trim() ||
            (mode !== 'reset' && !password) ||
            (mode === 'signUp' && !confirm)
          }
          onPress={submit}
        />
        {mode === 'signIn' ? (
          <>
            <AppButton label={actions.signUp} onPress={() => router.push('/signup')} />
            <AppButton label={actions.reset} onPress={() => router.push('/reset')} />
          </>
        ) : (
          <AppButton label="Back" onPress={() => router.back()} />
        )}
      </ScrollView>
    </ScreenShell>
  );
}
