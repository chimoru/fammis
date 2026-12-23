import { useEffect } from 'react'

/**
 * Colours the page behind a kid screen, so the iPhone status bar area, the home
 * indicator area and the overscroll ("rubber band") match the screen instead of
 * showing the grey background of the parent pages.
 */
export function useKidBackground(color: string) {
  useEffect(() => {
    const previous = document.body.style.backgroundColor
    document.body.style.backgroundColor = color
    return () => {
      document.body.style.backgroundColor = previous
    }
  }, [color])
}

export const KID_CREAM = '#fff6e0'
export const KID_WINTER = '#b9daf5'
export const KID_SKY = '#2b5fd9'
