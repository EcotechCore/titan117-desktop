// The task's own window (decisions §92.2).
//
// On the first real run of "keep working in other apps" the owner was reading in
// Edge while the task also used Edge: a click meant for Notepad landed in the
// owner's Edge window, and keys went to the page they were on. A program was
// either the task's or not, so every window of an approved program was the
// task's, the user's own included.
//
// Now an app the user is using is shared by window. The windows it had when the
// task took it stay the user's for the rest of the task: they are never drawn in
// a picture, never read, never brought to the front and never sent input, exactly
// like a window of a program that isn't approved. The task works in a window it
// opened itself, and in what that window opens.
//
//   - `Usage`: which window the user's own mouse and keyboard went to, and when.
//     The engine applies the 60 seconds (decisions §92.2).
//   - `Own`: for each shared program, which windows are the user's and which the
//     task's. Every check of a window goes through `Windows.LevelOf`, which asks
//     here first, so nothing in the helper can forget the rule.
//
// A window of a shared program that appears later is the task's only when the
// task just acted and the user didn't just use one of their own windows of it,
// or the taskbar or the Start menu. In doubt it is the user's: the task loses
// a window it may have opened, and never gains one of theirs.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Threading;

namespace Titan117.Computer
{
    /** Where the user's own input went, from the hooks. Only which window and when; never what. */
    internal static class Usage
    {
        static readonly object gate = new object();
        static readonly Dictionary<IntPtr, long> used = new Dictionary<IntPtr, long>();
        static readonly Stopwatch clock = Stopwatch.StartNew();
        static IntPtr last = IntPtr.Zero;
        static long lastAt = -1;

        /** Milliseconds since the helper started: how far back it can know anything. */
        public static long Watched { get { return clock.ElapsedMilliseconds; } }

        public static long Now { get { return clock.ElapsedMilliseconds; } }

        static void Touch(IntPtr hwnd)
        {
            if (hwnd == IntPtr.Zero) return;
            IntPtr root = Native.GetAncestor(hwnd, Native.GA_ROOT);
            if (root == IntPtr.Zero) root = hwnd;
            long now = clock.ElapsedMilliseconds;
            lock (gate)
            {
                if (used.Count > 400) used.Clear();
                used[root] = now;
                last = root;
                lastAt = now;
            }
        }

        /** From the keyboard hook: the user's own key went to the window in front. */
        public static void Key()
        {
            Touch(Windows.FrontHwnd());
        }

        /** From the mouse hook: the user's own click or wheel landed on the window at this point. */
        public static void Mouse(int x, int y)
        {
            Native.POINT pt; pt.X = x; pt.Y = y;
            Touch(Native.WindowFromPoint(pt));
        }

        /** How long ago the user's own input last went to this window, in milliseconds; -1: not seen. */
        public static long Ago(IntPtr root)
        {
            lock (gate)
            {
                long at;
                return used.TryGetValue(root, out at) ? Math.Max(0, clock.ElapsedMilliseconds - at) : -1;
            }
        }

        /**
         * How long ago the user's own input last went to any of the task's windows, in
         * milliseconds (decisions §99); -1: none was seen.
         */
        public static long TaskAgo()
        {
            // Copied first: whose window is whose is asked without holding this lock.
            List<KeyValuePair<IntPtr, long>> seen;
            lock (gate) { seen = new List<KeyValuePair<IntPtr, long>>(used); }
            long latest = -1;
            foreach (KeyValuePair<IntPtr, long> each in seen)
                if (each.Value > latest && Windows.IsTask(each.Key)) latest = each.Value;
            return latest < 0 ? -1 : Math.Max(0, clock.ElapsedMilliseconds - latest);
        }

        /** The window the user's own last input went to, and when (on `Now`'s clock); zero and -1: none seen. */
        public static IntPtr Last(out long at)
        {
            lock (gate) { at = lastAt; return last; }
        }
    }

