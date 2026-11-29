/// <reference types="vite/client" />

/** Titan's eyes engine (bot.js, bloub, MIT), loaded by ui.tsx. */
interface TitanBotHandle {
  setColor(color: string): void
  setState(state: string): void
  setExpression(expression: string): void
  destroy(): void
}
interface Window {
  TitanBot: {
    mount(
      svg: SVGSVGElement,
      options: {
        expression?: string
        color?: string
        follow?: boolean
        still?: boolean
        state?: string
      }
    ): TitanBotHandle
  }
}
