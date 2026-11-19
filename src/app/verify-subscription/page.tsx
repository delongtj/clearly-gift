'use client';

import { Suspense, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import LogoLoader from '@/components/LogoLoader';

function VerifySubscriptionContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  useEffect(() => {
    const verifyToken = async () => {
      const token = searchParams.get('token');

      if (!token) {
        router.push('/verify-subscription-error');
        return;
      }

      try {
        const response = await fetch(`/api/subscriptions/verify?token=${encodeURIComponent(token)}`);
        
        if (response.ok) {
          router.push('/verify-subscription-success');
        } else {
          router.push('/verify-subscription-error');
        }
      } catch (error) {
        console.error('Verification failed:', error);
        router.push('/verify-subscription-error');
      }
    };

    verifyToken();
  }, [searchParams, router]);

  return (
    <div className="flex items-center justify-center flex-1" aria-live="polite">
      <LogoLoader label="Verifying your subscription" />
    </div>
  );
}

export default function VerifySubscriptionPage() {
  return (
    <Suspense fallback={<LogoLoader className="flex-1" />}>
      <VerifySubscriptionContent />
    </Suspense>
  );
}
