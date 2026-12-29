/**
 * Ref for a horizontal scroller with a hidden scrollbar (see scroll-fade-x in index.css): flags the
 * edges that hide content so they fade out, and lets a mouse wheel scroll it sideways.
 */
export function horizontalScroller(el: HTMLElement | null) {
  if (!el) return;
  const update = () => {
    const max = el.scrollWidth - el.clientWidth;
    el.toggleAttribute('data-fade-start', el.scrollLeft > 1);
    el.toggleAttribute('data-fade-end', el.scrollLeft < max - 1);
  };
  const onWheel = (e: WheelEvent) => {
    const max = el.scrollWidth - el.clientWidth;
    if (max <= 0 || Math.abs(e.deltaX) >= Math.abs(e.deltaY)) return;
    const atLimit = e.deltaY < 0 ? el.scrollLeft <= 0 : el.scrollLeft >= max - 1;
    if (atLimit) return;
    e.preventDefault();
    el.scrollLeft += e.deltaY;
  };
  const observer = new ResizeObserver(update);
  observer.observe(el);
  el.addEventListener('scroll', update, { passive: true });
  el.addEventListener('wheel', onWheel, { passive: false });
  update();
  return () => {
    observer.disconnect();
    el.removeEventListener('scroll', update);
    el.removeEventListener('wheel', onWheel);
  };
}

/**
 * Ref for an item of a horizontal scroller: scrolls its parent (never the page, unlike
 * scrollIntoView) so the item is clear of the faded edges.
 */
export function revealInScroller(el: HTMLElement | null) {
  const scroller = el?.parentElement;
  if (!el || !scroller) return;
  const fade = 40;
  const item = el.getBoundingClientRect();
  const view = scroller.getBoundingClientRect();
  if (item.left < view.left + fade) scroller.scrollLeft -= view.left + fade - item.left;
  else if (item.right > view.right - fade) scroller.scrollLeft += item.right - (view.right - fade);
}
