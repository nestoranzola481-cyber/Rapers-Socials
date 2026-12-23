import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { getStoredToken, getWsUrl } from '../api';
import { useAuth } from './AuthContext';

const SocketContext = createContext(null);

export function SocketProvider({ children }) {
  const { user } = useAuth();
  const [connected, setConnected] = useState(false);
  const [lastEvent, setLastEvent] = useState(null);
  const listenersRef = useRef(new Set());

  useEffect(() => {
    if (!user) {
      setConnected(false);
      return;
    }

    const token = getStoredToken();
    if (!token) return;

    const wsUrl = getWsUrl(token);
    let ws;
    let closedByUser = false;
    let timer;

    const connect = () => {
      ws = new WebSocket(wsUrl);
      ws.onopen = () => setConnected(true);
      ws.onclose = () => {
        setConnected(false);
        if (!closedByUser) {
          timer = setTimeout(connect, 3000);
        }
      };
      ws.onmessage = (evt) => {
        try {
          const parsed = JSON.parse(evt.data);
          setLastEvent({ ...parsed, _ts: Date.now() });
          for (const cb of listenersRef.current) cb(parsed);
        } catch {
          // ignore malformed
        }
      };
    };

    connect();

    return () => {
      closedByUser = true;
      clearTimeout(timer);
      ws?.close();
    };
  }, [user?.id]);

  const subscribe = (cb) => {
    listenersRef.current.add(cb);
    return () => listenersRef.current.delete(cb);
  };

  return (
    <SocketContext.Provider value={{ connected, lastEvent, subscribe }}>
      {children}
    </SocketContext.Provider>
  );
}

export function useSocket() {
  return useContext(SocketContext);
}
