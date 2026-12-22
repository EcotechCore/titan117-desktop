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
// Clicks, drags and single keys go the same way since decisions §90.14, so the
// user can keep working in another app: mouse and key messages posted to the
// window of the task's that is at the point, or that has the task's focus. A
// press is never done twice: when nothing was seen to change, the engine is
// told so ("unseen"), tells the model to look, and from then on uses the real
// mouse and keys in that app.
//
// The idea of acting on a window without the pointer, and what posted messages
// can't do, come from freefall's `clients/windows/src/background.rs` (MIT; see
// SOURCES.md), and so do the message layouts (`point_lparam`, `key_lparam`,
// the button messages), translated here. The rest is ours, in C# over UI
// Automation.
using System;
using System.Drawing;
using System.Drawing.Imaging;
using System.Threading;
using System.Collections.Generic;
using System.Windows.Automation;

namespace Titan117.Computer
{
    internal static class Direct
    {
        const uint WM_CHAR = 0x0102, WM_MOUSEWHEEL = 0x020A, WM_MOUSEHWHEEL = 0x020E;
        const uint WM_KEYDOWN = 0x0100, WM_KEYUP = 0x0101, WM_NCHITTEST = 0x0084, WM_MOUSEMOVE = 0x0200;
        const uint WM_LBUTTONDOWN = 0x0201, WM_LBUTTONUP = 0x0202, WM_LBUTTONDBLCLK = 0x0203;
        const uint WM_RBUTTONDOWN = 0x0204, WM_RBUTTONUP = 0x0205, WM_RBUTTONDBLCLK = 0x0206;
        const uint WM_MBUTTONDOWN = 0x0207, WM_MBUTTONUP = 0x0208, WM_MBUTTONDBLCLK = 0x0209;
        const int MK_LBUTTON = 0x1, MK_RBUTTON = 0x2, MK_MBUTTON = 0x10;
        const int HTCLIENT = 1;
        const uint SMTO_ABORTIFHUNG = 0x0002;
        const uint GA_ROOT = 2;
        /** How long an app has to show that it took an action. */
        const int EffectMs = 400;
        /** Mean difference of two grey thumbnails from which the window counts as changed. */
        const double Changed = 0.35;
        /** A wheel notch is about three lines; UI Automation scrolls one line at a time. */
        const int LinesPerNotch = 3;

        /**
         * A small grey picture of a window, to tell whether it changed: as the screen shows
         * it, or, while the user works in other apps (decisions §90.14), the window's own
         * picture, which another window on top doesn't change. Null when it can't be made.
         */
        public static byte[] Look(WindowInfo w)
        {
            try
            {
                if (Windows.Background)
                {
                    Native.RECT full;
                    using (Bitmap own = Actions.Grab(w, out full))
                        if (own != null) return Actions.Thumb(own);
                }
                Native.RECT r = w.Rect;
                int width = r.Right - r.Left, height = r.Bottom - r.Top;
                if (width <= 0 || height <= 0 || width > 8000 || height > 8000) return null;
                using (Bitmap seen = new Bitmap(width, height, PixelFormat.Format24bppRgb))
                {
                    using (Graphics g = Graphics.FromImage(seen))
                        g.CopyFromScreen(r.Left, r.Top, 0, 0, new Size(width, height));
                    return Actions.Thumb(seen);
                }
            }
            catch { return null; }
        }

        static bool Differs(byte[] a, byte[] b)
        {
            if (a == null || b == null || a.Length != b.Length) return false;
            // The whole picture on average, or a few places clearly: a line of text that changed
            // in a large window moves the average by almost nothing (decisions §105.7).
            long sum = 0;
            int clearly = 0;
            for (int i = 0; i < a.Length; i++)
            {
                int d = Math.Abs(a[i] - b[i]);
                sum += d;
                if (d >= 24) clearly++;
            }
            return (double)sum / a.Length >= Changed || clearly >= 3;
        }

