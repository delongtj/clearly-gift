'use client';

import { Suspense, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import LogoLoader from '@/components/LogoLoader';

function UnsubscribeContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  useEffect(() => {
    const unsubscribe = async () => {
      const token = searchParams.get('token');

      if (!token) {
        router.push('/unsubscribe-error');
        return;
      }

      try {
        const response = await fetch(`/api/subscriptions/unsubscribe?token=${encodeURIComponent(token)}`, {
          method: 'DELETE'
        });
        
        if (response.ok) {
          router.push('/unsubscribe-success');
        } else {
          router.push('/unsubscribe-error');
        }
      } catch (error) {
        console.error('Unsubscribe failed:', error);
        router.push('/unsubscribe-error');
      }
    };

    unsubscribe();
  }, [searchParams, router]);

  return (
    <div className="flex items-center justify-center flex-1" aria-live="polite">
      <LogoLoader label="Unsubscribing" />
    </div>
  );
}

export default function UnsubscribePage() {
  return (
    <Suspense fallback={<LogoLoader className="flex-1" />}>
      <UnsubscribeContent />
    </Suspense>
  );
}
