import * as Clipboard from 'expo-clipboard';

/** Reads plain text from the system clipboard without requesting storage or SMS permissions. */
export async function readClipboardText(): Promise<string> {
  try {
    if (typeof Clipboard.hasStringAsync === 'function') {
      const has = await Clipboard.hasStringAsync();
      if (has === false) return '';
    }
    const text = await Clipboard.getStringAsync();
    return typeof text === 'string' ? text.slice(0, 1500) : '';
  } catch {
    return '';
  }
}
