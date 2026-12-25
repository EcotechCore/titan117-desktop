// A CSV text as its header names and its rows; a row keeps its line number in the file.
export function parseCsv(text) {
  const lines = text.split('\n')
  const headers = lines[0].split(',')
  const rows = lines.slice(1).map((line, index) => ({ line: index + 2, cells: line.split(',') }))
  return { headers, rows }
}