        /** Whether the window came to look different from `before` within the time an app gets. */
        public static bool SawChange(WindowInfo w, byte[] before)
        {
            if (before == null) return false;
            // By the clock (decisions §105.7): a look at the window takes time itself, and
            // counting sleeps made an effect that wasn't seen cost a second and more.
            System.Diagnostics.Stopwatch waited = System.Diagnostics.Stopwatch.StartNew();
            do
            {
                Thread.Sleep(50);
                if (Differs(before, Look(w))) return true;
            } while (waited.ElapsedMilliseconds < EffectMs);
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
            WindowInfo w = Windows.At(x, y);
            Windows.Require(w, "scrolling", "full", "click");
            if (dx == 0 && dy == 0) return null;

            try
            {
                AutomationElement e = Actions.ElementAt(w, x, y);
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
                            long began = Frames.Now();
                            Replay.Soon(delegate () { for (int i = 0; i < lines; i++) p.Scroll(h, v); });
                            bool moved = Until(delegate () { return p.Current.VerticalScrollPercent != v0 || p.Current.HorizontalScrollPercent != h0; });
                            if (moved) { Frames.Acted(began); return "pattern"; }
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
                // The window at the point is looked at again, and must still be the task's.
                IntPtr there = Inside(w, x, y);
                if (there == IntPtr.Zero) return null;
                byte[] before = Look(w);
                if (before == null) return null;
                IntPtr where = PointParam(x, y);
                long began = Frames.Now();
                if (dy != 0) Native.PostMessage(there, WM_MOUSEWHEEL, new IntPtr((-dy * 120) << 16), where);
                if (dx != 0) Native.PostMessage(there, WM_MOUSEHWHEEL, new IntPtr((dx * 120) << 16), where);
                if (SawChange(w, before)) { Frames.Acted(began); return "message"; }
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
        public static string Type(string text, IntPtr hwnd)
        {
            foreach (char c in text ?? "")
                if (c < 32 && c != '\t') throw new Refused("Only plain text can be typed; use a key for Enter.");
            // A window that is named has to be one of the task's, in front or not: never the
            // user's own window of an app they are using (decisions §92.2).
            if (hwnd != IntPtr.Zero)
            {
                if (!Native.IsWindow(hwnd)) throw new Refused("That window is gone. Nothing was done.");
                Windows.Require(Windows.Describe(hwnd), "typing", "full");
            }
            // Into the task's window while another app is in front (decisions §90.14).
            if (Windows.Background && hwnd != IntPtr.Zero && hwnd != Native.GetForegroundWindow())
                return TypeBehind(text, hwnd);
            WindowInfo w = Actions.RequireKeys("typing");
            if (string.IsNullOrEmpty(text)) return null;
            foreach (char ch in text)
            {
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
                long began = Frames.Now();
                foreach (char ch in text)
                {
                    IntPtr answer;
                    // Sent, not posted: each character is handled before the next, and before the field is read back.
                    if (Native.SendMessageTimeout(field, WM_CHAR, new IntPtr(ch), new IntPtr(1), SMTO_ABORTIFHUNG, 300, out answer) == IntPtr.Zero) break;
                    // The window in front may change while typing (a dialog): stop rather than type into it.
                    if (++sent % 20 == 0) Actions.StillKeys("typing");
                }
                string after = before;
                bool took = Until(delegate ()
                {
                    after = p.Current.Value ?? "";
                    return after != before;
                });
                if (!took) return null;
                Frames.Acted(began);
                return after.Length == before.Length + text.Length && after.Contains(text) ? "typed" : "changed";
            }
            catch (Refused) { throw; }
            catch { return null; }
        }
    
        // ---- Posted to the task's window (decisions §90.14) ----

        /** x in the low word, y in the high word, both signed: how Windows packs a point. */
        static IntPtr PointParam(int x, int y)
        {
            return new IntPtr((int)(((uint)(ushort)(short)y << 16) | (uint)(ushort)(short)x));
        }

        /**
         * The innermost window of the task's window `w` at a screen point, found inside `w`
         * itself: a window of another program lying over it is never looked at. Zero when
         * the point isn't in it.
         */
        public static IntPtr Inside(WindowInfo w, int x, int y)
        {
            if (!Native.IsWindow(w.Hwnd)) return IntPtr.Zero;
            Native.RECT full;
            if (!Native.GetWindowRect(w.Hwnd, out full) || x < full.Left || x >= full.Right || y < full.Top || y >= full.Bottom) return IntPtr.Zero;
            IntPtr at = w.Hwnd;
            for (int depth = 0; depth < 32; depth++)
            {
                Native.POINT pt; pt.X = x; pt.Y = y;
                if (!Native.ScreenToClient(at, ref pt)) break;
                IntPtr child = Native.ChildWindowFromPointEx(at, pt, Native.CWP_SKIPINVISIBLE | Native.CWP_SKIPDISABLED | Native.CWP_SKIPTRANSPARENT);
                if (child == IntPtr.Zero || child == at) break;
                at = child;
            }
            return at;
        }

        /** The windows our own clicks went to, by the task's window they are in: where its typing goes next. */
        static readonly Dictionary<IntPtr, IntPtr> clicked = new Dictionary<IntPtr, IntPtr>();

        /**
         * The window inside `w` that takes its keys: the one its own thread says has the
         * focus, else the one our last click there went to. Zero when neither is known.
         */
        public static IntPtr FocusChild(WindowInfo w)
        {
            uint pid;
            Native.GUITHREADINFO info = new Native.GUITHREADINFO();
            info.cbSize = System.Runtime.InteropServices.Marshal.SizeOf(typeof(Native.GUITHREADINFO));
            if (Native.GetGUIThreadInfo(Native.GetWindowThreadProcessId(w.Hwnd, out pid), ref info))
            {
                IntPtr field = info.hwndFocus;
                if (field != IntPtr.Zero && (field == w.Hwnd || Native.IsChild(w.Hwnd, field))) return field;
            }
            lock (clicked)
            {
                IntPtr last;
                if (clicked.TryGetValue(w.Hwnd, out last) && Native.IsWindow(last) && Native.IsWindowVisible(last) && Native.IsChild(w.Hwnd, last)) return last;
            }
            return IntPtr.Zero;
        }

        static bool IsTextField(IntPtr field)
        {
            System.Text.StringBuilder kind = new System.Text.StringBuilder(64);
            Native.GetClassName(field, kind, kind.Capacity);
            string cls = kind.ToString();
            return cls.Equals("Edit", StringComparison.OrdinalIgnoreCase) || cls.StartsWith("RichEdit", StringComparison.OrdinalIgnoreCase);
        }

        /** A window that is a password field: by its own style, or as UI Automation says. */
        static bool IsPasswordWindow(IntPtr field)
        {
            System.Text.StringBuilder kind = new System.Text.StringBuilder(64);
            Native.GetClassName(field, kind, kind.Capacity);
            if (kind.ToString().Equals("Edit", StringComparison.OrdinalIgnoreCase)
                && (Native.GetWindowLongPtr(field, Native.GWL_STYLE).ToInt64() & Native.ES_PASSWORD) != 0) return true;
            try { return Replay.IsPassword(AutomationElement.FromHandle(field)); }
            catch { return true; }
        }

        /** The same checks every action starts with, for a window that needn't be in front. */
        static WindowInfo Behind(IntPtr hwnd, string what, params string[] levels)
        {
            Watch.RequireRunning();
            if (!Native.IsWindow(hwnd)) throw new Refused("That window is gone. Nothing was done.");
            WindowInfo w = Windows.Describe(hwnd);
            Windows.Require(w, what, levels);
            if (w.Minimized) return null;
            return w;
        }

        /**
         * Plain text as character messages to the field of the task's window that takes its
         * keys, while another app is in front. Only into one of Windows' own text fields,
         * never a password field. Returns "typed" or "changed" when the field's value shows
         * it, "seen" when the window's picture does, or null: the real keys are to be used.
         */
        static string TypeBehind(string text, IntPtr hwnd)
        {
            WindowInfo w = Behind(hwnd, "typing", "full");
            if (w == null || string.IsNullOrEmpty(text) || text.IndexOf('\t') >= 0) return null;
            IntPtr field = FocusChild(w);
            if (field == IntPtr.Zero || !IsTextField(field)) return null;
            if (IsPasswordWindow(field))
                throw new Refused("That is a password field. Titan117 never types into one: the user types it.");
            Front.Remember(w);
            ValuePattern value = null;
            string before = null;
            try
            {
                object pattern;
                AutomationElement e = AutomationElement.FromHandle(field);
                if (e.TryGetCurrentPattern(ValuePattern.Pattern, out pattern))
                {
                    value = (ValuePattern)pattern;
                    if (value.Current.IsReadOnly) return null;
                    before = value.Current.Value ?? "";
                }
            }
            catch { value = null; }
            byte[] looked = Look(w);
            if (value == null && looked == null) return null;
            long began = Frames.Now();
            foreach (char ch in text)
            {
                IntPtr answer;
                Watch.RequireRunning();
                // The window may have come to the front or closed meanwhile: only while it is still the task's.
                if (!Native.IsWindow(field) || !Windows.IsTask(hwnd)) throw new Refused("The window changed while typing. Look again before the next step.");
                if (Native.SendMessageTimeout(field, WM_CHAR, new IntPtr(ch), new IntPtr(1), SMTO_ABORTIFHUNG, 300, out answer) == IntPtr.Zero) break;
            }
            if (value != null)
            {
                string after = before;
                bool took = Until(delegate ()
                {
                    after = value.Current.Value ?? "";
                    return after != before;
                });
                if (took)
                {
                    Frames.Acted(began);
                    return after.Length == before.Length + text.Length && after.Contains(text) ? "typed" : "changed";
                }
            }
            if (SawChange(w, looked)) { Frames.Acted(began); return "seen"; }
            return null;
        }

        /**
         * What a field shows that a small picture of the whole window can miss: its text and
         * where its caret is. A new line in a large window changes these and hardly the picture.
         */
        static string State(WindowInfo w, IntPtr field)
        {
            System.Text.StringBuilder state = new System.Text.StringBuilder();
            try
            {
                uint pid;
                Native.GUITHREADINFO info = new Native.GUITHREADINFO();
                info.cbSize = System.Runtime.InteropServices.Marshal.SizeOf(typeof(Native.GUITHREADINFO));
                if (Native.GetGUIThreadInfo(Native.GetWindowThreadProcessId(w.Hwnd, out pid), ref info))
                    state.Append(info.hwndCaret.ToInt64()).Append(':').Append(info.rcCaret.Left).Append(',').Append(info.rcCaret.Top).Append(';');
                if (field != IntPtr.Zero && !IsPasswordWindow(field))
                {
                    object pattern;
                    AutomationElement e = AutomationElement.FromHandle(field);
                    if (e.TryGetCurrentPattern(ValuePattern.Pattern, out pattern))
                    {
                        string value = ((ValuePattern)pattern).Current.Value ?? "";
                        // Only whether it changed is ever used: the text itself goes nowhere.
                        state.Append(value.Length).Append(':').Append(value.GetHashCode());
                    }
                }
            }
            catch { }
            return state.ToString();
        }

        /** Whether the window was seen to take what was just posted to it: in its picture, or in the field's own state. */
        static bool Took(WindowInfo w, byte[] before, IntPtr field, string state)
        {
            System.Diagnostics.Stopwatch waited = System.Diagnostics.Stopwatch.StartNew();
            do
            {
                Thread.Sleep(50);
                if (State(w, field) != state) return true;
                if (before != null && Differs(before, Look(w))) return true;
            } while (waited.ElapsedMilliseconds < EffectMs);
            return false;
        }

        /** When the input now being posted to a window began to go out (one command at a time). */
        static long postedAt = -1;

        static Dictionary<string, object> Posted(bool seen)
        {
            Dictionary<string, object> d = new Dictionary<string, object>();
            d["done"] = true;
            d["effect"] = seen ? "frame" : "unseen";
            // Seen: the change was already waited for, and counts from when the input went out
            // (decisions §105.7). Unseen: the next frame waits for the screen as before.
            if (seen) Frames.Acted(postedAt);
            else Frames.Acted();
            return d;
        }

        static Dictionary<string, object> NotPosted()
        {
            Dictionary<string, object> d = new Dictionary<string, object>();
            d["done"] = false;
            return d;
        }

        /**
         * A click as mouse messages to the task's window at a point: the pointer stays where
         * it is and no window comes to the front. `done` false: it can't go this way (the
         * title bar or the window's edge, where Windows itself reads the mouse) and nothing
         * was sent. `done` true with `effect` "frame": the window was seen to change;
         * "unseen": it wasn't, and the click is never repeated here.
         */
        public static Dictionary<string, object> Click(int x, int y, string button, int count)
        {
            Watch.RequireRunning();
            WindowInfo w = Windows.TaskAt(x, y);
            Windows.Require(w, "clicking", "full", "click");
            if (!Windows.Background) return NotPosted();
            IntPtr there = Inside(w, x, y);
            if (there == IntPtr.Zero) return NotPosted();
            IntPtr hit;
            if (Native.SendMessageTimeout(there, WM_NCHITTEST, IntPtr.Zero, PointParam(x, y), SMTO_ABORTIFHUNG, 300, out hit) == IntPtr.Zero
                || hit.ToInt64() != HTCLIENT) return NotPosted();
            Native.POINT pt; pt.X = x; pt.Y = y;
            if (!Native.ScreenToClient(there, ref pt)) return NotPosted();
            uint down = button == "right" ? WM_RBUTTONDOWN : button == "middle" ? WM_MBUTTONDOWN : WM_LBUTTONDOWN;
            uint up = button == "right" ? WM_RBUTTONUP : button == "middle" ? WM_MBUTTONUP : WM_LBUTTONUP;
            uint twice = button == "right" ? WM_RBUTTONDBLCLK : button == "middle" ? WM_MBUTTONDBLCLK : WM_LBUTTONDBLCLK;
            int held = button == "right" ? MK_RBUTTON : button == "middle" ? MK_MBUTTON : MK_LBUTTON;
            IntPtr where = PointParam(pt.X, pt.Y);
            byte[] before = Look(w);
            IntPtr focus = FocusChild(w);
            string state = State(w, there);
            // Checked once more, as the real mouse is: nothing is sent once the user took over.
            Watch.RequireRunning();
            if (!Windows.IsTask(w.Hwnd)) throw new Refused("That window is no longer one of this task's. Nothing was clicked.");
            Front.Remember(w);
            postedAt = Frames.Now();
            Native.PostMessage(there, WM_MOUSEMOVE, IntPtr.Zero, where);
            for (int i = 0; i < Math.Max(1, Math.Min(3, count)); i++)
            {
                Native.PostMessage(there, i % 2 == 1 ? twice : down, new IntPtr(held), where);
                Native.PostMessage(there, up, IntPtr.Zero, where);
                Thread.Sleep(40);
            }
            lock (clicked)
            {
                if (clicked.Count > 50) clicked.Clear();
                clicked[w.Hwnd] = there;
            }
            bool seen = Took(w, before, there, state) || FocusChild(w) != focus;
            return Posted(seen);
        }

        /**
         * A drag inside one of the task's windows, as mouse messages to the window where it
         * starts. `done` and `effect` as for a click.
         */
        public static Dictionary<string, object> Drag(int x1, int y1, int x2, int y2)
        {
            Watch.RequireRunning();
            WindowInfo w = Windows.TaskAt(x1, y1);
            Windows.Require(w, "dragging", "full");
            WindowInfo end = Windows.TaskAt(x2, y2);
            Windows.Require(end, "dragging", "full");
            // From one window to another the real mouse carries it.
            if (end.Hwnd != w.Hwnd || !Windows.Background) return NotPosted();
            IntPtr there = Inside(w, x1, y1);
            if (there == IntPtr.Zero) return NotPosted();
            IntPtr hit;
            if (Native.SendMessageTimeout(there, WM_NCHITTEST, IntPtr.Zero, PointParam(x1, y1), SMTO_ABORTIFHUNG, 300, out hit) == IntPtr.Zero
                || hit.ToInt64() != HTCLIENT) return NotPosted();
            Native.POINT origin; origin.X = 0; origin.Y = 0;
            if (!Native.ScreenToClient(there, ref origin)) return NotPosted();
            byte[] before = Look(w);
            Watch.RequireRunning();
            Front.Remember(w);
            bool down = false;
            try
            {
                postedAt = Frames.Now();
                Native.PostMessage(there, WM_MOUSEMOVE, IntPtr.Zero, PointParam(x1 + origin.X, y1 + origin.Y));
                Native.PostMessage(there, WM_LBUTTONDOWN, new IntPtr(MK_LBUTTON), PointParam(x1 + origin.X, y1 + origin.Y));
                down = true;
                for (int i = 1; i <= 8; i++)
                {
                    Thread.Sleep(25);
                    Watch.RequireRunning();
                    Native.PostMessage(there, WM_MOUSEMOVE, new IntPtr(MK_LBUTTON),
                        PointParam(x1 + (x2 - x1) * i / 8 + origin.X, y1 + (y2 - y1) * i / 8 + origin.Y));
                }
                Thread.Sleep(60);
            }
            finally
            {
                // The button is never left down, whatever stopped the drag.
                if (down) Native.PostMessage(there, WM_LBUTTONUP, IntPtr.Zero, PointParam(x2 + origin.X, y2 + origin.Y));
            }
            return Posted(SawChange(w, before));
        }

        /**
         * One key without Ctrl, Alt or Shift (Enter, Tab, an arrow) as key messages to the
         * window that takes the task's keys, while another app is in front. A combination is
         * never sent this way: a posted key doesn't change the keyboard's state, so Ctrl+S
         * would arrive as S. `done` and `effect` as for a click.
         */
        public static Dictionary<string, object> Key(IntPtr hwnd, string combo)
        {
            WindowInfo w = Behind(hwnd, "pressing keys", "full");
            List<ushort> codes = Actions.Codes(combo);
            // In front already: the real key goes to it and takes nothing from the user.
            if (w == null || !Windows.Background || codes.Count != 1 || hwnd == Native.GetForegroundWindow()) return NotPosted();
            ushort code = codes[0];
            if (code == 0x11 || code == 0x12 || code == 0x10) return NotPosted();
            IntPtr field = FocusChild(w);
            if (field == IntPtr.Zero) return NotPosted();
            byte[] before = Look(w);
            if (before == null) return NotPosted();
            string state = State(w, field);
            Watch.RequireRunning();
            Front.Remember(w);
            uint scan = Native.MapVirtualKey(code, Native.MAPVK_VK_TO_VSC) & 0xFF;
            uint param = 1u | (scan << 16) | (Actions.IsExtended(code) ? 1u << 24 : 0u);
            postedAt = Frames.Now();
            Native.PostMessage(field, WM_KEYDOWN, new IntPtr(code), new IntPtr((int)param));
            Native.PostMessage(field, WM_KEYUP, new IntPtr(code), new IntPtr(unchecked((int)(param | (1u << 30) | (1u << 31)))));
            return Posted(Took(w, before, field, state) || FocusChild(w) != field);
        }
    }
}
