'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import { supabase } from '@/lib/supabase'
import { db } from '@/lib/database'
import { trackAnalyticsEvent } from '@/lib/analytics'
import type { List, Item } from '@/types/database'
import PublicHeader from '@/components/PublicHeader'
import ConfirmDialog from '@/components/ConfirmDialog'
import InputDialog from '@/components/InputDialog'
import SubscriptionDialog from '@/components/SubscriptionDialog'
import Toast from '@/components/Toast'
import LogoLoader from '@/components/LogoLoader'

interface PublicListClientProps {
  token: string
}

export default function PublicListClient({ token }: PublicListClientProps) {
  const [list, setList] = useState<List | null>(null)
  const [items, setItems] = useState<Item[]>([])
  const [loading, setLoading] = useState(true)
  const [claimingId, setClaimingId] = useState<string | null>(null)
  const [isOwnList, setIsOwnList] = useState(false)
  const [user, setUser] = useState<boolean | null>(null)
  const [isSubscribed, setIsSubscribed] = useState(false)
  const [subscriptionActionLoading, setSubscriptionActionLoading] = useState(false)

  // Dialog states
  const [showNameInput, setShowNameInput] = useState(false)
  const [itemToClaim, setItemToClaim] = useState<Item | null>(null)
  const [showUnclaimConfirm, setShowUnclaimConfirm] = useState(false)
  const [itemToUnclaim, setItemToUnclaim] = useState<Item | null>(null)
  const [showSubscriptionDialog, setShowSubscriptionDialog] = useState(false)
  const [showToast, setShowToast] = useState(false)
  const [toastMessage, setToastMessage] = useState('')
  const [toastType, setToastType] = useState<'success' | 'error' | 'info'>('success')
  const availableItems = items.filter((item) => !item.claimed_at)
  const claimedItems = items.filter((item) => item.claimed_at)
  const orderedItems = [...availableItems, ...claimedItems]
  const formatItemDate = (value: string) => new Date(value).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })

  useEffect(() => {
    loadList()
  }, [token])

  useEffect(() => {
    let active = true
    const updateAuthState = async (session: Awaited<ReturnType<typeof supabase.auth.getSession>>['data']['session']) => {
      if (!active) return
      setUser(!!session?.user)

      if (!session?.user || !list?.id || !session.access_token) {
        setIsSubscribed(false)
        return
      }

      const response = await fetch(`/api/subscriptions?list_id=${encodeURIComponent(list.id)}`, {
        headers: { Authorization: `Bearer ${session.access_token}` },
      })
      if (response.ok) {
        const result = await response.json()
        if (active) setIsSubscribed(result.subscribed === true)
      }
    }
    supabase.auth.getSession().then(({ data: { session } }) => updateAuthState(session))
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      updateAuthState(session)
    })
    return () => {
      active = false
      subscription.unsubscribe()
    }
  }, [list?.id])

  // Subscribe to real-time changes
  useEffect(() => {
    // Only subscribe if we have a list ID and it's not the user's own list
    if (!list?.id || isOwnList) return

    // Subscribe to realtime changes on items for this list
    const channel = supabase
      .channel(`list-${list.id}-changes`)
      .on(
        'postgres_changes',
        {
          event: '*', // Listen to INSERT, UPDATE, DELETE
          schema: 'public',
          table: 'items',
          filter: `list_id=eq.${list.id}`
        },
        (payload) => {
          console.log('Item change received:', payload)

          if (payload.eventType === 'INSERT') {
            // New item added
            setItems(prev => [...prev, payload.new as Item].sort((a, b) => a.position - b.position))
          } else if (payload.eventType === 'UPDATE') {
            // Item updated (claimed/unclaimed, edited, or reordered)
            setItems(prev => prev.map(item =>
              item.id === payload.new.id ? payload.new as Item : item
            ).sort((a, b) => a.position - b.position))
          } else if (payload.eventType === 'DELETE') {
            // Item removed
            setItems(prev => prev.filter(item => item.id !== payload.old.id))
          }
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'lists',
          filter: `id=eq.${list.id}`
        },
        (payload) => {
          console.log('List change received:', payload)
          // Update list data (view count, name, etc.)
          setList(payload.new as List)
        }
      )
      .subscribe((status, err) => {
        if (status === 'SUBSCRIBED') {
          console.log('Connected to realtime updates')
        }
        if (status === 'CHANNEL_ERROR') {
          console.error('Realtime connection error:', err)
        }
        if (status === 'TIMED_OUT') {
          console.warn('Realtime connection timed out')
        }
      })

    // Cleanup subscription on unmount
    return () => {
      supabase.removeChannel(channel)
    }
  }, [list?.id, isOwnList])

  const loadList = async () => {
    setLoading(true)

    // Check if user is logged in
    const { data: { user } } = await supabase.auth.getUser()

    // Load list
    const { data: listData, error: listError } = await supabase
      .from('lists')
      .select('*')
      .eq('token', token)
      .single()

    if (listError || !listData) {
      console.error('Error loading list:', listError)
      setLoading(false)
      return
    }

    const list = listData as List
    setList(list)

    // Check if this is the user's own list
    if (user && list.user_id === user.id) {
      setIsOwnList(true)
      setLoading(false)
      return
    }

    trackAnalyticsEvent('list_viewed', { list_id: list.id })

    // Load items
    const { data: itemsData, error: itemsError } = await supabase
      .from('items')
      .select('*')
      .eq('list_id', list.id)
      .order('position', { ascending: true })

    if (itemsError) {
      console.error('Error loading items:', itemsError)
    } else {
      setItems((itemsData as Item[]) || [])
    }

    // Increment view count
    try {
      // @ts-expect-error - Supabase RPC type definitions
      await supabase.rpc('increment_list_view_count', { list_id: list.id })
    } catch (error) {
      console.error('Error incrementing view count:', error)
    }

    setLoading(false)
  }

  const handleClaimItem = async (item: Item) => {
    if (item.claimed_at) {
      // Show unclaim confirmation
      setItemToUnclaim(item)
      setShowUnclaimConfirm(true)
    } else {
      // Show name input dialog
      setItemToClaim(item)
      setShowNameInput(true)
    }
  }

  const confirmUnclaim = async () => {
  if (!itemToUnclaim) return

  setClaimingId(itemToUnclaim.id)
  const success = await db.unclaimItem(itemToUnclaim.id)

  if (!success) {
  console.error('Error unclaiming item')
  setToastMessage('Failed to unclaim item. Please try again.')
  setToastType('error')
  setShowToast(true)
  } else {
       setItems(items.map(i => i.id === itemToUnclaim.id ? { ...i, claimed_at: undefined, claimed_by: undefined } as Item : i))
  }
  setClaimingId(null)
  setItemToUnclaim(null)
  }

  const confirmClaim = async (claimerName: string) => {
  if (!itemToClaim) return

  setClaimingId(itemToClaim.id)
  const success = await db.claimItem(itemToClaim.id, claimerName.trim() || 'Someone')

  if (!success) {
  console.error('Error claiming item')
  setToastMessage('Failed to claim item. Please try again.')
  setToastType('error')
  setShowToast(true)
  } else {
       setItems(items.map(i => i.id === itemToClaim.id ? {
      ...i,
    claimed_at: new Date().toISOString(),
    claimed_by: claimerName.trim() || 'Someone'
  } : i))
  }
  setClaimingId(null)
  setItemToClaim(null)
  }

  const trackItemClick = (itemId: string) => {
    if (list) {
      trackAnalyticsEvent('item_link_clicked', {
        list_id: list.id,
        item_id: itemId,
      })
    }
    supabase.rpc('increment_item_click_count', { item_id: itemId } as any).then(({ error }) => {
      if (error) console.error('Error incrementing click count:', error)
    })
  }

  const handleSubscriptionClick = async () => {
    if (!isSubscribed) {
      setShowSubscriptionDialog(true)
      return
    }

    setSubscriptionActionLoading(true)
    try {
      const { data: { session } } = await supabase.auth.getSession()
      if (!session?.access_token || !list?.id) throw new Error('Sign in to manage this subscription.')

      const response = await fetch(`/api/subscriptions?list_id=${encodeURIComponent(list.id)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${session.access_token}` },
      })
      if (!response.ok) throw new Error('Failed to unsubscribe. Please try again.')

      setIsSubscribed(false)
      trackAnalyticsEvent('list_change_subscription_cancelled', { list_id: list.id })
      setToastMessage('You are unsubscribed from changes to this list.')
      setToastType('success')
      setShowToast(true)
    } catch (error) {
      setToastMessage(error instanceof Error ? error.message : 'Failed to unsubscribe. Please try again.')
      setToastType('error')
      setShowToast(true)
    } finally {
      setSubscriptionActionLoading(false)
    }
  }

  if (loading) {
    return (
      <div className="bg-gray-50 flex items-center justify-center flex-1">
        <LogoLoader />
      </div>
    )
  }

  if (!list) {
    return (
      <div className="bg-gray-50 flex items-center justify-center flex-1">
        <div className="text-center">
          <h1 className="text-2xl font-bold text-gray-900 mb-2">List not found</h1>
          <p className="text-gray-600 mb-6">This list doesn't exist or has been deleted.</p>
          <Link href="/" className="text-emerald-600 hover:text-emerald-700 font-medium">
            Go to homepage
          </Link>
        </div>
      </div>
    )
  }

  if (isOwnList) {
    return (
      <div className="bg-gray-50 flex flex-col flex-1">
        <PublicHeader />
        <div className="flex items-center justify-center flex-1">
          <div className="text-center max-w-md mx-auto px-4">
            <svg className="mx-auto mb-4 h-14 w-14 text-emerald-700" viewBox="0 0 48 48" fill="none" aria-hidden="true"><path d="M4 24s7-13 20-13 20 13 20 13-7 13-20 13S4 24 4 24Z" stroke="currentColor" strokeWidth="3"/><circle cx="24" cy="24" r="6" stroke="currentColor" strokeWidth="3"/><path d="M10 9 7 6m31 3 3-3" stroke="#1f2937" strokeWidth="3" strokeLinecap="round"/></svg>
            <h1 className="text-3xl font-bold text-gray-900 mb-3">No peeking!</h1>
            <p className="text-gray-600 mb-6">
              You can't view your own list because it shows which gifts have been claimed. That would ruin the surprise!
            </p>
            <Link
              href="/dashboard"
              className="inline-block px-6 py-3 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 font-medium"
            >
              Go to Dashboard
            </Link>
          </div>
        </div>
      </div>
    )
  }

  return (
   <div className="bg-gradient-to-br from-gray-50 to-gray-100">
     <PublicHeader />

      <main className="max-w-4xl mx-auto px-4 py-8">
        <div className="bg-white rounded-2xl border border-gray-200 p-8 mb-8 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-4">
        <h1 className="text-3xl font-bold text-gray-900">{list.name}</h1>
        <div className="flex items-center gap-3 flex-shrink-0">
        <div className="text-sm font-medium text-gray-500 bg-gray-100 px-3 py-1 rounded-full whitespace-nowrap">
        {list.view_count || 0} view{(list.view_count || 0) !== 1 ? 's' : ''}
        </div>
        <button
        onClick={handleSubscriptionClick}
        disabled={subscriptionActionLoading}
        className="text-sm font-medium text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 px-4 py-1.5 rounded-full transition-colors whitespace-nowrap"
        >
        {subscriptionActionLoading ? 'Updating...' : isSubscribed ? 'Unsubscribe from Changes' : 'Subscribe to Changes'}
        </button>
        </div>
        </div>
          <p className="text-gray-600 text-sm leading-relaxed">
            Click "Claim Item" to let others know you're getting this item.
          </p>
        </div>

        {items.length === 0 ? (
          <div className="bg-white rounded-2xl border border-gray-200 p-12 text-center shadow-sm">
            <svg className="mx-auto mb-4 h-12 w-12 text-emerald-700" viewBox="0 0 48 48" fill="none" aria-hidden="true"><rect x="10" y="8" width="28" height="36" rx="4" stroke="currentColor" strokeWidth="3"/><path d="M18 8V5h12v3M17 19h14M17 27h14M17 35h9" stroke="currentColor" strokeWidth="3" strokeLinecap="round"/></svg>
            <p className="text-gray-600 text-lg">This list is empty right now.</p>
          </div>
        ) : (
          <div className="space-y-4">
          {orderedItems.map((item, index) => (
          <div key={item.id} className="space-y-4">
          {index === availableItems.length && claimedItems.length > 0 && (
            <div className="flex items-center gap-4 pt-2" aria-label="Claimed items">
              <hr className="flex-1 border-gray-200" />
              <h2 className="text-sm font-medium text-gray-500">Claimed items</h2>
              <hr className="flex-1 border-gray-200" />
            </div>
          )}
          <div
          className={`bg-white rounded-2xl border transition-all duration-300 ${
          item.claimed_at 
          ? 'border-gray-200 bg-gray-50 shadow-sm' 
          : 'border-gray-200 shadow-sm hover:shadow-md hover:border-emerald-200'
          }`}
          >
          <div className="p-6">
          <div className="flex items-start justify-between gap-4">
          <div className="flex-1 min-w-0">
                      {item.claimed_at && (
                        <div className="flex items-center gap-2 mb-3">
                          <div className="flex-shrink-0 w-6 h-6 bg-emerald-100 rounded-full flex items-center justify-center animate-checkmark">
                            <svg className="w-4 h-4 text-emerald-600" fill="currentColor" viewBox="0 0 20 20">
                              <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                            </svg>
                          </div>
                          <span className="text-xs font-medium text-emerald-700 bg-emerald-50 px-2 py-1 rounded-full">
                            Claimed by {item.claimed_by}
                          </span>
                        </div>
                      )}
                      {item.formatted_url || item.url ? (
                        <a
                          href={item.formatted_url || item.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => trackItemClick(item.id)}
                          className="block break-words [overflow-wrap:anywhere] text-lg font-semibold mb-2 transition-colors text-emerald-600 hover:text-emerald-700 underline"
                        >
                          {item.name}
                        </a>
                      ) : (
                        <h3 className={`text-lg font-semibold mb-2 transition-colors ${
                          item.claimed_at ? 'text-gray-500' : 'text-gray-900'
                        }`}>
                          {item.name}
                        </h3>
                      )}
                      {item.description && (
                        <p className={`break-words [overflow-wrap:anywhere] text-sm mb-3 leading-relaxed ${
                          item.claimed_at ? 'text-gray-500' : 'text-gray-600'
                        }`}>
                          {item.description}
                        </p>
                      )}
                      <div className={`flex flex-wrap gap-x-2 text-xs ${item.claimed_at ? 'text-gray-400' : 'text-gray-500'}`}>
                        <span title={new Date(item.created_at).toLocaleString()}>Added {formatItemDate(item.created_at)}</span>
                        {new Date(item.updated_at).getTime() - new Date(item.created_at).getTime() > 60_000 && (
                          <span title={new Date(item.updated_at).toLocaleString()}>· Updated {formatItemDate(item.updated_at)}</span>
                        )}
                        {item.claimed_at && (
                          <span title={new Date(item.claimed_at).toLocaleString()}>· Claimed {formatItemDate(item.claimed_at)}</span>
                        )}
                        {item.url && item.click_count != null && (
                          <span>· {item.click_count} click{item.click_count !== 1 ? 's' : ''}</span>
                        )}
                      </div>
                    </div>
                    <div className="ml-4 flex flex-col gap-2 flex-shrink-0">
                       {item.claimed_at ? (
                         <button
                           onClick={() => handleClaimItem(item)}
                           disabled={claimingId === item.id}
                           className="bg-gray-200 text-gray-700 px-4 py-2 rounded-lg hover:bg-gray-300 text-sm font-medium disabled:opacity-50 whitespace-nowrap transition-all disabled:cursor-not-allowed"
                         >
                           {claimingId === item.id ? 'Updating...' : 'Unclaim'}
                         </button>
                       ) : (
                         <button
                           onClick={() => handleClaimItem(item)}
                           disabled={claimingId === item.id}
                           className="bg-emerald-600 text-white px-4 py-2 rounded-lg hover:bg-emerald-700 text-sm font-medium disabled:opacity-50 whitespace-nowrap transition-all active:scale-95 shadow-sm hover:shadow-md disabled:cursor-not-allowed"
                         >
                           {claimingId === item.id ? 'Claiming...' : 'Claim Item'}
                         </button>
                       )}
                     </div>
                  </div>
                </div>
              </div>
          </div>
            ))}
          </div>
        )}
        </main>

        {user === false && (
         <section className="max-w-4xl mx-auto px-4 py-12">
           <div className="bg-white rounded-2xl border border-gray-200 p-8 text-center shadow-sm">
             <h2 className="text-2xl font-bold text-gray-900 mb-3">Create your own wish list</h2>
             <p className="text-gray-600 mb-6 max-w-md mx-auto">
               Share your own wish list with family and friends. It's free and takes just a minute to get started.
             </p>
             <Link href="/auth" className="inline-block bg-emerald-600 text-white px-6 py-3 rounded-lg hover:bg-emerald-700 font-medium shadow-sm hover:shadow-md transition-all active:scale-95">
               Create Your List
             </Link>
           </div>
         </section>
       )}

       {/* Dialogs */}
      <ConfirmDialog
        isOpen={showUnclaimConfirm}
        onClose={() => {
          setShowUnclaimConfirm(false)
          setItemToUnclaim(null)
        }}
        onConfirm={confirmUnclaim}
        title="Unclaim Item"
        message="Are you sure you want to unclaim this item? If you weren't the one who claimed it, unclaiming could result in duplicate items being purchased."
        confirmText="Unclaim"
        isDangerous={true}
      />
      <InputDialog
        isOpen={showNameInput}
        onClose={() => {
          setShowNameInput(false)
          setItemToClaim(null)
        }}
        onSubmit={confirmClaim}
        title="Claim Item"
        message="Enter your name so others know you're getting this item:"
        placeholder="Your name (optional)"
        submitText="Claim Item"
      />
      <SubscriptionDialog
        isOpen={showSubscriptionDialog}
        onClose={() => setShowSubscriptionDialog(false)}
        listId={list?.id || ''}
      />
      <Toast
        isOpen={showToast}
        onClose={() => setShowToast(false)}
        message={toastMessage}
        type={toastType}
      />
    </div>
  )
}
