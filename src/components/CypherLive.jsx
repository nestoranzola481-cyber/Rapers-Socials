import React, { useEffect, useRef, useState } from 'react';
import {
  Circle,
  Download,
  Film,
  Mic,
  MicOff,
  Radio,
  RefreshCw,
  Send,
  Square,
  Upload,
  UserPlus,
  Users,
  Video,
  VideoOff,
  X,
} from 'lucide-react';
import { api } from '../api';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import UserCoverBanner from './UserCoverBanner';

const RTC_CONFIG = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun.cloudflare.com:3478' },
  ],
};

function formatClock(sec) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m < 10 ? '0' : ''}${m}:${s < 10 ? '0' : ''}${s}`;
}

export default function CypherLive() {
  const { user } = useAuth();
  const { connected, subscribe, sendEvent } = useSocket();

  const [rooms, setRooms] = useState([]);
  const [activeRoom, setActiveRoom] = useState(null);
  const [isHost, setIsHost] = useState(false);

  // Start form
  const [title, setTitle] = useState('');
  const [topic, setTopic] = useState('');
  const [mode, setMode] = useState('cypher'); // 'cypher' | 'interview'
  const [facingMode, setFacingMode] = useState('user');

  // Media controls
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(true);
  const [isGuestLive, setIsGuestLive] = useState(false);
  const [micRequested, setMicRequested] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Live Recording
  const [recording, setRecording] = useState(false);
  const [recSeconds, setRecSeconds] = useState(0);
  const [recordedClip, setRecordedClip] = useState(null); // { blob, url, file }
  const [publishingClip, setPublishingClip] = useState(false);
  const [publishNotice, setPublishNotice] = useState('');

  // Live Chat
  const [chatMessages, setChatMessages] = useState([]);
  const [chatInput, setChatInput] = useState('');

  // Refs for WebRTC & Media
  const localVideoRef = useRef(null);
  const remoteVideoRef = useRef(null);
  const guestVideoRef = useRef(null);
  const localStreamRef = useRef(null);
  const remoteStreamRef = useRef(null);
  const pcsRef = useRef(new Map()); // peerUserId -> RTCPeerConnection
  const pendingIceRef = useRef(new Map()); // peerUserId -> RTCIceCandidateInit[]
  const recorderRef = useRef(null);
  const recChunksRef = useRef([]);
  const recTimerRef = useRef(null);
  const activeRoomRef = useRef(null);
  const isHostRef = useRef(false);

  useEffect(() => {
    activeRoomRef.current = activeRoom;
  }, [activeRoom]);

  useEffect(() => {
    isHostRef.current = isHost;
  }, [isHost]);

  const loadRooms = async () => {
    try {
      const data = await api('/api/cypher/rooms');
      setRooms(data.rooms || []);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadRooms();
    const timer = setInterval(loadRooms, 12000);
    return () => clearInterval(timer);
  }, []);

  const stopMediaAndPeers = () => {
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      try {
        recorderRef.current.stop();
      } catch {
        // ignore
      }
    }
    clearInterval(recTimerRef.current);
    setRecording(false);

    for (const pc of pcsRef.current.values()) {
      try {
        pc.close();
      } catch {
        // ignore
      }
    }
    pcsRef.current.clear();
    pendingIceRef.current.clear();

    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((tr) => tr.stop());
      localStreamRef.current = null;
    }
    remoteStreamRef.current = null;
    if (localVideoRef.current) localVideoRef.current.srcObject = null;
    if (remoteVideoRef.current) remoteVideoRef.current.srcObject = null;
    if (guestVideoRef.current) guestVideoRef.current.srcObject = null;
  };

  useEffect(() => {
    return () => {
      if (activeRoomRef.current) {
        if (isHostRef.current) {
          api(`/api/cypher/rooms/${activeRoomRef.current.id}/end`, { method: 'POST' }).catch(() => {});
        } else {
          sendEvent({ type: 'cypher_leave', roomId: activeRoomRef.current.id });
        }
      }
      stopMediaAndPeers();
    };
  }, []);

  const createPeerConnection = (peerUserId, roomId, attachLocalTracks = true) => {
    const existing = pcsRef.current.get(peerUserId);
    if (existing) {
      try {
        existing.close();
      } catch {
        // ignore
      }
    }

    const pc = new RTCPeerConnection(RTC_CONFIG);
    pcsRef.current.set(peerUserId, pc);

    if (attachLocalTracks && localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((track) => {
        pc.addTrack(track, localStreamRef.current);
      });
    }

    pc.onicecandidate = (ev) => {
      if (ev.candidate) {
        sendEvent({
          type: 'cypher_signal',
          roomId,
          targetUserId: peerUserId,
          signal: { candidate: ev.candidate },
        });
      }
    };

    pc.ontrack = (ev) => {
      const stream = ev.streams?.[0];
      if (!stream) return;
      if (isHostRef.current) {
        if (guestVideoRef.current) {
          guestVideoRef.current.srcObject = stream;
          guestVideoRef.current.play?.().catch(() => {});
        }
      } else {
        remoteStreamRef.current = stream;
        if (remoteVideoRef.current) {
          remoteVideoRef.current.srcObject = stream;
          remoteVideoRef.current.play?.().catch(() => {});
        }
      }
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
        pcsRef.current.delete(peerUserId);
      }
    };

    return pc;
  };

  const flushPendingIce = async (peerUserId, pc) => {
    const queued = pendingIceRef.current.get(peerUserId) || [];
    pendingIceRef.current.delete(peerUserId);
    for (const cand of queued) {
      try {
        await pc.addIceCandidate(new RTCIceCandidate(cand));
      } catch {
        // ignore
      }
    }
  };

  // Subscribe to WebSocket signaling & live room events
  useEffect(() => {
    return subscribe(async (evt) => {
      if (evt.type === 'cypher_room_started') {
        setRooms((prev) => [evt.room, ...prev.filter((r) => r.id !== evt.room.id)]);
        return;
      }

      if (evt.type === 'cypher_room_ended') {
        setRooms((prev) => prev.filter((r) => r.id !== evt.roomId));
        if (activeRoomRef.current?.id === evt.roomId) {
          setErrorMsg('El anfitrión finalizó este Cypher Social.');
          stopMediaAndPeers();
          setActiveRoom(null);
          setIsHost(false);
          setIsGuestLive(false);
          setMicRequested(false);
        }
        return;
      }

      const curRoom = activeRoomRef.current;
      if (!curRoom || evt.roomId !== curRoom.id) {
        if (evt.type === 'cypher_error') setErrorMsg(evt.error || 'Error en sala');
        return;
      }

      if (evt.type === 'cypher_room_state' && evt.room) {
        setActiveRoom(evt.room);
      } else if (evt.type === 'cypher_peer_joined') {
        if (evt.room) setActiveRoom(evt.room);
        if (isHostRef.current && evt.user?.id && Number(evt.user.id) !== Number(user.id)) {
          const pc = createPeerConnection(evt.user.id, curRoom.id, true);
          const offer = await pc.createOffer();
          await pc.setLocalDescription(offer);
          sendEvent({
            type: 'cypher_signal',
            roomId: curRoom.id,
            targetUserId: evt.user.id,
            signal: { sdp: pc.localDescription },
          });
        }
      } else if (evt.type === 'cypher_peer_left') {
        if (evt.room) setActiveRoom(evt.room);
        const pc = pcsRef.current.get(evt.userId);
        if (pc) {
          pc.close();
          pcsRef.current.delete(evt.userId);
        }
        if (guestVideoRef.current && isHostRef.current) {
          guestVideoRef.current.srcObject = null;
        }
      } else if (evt.type === 'cypher_signal' && evt.fromUserId && evt.signal) {
        const fromId = Number(evt.fromUserId);
        let pc = pcsRef.current.get(fromId);

        if (evt.signal.sdp) {
          if (!pc) {
            pc = createPeerConnection(fromId, curRoom.id, isHostRef.current || isGuestLive);
          }
          await pc.setRemoteDescription(new RTCSessionDescription(evt.signal.sdp));
          await flushPendingIce(fromId, pc);

          if (evt.signal.sdp.type === 'offer') {
            if (!isHostRef.current && isGuestLive && localStreamRef.current) {
              const senders = pc.getSenders();
              localStreamRef.current.getTracks().forEach((tr) => {
                if (!senders.some((s) => s.track?.id === tr.id)) {
                  pc.addTrack(tr, localStreamRef.current);
                }
              });
            }
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            sendEvent({
              type: 'cypher_signal',
              roomId: curRoom.id,
              targetUserId: fromId,
              signal: { sdp: pc.localDescription },
            });
          }
        } else if (evt.signal.candidate) {
          if (pc && pc.remoteDescription) {
            try {
              await pc.addIceCandidate(new RTCIceCandidate(evt.signal.candidate));
            } catch {
              // ignore
            }
          } else {
            const list = pendingIceRef.current.get(fromId) || [];
            list.push(evt.signal.candidate);
            pendingIceRef.current.set(fromId, list);
          }
        }
      } else if (evt.type === 'cypher_chat' && evt.message) {
        setChatMessages((prev) => [...prev.slice(-80), evt.message]);
      } else if (evt.type === 'cypher_mic_requested' && evt.room) {
        setActiveRoom(evt.room);
      } else if (evt.type === 'cypher_mic_granted' && evt.room) {
        setActiveRoom(evt.room);
        if (Number(evt.targetUserId) === Number(user.id)) {
          setMicRequested(false);
          try {
            const guestStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: true });
            localStreamRef.current = guestStream;
            setIsGuestLive(true);
            if (localVideoRef.current) {
              localVideoRef.current.srcObject = guestStream;
              localVideoRef.current.play?.().catch(() => {});
            }
            const pc = pcsRef.current.get(Number(curRoom.hostId)) || createPeerConnection(Number(curRoom.hostId), curRoom.id, false);
            guestStream.getTracks().forEach((tr) => pc.addTrack(tr, guestStream));
            const offer = await pc.createOffer();
            await pc.setLocalDescription(offer);
            sendEvent({
              type: 'cypher_signal',
              roomId: curRoom.id,
              targetUserId: Number(curRoom.hostId),
              signal: { sdp: pc.localDescription },
            });
          } catch {
            setErrorMsg('Permite cámara y micrófono para entrar al Cypher Social.');
          }
        }
      } else if (evt.type === 'cypher_mic_revoked' && evt.room) {
        setActiveRoom(evt.room);
        if (Number(evt.targetUserId) === Number(user.id)) {
          setIsGuestLive(false);
          if (localStreamRef.current) {
            localStreamRef.current.getTracks().forEach((tr) => tr.stop());
            localStreamRef.current = null;
          }
        }
        if (isHostRef.current && guestVideoRef.current) {
          guestVideoRef.current.srcObject = null;
        }
      }
    });
  }, [subscribe, user?.id, isGuestLive]);

  const startLiveCypher = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setPublishNotice('');
    setRecordedClip(null);

    if (!navigator.mediaDevices?.getUserMedia) {
      setErrorMsg('Tu dispositivo/navegador no permite acceso directo a cámara y micrófono.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode },
        audio: true,
      });
      localStreamRef.current = stream;

      const data = await api('/api/cypher/rooms', {
        method: 'POST',
        body: JSON.stringify({ title, topic, mode }),
      });

      setIsHost(true);
      setActiveRoom(data.room);
      setChatMessages([]);
      setMicOn(true);
      setCamOn(true);

      setTimeout(() => {
        if (localVideoRef.current) {
          localVideoRef.current.srcObject = stream;
          localVideoRef.current.play?.().catch(() => {});
        }
      }, 60);

      sendEvent({ type: 'cypher_join', roomId: data.room.id });
    } catch (err) {
      setErrorMsg(
        err?.name === 'NotAllowedError'
          ? 'Permiso de cámara/micrófono denegado. Actívalos en Android/navegador para transmitir.'
          : err.message || 'No se pudo iniciar la transmisión en vivo'
      );
    }
  };

  const joinRoomAsViewer = async (room) => {
    setErrorMsg('');
    setPublishNotice('');
    setRecordedClip(null);
    stopMediaAndPeers();

    setIsHost(false);
    setIsGuestLive(false);
    setMicRequested(false);
    setChatMessages([]);
    setActiveRoom(room);

    sendEvent({ type: 'cypher_join', roomId: room.id });
  };

  const leaveOrEndRoom = async () => {
    const room = activeRoom;
    if (!room) return;
    if (isHost) {
      await api(`/api/cypher/rooms/${room.id}/end`, { method: 'POST' }).catch(() => {});
    } else {
      sendEvent({ type: 'cypher_leave', roomId: room.id });
    }
    stopMediaAndPeers();
    setActiveRoom(null);
    setIsHost(false);
    setIsGuestLive(false);
    setMicRequested(false);
    loadRooms();
  };

  const toggleMic = () => {
    const stream = localStreamRef.current;
    if (!stream) return;
    const next = !micOn;
    stream.getAudioTracks().forEach((tr) => {
      tr.enabled = next;
    });
    setMicOn(next);
  };

  const toggleCam = () => {
    const stream = localStreamRef.current;
    if (!stream) return;
    const next = !camOn;
    stream.getVideoTracks().forEach((tr) => {
      tr.enabled = next;
    });
    setCamOn(next);
  };

  const flipCamera = async () => {
    const nextFacing = facingMode === 'user' ? 'environment' : 'user';
    try {
      const newStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: nextFacing },
        audio: true,
      });
      const newVideoTrack = newStream.getVideoTracks()[0];
      const newAudioTrack = newStream.getAudioTracks()[0];
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((t) => t.stop());
      }
      localStreamRef.current = newStream;
      newVideoTrack.enabled = camOn;
      newAudioTrack.enabled = micOn;

      if (localVideoRef.current) {
        localVideoRef.current.srcObject = newStream;
      }

      for (const pc of pcsRef.current.values()) {
        pc.getSenders().forEach((sender) => {
          if (sender.track?.kind === 'video' && newVideoTrack) {
            sender.replaceTrack(newVideoTrack).catch(() => {});
          }
          if (sender.track?.kind === 'audio' && newAudioTrack) {
            sender.replaceTrack(newAudioTrack).catch(() => {});
          }
        });
      }
      setFacingMode(nextFacing);
    } catch {
      setErrorMsg('No se pudo cambiar de cámara en este dispositivo.');
    }
  };

  const toggleLiveRecording = () => {
    if (recording) {
      recorderRef.current?.stop();
      clearInterval(recTimerRef.current);
      setRecording(false);
      return;
    }

    const streamToRecord = isHost ? localStreamRef.current : remoteStreamRef.current || localStreamRef.current;
    if (!streamToRecord || typeof MediaRecorder === 'undefined') {
      setErrorMsg('No hay stream activo o este dispositivo no soporta grabación directa.');
      return;
    }

    const candidates = ['video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4'];
    const mimeType = candidates.find((c) => typeof MediaRecorder.isTypeSupported === 'function' && MediaRecorder.isTypeSupported(c));
    const mr = mimeType ? new MediaRecorder(streamToRecord, { mimeType }) : new MediaRecorder(streamToRecord);

    recChunksRef.current = [];
    mr.ondataavailable = (ev) => {
      if (ev.data.size > 0) recChunksRef.current.push(ev.data);
    };
    mr.onstop = () => {
      const actualMime = mr.mimeType || mimeType || 'video/webm';
      const ext = actualMime.includes('mp4') ? 'mp4' : 'webm';
      const blob = new Blob(recChunksRef.current, { type: actualMime });
      const file = new File([blob], `cypher-social-${Date.now()}.${ext}`, { type: actualMime });
      const url = URL.createObjectURL(blob);
      setRecordedClip({ blob, url, file });
    };

    mr.start(1000);
    recorderRef.current = mr;
    setRecordedClip(null);
    setRecSeconds(0);
    setRecording(true);
    recTimerRef.current = setInterval(() => {
      setRecSeconds((s) => s + 1);
    }, 1000);
  };

  const publishClipTo = async (destination) => {
    if (!recordedClip?.file) return;
    setPublishingClip(true);
    setPublishNotice('');
    try {
      const fd = new FormData();
      fd.append('file', recordedClip.file);
      const label = activeRoom?.title || 'Cypher Social en Vivo';
      if (destination === 'reels') {
        fd.append('kind', 'reel');
        fd.append('caption', `🎙️ ${label} (#CypherSocial)`);
        fd.append('audio_title', 'Cypher Social Live');
        fd.append('visibility', 'public');
        await api('/api/posts/stories-reels', { method: 'POST', body: fd });
        setPublishNotice('✅ Grabación publicada en Historias & Reels (guardada en Cloudinary).');
      } else {
        fd.append('content', `🔴 Grabación de Cypher Social: ${label} 🎤🔥 #CypherSocial`);
        fd.append('visibility', 'public');
        await api('/api/posts', { method: 'POST', body: fd });
        setPublishNotice('✅ Grabación publicada en el Entorno Global (guardada en Cloudinary).');
      }
    } catch (err) {
      setErrorMsg(err.message || 'No se pudo subir la grabación');
    } finally {
      setPublishingClip(false);
    }
  };

  const sendLiveChat = (e) => {
    e.preventDefault();
    if (!activeRoom || !chatInput.trim()) return;
    sendEvent({ type: 'cypher_chat', roomId: activeRoom.id, text: chatInput });
    setChatInput('');
  };

  return (
    <div style={{ display: 'grid', gap: 14 }}>
      <UserCoverBanner
        title="CYPHER SOCIAL (EN VIVO)"
        subtitle="Freestyles en vivo, entrevistas en eventos, chat en directo y grabación a la nube."
        badge={connected ? '🔴 EN VIVO READY' : 'CONECTANDO...'}
      />

      {errorMsg && (
        <div
          className="card"
          style={{
            background: 'rgba(239, 68, 68, 0.16)',
            borderColor: 'rgba(239, 68, 68, 0.45)',
            color: '#fecaca',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 8,
          }}
        >
          <span style={{ fontSize: '0.86rem' }}>{errorMsg}</span>
          <button type="button" className="btn btn-sm" onClick={() => setErrorMsg('')}>
            <X size={13} />
          </button>
        </div>
      )}

      {publishNotice && (
        <div
          className="card"
          style={{
            background: 'rgba(34, 197, 94, 0.14)',
            borderColor: 'rgba(34, 197, 94, 0.42)',
            color: '#bbf7d0',
            fontSize: '0.86rem',
          }}
        >
          {publishNotice}
        </div>
      )}

      {/* Recorded Clip Preview / Save Bar */}
      {recordedClip && (
        <div className="card" style={{ borderTop: '3px solid #FFC400', display: 'grid', gap: 10 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
            <strong className="font-display" style={{ color: '#FFC400', fontSize: '1.15rem' }}>
              🎬 GRABACIÓN DEL CYPHER LISTA
            </strong>
            <button type="button" className="btn btn-sm" onClick={() => setRecordedClip(null)}>
              <X size={14} />
            </button>
          </div>
          <video src={recordedClip.url} controls playsInline style={{ width: '100%', maxHeight: 320, borderRadius: 12, background: '#000' }} />
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-gold btn-sm"
              disabled={publishingClip}
              onClick={() => publishClipTo('reels')}
            >
              <Film size={14} /> {publishingClip ? 'Subiendo...' : 'Publicar en Reels'}
            </button>
            <button
              type="button"
              className="btn btn-cyan btn-sm"
              disabled={publishingClip}
              onClick={() => publishClipTo('feed')}
            >
              <Upload size={14} /> {publishingClip ? 'Subiendo...' : 'Publicar en Entorno Global'}
            </button>
            <a href={recordedClip.url} download={recordedClip.file.name} className="btn btn-sm">
              <Download size={14} /> Descargar
            </a>
          </div>
        </div>
      )}

      {!activeRoom ? (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 300px), 1fr))', gap: 14 }}>
          {/* Start Live Form */}
          <form onSubmit={startLiveCypher} className="card" style={{ display: 'grid', gap: 11, borderTop: '3px solid #F32991' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <h3 className="font-display" style={{ margin: 0, fontSize: '1.35rem', color: '#F32991' }}>
                <Radio size={17} style={{ verticalAlign: 'middle', marginRight: 6 }} />
                TRANSMITIR CYPHER SOCIAL
              </h3>
              <span className="badge badge-pink">LIVE</span>
            </div>

            <input
              className="input"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Título (ej: Entrevista en evento / Cypher libre)"
              required
            />
            <input
              className="input"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="Tema o beat (opcional)"
            />
            <select className="select" value={mode} onChange={(e) => setMode(e.target.value)}>
              <option value="cypher">Cypher Libre (Freestyle / Beat)</option>
              <option value="interview">Entrevista en Vivo (Eventos / Invitado)</option>
            </select>

            <button type="submit" className="btn btn-pink">
              <Radio size={16} /> Iniciar Cypher Social en Vivo
            </button>
            <div style={{ fontSize: '0.74rem', color: '#A9A6BA' }}>
              Soporta cámara frontal/trasera, invitado en entrevista y grabación directa en vivo (hasta 8 personas simultáneas por sala gratis).
            </div>
          </form>

          {/* Active Live Rooms */}
          <div className="card" style={{ display: 'grid', gap: 10, borderTop: '3px solid #00D9F5', alignContent: 'start' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 className="font-display" style={{ margin: 0, fontSize: '1.35rem', color: '#00D9F5' }}>
                🔴 EN VIVO AHORA ({rooms.length})
              </h3>
              <button type="button" className="btn btn-sm" onClick={loadRooms}>
                <RefreshCw size={13} />
              </button>
            </div>

            {rooms.length === 0 ? (
              <div style={{ fontSize: '0.86rem', color: '#A9A6BA', padding: '14px 0' }}>
                No hay transmisiones activas ahora mismo. ¡Sé el primero en abrir un Cypher Social!
              </div>
            ) : (
              rooms.map((rm) => (
                <div
                  key={rm.id}
                  style={{
                    padding: 12,
                    borderRadius: 12,
                    background: 'rgba(139, 32, 255, 0.14)',
                    border: '1px solid rgba(243, 41, 145, 0.45)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                    flexWrap: 'wrap',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0, flex: 1 }}>
                    <img src={rm.hostAvatar} alt="" style={{ width: 42, height: 42, borderRadius: 11, objectFit: 'cover' }} />
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontWeight: 700, fontSize: '0.94rem', color: '#FFC400', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {rm.title}
                      </div>
                      <div style={{ fontSize: '0.76rem', color: '#d4d4d8' }}>
                        {rm.hostName} • {rm.mode === 'interview' ? '🎙️ Entrevista' : '🔥 Cypher'} •{' '}
                        <Users size={11} style={{ verticalAlign: 'middle' }} /> {rm.viewerCount}
                      </div>
                    </div>
                  </div>
                  <button type="button" className="btn btn-gold btn-sm" onClick={() => joinRoomAsViewer(rm)}>
                    Entrar en Vivo
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      ) : (
        /* Active Live Studio / Viewer Room */
        <div className="card" style={{ display: 'grid', gap: 12, borderTop: '3px solid #F32991' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <span className="badge badge-pink">● EN VIVO</span>
                <strong style={{ fontSize: '1.05rem', color: '#FFC400' }}>{activeRoom.title}</strong>
                {recording && (
                  <span className="badge" style={{ background: '#ef4444', color: '#fff' }}>
                    ● REC {formatClock(recSeconds)}
                  </span>
                )}
              </div>
              <div style={{ fontSize: '0.76rem', color: '#A9A6BA', marginTop: 3 }}>
                Host: {activeRoom.hostName} • {activeRoom.topic} • 👁️ {activeRoom.viewerCount || 0} viendo
              </div>
            </div>

            <button type="button" className="btn btn-red btn-sm" onClick={leaveOrEndRoom}>
              <X size={14} /> {isHost ? 'Finalizar Live' : 'Salir'}
            </button>
          </div>

          {/* Video Stage */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns:
                (isHost && (activeRoom.guests || []).length > 0) || (!isHost && isGuestLive)
                  ? 'repeat(auto-fit, minmax(min(100%, 260px), 1fr))'
                  : '1fr',
              gap: 10,
            }}
          >
            <div style={{ position: 'relative', borderRadius: 14, overflow: 'hidden', background: '#050508', border: '1px solid rgba(255,255,255,0.12)' }}>
              {isHost ? (
                <video ref={localVideoRef} autoPlay muted playsInline style={{ width: '100%', maxHeight: 420, objectFit: 'cover', display: 'block' }} />
              ) : (
                <video ref={remoteVideoRef} autoPlay playsInline controls style={{ width: '100%', maxHeight: 420, objectFit: 'cover', display: 'block' }} />
              )}
              <span
                className="badge badge-gold"
                style={{ position: 'absolute', left: 10, top: 10, background: 'rgba(9,9,13,0.78)' }}
              >
                {isHost ? 'Tú (Anfitrión)' : activeRoom.hostName}
              </span>
            </div>

            {isHost && (activeRoom.guests || []).length > 0 && (
              <div style={{ position: 'relative', borderRadius: 14, overflow: 'hidden', background: '#050508', border: '1px solid rgba(0,217,245,0.4)' }}>
                <video ref={guestVideoRef} autoPlay playsInline style={{ width: '100%', maxHeight: 420, objectFit: 'cover', display: 'block' }} />
                <span className="badge badge-cyan" style={{ position: 'absolute', left: 10, top: 10, background: 'rgba(9,9,13,0.78)' }}>
                  Invitado en Entrevista
                </span>
              </div>
            )}

            {!isHost && isGuestLive && (
              <div style={{ position: 'relative', borderRadius: 14, overflow: 'hidden', background: '#050508', border: '1px solid rgba(0,217,245,0.4)' }}>
                <video ref={localVideoRef} autoPlay muted playsInline style={{ width: '100%', maxHeight: 300, objectFit: 'cover', display: 'block' }} />
                <span className="badge badge-cyan" style={{ position: 'absolute', left: 10, top: 10, background: 'rgba(9,9,13,0.78)' }}>
                  Tu Cámara (En Entrevista)
                </span>
              </div>
            )}
          </div>

          {/* Controls Bar */}
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            {(isHost || isGuestLive) && (
              <>
                <button type="button" className={`btn btn-sm ${micOn ? '' : 'btn-red'}`} onClick={toggleMic}>
                  {micOn ? <Mic size={14} color="#22c55e" /> : <MicOff size={14} />}
                  {micOn ? 'Mic ON' : 'Mic OFF'}
                </button>
                <button type="button" className={`btn btn-sm ${camOn ? '' : 'btn-red'}`} onClick={toggleCam}>
                  {camOn ? <Video size={14} color="#00D9F5" /> : <VideoOff size={14} />}
                  {camOn ? 'Cámara ON' : 'Cámara OFF'}
                </button>
                <button type="button" className="btn btn-sm" onClick={flipCamera}>
                  <RefreshCw size={14} /> Voltear Cámara
                </button>
              </>
            )}

            <button
              type="button"
              className={`btn btn-sm ${recording ? 'btn-red' : 'btn-gold'}`}
              onClick={toggleLiveRecording}
            >
              {recording ? <Square size={13} /> : <Circle size={13} fill="#ef4444" color="#ef4444" />}
              {recording ? `Detener Grabación (${formatClock(recSeconds)})` : 'Grabar en Vivo'}
            </button>

            {!isHost && !isGuestLive && (
              <button
                type="button"
                className="btn btn-cyan btn-sm"
                disabled={micRequested}
                onClick={() => {
                  setMicRequested(true);
                  sendEvent({ type: 'cypher_request_mic', roomId: activeRoom.id });
                }}
              >
                <UserPlus size={14} /> {micRequested ? 'Solicitud enviada...' : 'Pedir Mic / Entrevista'}
              </button>
            )}

            {!isHost && isGuestLive && (
              <button
                type="button"
                className="btn btn-sm btn-red"
                onClick={() => sendEvent({ type: 'cypher_revoke_mic', roomId: activeRoom.id, targetUserId: user.id })}
              >
                Bajar del Mic
              </button>
            )}
          </div>

          {/* Host Mic Requests / Interview Guests */}
          {isHost && ((activeRoom.micRequests || []).length > 0 || (activeRoom.guests || []).length > 0) && (
            <div style={{ padding: 10, borderRadius: 12, background: 'rgba(0,217,245,0.08)', border: '1px solid rgba(0,217,245,0.3)', display: 'grid', gap: 8 }}>
              <div style={{ fontSize: '0.78rem', fontWeight: 700, color: '#00D9F5' }}>
                🎙️ SOLICITUDES PARA ENTREVISTA / CYPHER
              </div>
              {(activeRoom.micRequests || []).map((reqUser) => (
                <div key={reqUser.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <span style={{ fontSize: '0.84rem' }}>{reqUser.display_name} quiere subir en vivo</span>
                  <button
                    type="button"
                    className="btn btn-gold btn-sm"
                    onClick={() => sendEvent({ type: 'cypher_grant_mic', roomId: activeRoom.id, targetUserId: reqUser.id })}
                  >
                    Subir al Mic
                  </button>
                </div>
              ))}
              {(activeRoom.guests || []).map((gid) => (
                <div key={gid} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <span style={{ fontSize: '0.84rem', color: '#22c55e' }}>Invitado #{gid} transmitiendo contigo</span>
                  <button
                    type="button"
                    className="btn btn-red btn-sm"
                    onClick={() => sendEvent({ type: 'cypher_revoke_mic', roomId: activeRoom.id, targetUserId: gid })}
                  >
                    Quitar Mic
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Live Room Chat */}
          <div style={{ borderTop: '1px solid rgba(255,255,255,0.09)', paddingTop: 10, display: 'grid', gap: 8 }}>
            <div style={{ fontSize: '0.76rem', color: '#FFC400', fontWeight: 700 }}>💬 CHAT EN VIVO DEL CYPHER</div>
            <div style={{ maxHeight: 190, overflowY: 'auto', display: 'grid', gap: 6, background: '#0b0a12', padding: 10, borderRadius: 12 }}>
              {chatMessages.length === 0 ? (
                <div style={{ fontSize: '0.8rem', color: '#8f8ba3' }}>Saluda o tira tus barras en vivo...</div>
              ) : (
                chatMessages.map((cm) => (
                  <div key={cm.id} style={{ fontSize: '0.83rem' }}>
                    <strong style={{ color: '#00D9F5' }}>{cm.display_name}: </strong>
                    <span style={{ color: '#f5f5f5' }}>{cm.text}</span>
                  </div>
                ))
              )}
            </div>
            <form onSubmit={sendLiveChat} style={{ display: 'flex', gap: 7 }}>
              <input
                className="input"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder="Comentar en vivo en Cypher Social..."
              />
              <button type="submit" className="btn btn-gold btn-sm">
                <Send size={14} />
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
