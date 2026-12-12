const key = 'webrtc.mock-session';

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

let apiSession: string | null = null;

// The current API returns tokens in JSON and has no HttpOnly cookie session.
export const apiSessionStorage = {
  async read() {
    return apiSession;
  },
  async write(value: string) {
    apiSession = value;
  },
  async clear() {
    apiSession = null;
  },
};
