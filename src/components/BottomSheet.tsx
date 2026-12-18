import { router, usePreventRemove } from 'expo-router';
import { type PropsWithChildren, type ReactNode, useState } from 'react';
import { Alert, KeyboardAvoidingView, PanResponder, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { radius, space, type, useColors } from '../theme/tokens';
import { AppButton } from './kit';

export function BottomSheet({
  title,
  children,
  footer,
  dirty = false,
}: PropsWithChildren<{ title: string; footer?: ReactNode; dirty?: boolean }>) {
  const c = useColors();
  const [full, setFull] = useState(false);
  const [discard, setDiscard] = useState(false);
  usePreventRemove(dirty && !discard, ({ repeat }) => {
    Alert.alert('Discard changes?', undefined, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Discard',
        style: 'destructive',
        onPress: () => {
          setDiscard(true);
          repeat();
        },
      },
    ]);
  });
  const [handle] = useState(() =>
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, gesture) => Math.abs(gesture.dy) > 8,
      onPanResponderRelease: (_, gesture) => setFull(gesture.dy < 0),
    }),
  );
  return (
    <SafeAreaView accessibilityViewIsModal style={{ flex: 1, backgroundColor: '#00000066' }}>
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1, justifyContent: 'flex-end' }}>
        <View
          style={{
            height: full ? '100%' : '72%',
            backgroundColor: c.raised,
            paddingHorizontal: space.gutter,
            paddingBottom: 16,
            borderTopLeftRadius: radius.sheet,
            borderTopRightRadius: radius.sheet,
          }}
        >
          <View
            {...handle.panHandlers}
            style={{ minHeight: 48, alignItems: 'center', justifyContent: 'center' }}
          >
            <View style={{ height: 4, width: 48, backgroundColor: c.edge, borderRadius: 2 }} />
          </View>
          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ gap: 16, paddingBottom: 16 }}
          >
            <View
              style={{
                flexDirection: 'row',
                flexWrap: 'wrap',
                gap: 8,
                justifyContent: 'space-between',
              }}
            >
              <AppButton label={full ? 'Collapse' : 'Expand'} onPress={() => setFull(!full)} />
              <AppButton label="Close" onPress={() => router.back()} />
            </View>
            <Text accessibilityRole="header" style={[type.title, { color: c.ink }]}>
              {title}
            </Text>
            {children}
          </ScrollView>
          {footer}
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
