/** Bound unattended work. Never time out a learner in the system sign-in browser. */
export async function withDeadline<T>(request: Promise<T>, ms = 12000): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([request, new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error('Connection timed out. Check your connection and retry.')), ms);
    })]);
  } finally {
    clearTimeout(timer);
  }
}
