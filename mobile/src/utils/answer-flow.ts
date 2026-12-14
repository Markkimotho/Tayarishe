/** Keep the first word immediate, batch the rest, and never lose a partial reply on Stop. */
export function answerBuffer(write: (text: string) => void) {
  let pending = '';
  let timer: ReturnType<typeof setTimeout> | undefined;
  function drain() {
    timer = undefined;
    if (pending) {
      const text = pending;
      pending = '';
      write(text);
    }
  }
  return {
    push(text: string) {
      if (!text) return;
      if (timer !== undefined) { pending += text; return; }
      write(text);
      timer = setTimeout(drain, 50);
    },
    finish() { clearTimeout(timer); drain(); },
    cancel() { clearTimeout(timer); timer = undefined; pending = ''; },
  };
}

/** Only a user scroll can detach the reader. Content growth alone never does. */
export function followReader(onDetached?: (detached: boolean) => void) {
  let pinned = true;
  let dragging = false;
  let userScroll = false;
  let frame: number | undefined;
  let animateNext = false;
  function cancel() {
    if (frame !== undefined) cancelAnimationFrame(frame);
    frame = undefined;
  }
  return {
    reset(animated: boolean) {
      cancel();
      pinned = true;
      dragging = userScroll = false;
      animateNext = animated;
      onDetached?.(false);
    },
    begin() {
      cancel();
      dragging = userScroll = true;
      pinned = animateNext = false;
    },
    position(distance: number, ended = false) {
      if (!userScroll) return;
      if (ended) dragging = false;
      pinned = !dragging && distance <= 48;
      if (pinned) userScroll = false;
      if (!dragging) onDetached?.(!pinned);
    },
    changed(jump: (animated: boolean) => void) {
      if (!pinned || frame !== undefined) return;
      frame = requestAnimationFrame(() => {
        frame = undefined;
        if (pinned) jump(animateNext);
        animateNext = false;
      });
    },
    cancel,
  };
}
