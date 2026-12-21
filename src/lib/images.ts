import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';
import { supabase } from '@/lib/supabase';

// Pictures attached to chat messages. A picked image is shrunk to a JPEG data: URL (what the agent
// gets); signed-in users' copies go to the private Storage bucket chat-images, under <user id>/.
// `uri`: what the app shows and sends (data: URL, or a signed link for saved history).
// `path`: where it is stored in the bucket, once uploaded.
export type ChatImage = { uri: string; path?: string };

export const MAX_ATTACH = 4;
const BUCKET = 'chat-images';
// Long side in pixels and JPEG quality: enough to read a screenshot, small enough to send quickly.
const MAX_SIDE = 1600;
const QUALITY = 0.72;
// Signed links last a day; the app asks for new ones whenever history loads.
const LINK_SECONDS = 24 * 60 * 60;

async function shrink(asset: ImagePicker.ImagePickerAsset): Promise<ChatImage | null> {
  try {
    const { width = 0, height = 0 } = asset;
    let ctx = ImageManipulator.manipulate(asset.uri);
    if (Math.max(width, height) > MAX_SIDE) ctx = ctx.resize(width >= height ? { width: MAX_SIDE } : { height: MAX_SIDE });
    const image = await ctx.renderAsync();
    const saved = await image.saveAsync({ format: SaveFormat.JPEG, compress: QUALITY, base64: true });
    return saved.base64 ? { uri: `data:image/jpeg;base64,${saved.base64}` } : null;
  } catch (e) {
    console.warn('image not read', e);
    return null;
  }
}

// ---- Web ----
// expo-image-picker's web picker removes its hidden input on every change event, and a cancelled
// dialog sends a second one, which throws "removeChild … not a child of this node". This picker
// settles once and resizes in a canvas.

function chooseFiles(max: number): Promise<File[]> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.multiple = max > 1;
    input.style.display = 'none';
    let settled = false;
    const finish = (files: File[]) => {
      if (settled) return;
      settled = true;
      window.removeEventListener('focus', onFocus);
      input.remove();
      resolve(files.filter((f) => f.type.startsWith('image/')).slice(0, max));
    };
    // Browsers without a cancel event: the window gets focus back when the dialog closes; if no
    // file arrives soon after, it was cancelled.
    const onFocus = () => setTimeout(() => finish(Array.from(input.files ?? [])), 1500);
    input.addEventListener('change', () => finish(Array.from(input.files ?? [])));
    input.addEventListener('cancel', () => finish([]));
    window.addEventListener('focus', onFocus);
    document.body.appendChild(input);
    input.click();
  });
}

async function shrinkFile(file: File): Promise<ChatImage | null> {
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    // JPEG has no transparency: put PNG screenshots on white, not black.
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    return { uri: canvas.toDataURL('image/jpeg', QUALITY) };
  } catch (e) {
    console.warn('image not read', e);
    return null;
  }
}

// Opens the photo library; resolves to the chosen pictures (at most `max`), ready to send.
export async function pickImages(max: number): Promise<ChatImage[]> {
  if (max <= 0) return [];
  if (Platform.OS === 'web') {
    const files = await chooseFiles(max);
    return (await Promise.all(files.map(shrinkFile))).filter((x): x is ChatImage => !!x);
  }
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsMultipleSelection: max > 1,
    selectionLimit: max,
    quality: 1,
  });
  if (result.canceled) return [];
  const images = await Promise.all(result.assets.slice(0, max).map(shrink));
  return images.filter((x): x is ChatImage => !!x);
}

function bytesOf(dataUrl: string) {
  const bin = atob(dataUrl.slice(dataUrl.indexOf(',') + 1));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

// Saves the pictures to the user's folder. Returns their paths; a failed upload is left out.
export async function uploadImages(userId: string, messageId: string, images: ChatImage[]): Promise<string[]> {
  if (!supabase) return [];
  const db = supabase;
  const paths = await Promise.all(
    images.map(async (img, i) => {
      if (img.path) return img.path;
      if (!img.uri.startsWith('data:image/jpeg;base64,')) return null;
      const path = `${userId}/${messageId}-${i}.jpg`;
      const { error } = await db.storage.from(BUCKET).upload(path, bytesOf(img.uri), { contentType: 'image/jpeg', upsert: true });
      if (error) {
        console.warn('image not saved', error.message);
        return null;
      }
      return path;
    }),
  );
  return paths.filter((x): x is string => !!x);
}

// Signed links for stored pictures, by path. Paths it can't sign are missing from the result.
export async function signImages(paths: string[]): Promise<Record<string, string>> {
  if (!supabase || paths.length === 0) return {};
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrls(paths, LINK_SECONDS);
  if (error) {
    console.warn('image links not made', error.message);
    return {};
  }
  const links: Record<string, string> = {};
  for (const x of data ?? []) if (x.path && x.signedUrl) links[x.path] = x.signedUrl;
  return links;
}

// A profile photo: square-cropped on phones, shrunk to a small JPEG data: URL so it can be stored
// with the profile and survives a restart. Null when the user cancels.
export async function pickProfilePhoto(): Promise<string | null> {
  let uri: string;
  if (Platform.OS === 'web') {
    const [picked] = await pickImages(1);
    if (!picked) return null;
    uri = picked.uri;
  } else {
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.8 });
    if (result.canceled) return null;
    uri = result.assets[0].uri;
  }
  const image = await ImageManipulator.manipulate(uri).resize({ width: 256 }).renderAsync();
  const saved = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.75, base64: true });
  return saved.base64 ? `data:image/jpeg;base64,${saved.base64}` : saved.uri;
}
