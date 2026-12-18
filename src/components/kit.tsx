import { Component, type PropsWithChildren, type ReactNode, useState } from 'react';
import {
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  type TextInputProps,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import * as Haptics from 'expo-haptics';
import { reportError } from '../services/monitoring';
import { palettes, radius, space, type, useColors } from '../theme/tokens';

export function ScreenShell({
  children,
  tab = false,
  sheet = false,
}: PropsWithChildren<{ tab?: boolean; sheet?: boolean }>) {
  const c = useColors();
  return (
    <SafeAreaView
      accessibilityViewIsModal={sheet}
      edges={tab ? ['top', 'left', 'right'] : undefined}
      style={{
        flex: 1,
        backgroundColor: sheet ? '#00000066' : c.canvas,
        paddingHorizontal: sheet ? 0 : space.gutter,
      }}
    >
      <StatusBar style={c === palettes.dark ? 'light' : 'dark'} />
      <KeyboardAvoidingView
        behavior="padding"
        style={{ flex: 1, justifyContent: sheet ? 'flex-end' : 'flex-start' }}
      >
        {children}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

type Action = {
  label: string;
  hintLabel?: string;
  onPress: () => void;
  disabled?: boolean;
  icon?: ReactNode;
  fab?: boolean;
  silent?: boolean;
};
export function AppButton({ label, onPress, disabled, icon, fab, silent, hintLabel }: Action) {
  const c = useColors();
  const size = fab ? 56 : 48;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={hintLabel ?? label}
      disabled={disabled}
      accessibilityState={{ disabled: !!disabled }}
      onPress={() => {
        if (!silent) void Haptics.selectionAsync().catch(() => {});
        onPress();
      }}
      style={({ pressed }) => ({
        minHeight: size,
        maxWidth: '100%',
        minWidth: size,
        paddingHorizontal: icon ? 0 : 16,
        paddingVertical: 8,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: fab ? 28 : radius.control,
        backgroundColor: fab ? c.champagne : pressed ? c.metal : c.raised,
        borderWidth: icon ? 0 : 1,
        borderColor: pressed ? c.champagne : c.edge,
        transform: [{ scale: pressed ? 0.97 : 1 }],
      })}
    >
      {icon ?? (
        <Text
          style={[
            type.body,
            { textAlign: 'center', color: disabled ? c.secondary : c.ink, fontWeight: '600' },
          ]}
        >
          {label}
        </Text>
      )}
    </Pressable>
  );
}

export function AppCard({ children }: PropsWithChildren) {
  const c = useColors();
  return (
    <View
      style={{
        backgroundColor: c.metal,
        borderRadius: radius.card,
        padding: space.gutter,
        gap: space.gap,
        borderTopWidth: 1,
        borderColor: c.edge,
      }}
    >
      {children}
    </View>
  );
}

export function AppInput({
  label,
  error,
  style,
  ...props
}: TextInputProps & { label: string; error?: string }) {
  const c = useColors();
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ gap: 8 }}>
      <Text style={[type.hint, { color: c.secondary }]}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={c.secondary}
        {...props}
        onFocus={(e) => {
          setFocused(true);
          props.onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          props.onBlur?.(e);
        }}
        style={[
          type.body,
          {
            color: c.ink,
            minHeight: 48,
            paddingHorizontal: 16,
            borderWidth: 1,
            borderRadius: radius.control,
            borderColor: error ? c.coral : focused ? c.champagne : c.edge,
          },
          style,
        ]}
      />
      {error && (
        <Text accessibilityRole="alert" style={[type.hint, { color: c.coral }]}>
          {error}
        </Text>
      )}
    </View>
  );
}

export function EmptyState({
  title,
  message,
  action,
}: {
  title: string;
  message: string;
  action?: Action;
}) {
  const c = useColors();
  return (
    <AppCard>
      <Text accessibilityRole="header" style={[type.section, { color: c.ink }]}>
        {title}
      </Text>
      <Text style={[type.body, { color: c.secondary }]}>{message}</Text>
      {action && <AppButton {...action} />}
    </AppCard>
  );
}

export class ErrorBoundary extends Component<PropsWithChildren> {
  state = { failed: false };
  componentDidCatch(error: Error) {
    reportError(error);
  }
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <ScreenShell>
        <ScrollView>
          <EmptyState
            title="Couldn’t open Vaulta"
            message="Try opening this screen again."
            action={{ label: 'Retry', onPress: () => this.setState({ failed: false }) }}
          />
        </ScrollView>
      </ScreenShell>
    );
  }
}
