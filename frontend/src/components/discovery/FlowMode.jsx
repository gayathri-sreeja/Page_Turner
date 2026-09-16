import { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import { motion, useMotionValue, useTransform, useMotionValueEvent, animate } from 'framer-motion';
import { getFlowGeometry, flowSlotAngle, flowPosition, angleDelta } from './layout';
import BookCoverFallback from './BookCoverFallback';

const ITEM_WIDTH = 118;
const ITEM_HEIGHT = 172;
const DRAG_SENSITIVITY = 0.28;
const WHEEL_SENSITIVITY = 0.18;

// Given a raw rotation value, finds the nearest rotation that puts some
// book exactly at the selected slot, and which integer slot that is.
function nearestSnap(rotation, selectedAngle, slot) {
  const k = Math.round((selectedAngle - rotation) / slot);
  return { rotation: selectedAngle - slot * k, slotIndex: k };
}

// Shortest-path target rotation for jumping to a given book index
// (adds/subtracts full turns so the animation never spins further than necessary).
function targetForIndex(currentRotation, index, selectedAngle, slot) {
  const raw = selectedAngle - index * slot;
  const turns = Math.round((currentRotation - raw) / 360);
  return raw + turns * 360;
}

export default function FlowMode({ books, size, rotation: initialRotation, onSettle, onOpenBook }) {
  const total = books.length;
  const slot = 360 / total;
  const geometry = useMemo(() => getFlowGeometry(size.width, size.height), [size.width, size.height]);

  const rotation = useMotionValue(initialRotation || 0);
  const [selectedIndex, setSelectedIndex] = useState(() => {
    const { slotIndex } = nearestSnap(rotation.get(), geometry.selectedAngle, slot);
    return ((slotIndex % total) + total) % total;
  });
  const dragControlsRef = useRef(null);
  const wheelTimeoutRef = useRef(null);
  const didDragRef = useRef(false);

  useMotionValueEvent(rotation, 'change', (r) => {
    const { slotIndex } = nearestSnap(r, geometry.selectedAngle, slot);
    const idx = ((slotIndex % total) + total) % total;
    setSelectedIndex((prev) => (prev === idx ? prev : idx));
  });

  const settle = useCallback(
    (velocity) => {
      dragControlsRef.current?.stop();
      dragControlsRef.current = animate(rotation, rotation.get() + velocity * 0.25, {
        type: 'inertia',
        velocity,
        power: 0.6,
        timeConstant: 280,
        restDelta: 0.4,
        modifyTarget: (target) => nearestSnap(target, geometry.selectedAngle, slot).rotation,
        onComplete: () => onSettle(rotation.get()),
      });
    },
    [rotation, geometry.selectedAngle, slot, onSettle]
  );

  const goToIndex = useCallback(
    (index) => {
      dragControlsRef.current?.stop();
      const target = targetForIndex(rotation.get(), index, geometry.selectedAngle, slot);
      dragControlsRef.current = animate(rotation, target, {
        type: 'spring',
        stiffness: 240,
        damping: 28,
        onComplete: () => onSettle(rotation.get()),
      });
    },
    [rotation, geometry.selectedAngle, slot, onSettle]
  );

  function handlePan(_e, info) {
    didDragRef.current = true;
    dragControlsRef.current?.stop();
    rotation.set(rotation.get() + info.delta.x * DRAG_SENSITIVITY);
  }

  function handlePanEnd(_e, info) {
    settle(info.velocity.x * DRAG_SENSITIVITY * 0.06);
    // Native click fires on pointerup after a pan too — swallow the very
    // next click so releasing a drag over a book doesn't select/open it.
    setTimeout(() => { didDragRef.current = false; }, 0);
  }

  function handleItemSelect(index, book) {
    if (didDragRef.current) return;
    if (index === selectedIndex) onOpenBook(book);
    else goToIndex(index);
  }

  const stageRef = useRef(null);

  // React attaches wheel listeners as passive by default, so preventDefault()
  // inside a synthetic onWheel handler is a no-op (and logs a warning).
  // A native listener with { passive: false } is required to actually stop
  // the page from scrolling while the user spins the carousel.
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;

    function handleWheel(e) {
      e.preventDefault();
      dragControlsRef.current?.stop();
      rotation.set(rotation.get() + e.deltaY * WHEEL_SENSITIVITY);
      clearTimeout(wheelTimeoutRef.current);
      wheelTimeoutRef.current = setTimeout(() => settle(0), 140);
    }

    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => el.removeEventListener('wheel', handleWheel);
  }, [rotation, settle]);

  function handleKeyDown(e) {
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      e.preventDefault();
      goToIndex(selectedIndex + 1);
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      e.preventDefault();
      goToIndex(selectedIndex - 1);
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onOpenBook(books[selectedIndex]);
    }
  }

  if (!size.width) return <div className="flow-stage" />;

  return (
    <motion.div
      ref={stageRef}
      className="flow-stage"
      onPan={handlePan}
      onPanEnd={handlePanEnd}
      onKeyDown={handleKeyDown}
      tabIndex={0}
      role="listbox"
      aria-label="Book carousel — drag, scroll, or use arrow keys to browse"
      aria-activedescendant={`flow-item-${selectedIndex}`}
    >
      {books.map((book, index) => (
        <FlowItem
          key={book.id}
          id={`flow-item-${index}`}
          book={book}
          index={index}
          total={total}
          selectedIndex={selectedIndex}
          rotation={rotation}
          geometry={geometry}
          isSelected={index === selectedIndex}
          onSelect={() => handleItemSelect(index, book)}
        />
      ))}
    </motion.div>
  );
}

function circularDistance(a, b, total) {
  const d = Math.abs(a - b);
  return Math.min(d, total - d);
}

function FlowItem({ id, book, index, total, selectedIndex, rotation, geometry, isSelected, onSelect }) {
  const baseAngle = flowSlotAngle(index, total);

  const x = useTransform(rotation, (r) => flowPosition(geometry, baseAngle + r).x - ITEM_WIDTH / 2);
  const y = useTransform(rotation, (r) => flowPosition(geometry, baseAngle + r).y - ITEM_HEIGHT / 2);
  const scale = useTransform(rotation, (r) => {
    const d = Math.abs(angleDelta(baseAngle + r, geometry.selectedAngle));
    const t = Math.min(d / 95, 1);
    return 1.18 - t * 0.5;
  });
  const opacity = useTransform(rotation, (r) => {
    const d = Math.abs(angleDelta(baseAngle + r, geometry.selectedAngle));
    if (d > 145) return 0;
    return 1 - Math.min(d / 145, 1) * 0.7;
  });

  const zIndex = total - circularDistance(index, selectedIndex, total);

  return (
    <motion.div className="flow-item" style={{ position: 'absolute', left: x, top: y, zIndex }}>
      <motion.div
        className={`flow-item-scale${isSelected ? ' is-selected' : ''}`}
        style={{ scale, opacity }}
      >
        <button
          id={id}
          className="flow-item-hover"
          role="option"
          aria-selected={isSelected}
          onClick={onSelect}
        >
          {book.coverUrl
            ? <img src={book.coverUrl} alt="" draggable={false} />
            : <BookCoverFallback title={book.title} genre={book.genre} />}
        </button>
      </motion.div>
    </motion.div>
  );
}
