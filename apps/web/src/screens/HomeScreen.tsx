import { useEffect, useState } from 'react';

import { fetchHealth } from '../api/health';

type ApiStatus = 'loading' | 'up' | 'down';

const STATUS_TEXT: Record<ApiStatus, string> = {
  loading: 'Checking the API…',
  up: 'API is up.',
  down: 'Could not reach the API.',
};

export function HomeScreen() {
  const [status, setStatus] = useState<ApiStatus>('loading');

  useEffect(() => {
    const controller = new AbortController();
    fetchHealth(controller.signal)
      .then(() => setStatus('up'))
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        console.error('Health check failed', error);
        setStatus('down');
      });
    return () => controller.abort();
  }, []);

  return (
    <main>
      <h1>CV Feedback Chatbot</h1>
      <p role="status">{STATUS_TEXT[status]}</p>
    </main>
  );
}
