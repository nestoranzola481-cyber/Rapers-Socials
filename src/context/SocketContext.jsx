import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { getStoredToken, getWsUrl } from '../api';
import { useAuth } from './AuthContext';

const SocketContext = createContext(null);

export function SocketProvider({ children }) {
  const { user } = useAuth();
  const [connected, setConnected] = useState(false);
  const [lastEvent, setLastEvent] = useState(null);
  const listenersRef = useRef(new Set());
  const wsRef = useRef(null);

  useEffect(() => {
    if (!user) {
      setConnected(false);
      wsRef.current = null;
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
      wsRef.current = ws;
      ws.onopen = () => setConnected(true);
      ws.onclose = () => {
        setConnected(false);
        if (wsRef.current === ws) wsRef.current = null;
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
      wsRef.current = null;
    };
  }, [user?.id]);

  const subscribe = (cb) => {
    listenersRef.current.add(cb);
    return () => listenersRef.current.delete(cb);
  };

  const sendEvent = (payload) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === 1) {
      ws.send(JSON.stringify(payload));
      return true;
    }
    return false;
  };

  return (
    <SocketContext.Provider value={{ connected, lastEvent, subscribe, sendEvent }}>
      {children}
    </SocketContext.Provider>
  );
}

export function useSocket() {
  return useContext(SocketContext);
}
