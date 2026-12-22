// Copy text when the user presses a Copy button. The window is given no clipboard
// permission (main/window.ts allows the microphone only), so the page's own clipboard call
// is refused; the browser's copy command works on a press without any permission.

/** Copies `text`; true when it reached the clipboard. Call it from a click or a key press. */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    // Refused without the permission: use the copy command on a selection instead.
  }
  const area = document.createElement('textarea')
  area.value = text
  area.setAttribute('readonly', '')
  area.setAttribute('aria-hidden', 'true')
  area.className = 'copy-scratch'
  document.body.appendChild(area)
  const before = document.activeElement instanceof HTMLElement ? document.activeElement : null
  try {
    area.select()
    return document.execCommand('copy')
  } catch {
    return false
  } finally {
    area.remove()
    before?.focus()
  }
}