    internal static class Own
    {
        /** A new window is the task's only this soon after the task acted. */
        const long JustActedMs = 10000;
        /** The user's own input this recently, into one of their windows of the program or the shell, makes a new window theirs. */
        const long JustUsedMs = 3000;

        static readonly object gate = new object();
        static readonly HashSet<string> shared = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        static readonly HashSet<IntPtr> theirs = new HashSet<IntPtr>();
        static readonly HashSet<IntPtr> mine = new HashSet<IntPtr>();
        /** Programs a window of the task's own is being opened for right now: the sweep leaves them alone. */
        static readonly HashSet<string> opening = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        static long actedAt = -1;
        static Thread sweeper;

        /** A new task: nothing is shared any more. */
        public static void Forget()
        {
            lock (gate)
            {
                shared.Clear();
                theirs.Clear();
                mine.Clear();
                opening.Clear();
                actedAt = -1;
            }
            Windows.ForgetTaskWindows();
        }

        /** The task just clicked, typed, pressed or started something. */
        public static void Acted()
        {
            lock (gate) { if (shared.Count > 0) actedAt = Usage.Now; }
        }

        public static bool Shares(string path)
        {
            lock (gate) { return path.Length > 0 && shared.Contains(path); }
        }

        static List<WindowInfo> WindowsOf(string path)
        {
            List<WindowInfo> list = new List<WindowInfo>();
            foreach (WindowInfo w in Windows.OnScreen(true))
                if (string.Equals(w.App.Path, path, StringComparison.OrdinalIgnoreCase)) list.Add(w);
            return list;
        }

        /**
         * The user is using this program: every window it has now is theirs for the rest of
         * the task. Returns how many. `off`: the user said they are done with it, so its
         * windows are the task's again, as for a program nobody was using.
         */
        public static int Share(string path, bool on)
        {
            if (path.Length == 0) throw new Refused("No program was named.");
            int count = 0;
            if (!on)
            {
                List<WindowInfo> now = WindowsOf(path);
                lock (gate)
                {
                    shared.Remove(path);
                    foreach (WindowInfo w in now) { theirs.Remove(w.Hwnd); mine.Remove(w.Hwnd); }
                }
                Windows.ForgetTaskWindows();
                Frames.Reset();
                return 0;
            }
            List<WindowInfo> open = WindowsOf(path);
            lock (gate)
            {
                bool known = shared.Contains(path);
                shared.Add(path);
                foreach (WindowInfo w in open)
                {
                    // Shared already: what the task opened stays the task's.
                    if (known && mine.Contains(w.Hwnd)) continue;
                    theirs.Add(w.Hwnd);
                    count++;
                }
            }
            Windows.ForgetTaskWindows();
            // A frame drawn before may show one of their windows.
            Frames.Reset();
            StartSweeper();
            return count;
        }

        /**
         * Opens a window of the task's own in a shared program and waits for it. The windows
         * the program had before are the user's; the ones that appear now are the task's.
         * Null when none appeared: the program has one window only, or ignored the request.
         */
        public static WindowInfo Open(string path, string aumid, string arguments, int waitMs)
        {
            if (!Shares(path)) throw new Refused("That program isn't shared with the user in this task.");
            HashSet<IntPtr> before = new HashSet<IntPtr>();
            foreach (WindowInfo w in WindowsOf(path)) before.Add(w.Hwnd);
            lock (gate) { opening.Add(path); actedAt = Usage.Now; }
            try
            {
                // Without taking the front where Windows lets us choose: the user is working.
                if (aumid.Length > 0) Actions.StartPackaged(path, aumid);
                else Actions.StartProgram(path, arguments);
                WindowInfo found = null;
                long until = Usage.Now + Math.Max(500, Math.Min(waitMs, 30000));
                long seenAt = -1;
                while (Usage.Now < until)
                {
                    Thread.Sleep(120);
                    foreach (WindowInfo w in WindowsOf(path))
                    {
                        if (before.Contains(w.Hwnd)) continue;
                        // A window owned by one of theirs (a dialog their window opened) isn't ours.
                        if (OwnerIsTheirs(w.Hwnd)) continue;
                        lock (gate) { theirs.Remove(w.Hwnd); mine.Add(w.Hwnd); }
                        if (found == null && Windows.IsAppWindow(w) && !w.Minimized) { found = w; seenAt = Usage.Now; }
                    }
                    // A moment more: a program may open a second window with the first.
                    if (found != null && Usage.Now - seenAt >= 300) break;
                }
                Windows.ForgetTaskWindows();
                Frames.Reset();
                if (found != null) Front.Remember(Windows.Describe(found.Hwnd));
                return found == null ? null : Windows.Describe(found.Hwnd);
            }
            finally
            {
                lock (gate) { opening.Remove(path); actedAt = Usage.Now; }
            }
        }

