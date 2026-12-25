export const ABOUT_DETAIL_FIELDS = [
  { key: 'full_name', label: 'Nombre', placeholder: 'Tu nombre (opcional)' },
  { key: 'age', label: 'Edad', placeholder: 'Ej. 24 años (opcional)' },
  { key: 'gender', label: 'Sexo', placeholder: 'Masculino / Femenino / Otro (opcional)' },
  { key: 'occupation', label: 'A qué se dedica', placeholder: 'Productor, estudiante, freestyle MC... (opcional)' },
  { key: 'favorite_genre', label: 'Género musical favorito', placeholder: 'Boom Bap, Trap, R&B, Rap Conciencia...' },
  { key: 'favorite_music', label: 'Música favorita', placeholder: 'Artistas o temas favoritos...' },
  { key: 'interests', label: 'Intereses', placeholder: 'Producción, batallas, diseño, eventos...' },
  { key: 'tastes', label: 'Gustos', placeholder: 'Cine, streetwear, graffiti, sneakers...' },
  { key: 'hobbies', label: 'Hobbies', placeholder: 'Escribir letras, hacer beats, skate...' },
];

export const EMPTY_ABOUT_DETAILS = {
  is_public: false,
  full_name: '',
  age: '',
  gender: '',
  occupation: '',
  favorite_genre: '',
  favorite_music: '',
  interests: '',
  tastes: '',
  hobbies: '',
};

export function sanitizeAboutDetails(raw) {
  let obj = raw;
  if (typeof raw === 'string') {
    try {
      obj = raw ? JSON.parse(raw) : {};
    } catch {
      obj = {};
    }
  }
  if (!obj || typeof obj !== 'object') obj = {};

  const out = { is_public: Boolean(obj.is_public) };
  for (const field of ABOUT_DETAIL_FIELDS) {
    out[field.key] = String(obj[field.key] || '').trim().slice(0, 160);
  }
  return out;
}

export function normalizeUsernameInput(raw) {
  return String(raw || '').trim().replace(/^@+/, '');
}

export function validateUsername(raw) {
  const body = normalizeUsernameInput(raw);
  const checks = [
    {
      id: 'length',
      label: 'Entre 3 y 24 caracteres (@ opcional al inicio)',
      ok: body.length >= 3 && body.length <= 24,
    },
    {
      id: 'lowercase',
      label: 'Solo letras minúsculas (sin mayúsculas)',
      ok: body.length > 0 && !/[A-Z]/.test(body),
    },
    {
      id: 'startsLetter',
      label: 'Debe empezar con una letra minúscula (a-z)',
      ok: /^[a-z]/.test(body),
    },
    {
      id: 'allowedChars',
      label: 'Solo letras minúsculas, números, _ o . (sin espacios ni signos especiales)',
      ok: /^[a-z0-9_.]+$/.test(body) && !/^[._]|[._]$|\.\./.test(body),
    },
  ];
  const valid = checks.every((c) => c.ok);
  const failed = checks.find((c) => !c.ok);
  return {
    valid,
    cleanUsername: body,
    checks,
    error: failed ? `Usuario inválido: ${failed.label}` : '',
  };
}

export function validatePassword(raw) {
  const pwd = String(raw || '');
  const checks = [
    {
      id: 'length',
      label: 'Mínimo 8 caracteres',
      ok: pwd.length >= 8 && pwd.length <= 72,
    },
    {
      id: 'noSpaces',
      label: 'Sin espacios en blanco',
      ok: pwd.length > 0 && !/\s/.test(pwd),
    },
    {
      id: 'upper',
      label: 'Al menos 1 letra MAYÚSCULA (A-Z)',
      ok: /[A-Z]/.test(pwd),
    },
    {
      id: 'lower',
      label: 'Al menos 1 letra minúscula (a-z)',
      ok: /[a-z]/.test(pwd),
    },
    {
      id: 'number',
      label: 'Al menos 1 número (0-9)',
      ok: /[0-9]/.test(pwd),
    },
    {
      id: 'symbol',
      label: 'Al menos 1 signo especial (ej. ! @ # $ % & * . _ -)',
      ok: /[^A-Za-z0-9\s]/.test(pwd),
    },
  ];
  const valid = checks.every((c) => c.ok);
  const failed = checks.find((c) => !c.ok);
  return {
    valid,
    checks,
    error: failed ? `Contraseña inválida: ${failed.label}` : '',
  };
}

export function normalizeEmail(raw) {
  const val = String(raw || '').trim().toLowerCase();
  if (!val) return null;
  return val;
}

export function isValidEmail(email) {
  return Boolean(email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email));
}

export function normalizePhone(raw) {
  const cleaned = String(raw || '').trim().replace(/[\s\-().]/g, '');
  if (!cleaned) return null;
  return cleaned;
}

export function isValidPhone(phone) {
  return Boolean(phone && /^\+?\d{7,15}$/.test(phone));
}
