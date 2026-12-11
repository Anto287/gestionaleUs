import { useEffect,useState } from 'react'
import { Image as KImage } from 'react-konva'
import type Konva from 'konva'
import {
type ElImmagine
} from './scene'

/** Ombra morbida comune (attiva solo con el.ombra). */
export const OMBRA_PROPS = {
  shadowColor: 'rgba(18,12,7,0.6)',
  shadowBlur: 18,
  shadowOffsetY: 8,
} as const
/** Carica un'immagine da src e la ridà quando è pronta. */
export function useImg(src?: string) {
  const [loaded, setLoaded] = useState<{ src: string; img: HTMLImageElement }>()
  useEffect(() => {
    if (!src) {
      setLoaded(undefined)
      return
    }
    const i = new window.Image()
    i.crossOrigin = 'anonymous'
    i.onload = () => setLoaded({ src, img: i })
    i.src = src
    return () => {
      i.onload = null
    }
  }, [src])
  return loaded && loaded.src === src ? loaded.img : undefined
}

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
