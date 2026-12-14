"use client";

import {
  DndContext,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  rectSortingStrategy,
  sortableKeyboardCoordinates,
  useSortable,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical, X } from "lucide-react";
import type { ReactNode } from "react";

export type GridPhoto = {
  id: string;
  url: string;
  name: string;
  upload:
    | { state: "uploading"; progress: number }
    | { state: "done"; path: string }
    | { state: "error"; message: string }
    | { state: "idle" };
};

/** Photo thumbnails you can drag (mouse), long-press-and-drag (phone) or move with the keyboard to reorder. */
export function PhotoGrid<T extends GridPhoto>({
  photos,
  onReorder,
  onRemove,
  onSelect,
  addTile,
}: {
  photos: T[];
  onReorder: (next: T[]) => void;
  onRemove: (photo: T) => void;
  onSelect: (index: number) => void;
  addTile?: ReactNode;
}) {
  const sensors = useSensors(
    // A small move starts a drag on desktop, so clicks on ✕ still work.
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    // On phones, press and hold briefly, so normal scrolling isn't hijacked.
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    const from = photos.findIndex((p) => p.id === active.id);
    const to = photos.findIndex((p) => p.id === over.id);
    onReorder(arrayMove(photos, from, to));
    onSelect(to);
  };

  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
      <SortableContext items={photos.map((p) => p.id)} strategy={rectSortingStrategy}>
        <div className="photo-grid">
          {photos.map((p, i) => (
            <Tile
              key={p.id}
              photo={p}
              index={i}
              isCover={i === 0 && photos.length > 1}
              canDrag={photos.length > 1}
              onRemove={() => onRemove(p)}
              onSelect={() => onSelect(i)}
            />
          ))}
          {addTile}
        </div>
      </SortableContext>
    </DndContext>
  );
}

function Tile({
  photo,
  index,
  isCover,
  canDrag,
  onRemove,
  onSelect,
}: {
  photo: GridPhoto;
  index: number;
  isCover: boolean;
  canDrag: boolean;
  onRemove: () => void;
  onSelect: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: photo.id,
    disabled: !canDrag,
  });
  return (
    <div
      ref={setNodeRef}
      className={`photo-tile${photo.upload.state === "error" ? " failed" : ""}${isDragging ? " dragging" : ""}${canDrag ? " draggable" : ""}`}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      {...attributes}
      {...listeners}
      aria-label={`Photo ${index + 1}${isCover ? ", cover" : ""}: ${photo.name}.${canDrag ? " Press space, then arrow keys to move." : ""}`}
      aria-roledescription={canDrag ? "sortable photo" : undefined}
      onClick={onSelect}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={photo.url} alt="" draggable={false} />
      {isCover && <span className="tile-badge">Cover</span>}
      {canDrag && (
        <span className="tile-grip" aria-hidden="true">
          <GripVertical />
        </span>
      )}
      <button
        type="button"
        className="tile-remove"
        aria-label={`Remove ${photo.name}`}
        onPointerDown={(e) => e.stopPropagation()}
        onTouchStart={(e) => e.stopPropagation()}
        onKeyDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.stopPropagation();
          onRemove();
        }}
      >
        <X aria-hidden="true" />
      </button>
      {photo.upload.state === "uploading" && (
        <span className="tile-progress" aria-hidden="true">
          <span style={{ width: `${photo.upload.progress}%` }} />
        </span>
      )}
    </div>
  );
}
