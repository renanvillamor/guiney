import { File, Paths } from 'expo-file-system';
import * as IntentLauncher from 'expo-intent-launcher';

/** Anything smaller than this is not Guiney, such as an error page saved by mistake. */
const MIN_BYTES = 5_000_000;
const FLAG_GRANT_READ_URI_PERMISSION = 1;

export interface UpdateDownload {
  /** The downloaded APK, or null if it was cancelled. */
  done: Promise<File | null>;
  cancel: () => void;
}

/** Downloads a release into the app's cache, reporting progress. */
export function downloadUpdate(
  url: string,
  onProgress: (received: number, total: number) => void,
): UpdateDownload {
  const target = new File(Paths.cache, 'Guiney-update.apk');
  if (target.exists) target.delete();
  const task = File.createDownloadTask(url, target, {
    onProgress: ({ bytesWritten, totalBytes }) => onProgress(bytesWritten, totalBytes),
  });
  let cancelled = false;
  const done = (async () => {
    const file = await task.downloadAsync();
    if (cancelled || !file) return null;
    if (file.size < MIN_BYTES) {
      file.delete();
      throw new Error('The download is not a Guiney app.');
    }
    return file;
  })();
  return {
    done,
    cancel: () => {
      cancelled = true;
      task.cancel();
      if (target.exists) target.delete();
    },
  };
}

/**
 * Hands the APK to Android's installer. Android then asks "Update this app?", and the first
 * time also asks to allow Guiney to install apps. Android refuses an APK signed with another
 * key, so a tampered download cannot replace Guiney.
 */
export async function installUpdate(file: File): Promise<void> {
  await IntentLauncher.startActivityAsync('android.intent.action.VIEW', {
    data: file.contentUri,
    type: 'application/vnd.android.package-archive',
    flags: FLAG_GRANT_READ_URI_PERMISSION,
  });
}
