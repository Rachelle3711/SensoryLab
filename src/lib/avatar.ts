// Profile photos: crop, shrink, upload to Supabase Storage (bucket "avatars"), and tell the
// sidebar to update. Each researcher can only write inside a folder named after their own id
// (see 06_profile_photo.sql), so nobody can replace someone else's photo.
import type { User } from '@supabase/supabase-js'
import { supabase } from './supabase'

export const AVATAR_BUCKET = 'avatars'
/** Fired on window after the name or photo changes, so the sidebar can update without a reload. */
export const PROFILE_EVENT = 'sl-profile'
export type ProfileEventDetail = { full_name?: string; avatar_url?: string | null }

const SIZE = 320 // pixels: sharp on phones, still only ~25 KB

export function announceProfile(detail: ProfileEventDetail) {
  window.dispatchEvent(new CustomEvent<ProfileEventDetail>(PROFILE_EVENT, { detail }))
}

/** The photo Google gave us, for people who signed in with Google and haven't uploaded their own. */
export function googlePhoto(user: User | null | undefined): string {
  const meta = (user?.user_metadata ?? {}) as { avatar_url?: string; picture?: string }
  return meta.avatar_url || meta.picture || ''
}

async function loadImage(file: File): Promise<CanvasImageSource & { width: number; height: number }> {
  try {
    return await createImageBitmap(file, { imageOrientation: 'from-image' })
  } catch {
    // older browsers: fall back to an <img>
    const url = URL.createObjectURL(file)
    try {
      const img = new Image()
      img.src = url
      await img.decode()
      return img
    } finally {
      URL.revokeObjectURL(url)
    }
  }
}

/** Centre-crop to a square and shrink to 320 × 320 JPEG, so it uploads fast even on mobile data. */
export async function prepareAvatar(file: File): Promise<Blob> {
  if (!file.type.startsWith('image/')) throw new Error('Choose a photo (JPG, PNG or WebP).')
  if (file.size > 15 * 1024 * 1024) throw new Error('That photo is too large. Choose one under 15 MB.')
  let img: CanvasImageSource & { width: number; height: number }
  try {
    img = await loadImage(file)
  } catch {
    throw new Error('This photo format isn’t supported here. Choose a JPG or PNG.')
  }
  const side = Math.min(img.width, img.height)
  const canvas = document.createElement('canvas')
  canvas.width = SIZE
  canvas.height = SIZE
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Couldn’t read that photo. Try another one.')
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, SIZE, SIZE)
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.88))
  if (!blob) throw new Error('Couldn’t read that photo. Try another one.')
  return blob
}

async function myId() {
  const id = (await supabase.auth.getSession()).data.session?.user.id
  if (!id) throw new Error('You’re signed out. Log in again and retry.')
  return id
}

/** Remove every photo file in my folder, except the one to keep. */
async function clearFolder(id: string, keep?: string) {
  const { data } = await supabase.storage.from(AVATAR_BUCKET).list(id, { limit: 100 })
  const old = (data ?? []).map((f) => `${id}/${f.name}`).filter((p) => p !== keep)
  if (old.length) await supabase.storage.from(AVATAR_BUCKET).remove(old)
}

function friendly(message: string) {
  if (/bucket not found|not found/i.test(message)) return 'Photo storage isn’t set up yet. Run 06_profile_photo.sql in Supabase.'
  if (/avatar_url/i.test(message)) return 'Run 06_profile_photo.sql in Supabase first.'
  if (/row-level security|policy|unauthorized|403/i.test(message)) return 'You’re not allowed to change this photo. Log in again and retry.'
  if (/fetch|network/i.test(message)) return 'Can’t reach SensoryLab. Check your connection and try again.'
  return 'Couldn’t save your photo. Try again.'
}

/** Upload a new profile photo and return its public address. */
export async function uploadAvatar(file: File): Promise<string> {
  const blob = await prepareAvatar(file)
  const id = await myId()
  const path = `${id}/${Date.now()}.jpg`
  const up = await supabase.storage.from(AVATAR_BUCKET).upload(path, blob, { contentType: 'image/jpeg', cacheControl: '31536000', upsert: false })
  if (up.error) throw new Error(friendly(up.error.message))
  const url = supabase.storage.from(AVATAR_BUCKET).getPublicUrl(path).data.publicUrl
  const { error } = await supabase.from('researchers').update({ avatar_url: url }).eq('id', id)
  if (error) {
    await supabase.storage.from(AVATAR_BUCKET).remove([path])
    throw new Error(friendly(error.message))
  }
  await clearFolder(id, path).catch(() => {})
  announceProfile({ avatar_url: url })
  return url
}

/** Remove my uploaded photo (Google sign-in people go back to their Google photo). */
export async function removeAvatar(): Promise<void> {
  const id = await myId()
  const { error } = await supabase.from('researchers').update({ avatar_url: null }).eq('id', id)
  if (error) throw new Error(friendly(error.message))
  await clearFolder(id).catch(() => {})
  announceProfile({ avatar_url: null })
}

/** Before an account is deleted: remove its photo files too. */
export async function removeAllAvatarFiles() {
  const id = (await supabase.auth.getSession()).data.session?.user.id
  if (id) await clearFolder(id).catch(() => {})
}