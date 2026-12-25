function splitLine(line) {
  const cells = []
  let cell = ''
  let quoted = false
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]
    if (quoted) {
      if (ch !== '"') cell += ch
      else if (line[i + 1] === '"') {
        cell += '"'
        i++
      } else quoted = false
    } else if (ch === '"') quoted = true
    else if (ch === ',') {
      cells.push(cell)
      cell = ''
    } else cell += ch
  }
  cells.push(cell)
  return cells
}

// A CSV text as its header names and its rows; a row keeps its line number in the file.
export function parseCsv(text) {
  const lines = text.split('\n').map((line) => line.replace(/\r$/, ''))
  const headers = splitLine(lines[0] ?? '').map((name) => name.trim().toLowerCase())
  const rows = []
  lines.forEach((line, index) => {
    if (index === 0 || line.trim() === '') return
    rows.push({ line: index + 1, cells: splitLine(line) })
  })
  return { headers, rows }
}
