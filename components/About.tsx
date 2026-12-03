import Constants from 'expo-constants';
import type { File } from 'expo-file-system';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Linking } from 'react-native';

import { isNewerVersion, latestRelease, type Release } from '@/lib/appUpdate';
import { downloadUpdate, installUpdate, type UpdateDownload } from '@/lib/installUpdate';
import { useColors } from '@/theme/ThemeProvider';

import { IconButton } from './Button';
import { Icon } from './Icon';
import { Card, InfoRow, LinkRow, Section } from './Screen';

type Update =
  | { state: 'idle' | 'checking' | 'current' | 'none' | 'failed' }
  | { state: 'available'; release: Release }
  | { state: 'downloading'; release: Release; received: number; total: number }
  | { state: 'ready'; release: Release; file: File };

const STATUS = {
  idle: 'Check for a newer version',
  checking: 'Checking for updates',
  current: "You're on the latest version",
  none: 'Nothing has been released yet',
  failed: 'Could not check. Connect to the internet and try again.',
};

const megabytes = (bytes: number) => (bytes / 1_048_576).toFixed(0);

function describe(update: Update): string {
  switch (update.state) {
    case 'available':
      return `Version ${update.release.version} is available. Tap to update.`;
    case 'downloading':
      return update.total > 0
        ? `Downloading ${megabytes(update.received)} of ${megabytes(update.total)} MB`
        : 'Starting the download';
    case 'ready':
      return 'Tap Update when Android asks. Tap here if the prompt did not appear.';
    default:
      return STATUS[update.state];
  }
}

/** The installed version, and an update from the published releases when asked. */
export function About() {
  const colors = useColors();
  const [update, setUpdate] = useState<Update>({ state: 'idle' });
  const download = useRef<UpdateDownload | null>(null);
  const version = Constants.expoConfig?.version ?? '0.0.0';

  // Leaving the screen stops a download nobody is waiting for.
  useEffect(() => () => download.current?.cancel(), []);

  const install = async (release: Release, file: File) => {
    try {
      await installUpdate(file);
    } catch {
      offerBrowser(release, 'Android could not open the installer.');
    }
  };

  const offerBrowser = (release: Release, reason: string) =>
    Alert.alert('Could not update in the app', `${reason} Download it in your browser instead?`, [
      { text: 'Not now', style: 'cancel' },
      { text: 'Open browser', onPress: () => void Linking.openURL(release.apkUrl) },
    ]);

  const start = (release: Release) => {
    setUpdate({ state: 'downloading', release, received: 0, total: 0 });
    const task = downloadUpdate(release.apkUrl, (received, total) =>
      setUpdate((now) => (now.state === 'downloading' ? { ...now, received, total } : now)),
    );
    download.current = task;
    task.done
      .then(async (file) => {
        download.current = null;
        if (!file) return;
        setUpdate({ state: 'ready', release, file });
        await install(release, file);
      })
      .catch(() => {
        download.current = null;
        setUpdate({ state: 'available', release });
        offerBrowser(release, 'The download stopped. Check your connection.');
      });
  };

  const cancel = () => {
    download.current?.cancel();
    download.current = null;
    if (update.state === 'downloading') setUpdate({ state: 'available', release: update.release });
  };

  const press = async () => {
    if (update.state === 'checking' || update.state === 'downloading') return;
    if (update.state === 'available') {
      start(update.release);
      return;
    }
    if (update.state === 'ready') {
      await install(update.release, update.file);
      return;
    }
    setUpdate({ state: 'checking' });
    try {
      const release = await latestRelease();
      if (!release) setUpdate({ state: 'none' });
      else if (isNewerVersion(release.version, version)) setUpdate({ state: 'available', release });
      else setUpdate({ state: 'current' });
    } catch {
      setUpdate({ state: 'failed' });
    }
  };

  const trailing =
    update.state === 'checking' ? (
      <ActivityIndicator color={colors.accentText} />
    ) : update.state === 'downloading' ? (
      <IconButton icon="close" color="textMuted" label="Stop the download" onPress={cancel} />
    ) : update.state === 'available' ? (
      <Icon name="download" color="accentText" />
    ) : update.state === 'ready' ? (
      <Icon name="cellphone-arrow-down" color="accentText" />
    ) : update.state === 'current' ? (
      <Icon name="check" color="secondary" />
    ) : (
      <Icon name="refresh" color="textMuted" />
    );

  return (
    <Section title="About">
      <Card padded={false}>
        <InfoRow title="App version" value={version} />
        <LinkRow
          last
          title="Update version"
          subtitle={describe(update)}
          onPress={() => void press()}
          trailing={trailing}
        />
      </Card>
    </Section>
  );
}
