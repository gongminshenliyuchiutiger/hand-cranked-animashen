/**
 * 左下角吉祥物自由拖曳模組
 * 支援滑鼠與觸控，將吉祥物移動到畫面任何地方並防止移出可視範圍
 */
export function initDraggableMascot(el) {
  if (!el) return;

  let isDragging = false;
  let offsetX = 0;
  let offsetY = 0;
  let hasMoved = false;

  const clampPosition = (left, top) => {
    const pad = 6;
    const maxLeft = Math.max(pad, window.innerWidth - el.offsetWidth - pad);
    const maxTop = Math.max(pad, window.innerHeight - el.offsetHeight - pad);
    return {
      left: Math.min(Math.max(pad, left), maxLeft),
      top: Math.min(Math.max(pad, top), maxTop),
    };
  };

  el.addEventListener("pointerdown", (e) => {
    isDragging = true;
    hasMoved = true;
    el.classList.add("dragging");

    const rect = el.getBoundingClientRect();
    offsetX = e.clientX - rect.left;
    offsetY = e.clientY - rect.top;

    // 切換為 left/top 定位，方便全畫面自由移動
    el.style.left = `${rect.left}px`;
    el.style.top = `${rect.top}px`;
    el.style.bottom = "auto";
    el.style.right = "auto";

    el.setPointerCapture(e.pointerId);
    e.preventDefault();
  });

  el.addEventListener("pointermove", (e) => {
    if (!isDragging) return;
    const pos = clampPosition(e.clientX - offsetX, e.clientY - offsetY);
    el.style.left = `${pos.left}px`;
    el.style.top = `${pos.top}px`;
  });

  const endDrag = (e) => {
    if (!isDragging) return;
    isDragging = false;
    el.classList.remove("dragging");
    if (e.pointerId !== undefined && el.hasPointerCapture(e.pointerId)) {
      el.releasePointerCapture(e.pointerId);
    }
  };

  el.addEventListener("pointerup", endDrag);
  el.addEventListener("pointercancel", endDrag);

  // 視窗縮放時確保吉祥物仍保持在螢幕範圍內
  window.addEventListener("resize", () => {
    if (!hasMoved) return;
    const rect = el.getBoundingClientRect();
    const pos = clampPosition(rect.left, rect.top);
    el.style.left = `${pos.left}px`;
    el.style.top = `${pos.top}px`;
  });
}
