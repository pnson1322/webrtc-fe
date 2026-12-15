import * as SecureStore from 'expo-secure-store';

function secureStorage(key: string) {
  return {
    read: () => SecureStore.getItemAsync(key),
    write: (value: string) => SecureStore.setItemAsync(key, value),
    clear: () => SecureStore.deleteItemAsync(key),
  };
}

export const sessionStorage = secureStorage('webrtc.session');
export const apiSessionStorage = secureStorage('webrtc.api-session');
