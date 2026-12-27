import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';

const avatarSize = 400;

/**
 * Returns a small square JPEG to upload, or undefined when the user cancels. Native gets a
 * cache file; web gets a data URI, which still works after the page reloads in the demo.
 */
export async function pickAvatar(source: 'camera' | 'library'): Promise<string | undefined> {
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
  if (Platform.OS !== 'web') return saved.uri;
  if (!saved.base64) throw new Error('Không thể xử lý ảnh này. Hãy chọn ảnh khác.');
  return `data:image/jpeg;base64,${saved.base64.replace(/^data:[^,]*,/, '')}`;
}
