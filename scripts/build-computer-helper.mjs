// Builds the computer-use helper (decisions §89.12) with the C# compiler that
// is part of Windows' .NET Framework 4.8: nothing to install, no dependency.
// Output: build/helper/titan-computer.exe (x64), shipped as an extra resource
// and signed with the app.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
if (process.platform !== 'win32') {
  console.log('The computer-use helper is Windows only; skipped.')
  process.exit(0)
}
const framework = join(
  process.env.WINDIR ?? 'C:\\Windows',
  'Microsoft.NET',
  'Framework64',
  'v4.0.30319'
)
const csc = join(framework, 'csc.exe')
if (!existsSync(csc)) {
  console.error(`The .NET Framework compiler wasn't found at ${csc}.`)
  process.exit(1)
}
const source = join(root, 'helper', 'computer')
const out = join(root, 'build', 'helper')
mkdirSync(out, { recursive: true })
const refs = [
  'System.dll',
  'System.Core.dll',
  'System.Drawing.dll',
  'System.Windows.Forms.dll',
  'System.Web.Extensions.dll',
  'WPF\\UIAutomationClient.dll',
  'WPF\\UIAutomationTypes.dll',
  'WPF\\WindowsBase.dll'
].map((name) => `/reference:${join(framework, name)}`)
execFileSync(
  csc,
  [
    '/nologo',
    '/target:winexe',
    '/platform:x64',
    '/optimize+',
    '/warnaserror+',
    `/out:${join(out, 'titan-computer.exe')}`,
    ...refs,
    ...readdirSync(source)
      .filter((f) => f.endsWith('.cs'))
      .map((f) => join(source, f))
  ],
  { stdio: 'inherit' }
)
console.log('Built build/helper/titan-computer.exe')
