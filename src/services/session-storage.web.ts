const key = 'webrtc.mock-session';

// Only the fake session is stored in the browser. Native uses SecureStore.
export const sessionStorage = {
  async read() {
    return window.localStorage.getItem(key);
  },
  async write(value: string) {
    window.localStorage.setItem(key, value);
  },
  async clear() {
    window.localStorage.removeItem(key);
  },
};
