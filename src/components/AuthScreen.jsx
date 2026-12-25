import React, { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Circle,
  Disc3,
  Eye,
  EyeOff,
  Globe,
  Headphones,
  HelpCircle,
  Lock,
  Mail,
  Mic,
  Phone,
  RotateCcw,
  Sparkles,
  User,
  X,
} from 'lucide-react';
import { api, setStoredToken } from '../api';
import { useAuth } from '../context/AuthContext';
import { useLang } from '../context/LangContext';
import {
  isValidEmail,
  isValidPhone,
  normalizeEmail,
  normalizePhone,
  validatePassword,
  validateUsername,
} from '../../shared/authRules';

function RulePopover({ title, checks, visible, onClose }) {
  if (!visible) return null;
  return (
    <div
      style={{
        marginTop: 6,
        background: 'rgba(17, 15, 28, 0.98)',
        border: '1px solid rgba(0, 217, 245, 0.45)',
        borderRadius: 12,
        padding: '10px 12px',
        boxShadow: '0 12px 30px rgba(0,0,0,0.72)',
        fontSize: '0.78rem',
        zIndex: 30,
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
        <span style={{ color: '#00D9F5', fontWeight: 700 }}>{title}</span>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            style={{ background: 'transparent', border: 'none', color: '#a1a1aa', cursor: 'pointer', padding: 0 }}
          >
            <X size={13} />
          </button>
        )}
      </div>
      <div style={{ display: 'grid', gap: 4 }}>
        {checks.map((c) => (
          <div key={c.id} style={{ display: 'flex', alignItems: 'center', gap: 6, color: c.ok ? '#86efac' : '#d4d4d8' }}>
            {c.ok ? <CheckCircle2 size={13} color="#22c55e" /> : <Circle size={12} color="#71717a" />}
            <span>{c.label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function AuthScreen() {
  const { login, register, oauthLogin } = useAuth();
  const { lang, setLang, t } = useLang();
  const [mode, setMode] = useState('login');
  const [error, setError] = useState('');
  const [errorCode, setErrorCode] = useState('');
  const [loading, setLoading] = useState(false);

  // Login fields
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showLoginPwd, setShowLoginPwd] = useState(false);

  // Register fields
  const [regForm, setRegForm] = useState({
    username: '',
    email: '',
    phone: '',
    password: '',
    display_name: '',
    mc_alias: '',
    location: '',
  });
  const [showRegPwd, setShowRegPwd] = useState(false);
  const [userRuleTip, setUserRuleTip] = useState(false);
  const [pwdRuleTip, setPwdRuleTip] = useState(false);

  // Simulated OAuth modal
  const [oauthModal, setOauthModal] = useState(null); // 'google' | 'spotify' | 'apple'
  const [oauthEmail, setOauthEmail] = useState('');
  const [oauthName, setOauthName] = useState('');

  // Account recovery modal
  const [showRecover, setShowRecover] = useState(false);
  const [recoverStep, setRecoverStep] = useState('request'); // 'request' | 'reset'
  const [recoverEmail, setRecoverEmail] = useState('');
  const [recoverCode, setRecoverCode] = useState('');
  const [recoverNewPassword, setRecoverNewPassword] = useState('');
  const [recoverPwdTip, setRecoverPwdTip] = useState(false);
  const [recoverMsg, setRecoverMsg] = useState('');
  const [recoverErr, setRecoverErr] = useState('');
  const [recoverLoading, setRecoverLoading] = useState(false);

  const usernameValidation = validateUsername(regForm.username);
  const passwordValidation = validatePassword(regForm.password);
  const recoverPwdValidation = validatePassword(recoverNewPassword);

  const handleRequestRecovery = async (e) => {
    e.preventDefault();
    setRecoverErr('');
    setRecoverMsg('');
    setRecoverLoading(true);
    try {
      const data = await api('/api/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email: recoverEmail }),
      });
      setRecoverMsg(data.message || 'Revisa tu correo electrónico.');
      setRecoverStep('reset');
    } catch (err) {
      setRecoverErr(err.message);
    } finally {
      setRecoverLoading(false);
    }
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    setRecoverErr('');
    if (!recoverPwdValidation.valid) {
      setRecoverPwdTip(true);
      setRecoverErr(recoverPwdValidation.error);
      return;
    }
    setRecoverLoading(true);
    try {
      const data = await api('/api/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({
          email: recoverEmail,
          code: recoverCode,
          newPassword: recoverNewPassword,
        }),
      });
      if (data.token) {
        setStoredToken(data.token);
        window.location.reload();
      }
    } catch (err) {
      setRecoverErr(err.message);
    } finally {
      setRecoverLoading(false);
    }
  };

  const handleLogin = async (e, reactivate = false) => {
    e?.preventDefault?.();
    setError('');
    setErrorCode('');
    setLoading(true);
    try {
      await login(identifier, password, reactivate ? { reactivate: true } : {});
    } catch (err) {
      setError(err.message);
      setErrorCode(err.code || '');
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    setError('');
    setErrorCode('');

    if (!usernameValidation.valid) {
      setUserRuleTip(true);
      setError(usernameValidation.error);
      return;
    }

    const cleanEmail = normalizeEmail(regForm.email);
    const cleanPhone = normalizePhone(regForm.phone);
    if (!cleanEmail && !cleanPhone) {
      setError('Ingresa un correo electrónico o un número de teléfono.');
      return;
    }
    if (cleanEmail && !isValidEmail(cleanEmail)) {
      setError('El correo electrónico no tiene un formato válido.');
      return;
    }
    if (cleanPhone && !isValidPhone(cleanPhone)) {
      setError('El teléfono debe tener entre 7 y 15 dígitos (puedes incluir + al inicio).');
      return;
    }

    if (!passwordValidation.valid) {
      setPwdRuleTip(true);
      setError(passwordValidation.error);
      return;
    }

    setLoading(true);
    try {
      await register({
        ...regForm,
        email: cleanEmail || '',
        phone: cleanPhone || '',
      });
    } catch (err) {
      setError(err.message);
      setErrorCode(err.code || '');
    } finally {
      setLoading(false);
    }
  };

  const submitOauth = async (e, reactivate = false) => {
    e?.preventDefault?.();
    setError('');
    setErrorCode('');
    setLoading(true);
    try {
      await oauthLogin({
        provider: oauthModal,
        email: oauthEmail || `${oauthModal}_mc@rapperssocials.com`,
        displayName: oauthName || `${oauthModal.toUpperCase()} MC`,
        reactivate,
      });
      setOauthModal(null);
    } catch (err) {
      setError(err.message);
      setErrorCode(err.code || '');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="pattern-grid"
      style={{
        minHeight: '100dvh',
        width: '100%',
        background:
          'radial-gradient(circle at 12% 16%, rgba(139,32,255,0.28), transparent 44%), radial-gradient(circle at 88% 18%, rgba(255,196,0,0.16), transparent 42%), radial-gradient(circle at 50% 88%, rgba(0,217,245,0.12), transparent 46%), #09090D',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px 12px 28px',
      }}
    >
      {/* Top Language Selector */}
      <div style={{ width: '100%', maxWidth: 980, display: 'flex', justifyContent: 'flex-end', gap: 6, alignItems: 'center', marginBottom: 14, flexWrap: 'wrap' }}>
        <Globe size={16} color="#00D9F5" />
        {['es', 'en', 'pt', 'fr'].map((code) => (
          <button
            key={code}
            onClick={() => setLang(code)}
            className={`btn btn-sm ${lang === code ? 'btn-gold' : ''}`}
            type="button"
          >
            {code.toUpperCase()}
          </button>
        ))}
      </div>

      <div
        style={{
          maxWidth: 980,
          width: '100%',
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 300px), 1fr))',
          gap: 20,
          alignItems: 'center',
        }}
      >
        {/* Left Hero Branding */}
        <div style={{ padding: '12px 6px' }}>
          <div className="auth-logo-hero">
            <img src="/assets/rappers-socials-logo.jpg" alt="Rappers Socials" />
          </div>
          <div className="badge badge-gold" style={{ marginBottom: 12 }}>
            <Disc3 size={14} className="vinyl-spin" /> HIP-HOP GLOBAL NETWORK
          </div>
          <h1
            className="font-graffiti"
            style={{
              fontSize: 'clamp(2.3rem, 6vw, 3.6rem)',
              lineHeight: 0.98,
              margin: '0 0 12px 0',
              color: '#F5F5F5',
              textShadow: '3px 3px 0 #8B20FF, 5px 5px 0 rgba(255,196,0,0.28)',
            }}
          >
            RAPPERS SOCIALS
          </h1>
          <p className="font-display" style={{ color: '#FFC400', fontSize: '1.05rem', margin: '0 0 12px 0' }}>
            {t.auth.welcome}
          </p>
          <p style={{ color: '#A9A6BA', lineHeight: 1.6, marginBottom: 18 }}>{t.auth.subtitle}</p>

          <div style={{ display: 'grid', gap: 9 }}>
            {[
              '🎨 Muro personalizable 1-Clic + Portada PNG, GIF o Vídeo + Boombox Player',
              '💬 Chat largo con historial guardado, notas de voz y fuentes externas (.ttf/.woff2)',
              '📰 Bot automático de noticias Hip-Hop (US / Gringo, Latino & Mundial)',
            ].map((item) => (
              <div
                key={item}
                style={{
                  background: 'rgba(21,20,27,0.88)',
                  border: '1px solid rgba(139,32,255,0.28)',
                  borderLeft: '3px solid #FFC400',
                  borderRadius: 12,
                  padding: '10px 13px',
                  fontSize: '0.86rem',
                  color: '#F5F5F5',
                }}
              >
                {item}
              </div>
            ))}
          </div>
        </div>

        {/* Right Auth Card */}
        <div className="card" style={{ padding: 24, borderTop: '3px solid #8B20FF', boxShadow: '0 24px 60px rgba(0,0,0,0.72)' }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 18 }}>
            <button
              type="button"
              className={`btn ${mode === 'login' ? 'btn-gold' : ''}`}
              onClick={() => {
                setMode('login');
                setError('');
                setErrorCode('');
              }}
            >
              {t.auth.loginTab}
            </button>
            <button
              type="button"
              className={`btn ${mode === 'register' ? 'btn-gold' : ''}`}
              onClick={() => {
                setMode('register');
                setError('');
                setErrorCode('');
              }}
            >
              {t.auth.registerTab}
            </button>
          </div>

          {error && (
            <div
              style={{
                background: 'rgba(239,68,68,0.16)',
                border: '1px solid rgba(239,68,68,0.45)',
                color: '#fca5a5',
                borderRadius: 10,
                padding: '10px 12px',
                fontSize: '0.85rem',
                marginBottom: 14,
                display: 'grid',
                gap: 8,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: 7 }}>
                <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 2 }} />
                <span>{error}</span>
              </div>
              {errorCode === 'ACCOUNT_DEACTIVATED' && (
                <button
                  type="button"
                  className="btn btn-gold btn-sm"
                  disabled={loading}
                  onClick={() => (oauthModal ? submitOauth(null, true) : handleLogin(null, true))}
                >
                  <RotateCcw size={14} /> Reactivar mi cuenta y entrar
                </button>
              )}
            </div>
          )}

          {mode === 'login' ? (
            <form onSubmit={handleLogin} style={{ display: 'grid', gap: 12 }}>
              <div>
                <label style={{ fontSize: '0.8rem', color: '#a1a1aa', display: 'block', marginBottom: 5 }}>
                  {t.auth.identifierLabel}
                </label>
                <div style={{ position: 'relative' }}>
                  <User size={16} style={{ position: 'absolute', left: 12, top: 12, color: '#71717a' }} />
                  <input
                    className="input"
                    style={{ paddingLeft: 36 }}
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder={t.auth.identifierPlaceholder}
                    required
                  />
                </div>
              </div>

              <div>
                <label style={{ fontSize: '0.8rem', color: '#a1a1aa', display: 'block', marginBottom: 5 }}>
                  {t.auth.passwordLabel}
                </label>
                <div style={{ position: 'relative' }}>
                  <Lock size={16} style={{ position: 'absolute', left: 12, top: 12, color: '#71717a' }} />
                  <input
                    type={showLoginPwd ? 'text' : 'password'}
                    className="input"
                    style={{ paddingLeft: 36, paddingRight: 38 }}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowLoginPwd((v) => !v)}
                    style={{
                      position: 'absolute',
                      right: 8,
                      top: 9,
                      background: 'transparent',
                      border: 'none',
                      color: '#a1a1aa',
                      cursor: 'pointer',
                    }}
                    title="Mostrar / Ocultar contraseña"
                  >
                    {showLoginPwd ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              <button type="submit" className="btn btn-gold" disabled={loading} style={{ marginTop: 4 }}>
                <Mic size={16} /> {loading ? '...' : t.auth.submitLogin}
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowRecover(true);
                  setRecoverStep('request');
                  setRecoverErr('');
                  setRecoverMsg('');
                }}
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: '#00D9F5',
                  fontSize: '0.8rem',
                  cursor: 'pointer',
                  padding: '4px 0',
                  textDecoration: 'underline',
                  justifySelf: 'center',
                }}
              >
                ¿Olvidaste tu usuario o contraseña?
              </button>
            </form>
          ) : (
            <form onSubmit={handleRegister} style={{ display: 'grid', gap: 10 }}>
              <div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                  <div style={{ position: 'relative' }}>
                    <input
                      className="input"
                      style={{
                        paddingRight: 32,
                        borderColor:
                          regForm.username.length > 0
                            ? usernameValidation.valid
                              ? 'rgba(34,197,94,0.65)'
                              : 'rgba(239,68,68,0.65)'
                            : undefined,
                      }}
                      placeholder={t.auth.usernameLabel}
                      value={regForm.username}
                      onFocus={() => setUserRuleTip(true)}
                      onChange={(e) => setRegForm({ ...regForm, username: e.target.value })}
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setUserRuleTip((v) => !v)}
                      title="Ver reglas del nombre de usuario"
                      style={{
                        position: 'absolute',
                        right: 8,
                        top: 10,
                        background: 'transparent',
                        border: 'none',
                        color: '#00D9F5',
                        cursor: 'pointer',
                        padding: 0,
                      }}
                    >
                      <HelpCircle size={15} />
                    </button>
                  </div>
                  <input
                    className="input"
                    placeholder={t.auth.displayNameLabel}
                    value={regForm.display_name}
                    onChange={(e) => setRegForm({ ...regForm, display_name: e.target.value })}
                    required
                  />
                </div>
                <RulePopover
                  title="Reglas del Nombre de Usuario"
                  checks={usernameValidation.checks}
                  visible={userRuleTip}
                  onClose={() => setUserRuleTip(false)}
                />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                <div style={{ position: 'relative' }}>
                  <Mail size={14} style={{ position: 'absolute', left: 10, top: 13, color: '#71717a' }} />
                  <input
                    type="email"
                    className="input"
                    style={{ paddingLeft: 30 }}
                    placeholder={t.auth.emailLabel}
                    value={regForm.email}
                    onChange={(e) => setRegForm({ ...regForm, email: e.target.value })}
                  />
                </div>
                <div style={{ position: 'relative' }}>
                  <Phone size={14} style={{ position: 'absolute', left: 10, top: 13, color: '#71717a' }} />
                  <input
                    className="input"
                    style={{ paddingLeft: 30 }}
                    placeholder={t.auth.phoneLabel}
                    value={regForm.phone}
                    onChange={(e) => setRegForm({ ...regForm, phone: e.target.value })}
                  />
                </div>
              </div>
              <div style={{ fontSize: '0.73rem', color: '#9a96ae', marginTop: -4 }}>
                Un correo y un número de teléfono solo pueden usarse en una cuenta.
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                <input
                  className="input"
                  placeholder={t.auth.mcAliasLabel}
                  value={regForm.mc_alias}
                  onChange={(e) => setRegForm({ ...regForm, mc_alias: e.target.value })}
                />
                <input
                  className="input"
                  placeholder={t.auth.locationLabel}
                  value={regForm.location}
                  onChange={(e) => setRegForm({ ...regForm, location: e.target.value })}
                />
              </div>
              <div>
                <div style={{ position: 'relative' }}>
                  <input
                    type={showRegPwd ? 'text' : 'password'}
                    className="input"
                    style={{
                      paddingRight: 58,
                      borderColor:
                        regForm.password.length > 0
                          ? passwordValidation.valid
                            ? 'rgba(34,197,94,0.65)'
                            : 'rgba(239,68,68,0.65)'
                          : undefined,
                    }}
                    placeholder={t.auth.passwordLabel}
                    value={regForm.password}
                    onFocus={() => setPwdRuleTip(true)}
                    onChange={(e) => setRegForm({ ...regForm, password: e.target.value })}
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setPwdRuleTip((v) => !v)}
                    title="Ver reglas de contraseña"
                    style={{
                      position: 'absolute',
                      right: 32,
                      top: 10,
                      background: 'transparent',
                      border: 'none',
                      color: '#00D9F5',
                      cursor: 'pointer',
                      padding: 0,
                    }}
                  >
                    <HelpCircle size={15} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowRegPwd((v) => !v)}
                    title="Mostrar / Ocultar contraseña"
                    style={{
                      position: 'absolute',
                      right: 9,
                      top: 10,
                      background: 'transparent',
                      border: 'none',
                      color: '#a1a1aa',
                      cursor: 'pointer',
                      padding: 0,
                    }}
                  >
                    {showRegPwd ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
                <RulePopover
                  title="Reglas de Contraseña Segura"
                  checks={passwordValidation.checks}
                  visible={pwdRuleTip}
                  onClose={() => setPwdRuleTip(false)}
                />
              </div>
              <button type="submit" className="btn btn-gold" disabled={loading}>
                <Sparkles size={16} /> {loading ? '...' : t.auth.submitRegister}
              </button>
            </form>
          )}

          {/* Third-party OAuth buttons */}
          <div style={{ marginTop: 18, paddingTop: 16, borderTop: '1px solid rgba(255,255,255,0.08)' }}>
            <div style={{ fontSize: '0.78rem', color: '#a1a1aa', marginBottom: 10, textAlign: 'center' }}>
              {t.auth.thirdPartyTitle}
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => {
                  setOauthModal('google');
                  setOauthEmail('');
                  setOauthName('');
                }}
              >
                <span style={{ color: '#f87171', fontWeight: 800 }}>G</span> Google
              </button>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => {
                  setOauthModal('spotify');
                  setOauthEmail('');
                  setOauthName('');
                }}
              >
                <Headphones size={14} color="#22c55e" /> Spotify
              </button>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => {
                  setOauthModal('apple');
                  setOauthEmail('');
                  setOauthName('');
                }}
              >
                 Apple
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Account Recovery Modal */}
      {showRecover && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,0.78)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 16,
            zIndex: 110,
          }}
          onClick={() => setShowRecover(false)}
        >
          <div className="card" style={{ maxWidth: 420, width: '100%' }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <h3 className="font-display" style={{ fontSize: '1.35rem', margin: 0, color: '#FFC400' }}>
                RECUPERAR CUENTA
              </h3>
              <button type="button" className="btn btn-sm" onClick={() => setShowRecover(false)}>
                <X size={15} />
              </button>
            </div>
            <p style={{ fontSize: '0.82rem', color: '#a1a1aa', margin: '0 0 12px 0' }}>
              {recoverStep === 'request'
                ? 'Ingresa el correo de tu cuenta. Te enviaremos tu @usuario y un código de 6 dígitos para crear una nueva contraseña.'
                : 'Ingresa el código que llegó a tu correo y elige tu nueva contraseña.'}
            </p>

            {recoverErr && (
              <div
                style={{
                  background: 'rgba(239,68,68,0.16)',
                  border: '1px solid rgba(239,68,68,0.45)',
                  color: '#fca5a5',
                  borderRadius: 10,
                  padding: '8px 10px',
                  fontSize: '0.82rem',
                  marginBottom: 10,
                }}
              >
                {recoverErr}
              </div>
            )}
            {recoverMsg && (
              <div
                style={{
                  background: 'rgba(34,197,94,0.14)',
                  border: '1px solid rgba(34,197,94,0.4)',
                  color: '#bbf7d0',
                  borderRadius: 10,
                  padding: '8px 10px',
                  fontSize: '0.82rem',
                  marginBottom: 10,
                }}
              >
                {recoverMsg}
              </div>
            )}

            {recoverStep === 'request' ? (
              <form onSubmit={handleRequestRecovery} style={{ display: 'grid', gap: 10 }}>
                <input
                  type="email"
                  className="input"
                  value={recoverEmail}
                  onChange={(e) => setRecoverEmail(e.target.value)}
                  placeholder="tucorreo@ejemplo.com"
                  required
                />
                <button type="submit" className="btn btn-gold" disabled={recoverLoading}>
                  {recoverLoading ? 'Enviando...' : 'Enviar código y usuario'}
                </button>
              </form>
            ) : (
              <form onSubmit={handleResetPassword} style={{ display: 'grid', gap: 10 }}>
                <input
                  className="input"
                  value={recoverCode}
                  onChange={(e) => setRecoverCode(e.target.value)}
                  placeholder="Código de 6 dígitos"
                  required
                />
                <input
                  type="password"
                  className="input"
                  value={recoverNewPassword}
                  onFocus={() => setRecoverPwdTip(true)}
                  onChange={(e) => setRecoverNewPassword(e.target.value)}
                  placeholder="Nueva contraseña (mayús, minús, número, signo)"
                  required
                />
                <RulePopover
                  title="Reglas de Contraseña Segura"
                  checks={recoverPwdValidation.checks}
                  visible={recoverPwdTip}
                  onClose={() => setRecoverPwdTip(false)}
                />
                <button type="submit" className="btn btn-gold" disabled={recoverLoading}>
                  {recoverLoading ? 'Guardando...' : 'Cambiar contraseña y entrar'}
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Simulated Interactive OAuth Modal */}
      {oauthModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,0.75)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 16,
            zIndex: 100,
          }}
        >
          <div className="card" style={{ maxWidth: 400, width: '100%' }}>
            <h3 className="font-display" style={{ fontSize: '1.45rem', margin: '0 0 6px 0', color: '#FFC400' }}>
              Conectar con {oauthModal.toUpperCase()}
            </h3>
            <p style={{ fontSize: '0.84rem', color: '#a1a1aa', margin: '0 0 14px 0' }}>
              Flujo OAuth local: elige o personaliza la cuenta externa para entrar al instante.
            </p>
            <form onSubmit={submitOauth} style={{ display: 'grid', gap: 10 }}>
              <input
                className="input"
                type="email"
                value={oauthEmail}
                onChange={(e) => setOauthEmail(e.target.value)}
                placeholder="Email de la cuenta"
                required
              />
              <input
                className="input"
                value={oauthName}
                onChange={(e) => setOauthName(e.target.value)}
                placeholder="Nombre artístico / MC"
                required
              />
              <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 6 }}>
                <button type="button" className="btn btn-sm" onClick={() => setOauthModal(null)}>
                  Cancelar
                </button>
                <button type="submit" className="btn btn-gold btn-sm">
                  Autorizar y Entrar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