        static bool OwnerIsTheirs(IntPtr hwnd)
        {
            IntPtr owner = hwnd;
            for (int depth = 0; depth < 8; depth++)
            {
                owner = Native.GetWindow(owner, Native.GW_OWNER);
                if (owner == IntPtr.Zero) return false;
                lock (gate)
                {
                    if (theirs.Contains(owner)) return true;
                    if (mine.Contains(owner)) return false;
                }
            }
            return false;
        }

        static bool OwnerIsMine(IntPtr hwnd)
        {
            IntPtr owner = hwnd;
            for (int depth = 0; depth < 8; depth++)
            {
                owner = Native.GetWindow(owner, Native.GW_OWNER);
                if (owner == IntPtr.Zero) return false;
                lock (gate)
                {
                    if (mine.Contains(owner)) return true;
                    if (theirs.Contains(owner)) return false;
                }
            }
            return false;
        }

        /** The taskbar, the Start menu, the search box: where a user opens a window of their own from. */
        static bool IsShell(IntPtr hwnd)
        {
            if (hwnd == IntPtr.Zero) return false;
            string cls = Windows.ClassOf(hwnd);
            if (cls == "Shell_TrayWnd" || cls == "Shell_SecondaryTrayWnd" || cls == "Progman" || cls == "WorkerW") return true;
            string file = System.IO.Path.GetFileName(Windows.AppOf(hwnd).Path).ToLowerInvariant();
            return file == "startmenuexperiencehost.exe" || file == "searchhost.exe" || file == "searchapp.exe" || file == "shellexperiencehost.exe";
        }

        /** Whether a window of a shared program that nobody has seen before is the user's. */
        static bool NewIsTheirs(IntPtr hwnd)
        {
            if (OwnerIsTheirs(hwnd)) return true;
            if (OwnerIsMine(hwnd)) return false;
            long now = Usage.Now, acted, usedAt;
            lock (gate) { acted = actedAt; }
            IntPtr used = Usage.Last(out usedAt);
            if (used != IntPtr.Zero && usedAt >= 0 && (now - usedAt <= JustUsedMs || usedAt >= acted))
            {
                bool own;
                lock (gate) { own = theirs.Contains(used); }
                // Their own hand was just in one of their windows of it, or on the taskbar: theirs.
                if (own || OwnerIsTheirs(used) || IsShell(used)) return true;
            }
            return acted < 0 || now - acted > JustActedMs;
        }

        /** Says of every window of a shared program whose it is, once, when it is first seen. */
        static void Sweep()
        {
            HashSet<string> paths;
            lock (gate)
            {
                if (shared.Count == 0) return;
                paths = new HashSet<string>(shared, StringComparer.OrdinalIgnoreCase);
                foreach (string busy in opening) paths.Remove(busy);
            }
            if (paths.Count == 0) return;
            bool changed = false;
            foreach (WindowInfo w in Windows.OnScreen(true))
            {
                if (!paths.Contains(w.App.Path)) continue;
                lock (gate) { if (theirs.Contains(w.Hwnd) || mine.Contains(w.Hwnd)) continue; }
                bool their = NewIsTheirs(w.Hwnd);
                lock (gate)
                {
                    if (theirs.Contains(w.Hwnd) || mine.Contains(w.Hwnd)) continue;
                    if (their) theirs.Add(w.Hwnd); else mine.Add(w.Hwnd);
                }
                changed = true;
            }
            if (changed) Windows.ForgetTaskWindows();
        }

