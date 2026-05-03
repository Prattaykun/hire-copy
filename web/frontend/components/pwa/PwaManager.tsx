'use client';

import { useEffect, useMemo, useState } from 'react';
import { Download, Bell } from 'lucide-react';
import { Button } from '@/components/ui/Button';

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
};

export default function PwaManager() {
  const [deferredPrompt, setDeferredPrompt] = useState<InstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [notificationPermission, setNotificationPermission] = useState<NotificationPermission | 'unsupported'>('default');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string>('');

  useEffect(() => {
    const installed = window.matchMedia('(display-mode: standalone)').matches || (window.navigator as any).standalone === true;
    setIsInstalled(installed);

    const canNotify = 'Notification' in window;
    setNotificationPermission(canNotify ? Notification.permission : 'unsupported');

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }

    const onBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      setDeferredPrompt(event as InstallPromptEvent);
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstallPrompt);
    window.addEventListener('appinstalled', () => setIsInstalled(true));

    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstallPrompt);
    };
  }, []);

  const showInstall = useMemo(() => !isInstalled && !!deferredPrompt, [isInstalled, deferredPrompt]);

  const handleInstall = async () => {
    if (!deferredPrompt) return;
    setBusy(true);
    setMessage('');
    try {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === 'accepted') {
        setMessage('App installed successfully.');
      }
      setDeferredPrompt(null);
    } finally {
      setBusy(false);
    }
  };

  const handleEnableNotifications = async () => {
    if (!('Notification' in window)) {
      setNotificationPermission('unsupported');
      setMessage('Notifications are not supported in this browser.');
      return;
    }

    setBusy(true);
    setMessage('');
    try {
      const permission = await Notification.requestPermission();
      setNotificationPermission(permission);
      if (permission === 'granted') {
        if ('serviceWorker' in navigator) {
          const registration = await navigator.serviceWorker.ready;
          await registration.showNotification('Notifications enabled', {
            body: 'You will get candidate application status alerts here.',
            icon: '/pwa-icon.svg',
            badge: '/pwa-icon.svg',
            data: { url: '/my-applications' }
          });
        }
        setMessage('Notifications enabled.');
      } else {
        setMessage('Notification permission was not granted.');
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mb-4 rounded-lg border border-border bg-card p-3 sm:p-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm font-medium">Candidate mobile app features</p>
          <p className="text-xs text-muted-foreground">Install this app and enable notifications for faster updates.</p>
          {message ? <p className="text-xs text-primary mt-1">{message}</p> : null}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {showInstall ? (
            <Button variant="outline" size="sm" onClick={handleInstall} disabled={busy}>
              <Download className="h-4 w-4" />
              Install App
            </Button>
          ) : null}
          <Button
            variant="outline"
            size="sm"
            onClick={handleEnableNotifications}
            disabled={busy || notificationPermission === 'granted'}
          >
            <Bell className="h-4 w-4" />
            {notificationPermission === 'granted' ? 'Notifications On' : 'Enable Notifications'}
          </Button>
        </div>
      </div>
    </div>
  );
}
