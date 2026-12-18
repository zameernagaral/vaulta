import { router, usePreventRemove } from 'expo-router';
import { type PropsWithChildren, type ReactNode, useState } from 'react';
import {
  Alert,
  Keyboard,
  PanResponder,
  ScrollView,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';

import { radius, space, type, useColors } from '../theme/tokens';
import { AppButton, ScreenShell } from './kit';

export function BottomSheet({
  title,
  children,
  footer,
  dirty = false,
  expanded = false,
}: PropsWithChildren<{ title: string; footer?: ReactNode; expanded?: boolean; dirty?: boolean }>) {
  const c = useColors();
  const { height, fontScale } = useWindowDimensions();
  const [full, setFull] = useState(expanded);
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
    <ScreenShell sheet>
      <View
        style={{
          height: full || height / fontScale < 500 ? '100%' : '72%',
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
          style={{ flex: 1 }}
          keyboardDismissMode="on-drag"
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
            <AppButton
              label="Close"
              onPress={() => {
                Keyboard.dismiss();
                if (router.canGoBack()) router.back();
                else router.replace('/(tabs)/records');
              }}
            />
          </View>
          <Text accessibilityRole="header" style={[type.title, { color: c.ink }]}>
            {title}
          </Text>
          {children}
        </ScrollView>
        {footer}
      </View>
    </ScreenShell>
  );
}