        static void StartSweeper()
        {
            lock (gate)
            {
                if (sweeper != null) return;
                sweeper = new Thread(delegate()
                {
                    while (true)
                    {
                        Thread.Sleep(200);
                        try { Sweep(); } catch { }
                    }
                });
                sweeper.IsBackground = true;
                sweeper.Start();
            }
        }

        /**
         * Whether this top-level window is the user's own window of a shared program. A window
         * never seen before is judged now. While a window of the task's is being opened in
         * that program, an unknown one is nobody's yet: not the task's either.
         */
        public static bool IsTheirs(IntPtr root, string path)
        {
            if (root == IntPtr.Zero || path.Length == 0) return false;
            bool waiting;
            lock (gate)
            {
                if (shared.Count == 0 || !shared.Contains(path)) return false;
                if (theirs.Contains(root)) return true;
                if (mine.Contains(root)) return false;
                waiting = opening.Contains(path);
            }
            if (waiting) return true;
            bool their = NewIsTheirs(root);
            lock (gate)
            {
                if (theirs.Contains(root)) return true;
                if (mine.Contains(root)) return false;
                if (their) theirs.Add(root); else mine.Add(root);
            }
            return their;
        }

        /** For the engine: whose a listed window is. Null: its program isn't shared. */
        public static string Whose(IntPtr root, string path)
        {
            if (!Shares(path)) return null;
            return IsTheirs(root, path) ? "user" : "task";
        }

        /**
         * The app windows and how the user is using each (decisions §92.2): `front` for the
         * one in front, and, when that is Titan117's own window, for the app window right
         * behind it (the one the user came from); `ago` for how long since their own mouse or
         * keyboard went to it. `own`: Titan117's programs, known before any task has a list.
         */
        public static Dictionary<string, object> InUse(ICollection<string> own)
        {
            HashSet<string> ours = new HashSet<string>(own, StringComparer.OrdinalIgnoreCase);
            ours.Add(Process.GetCurrentProcess().MainModule.FileName);
            IntPtr fore = Windows.FrontHwnd();
            if (fore != IntPtr.Zero)
            {
                IntPtr root = Native.GetAncestor(fore, Native.GA_ROOT);
                if (root != IntPtr.Zero) fore = root;
            }
            List<WindowInfo> all = Windows.OnScreen(false);
            IntPtr front = IntPtr.Zero;
            bool foreIsApp = false;
            foreach (WindowInfo w in all)
                if (w.Hwnd == fore && Windows.IsAppWindow(w) && !ours.Contains(w.App.Path)) { foreIsApp = true; break; }
            if (foreIsApp) front = fore;
            else
            {
                // Titan117's own window, the taskbar or nothing is in front: the app window
                // nearest the front is the one the user was in.
                foreach (WindowInfo w in all)
                {
                    if (!Windows.IsAppWindow(w) || ours.Contains(w.App.Path)) continue;
                    front = w.Hwnd;
                    break;
                }
            }
            List<object> list = new List<object>();
            foreach (WindowInfo w in Windows.OnScreen(true))
            {
                if (!Windows.IsAppWindow(w) || ours.Contains(w.App.Path) || w.App.Path.Length == 0) continue;
                long ago = Usage.Ago(w.Hwnd);
                bool isFront = w.Hwnd == front && !w.Minimized;
                if (!isFront && ago < 0) continue;
                Dictionary<string, object> d = new Dictionary<string, object>();
                d["hwnd"] = w.Hwnd.ToInt64();
                d["path"] = w.App.Path;
                d["title"] = Windows.Short(w.Title);
                d["front"] = isFront;
                if (ago >= 0) d["ago"] = ago;
                list.Add(d);
            }
            Dictionary<string, object> result = new Dictionary<string, object>();
            result["windows"] = list;
            result["watched"] = Usage.Watched;
            return result;
        }
    }
}
