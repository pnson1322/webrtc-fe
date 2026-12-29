import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';

const avatarSize = 400;

/** A picked image ready for upload as multipart/form-data `file`. */
export interface PickedAvatar {
  uri: string;
  name: string;
  mimeType: string;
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

  // Web has no crop step, so the image may not be square yet.
  const { uri, width, height } = result.assets[0];
  const side = Math.min(width, height);
  const image = await ImageManipulator.manipulate(uri)
    .crop({
      originX: Math.floor((width - side) / 2),
      originY: Math.floor((height - side) / 2),
      width: side,
      height: side,
    })
    .resize({ width: avatarSize, height: avatarSize })
    .renderAsync();
  const saved = await image.saveAsync({
    format: SaveFormat.JPEG,
    compress: 0.7,
    base64: Platform.OS === 'web',
  });
  if (Platform.OS === 'web') {
    if (!saved.base64) throw new Error('Không thể xử lý ảnh này. Hãy chọn ảnh khác.');
    const response = await fetch(`data:image/jpeg;base64,${saved.base64.replace(/^data:[^,]*,/, '')}`);
    const blob = await response.blob();
    return { uri: URL.createObjectURL(blob), name: 'avatar.jpg', mimeType: 'image/jpeg' };
  }
  return {
    uri: saved.uri,
    name: saved.uri.split('/').pop() || 'avatar.jpg',
    mimeType: 'image/jpeg',
  };
}
