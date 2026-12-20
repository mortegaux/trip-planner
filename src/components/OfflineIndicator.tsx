import { useState, useEffect, useRef } from 'react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import './OfflineIndicator.css';

const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  const [showReconnected, setShowReconnected] = useState(false);
  // Start from the actual connectivity state so that launching offline and
  // then reconnecting still shows "Back online".
  const wasOfflineRef = useRef(!isOnline);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const handleOffline = () => {
      wasOfflineRef.current = true;
    };

    const handleOnline = () => {
      if (wasOfflineRef.current) {
        wasOfflineRef.current = false;
        setShowReconnected(true);
        // Clear any pending reconnect timer before re-triggering (no leaks).
        if (timerRef.current) clearTimeout(timerRef.current);
        timerRef.current = setTimeout(() => setShowReconnected(false), 3000);
      }
    };

    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);

    return () => {
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  if (isOnline && !showReconnected) return null;

  return (
    <div className={`offline-indicator ${isOnline ? 'offline-indicator--online' : ''}`} role="status" aria-live="polite">
      {isOnline ? 'Back online' : "You're offline — data is saved locally"}
    </div>
  );
};

export default OfflineIndicator;