import { useEffect, useState } from 'react'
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
