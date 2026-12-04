export const AUTH_POPUP_STORAGE_KEY = 'temp-nuxt-auth-utils-popup'
export const AUTH_COMPLETE_MESSAGE_TYPE = 'yixuan:auth-complete'

export interface AuthPopupSize {
  width?: number
  height?: number
}

export interface PopupWindowMetrics {
  outerWidth?: number
  outerHeight?: number
  screenX?: number
  screenY?: number
}

export interface PopupHostWindow extends PopupWindowMetrics {
  innerWidth?: number
  innerHeight?: number
  top?: PopupWindowMetrics | null
  open: Window['open']
}

function readPopupMetrics(win: PopupHostWindow): PopupWindowMetrics {
  try {
    const top = win.top
    if (top) {
      return {
        outerWidth: top.outerWidth,
        outerHeight: top.outerHeight,
        screenX: top.screenX,
        screenY: top.screenY
      }
    }
  } catch {
    // 跨域 iframe 无法读取 window.top 的几何属性，回退到当前窗口尺寸
  }

  return {
    outerWidth: win.outerWidth,
    outerHeight: win.outerHeight,
    screenX: win.screenX,
    screenY: win.screenY
  }
}

export function buildAuthPopupFeatures(win: PopupHostWindow, size: AuthPopupSize = {}): string {
  const width = size.width ?? 960
  const height = size.height ?? 600
  const metrics = readPopupMetrics(win)
  const outerHeight = metrics.outerHeight || win.innerHeight || height
  const outerWidth = metrics.outerWidth || win.innerWidth || width
  const top = Math.round(outerHeight / 2 + (metrics.screenY ?? 0) - height / 2)
  const left = Math.round(outerWidth / 2 + (metrics.screenX ?? 0) - width / 2)

  return `width=${width}, height=${height}, top=${top}, left=${left}, toolbar=no, location=no, directories=no, status=no, menubar=no, scrollbars=no, resizable=no, copyhistory=no`
}

export function openAuthPopup(route: string, size: AuthPopupSize = {}, win?: PopupHostWindow): Window | null {
  const target = win ?? (typeof window !== 'undefined' ? window : undefined)
  if (!target) return null

  return target.open(route, 'nuxt-auth-utils-popup', buildAuthPopupFeatures(target, size))
}
