import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';

import { rememberPickedAvatarBytes } from '@/services/avatar-form';

const avatarSize = 400;

/** A picked image ready for upload as multipart/form-data `file`. */
export interface PickedAvatar {
  uri: string;
  name: string;
  mimeType: string;
  base64?: string;
}

function fallbackPickedAvatar(asset: ImagePicker.ImagePickerAsset): PickedAvatar {
  const mimeType =
    asset.mimeType === 'image/png' || asset.mimeType === 'image/webp'
      ? asset.mimeType
      : 'image/jpeg';
  const ext = mimeType === 'image/png' ? 'png' : mimeType === 'image/webp' ? 'webp' : 'jpg';
  const rawName = asset.fileName || asset.uri.split('/').pop() || `avatar.${ext}`;
  const name = rawName.includes('.') ? rawName : `${rawName}.${ext}`;
  return { uri: asset.uri, name, mimeType };
}

async function renderAvatarJpeg(
  uri: string,
  cropRect?: { originX: number; originY: number; width: number; height: number },
) {
  const context = ImageManipulator.manipulate(uri);
  let image: Awaited<ReturnType<typeof context.renderAsync>> | undefined;
  try {
    if (cropRect) context.crop(cropRect);
    context.resize({ width: avatarSize, height: avatarSize });
    image = await context.renderAsync();
    return await image.saveAsync({
      format: SaveFormat.JPEG,
      compress: 0.7,
      base64: true,
    });
  } finally {
    image?.release?.();
    context.release?.();
  }
}

/**
 * Returns a small square JPEG ready to upload as `file`, or undefined when cancelled.
 * The backend accepts JPEG, PNG or WebP up to 5 MB.
 */
export async function pickAvatar(source: 'camera' | 'library'): Promise<PickedAvatar | undefined> {
  const options: ImagePicker.ImagePickerOptions = {
    mediaTypes: ['images'],
    allowsEditing: true,
    aspect: [1, 1],
  };
  if (source === 'camera' && Platform.OS !== 'web') {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) throw new Error('Hãy cho phép camera hoặc chọn ảnh từ thư viện.');
  }
  const result =
    source === 'camera'
      ? await ImagePicker.launchCameraAsync(options)
      : await ImagePicker.launchImageLibraryAsync(options);
  if (result.canceled) return undefined;

  const asset = result.assets[0];
  const { uri, width, height } = asset;
  const validSize = Number.isFinite(width) && Number.isFinite(height) && width > 0 && height > 0;
  const needsCrop = validSize && (Platform.OS === 'web' || Math.abs(width - height) > 2);
  const side = validSize ? Math.min(width, height) : 0;
  const cropRect = needsCrop
    ? {
        originX: Math.floor((width - side) / 2),
        originY: Math.floor((height - side) / 2),
        width: side,
        height: side,
      }
    : undefined;

  let saved;
  try {
    saved = await renderAvatarJpeg(uri, cropRect);
  } catch (error) {
    if (__DEV__) console.warn('[pick-avatar] manipulate with crop failed:', error);
    try {
      // On Android, EXIF orientation can make asset width/height disagree with decoded bounds.
      saved = await renderAvatarJpeg(uri);
    } catch (retryError) {
      if (__DEV__) console.warn('[pick-avatar] resize fallback failed:', retryError);
      if (Platform.OS !== 'web') {
        return fallbackPickedAvatar(asset);
      }
      throw retryError;
    }
  }

  if (Platform.OS === 'web') {
    if (!saved.base64) throw new Error('Không thể xử lý ảnh này. Hãy chọn ảnh khác.');
    const response = await fetch(`data:image/jpeg;base64,${saved.base64.replace(/^data:[^,]*,/, '')}`);
    const blob = await response.blob();
    return { uri: URL.createObjectURL(blob), name: 'avatar.jpg', mimeType: 'image/jpeg' };
  }
  const fileName = saved.uri.split('/').pop() || 'avatar.jpg';
  if (saved.base64) {
    rememberPickedAvatarBytes(saved.uri, fileName, 'image/jpeg', saved.base64);
  }
  return {
    uri: saved.uri,
    name: fileName,
    mimeType: 'image/jpeg',
    base64: saved.base64,
  };
}
