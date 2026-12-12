import { io } from 'socket.io-client';

const apiOrigin = new URL(import.meta.env.VITE_API_URL || "/", window.location.origin).origin;
export const socket = io(apiOrigin, { autoConnect: false });

export function connectSocket() {
  socket.auth = { token: localStorage.getItem('token') };
  socket.connect();
}

export function disconnectSocket() {
  socket.disconnect();
}
