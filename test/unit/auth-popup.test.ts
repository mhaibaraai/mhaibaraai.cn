import { describe, expect, it, vi } from 'vitest'
import type { PopupHostWindow } from '~/utils/auth-popup'
import { buildAuthPopupFeatures, openAuthPopup } from '~/utils/auth-popup'

function createCrossOriginTop(): PopupHostWindow['top'] {
  const throwSecurityError = () => {
    throw new DOMException(
      'Blocked a frame with origin "https://mhaibaraai.me" from accessing a cross-origin frame.',
      'SecurityError'
    )
  }

  return Object.defineProperties({}, {
    outerWidth: { get: throwSecurityError },
    outerHeight: { get: throwSecurityError },
    screenX: { get: throwSecurityError },
    screenY: { get: throwSecurityError }
  })
}

describe('auth-popup', () => {
  it('跨域 iframe 中访问 window.top 抛出 SecurityError 时回退到当前窗口尺寸打开弹窗', () => {
    const popupWindow = {} as Window
    const open = vi.fn<PopupHostWindow['open']>(() => popupWindow)
    const win: PopupHostWindow = {
      outerWidth: 1440,
      outerHeight: 900,
      screenX: 100,
      screenY: 50,
      innerWidth: 1200,
      innerHeight: 800,
      top: createCrossOriginTop(),
      open
    }

    const result = openAuthPopup('/auth/github', undefined, win)

    expect(result).toBe(popupWindow)
    expect(open).toHaveBeenCalledTimes(1)
    expect(open).toHaveBeenCalledWith(
      '/auth/github',
      'nuxt-auth-utils-popup',
      'width=960, height=600, top=200, left=340, toolbar=no, location=no, directories=no, status=no, menubar=no, scrollbars=no, resizable=no, copyhistory=no'
    )
  })

  it('同源顶层窗口可读时使用 window.top 尺寸居中并保留多屏负坐标', () => {
    const open = vi.fn<PopupHostWindow['open']>(() => null)
    const win: PopupHostWindow = {
      outerWidth: 800,
      outerHeight: 600,
      screenX: 0,
      screenY: 0,
      top: {
        outerWidth: 1920,
        outerHeight: 1080,
        screenX: -1920,
        screenY: -200
      },
      open
    }

    const features = buildAuthPopupFeatures(win)

    expect(features).toBe(
      'width=960, height=600, top=40, left=-1440, toolbar=no, location=no, directories=no, status=no, menubar=no, scrollbars=no, resizable=no, copyhistory=no'
    )
  })

  it('window.top 为空或外框尺寸为 0 时回退到 innerWidth/innerHeight 或弹窗自身宽高，并支持自定义尺寸', () => {
    const open = vi.fn<PopupHostWindow['open']>(() => null)
    const winWithInner: PopupHostWindow = {
      outerWidth: 0,
      outerHeight: 0,
      innerWidth: 1000,
      innerHeight: 700,
      top: null,
      open
    }

    expect(buildAuthPopupFeatures(winWithInner, { width: 640, height: 480 })).toBe(
      'width=640, height=480, top=110, left=180, toolbar=no, location=no, directories=no, status=no, menubar=no, scrollbars=no, resizable=no, copyhistory=no'
    )

    const winWithoutInner: PopupHostWindow = {
      top: null,
      open
    }

    expect(buildAuthPopupFeatures(winWithoutInner, { width: 640, height: 480 })).toBe(
      'width=640, height=480, top=0, left=0, toolbar=no, location=no, directories=no, status=no, menubar=no, scrollbars=no, resizable=no, copyhistory=no'
    )
  })

  it('弹窗被拦截或无浏览器窗口时安全返回 null', () => {
    const blockedWin: PopupHostWindow = {
      outerWidth: 1280,
      outerHeight: 800,
      open: vi.fn<PopupHostWindow['open']>(() => null)
    }

    expect(openAuthPopup('/auth/github', {}, blockedWin)).toBeNull()
    expect(openAuthPopup('/auth/github')).toBeNull()
  })
})
