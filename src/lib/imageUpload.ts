import { supabase } from './supabase';

const MAX_WIDTH = 1200;
const MAX_HEIGHT = 1200;
const QUALITY = 0.82;

async function compressImage(file: File): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      let { width, height } = img;
      const ratio = Math.min(MAX_WIDTH / width, MAX_HEIGHT / height, 1);
      width = Math.round(width * ratio);
      height = Math.round(height * ratio);

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d')!;
      ctx.drawImage(img, 0, 0, width, height);
      canvas.toBlob(
        blob => blob ? resolve(blob) : reject(new Error('Compression failed')),
        'image/jpeg',
        QUALITY
      );
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Failed to load image')); };
    img.src = url;
  });
}

export async function uploadAvatarImage(file: File, userId: string): Promise<string> {
  const compressed = await compressImage(file);
  // Use a unique timestamped path to avoid upsert/RLS issues with overwriting
  const path = `${userId}/avatar_${Date.now()}.jpg`;

  const { error } = await supabase.storage
    .from('avatars')
    .upload(path, compressed, { contentType: 'image/jpeg', upsert: false });

  if (error) throw error;

  const { data } = supabase.storage.from('avatars').getPublicUrl(path);
  return `${data.publicUrl}?t=${Date.now()}`;
}

export async function uploadPostImage(file: File, userId: string): Promise<string> {
  const compressed = await compressImage(file);
  const ext = 'jpg';
  const path = `${userId}/${Date.now()}.${ext}`;

  const { error } = await supabase.storage
    .from('post-images')
    .upload(path, compressed, { contentType: 'image/jpeg', upsert: false });

  if (error) throw error;

  const { data } = supabase.storage.from('post-images').getPublicUrl(path);
  return data.publicUrl;
}

const CLUB_POST_IMAGE_URL_TTL_SECONDS = 60 * 60;

/** Uploads to the private club bucket and returns the object path, not a URL. */
export async function uploadClubPostImage(file: File, userId: string): Promise<string> {
  const compressed = await compressImage(file);
  const ext = 'jpg';
  const path = `${userId}/${Date.now()}.${ext}`;

  const { error } = await supabase.storage
    .from('club-post-images')
    .upload(path, compressed, { contentType: 'image/jpeg', upsert: false });

  if (error) throw error;
  return path;
}

export async function getClubPostImageUrl(path: string): Promise<string | null> {
  const { data, error } = await supabase.storage
    .from('club-post-images')
    .createSignedUrl(path, CLUB_POST_IMAGE_URL_TTL_SECONDS);
  if (error || !data) return null;
  return data.signedUrl;
}
