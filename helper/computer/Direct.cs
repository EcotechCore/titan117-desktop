// Input sent straight to the app's window (decisions §90.10).
//
// Where the app takes it, an action goes to the control through UI Automation or
// as a message to the window that has it, and the user's pointer stays where it
// is. Every action here checks its effect: the control's own state (a scroll
// position, a field's text, a toggle) or a change in what the window shows. An
// app that ignored it gets `done: false`, and the engine then does the same thing
// with the real mouse and keys, as before.
//
// Nothing here is a way round a check. Each entry point starts with the same
// ones the real mouse and keys start with: the task isn't paused or stopped
// (`Watch.RequireRunning`), the window is one of the task's apps at a level that
// allows the action (`Windows.Require`), and a password field is never typed
// into. Keys and shortcuts are never sent this way: a posted key message doesn't
// change the keyboard's state, so Ctrl+S would arrive as a plain S.
//
// The idea of acting on a window without the pointer, and what posted messages
// can't do, come from freefall's `clients/windows/src/background.rs` (MIT; see
// SOURCES.md). The code is ours, in C# over UI Automation.
using System;
using System.Drawing;
using System.Drawing.Imaging;
using System.Threading;
using System.Windows.Automation;

namespace Titan117.Computer
{
    internal static class Direct
    {
        const uint WM_CHAR = 0x0102, WM_MOUSEWHEEL = 0x020A, WM_MOUSEHWHEEL = 0x020E;
        const uint SMTO_ABORTIFHUNG = 0x0002;
        const uint GA_ROOT = 2;
        /** How long an app has to show that it took an action. */
        const int EffectMs = 400;
        /** Mean difference of two grey thumbnails from which the window counts as changed. */
        const double Changed = 0.35;
        /** A wheel notch is about three lines; UI Automation scrolls one line at a time. */
        const int LinesPerNotch = 3;

        /** A small grey picture of a window as the screen shows it; null when it can't be made. */
        public static byte[] Look(Native.RECT r)
        {
            int w = r.Right - r.Left, h = r.Bottom - r.Top;
            if (w <= 0 || h <= 0 || w > 8000 || h > 8000) return null;
            try
            {
                using (Bitmap seen = new Bitmap(w, h, PixelFormat.Format24bppRgb))
                {
                    using (Graphics g = Graphics.FromImage(seen))
                        g.CopyFromScreen(r.Left, r.Top, 0, 0, new Size(w, h));
                    return Actions.Thumb(seen);
                }
            }
            catch { return null; }
        }

        static bool Differs(byte[] a, byte[] b)
        {
            if (a == null || b == null || a.Length != b.Length) return false;
            long sum = 0;
            for (int i = 0; i < a.Length; i++) sum += Math.Abs(a[i] - b[i]);
            return (double)sum / a.Length >= Changed;
        }

        /** Whether the window came to look different from `before` within the time an app gets. */
        public static bool SawChange(Native.RECT r, byte[] before)
        {
            if (before == null) return false;
            for (int waited = 0; waited <= EffectMs; waited += 50)
            {
                Thread.Sleep(50);
                if (Differs(before, Look(r))) return true;
            }
            return false;
        }

        /** Waits for `settled` to hold, for as long as an app gets to show an effect. */
        public static bool Until(Func<bool> settled)
        {
            for (int waited = 0; waited <= EffectMs; waited += 40)
            {
                try { if (settled()) return true; }
                catch { return false; }
                Thread.Sleep(40);
            }
            return false;
        }

