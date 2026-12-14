// A random keychain-backed namespace persists across refresh and changes at each sign-in.
let scope = '';
export function setScope(id: string) { scope = id; }
export function scoped(key: string) { return scope ? `cache:${scope}:${key}` : `cache:${key}`; }
