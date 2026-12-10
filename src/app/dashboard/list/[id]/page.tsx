'use client'

import { useState, useEffect } from 'react'
import { useRouter, useParams } from 'next/navigation'
import Link from 'next/link'
import Image from 'next/image'
import { supabase } from '@/lib/supabase'
import { db } from '@/lib/database'
import { trackAnalyticsEvent } from '@/lib/analytics'
import { processUrlAction, fetchMetadataAction } from '@/app/actions'
import type { List, Item } from '@/types/database'
import ConfirmDialog from '@/components/ConfirmDialog'
import SuggestionsDialog from '@/components/SuggestionsDialog'
import Toast from '@/components/Toast'
import LogoLoader from '@/components/LogoLoader'
import type { GiftSuggestion } from '@/lib/gemini'
import { isMeaningfulItem } from '@/lib/item-quality'

export default function EditListPage() {
  const router = useRouter()
  const params = useParams()
  const listId = params.id as string

  const [list, setList] = useState<List | null>(null)
  const [items, setItems] = useState<Item[]>([])
  const [loading, setLoading] = useState(true)
  const [showAddForm, setShowAddForm] = useState(false)
  const [editingItemId, setEditingItemId] = useState<string | null>(null)
  const [openDropdownId, setOpenDropdownId] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  // Add item form state
  const [newItemName, setNewItemName] = useState('')
  const [newItemDescription, setNewItemDescription] = useState('')
  const [newItemUrl, setNewItemUrl] = useState('')

  // Edit item form state
  const [editItemName, setEditItemName] = useState('')
  const [editItemDescription, setEditItemDescription] = useState('')
  const [editItemUrl, setEditItemUrl] = useState('')

  // Dialog states
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false)
  const [itemToDelete, setItemToDelete] = useState<Item | null>(null)
  const [showToast, setShowToast] = useState(false)
  const [toastMessage, setToastMessage] = useState('')
  const [toastType, setToastType] = useState<'success' | 'error' | 'info'>('success')
  const [reordering, setReordering] = useState(false)
  const [showSuggestions, setShowSuggestions] = useState(false)

  useEffect(() => {
    checkAuth()
    loadListAndItems()
  }, [listId])

  const checkAuth = async () => {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      router.push('/auth')
    }
  }

  const loadListAndItems = async () => {
    setLoading(true)

    // Load list
    const { data: listData, error: listError } = await supabase
      .from('lists')
      .select('*')
      .eq('id', listId)
      .single()

    if (listError || !listData) {
      console.error('Error loading list:', listError)
      router.push('/dashboard')
      return
    }

    setList(listData as List)

    // Load items
    const { data: itemsData, error: itemsError } = await supabase
      .from('items')
      .select('*')
      .eq('list_id', listId)
      .order('position', { ascending: true })

    if (itemsError) {
      console.error('Error loading items:', itemsError)
    } else {
      setItems((itemsData as Item[]) || [])
    }

    setLoading(false)
  }

  const handleAddItem = async (e: React.FormEvent) => {
  e.preventDefault()
  if (!newItemName.trim() || saving) return

  setSaving(true)
  // Normalize URL by adding https:// if missing protocol
  let normalizedUrl = newItemUrl.trim()
  if (normalizedUrl && !normalizedUrl.match(/^https?:\/\//i)) {
  normalizedUrl = `https://${normalizedUrl}`
  }

  // Process URL server-side if present
  let processedUrl = normalizedUrl
  if (normalizedUrl) {
  try {
  processedUrl = await processUrlAction(normalizedUrl)
  } catch (error) {
  console.error('Error processing URL:', error)
  processedUrl = normalizedUrl
  }
  }

  const item = await db.createItem(
  listId,
  newItemName.trim(),
  newItemDescription.trim() || undefined,
  normalizedUrl || undefined,
  processedUrl
  )

  if (!item) {
  console.error('Error creating item')
  setToastMessage('Failed to create item. Please try again.')
  setToastType('error')
  setShowToast(true)
  } else {
  setItems([item, ...items])
  setNewItemName('')
  setNewItemDescription('')
  setNewItemUrl('')
  setShowAddForm(false)
  }
  setSaving(false)
  }



  const handleEditItem = async (itemId: string) => {
  if (!editItemName.trim() || saving) return

  setSaving(true)
  // Normalize URL by adding https:// if missing protocol
  let normalizedUrl = editItemUrl.trim()
  if (normalizedUrl && !normalizedUrl.match(/^https?:\/\//i)) {
  normalizedUrl = `https://${normalizedUrl}`
  }

  // Process URL server-side if present
  let processedUrl = normalizedUrl
  if (normalizedUrl) {
  try {
  processedUrl = await processUrlAction(normalizedUrl)
  } catch (error) {
  console.error('Error processing URL:', error)
  processedUrl = normalizedUrl
  }
  }

  const success = await db.updateItem(itemId, {
  name: editItemName.trim(),
  description: editItemDescription.trim() || undefined,
  url: normalizedUrl || undefined,
  formattedUrl: processedUrl
  })

  if (!success) {
  console.error('Error updating item')
  setToastMessage('Failed to update item. Please try again.')
  setToastType('error')
  setShowToast(true)
     } else {
    setItems(items.map(i => i.id === itemId ? {
    ...i,
    name: editItemName.trim(),
    description: editItemDescription.trim() || undefined,
      url: normalizedUrl || undefined
  } as Item : i))
  cancelEditing()
  }
  setSaving(false)
  }

  const handleDeleteItem = (item: Item) => {
    setItemToDelete(item)
    setShowDeleteConfirm(true)
    setOpenDropdownId(null)
  }

  const confirmDeleteItem = async () => {
  if (!itemToDelete) return

  const success = await db.deleteItem(itemToDelete.id)

  if (!success) {
  console.error('Error deleting item')
       setToastMessage('Failed to delete item. Please try again.')
    setToastType('error')
  setShowToast(true)
  } else {
  setItems(items.filter(i => i.id !== itemToDelete.id))
  }
  setItemToDelete(null)
  }

  const toggleDropdown = (itemId: string) => {
    setOpenDropdownId(openDropdownId === itemId ? null : itemId)
  }

  const startEditing = (item: Item) => {
    setEditingItemId(item.id)
    setEditItemName(item.name)
    setEditItemDescription(item.description || '')
    setEditItemUrl(item.url || '')
  }

  const cancelEditing = () => {
    setEditingItemId(null)
    setEditItemName('')
    setEditItemDescription('')
    setEditItemUrl('')
  }

  const handleNewUrlBlur = async () => {
    const url = newItemUrl.trim()
    if (!url) return

    try {
      const metadata = await fetchMetadataAction(url)
      console.log('[metadata] Would auto-fill add form:', metadata)
    } catch (err) {
      console.log('[metadata] Fetch failed for add form:', err)
    }
  }

  const handleEditUrlBlur = async () => {
    const url = editItemUrl.trim()
    if (!url) return

    try {
      const metadata = await fetchMetadataAction(url)
      console.log('[metadata] Would auto-fill edit form:', metadata)
    } catch (err) {
      console.log('[metadata] Fetch failed for edit form:', err)
    }
  }

  const moveItem = async (index: number, direction: 'up' | 'down') => {
    const targetIndex = direction === 'up' ? index - 1 : index + 1
    if (targetIndex < 0 || targetIndex >= items.length || reordering) return

    setReordering(true)

    // Swap items locally
    const newItems = [...items]
    const temp = newItems[index]
    newItems[index] = newItems[targetIndex]
    newItems[targetIndex] = temp

    // Update positions to match new array order
    newItems[index] = { ...newItems[index], position: index }
    newItems[targetIndex] = { ...newItems[targetIndex], position: targetIndex }

    setItems(newItems)

    // Persist only the two swapped items
    const { error: err1 } = await supabase
      .from('items')
      // @ts-expect-error - Type inference issue with Supabase client
      .update({ position: newItems[index].position })
      .eq('id', newItems[index].id)

    const { error: err2 } = await supabase
      .from('items')
      // @ts-expect-error - Type inference issue with Supabase client
      .update({ position: newItems[targetIndex].position })
      .eq('id', newItems[targetIndex].id)

    if (err1 || err2) {
      console.error('Error updating item position:', err1 || err2)
      loadListAndItems()
    }

    setReordering(false)
  }

  const copyShareLink = () => {
    if (!list) return
    const url = `${window.location.origin}/list/${list.token}`
    navigator.clipboard.writeText(url)
    trackAnalyticsEvent('share_link_copied', { location: 'list_editor' })
    setToastMessage('Share link copied to clipboard!')
    setToastType('success')
    setShowToast(true)
  }

  const handleAddSuggestedItem = async (suggestion: GiftSuggestion) => {
    const item = await db.createItem(
      listId,
      suggestion.name,
      suggestion.description
    )
    if (item) {
      setItems(prev => [item, ...prev])
      setToastMessage(`"${suggestion.name}" added to your list!`)
      setToastType('success')
      setShowToast(true)
    } else {
      setToastMessage('Failed to add item. Please try again.')
      setToastType('error')
      setShowToast(true)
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
    return null
  }

  return (
    <div className="bg-gradient-to-br from-gray-50 to-gray-100">
      <header className="bg-white border-b border-gray-200 sticky top-0 z-40 bg-white/80 backdrop-blur-sm">
        <div className="max-w-4xl mx-auto px-4 py-4">
          <div className="flex items-center justify-between">
            <Link href="/dashboard" className="flex items-center space-x-2 hover:opacity-80 transition-opacity">
              <Image
                src="/clearly-gift-logo.png"
                alt="clearly.gift"
                width={32}
                height={32}
                className="w-8 h-8"
              />
              <span className="text-xl font-bold text-gray-900">clearly.gift</span>
            </Link>
            <Link
              href="/dashboard"
              className="text-gray-600 hover:text-gray-900 text-sm font-medium transition-colors flex items-center gap-1"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
              </svg>
              Back to Lists
            </Link>
          </div>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 py-8">
        <div className="mb-10">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-3">
            <div>
              <h1 className="text-2xl sm:text-4xl font-bold text-gray-900">{list.name}</h1>
              <p className="text-gray-600 mt-1 text-sm sm:text-base">Add and manage items for this list</p>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setShowSuggestions(true)}
                disabled={!items.some(i => isMeaningfulItem(i.name))}
                className="px-3 sm:px-4 py-2 border border-emerald-600 text-emerald-600 text-sm font-medium rounded-lg hover:bg-emerald-50 transition-all active:scale-95 shadow-sm flex items-center gap-2 whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-transparent"
              >
                <svg className="w-4 h-4 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" />
                </svg>
                Suggest Gifts
              </button>
              <button
                onClick={copyShareLink}
                className="px-3 sm:px-4 py-2 bg-emerald-600 text-white text-sm font-medium rounded-lg hover:bg-emerald-700 transition-all active:scale-95 shadow-sm hover:shadow-md flex items-center gap-2 whitespace-nowrap"
              >
                <svg className="w-4 h-4 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z" />
                </svg>
                Share
              </button>
            </div>
          </div>
        </div>

        {/* Add Item Button */}
        {!showAddForm && items.length > 0 && (
          <button
            onClick={() => setShowAddForm(true)}
            className="mb-6 px-4 py-2 bg-emerald-600 text-white text-sm font-medium rounded-lg hover:bg-emerald-700 transition-all active:scale-95 shadow-sm"
          >
            + Add Item
          </button>
        )}

        {/* Inline Add Form */}
        {showAddForm && (
          <form onSubmit={handleAddItem} className="bg-white rounded-2xl border border-gray-200 p-6 mb-6 shadow-sm animate-slide-in">
            <h3 className="text-lg font-semibold text-gray-900 mb-5">Add New Item</h3>
            <div className="space-y-4">
              <div>
                <label htmlFor="itemName" className="block text-sm font-medium text-gray-700 mb-1">
                  Item Name
                </label>
                <input
                  type="text"
                  id="itemName"
                  value={newItemName}
                  onChange={(e) => setNewItemName(e.target.value)}
                  placeholder="e.g., Wireless Headphones"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 text-gray-900"
                  autoFocus
                  disabled={saving}
                  required
                />
              </div>
              <div>
                <label htmlFor="itemDescription" className="block text-sm font-medium text-gray-700 mb-1">
                  Description (optional)
                </label>
                <textarea
                  id="itemDescription"
                  value={newItemDescription}
                  onChange={(e) => setNewItemDescription(e.target.value)}
                  placeholder="Add details about this item..."
                  rows={2}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 text-gray-900"
                  disabled={saving}
                />
              </div>
              <div>
              <label htmlFor="itemUrl" className="block text-sm font-medium text-gray-700 mb-1">
              Link (optional)
              </label>
              <input
              type="text"
              id="itemUrl"
              value={newItemUrl}
              onChange={(e) => setNewItemUrl(e.target.value)}
              onBlur={handleNewUrlBlur}
              placeholder="amazon.com/product or https://..."
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 text-gray-900"
              disabled={saving}
              />
              </div>
              <div className="flex gap-3 pt-2">
                <button
                  type="submit"
                  disabled={saving || !newItemName.trim()}
                  className="px-4 py-2 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed text-sm font-medium"
                >
                  {saving ? 'Adding...' : 'Add Item'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowAddForm(false)
                    setNewItemName('')
                    setNewItemDescription('')
                    setNewItemUrl('')
                  }}
                  disabled={saving}
                  className="px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50 disabled:opacity-50 text-sm font-medium"
                >
                  Cancel
                </button>
              </div>
            </div>
          </form>
        )}

        {/* Items List */}
        {items.length === 0 && !showAddForm ? (
          <div className="bg-white rounded-2xl border border-gray-200 p-12 text-center shadow-sm">
            <svg className="mx-auto mb-4 h-12 w-12 text-emerald-600" viewBox="0 0 48 48" fill="none" aria-hidden="true"><rect x="8" y="7" width="32" height="36" rx="4" stroke="currentColor" strokeWidth="3"/><path d="M16 17h16M16 25h16M16 33h9" stroke="currentColor" strokeWidth="3" strokeLinecap="round"/><path d="m29 34 9-9 4 4-9 9-5 1 1-5Z" fill="white" stroke="#1f2937" strokeWidth="2" strokeLinejoin="round"/></svg>
            <h2 className="text-2xl font-semibold text-gray-900 mb-3">No items yet</h2>
            <p className="text-gray-600 mb-8">
              Add your first item to get started
            </p>
            <button
              onClick={() => setShowAddForm(true)}
              className="px-8 py-3 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 font-semibold shadow-lg hover:shadow-xl transition-all active:scale-95"
            >
              Add Your First Item
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            {items.map((item, index) => (
              <div
                key={item.id}
                className="bg-white rounded-2xl border border-gray-200 p-6 shadow-sm transition-all hover:shadow-md hover:border-emerald-200"
              >
                {editingItemId === item.id ? (
                  // Inline Edit Mode
                  <div className="space-y-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Item Name
                      </label>
                      <input
                        type="text"
                        value={editItemName}
                        onChange={(e) => setEditItemName(e.target.value)}
                        placeholder=""
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 text-gray-900"
                        autoFocus
                        disabled={saving}
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Description
                      </label>
                      <textarea
                        value={editItemDescription}
                        onChange={(e) => setEditItemDescription(e.target.value)}
                        rows={2}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 text-gray-900"
                        disabled={saving}
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Link
                      </label>
                      <input
                        type="text"
                        value={editItemUrl}
                        onChange={(e) => setEditItemUrl(e.target.value)}
                        onBlur={handleEditUrlBlur}
                        placeholder="amazon.com/product or https://..."
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 text-gray-900"
                        disabled={saving}
                      />
                    </div>
                    <div className="flex gap-3 pt-2">
                      <button
                        onClick={() => handleEditItem(item.id)}
                        disabled={saving || !editItemName.trim()}
                        className="px-4 py-2 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 disabled:opacity-50 text-sm font-medium"
                      >
                        {saving ? 'Saving...' : 'Save'}
                      </button>
                      <button
                        onClick={cancelEditing}
                        disabled={saving}
                        className="px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50 disabled:opacity-50 text-sm font-medium"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                // Normal Display Mode
                <div className="flex items-start justify-between">
                <div className="flex items-start gap-3 flex-1 min-w-0">
                       <div className="flex flex-col gap-0.5 flex-shrink-0">
                         <button
                           onClick={() => moveItem(index, 'up')}
                           disabled={index === 0 || reordering}
                           className="p-1 text-gray-400 hover:text-emerald-600 hover:bg-emerald-50 rounded transition-colors disabled:opacity-30 disabled:hover:text-gray-400 disabled:hover:bg-transparent"
                           aria-label="Move up"
                         >
                           <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                             <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 15l7-7 7 7" />
                           </svg>
                         </button>
                         <button
                           onClick={() => moveItem(index, 'down')}
                           disabled={index === items.length - 1 || reordering}
                           className="p-1 text-gray-400 hover:text-emerald-600 hover:bg-emerald-50 rounded transition-colors disabled:opacity-30 disabled:hover:text-gray-400 disabled:hover:bg-transparent"
                           aria-label="Move down"
                         >
                           <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                             <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                           </svg>
                         </button>
                       </div>
                       <div className="flex-1 min-w-0">
                      <h3 className="break-words [overflow-wrap:anywhere] text-lg font-semibold text-gray-900 mb-1">{item.name}</h3>
                      {item.description && (
                        <p className="break-words [overflow-wrap:anywhere] text-gray-600 text-sm mb-2">{item.description}</p>
                      )}
                      <div className="flex flex-wrap gap-x-2 text-xs text-gray-500 mb-2">
                        <span title={new Date(item.created_at).toLocaleString()}>Added {new Date(item.created_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}</span>
                        {new Date(item.updated_at).getTime() - new Date(item.created_at).getTime() > 60_000 && (
                          <span title={new Date(item.updated_at).toLocaleString()}>· Updated {new Date(item.updated_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}</span>
                        )}
                      </div>
                      {item.url && (
                      <a
                      href={item.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-blue-900 hover:text-blue-950 text-sm inline-flex items-center gap-1"
                      >
                          View item
                          <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                          </svg>
                        </a>
                      )}
                        </div>
                      </div>
                     <div className="relative ml-4">
                      <button
                        onClick={() => toggleDropdown(item.id)}
                        className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-lg transition-colors"
                        aria-label="More actions"
                      >
                        <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20">
                          <path d="M10 6a2 2 0 110-4 2 2 0 010 4zM10 12a2 2 0 110-4 2 2 0 010 4zM10 18a2 2 0 110-4 2 2 0 010 4z" />
                        </svg>
                      </button>
                      {openDropdownId === item.id && (
                        <>
                          <div
                            className="fixed inset-0 z-10"
                            onClick={() => setOpenDropdownId(null)}
                          />
                          <div className="absolute right-0 mt-2 w-48 bg-white rounded-lg shadow-lg border border-gray-200 py-1 z-20">
                            <button
                              onClick={() => {
                                startEditing(item)
                                setOpenDropdownId(null)
                              }}
                              className="w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-50 flex items-center gap-2"
                            >
                              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                              </svg>
                              Edit Item
                            </button>
                            <button
                              onClick={() => handleDeleteItem(item)}
                              className="w-full text-left px-4 py-2 text-sm text-red-600 hover:bg-red-50 flex items-center gap-2"
                            >
                              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                              </svg>
                              Delete Item
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </main>

      {/* Dialogs */}
      {list && (
        <SuggestionsDialog
          isOpen={showSuggestions}
          onClose={() => setShowSuggestions(false)}
          onAddItem={handleAddSuggestedItem}
          listId={listId}
          listName={list.name}
          items={items.map(i => ({ name: i.name, description: i.description }))}
        />
      )}
      <ConfirmDialog
        isOpen={showDeleteConfirm}
        onClose={() => setShowDeleteConfirm(false)}
        onConfirm={confirmDeleteItem}
        title="Delete Item"
        message={`Are you sure you want to delete "${itemToDelete?.name}"?`}
        confirmText="Delete"
        isDangerous={true}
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