        /**
         * Scrolls what is at a point without the pointer. Returns how it was done: "pattern"
         * (UI Automation, seen in the scroll position), "message" (a wheel message to the
         * window there, seen in the window's picture), or null: the app ignored both, and the
         * real wheel is to be turned.
         */
        public static string Scroll(int x, int y, int dx, int dy)
        {
            Watch.RequireRunning();
            WindowInfo w = Windows.RootAt(x, y);
            Windows.Require(w, "scrolling", "full", "click");
            if (dx == 0 && dy == 0) return null;

            try
            {
                AutomationElement e = AutomationElement.FromPoint(new System.Windows.Point(x, y));
                TreeWalker up = TreeWalker.ControlViewWalker;
                for (int depth = 0; e != null && depth < 16; depth++)
                {
                    // Never out of the task's own window into another program's.
                    if ((uint)e.Current.ProcessId != w.App.Pid) break;
                    object pattern;
                    if (e.TryGetCurrentPattern(ScrollPattern.Pattern, out pattern))
                    {
                        ScrollPattern p = (ScrollPattern)pattern;
                        bool vertical = dy != 0 && p.Current.VerticallyScrollable;
                        bool horizontal = dx != 0 && p.Current.HorizontallyScrollable;
                        if (vertical || horizontal)
                        {
                            double v0 = p.Current.VerticalScrollPercent, h0 = p.Current.HorizontalScrollPercent;
                            ScrollAmount v = !vertical ? ScrollAmount.NoAmount : dy > 0 ? ScrollAmount.SmallIncrement : ScrollAmount.SmallDecrement;
                            ScrollAmount h = !horizontal ? ScrollAmount.NoAmount : dx > 0 ? ScrollAmount.SmallIncrement : ScrollAmount.SmallDecrement;
                            int lines = Math.Min(60, Math.Max(Math.Abs(dx), Math.Abs(dy)) * LinesPerNotch);
                            Replay.Soon(delegate () { for (int i = 0; i < lines; i++) p.Scroll(h, v); });
                            bool moved = Until(delegate () { return p.Current.VerticalScrollPercent != v0 || p.Current.HorizontalScrollPercent != h0; });
                            if (moved) { Frames.Acted(); return "pattern"; }
                            // It says it scrolls and didn't move: the next way is tried.
                            break;
                        }
                    }
                    e = up.GetParent(e);
                }
            }
            catch (Refused) { throw; }
            catch { }

            try
            {
                Watch.RequireRunning();
                Native.POINT pt; pt.X = x; pt.Y = y;
                IntPtr there = Native.WindowFromPoint(pt);
                // The window under the point is looked at again, and must still be the task's.
                if (there == IntPtr.Zero || Native.GetAncestor(there, GA_ROOT) != w.Hwnd) return null;
                Windows.Require(Windows.RootAt(x, y), "scrolling", "full", "click");
                byte[] before = Look(w.Rect);
                if (before == null) return null;
                IntPtr where = new IntPtr((int)(((uint)(ushort)(short)y << 16) | (uint)(ushort)(short)x));
                if (dy != 0) Native.PostMessage(there, WM_MOUSEWHEEL, new IntPtr((-dy * 120) << 16), where);
                if (dx != 0) Native.PostMessage(there, WM_MOUSEHWHEEL, new IntPtr((dx * 120) << 16), where);
                if (SawChange(w.Rect, before)) { Frames.Acted(); return "message"; }
            }
            catch (Refused) { throw; }
            catch { }
            return null;
        }

        /**
         * Types plain text into the field that has the focus, as character messages to its own
         * window, and reads the field back. Returns "typed" (the field now holds the text),
         * "changed" (the field changed, but not to exactly that: the app formats what it is
         * given), or null: nothing changed, or there is no way to check, and the real keys
         * are to be used. Never a password field.
         */
        public static string Type(string text)
        {
            WindowInfo w = Actions.RequireKeys("typing");
            if (string.IsNullOrEmpty(text)) return null;
            foreach (char ch in text)
            {
                if (ch < 32 && ch != '\t') throw new Refused("Only plain text can be typed; use a key for Enter.");
                // A tab moves the focus: that is the keyboard's work.
                if (ch == '\t') return null;
            }
            AutomationElement e;
            try { e = AutomationElement.FocusedElement; }
            catch { return null; }
            if (e == null) return null;
            if (Replay.IsPassword(e))
                throw new Refused("That is a password field. Titan117 never types into one: the user types it.");
            try
            {
                if ((uint)e.Current.ProcessId != w.App.Pid) return null;
                object pattern;
                // Without a value to read back there is no way to know the app took it.
                if (!e.TryGetCurrentPattern(ValuePattern.Pattern, out pattern)) return null;
                ValuePattern p = (ValuePattern)pattern;
                if (p.Current.IsReadOnly) return null;
                string before = p.Current.Value ?? "";

                uint pid;
                Native.GUITHREADINFO info = new Native.GUITHREADINFO();
                info.cbSize = System.Runtime.InteropServices.Marshal.SizeOf(typeof(Native.GUITHREADINFO));
                if (!Native.GetGUIThreadInfo(Native.GetWindowThreadProcessId(w.Hwnd, out pid), ref info)) return null;
                IntPtr field = info.hwndFocus;
                // The window with the keyboard focus must belong to the window in front.
                if (field == IntPtr.Zero || Native.GetAncestor(field, GA_ROOT) != w.Hwnd) return null;
                // Only Windows' own text fields: they handle a character as it arrives and show it
                // in their value at once. Anywhere else a late answer could mean typing twice.
                System.Text.StringBuilder kind = new System.Text.StringBuilder(64);
                Native.GetClassName(field, kind, kind.Capacity);
                string cls = kind.ToString();
                if (!(cls.Equals("Edit", StringComparison.OrdinalIgnoreCase) || cls.StartsWith("RichEdit", StringComparison.OrdinalIgnoreCase) || cls.StartsWith("RICHEDIT", StringComparison.Ordinal)))
                    return null;

                int sent = 0;
                foreach (char ch in text)
                {
                    IntPtr answer;
                    // Sent, not posted: each character is handled before the next, and before the field is read back.
                    if (Native.SendMessageTimeout(field, WM_CHAR, new IntPtr(ch), new IntPtr(1), SMTO_ABORTIFHUNG, 300, out answer) == IntPtr.Zero) break;
                    // The window in front may change while typing (a dialog): stop rather than type into it.
                    if (++sent % 20 == 0) Actions.RequireKeys("typing");
                }
                string after = before;
                bool took = Until(delegate ()
                {
                    after = p.Current.Value ?? "";
                    return after != before;
                });
                if (!took) return null;
                Frames.Acted();
                return after.Length == before.Length + text.Length && after.Contains(text) ? "typed" : "changed";
            }
            catch (Refused) { throw; }
            catch { return null; }
        }
    }
}
