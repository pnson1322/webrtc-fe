import { io } from 'socket.io-client';

import { env } from '@/config/env';

import {
  getApiAccess,
  refreshApiAccess,
  subscribeToApiSessionEnd,
  type ApiAccess,
} from './api-auth-service';

type Namespace = '/chat' | '/calls';

interface SocketOptions {
  onAuthError?: (error: unknown) => void;
}

/** Creates a socket owned by the current account. The feature controls when it connects. */
export async function createAuthenticatedSocket(namespace: Namespace, options: SocketOptions = {}) {
  const owner = await getApiAccess();
  let attempted: ApiAccess | undefined;
  let retried = false;
  let disposed = false;

  const socket = io(new URL(namespace, env.apiUrl).href, {
    autoConnect: false,
    transports: ['websocket'],
    auth(send) {
      void getApiAccess(owner.generation)
        .then((access) => {
          if (disposed || !socket.active) return;
          attempted = access;
          send({ token: access.accessToken });
        })
        .catch((error: unknown) => {
          if (disposed) return;
          dispose();
          options.onAuthError?.(error);
        });
    },
  });

  function onConnect() {
    retried = false;
  }

  function onConnectError(error: Error) {
    if (error.message !== 'unauthorized' || disposed || retried || !attempted) return;
    retried = true;
    void refreshApiAccess(attempted)
      .then(() => {
        if (!disposed) socket.connect();
      })
      .catch((failure: unknown) => {
        if (!disposed) options.onAuthError?.(failure);
      });
  }

  const unsubscribe = subscribeToApiSessionEnd(dispose);
  socket.on('connect', onConnect);
  socket.on('connect_error', onConnectError);
  if (namespace === '/calls') socket.on('session:replaced', dispose);

  function dispose() {
    if (disposed) return;
    disposed = true;
    unsubscribe();
    socket.off('connect', onConnect);
    socket.off('connect_error', onConnectError);
    socket.off('session:replaced', dispose);
    socket.disconnect();
  }

  return {
    socket,
    connect() {
      if (disposed || socket.active) return;
      retried = false;
      socket.connect();
    },
    dispose,
  };
}
