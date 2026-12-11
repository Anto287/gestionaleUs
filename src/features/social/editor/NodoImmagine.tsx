import { useImg, OMBRA_PROPS } from './useImg'
import { Image as KImage } from 'react-konva'
import type Konva from 'konva'
import { type ElImmagine } from './scene'

/** Eventi comuni ai nodi selezionabili della tela. */
export interface EventiNodo {
  preventDefault: boolean
  draggable: boolean
  onMouseDown: () => void
  onTap: () => void
  onDblClick: () => void
  onDblTap: () => void
  onDragMove: (e: Konva.KonvaEventObject<DragEvent>) => void
  onDragEnd: (e: Konva.KonvaEventObject<DragEvent>) => void
  onTransformEnd: (e: Konva.KonvaEventObject<Event>) => void
}

export function NodoImmagine({
  el,
  comuni,
  onRef,
}: {
  el: ElImmagine
  comuni: EventiNodo
  onRef: (node: Konva.Image | null) => void
}) {
  const img = useImg(el.src)
  return (
    <KImage
      ref={onRef}
      image={img}
      x={el.x}
      y={el.y}
      width={el.larghezza}
      height={el.altezza}
      rotation={el.rotation}
      opacity={el.opacita ?? 1}
      shadowEnabled={!!el.ombra}
      {...OMBRA_PROPS}
      {...comuni}
    />
  )
}
