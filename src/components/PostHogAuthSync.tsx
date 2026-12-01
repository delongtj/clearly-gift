'use client'

import { useEffect } from 'react'
import posthog from 'posthog-js'
import { supabase } from '@/lib/supabase'

const postHogConfigured = Boolean(
  process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN &&
  process.env.NEXT_PUBLIC_POSTHOG_HOST
)

export default function PostHogAuthSync() {
  useEffect(() => {
    if (!postHogConfigured) return

    let identifiedUserId: string | null = null
    let identifiedProperties = ''
    let signInEventCapturedForUser: string | null = null

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      const user = session?.user
      const userId = user?.id

      if (user && userId) {
        const personProperties = {
          email: user.email,
          account_created_at: user.created_at,
          account_updated_at: user.updated_at,
          last_sign_in_at: user.last_sign_in_at,
          is_anonymous: user.is_anonymous,
          auth_provider: user.app_metadata?.provider,
          auth_providers: user.app_metadata?.providers,
          user_metadata: user.user_metadata,
        }
        const propertiesSignature = JSON.stringify(personProperties)

        if (identifiedUserId !== userId || identifiedProperties !== propertiesSignature) {
          posthog.identify(userId, personProperties)
          identifiedUserId = userId
          identifiedProperties = propertiesSignature
        }

        if (event === 'SIGNED_IN' && signInEventCapturedForUser !== userId) {
          posthog.capture('user_signed_in', {
            auth_provider: user.app_metadata?.provider,
          })
          signInEventCapturedForUser = userId
        }
      } else if (event === 'SIGNED_OUT') {
        posthog.reset()
        identifiedUserId = null
        identifiedProperties = ''
        signInEventCapturedForUser = null
      }
    })

    return () => subscription.unsubscribe()
  }, [])

  return null
}
