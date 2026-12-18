import * as Clipboard from 'expo-clipboard';

/** Reads plain text from the system clipboard without requesting storage or SMS permissions. */
export async function readClipboardText(): Promise<string> {
  try {
    const text = await Clipboard.getStringAsync();
    return typeof text === 'string' ? text : '';
  } catch {
    return '';
  }
}
