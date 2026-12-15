/** Logto shares credentials through localStorage. Signal identity changes without storing a token or subject. */
const key = 'tayarishe.session-change';
let marker: string | null = null;

function read() {
  try { return localStorage.getItem(key); } catch { return null; }
}

export function observeLogin(onChange: () => void) {
  marker = read();
  const check = (event: StorageEvent) => {
    if (event.key === null || (event.key === key && !sameLogin())) onChange();
  };
  window.addEventListener('storage', check);
  return () => window.removeEventListener('storage', check);
}

export function sameLogin() { return marker === read(); }

export function changeLogin() {
  try {
    marker = crypto.randomUUID();
    localStorage.setItem(key, marker);
  } catch { marker = read(); }
}

export async function bounded<T>(work: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([work, new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new DOMException('Sign-in timed out. Please retry.', 'TimeoutError')), 15000);
    })]);
  } finally { clearTimeout(timer); }
}
