// Which program a window belongs to, and what the task may do in it (decisions §89.4, §89.12).
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Security.Cryptography.X509Certificates;
using System.Text;

namespace Titan117.Computer
{
    internal class Refused : Exception
    {
        public Refused(string message) : base(message) { }
    }

    internal class AppInfo
    {
        public uint Pid;
        public string Path = "";
        public bool Elevated;
        /** A packaged (Store) app's name for Windows; empty for an ordinary program. */
        public string Aumid = "";
        /**
         * The top-level window this was read from, or zero when only the program is known.
         * In a program the user is using, each window is the user's or the task's (decisions
         * §92.2): `Windows.LevelOf` asks by this.
         */
        public IntPtr Window = IntPtr.Zero;
    }

    internal class WindowInfo
    {
        public IntPtr Hwnd;
        public string Title = "";
        public string Class = "";
        public AppInfo App = new AppInfo();
        public Native.RECT Rect;
        public bool Minimized;
    }

    internal static class Windows
    {
        // Never controlled, whatever the engine sends: terminals and the tools that change the system.
        static readonly HashSet<string> Never = new HashSet<string>(StringComparer.OrdinalIgnoreCase) {
            "cmd.exe", "powershell.exe", "powershell_ise.exe", "pwsh.exe", "windowsterminal.exe", "wt.exe",
            "openconsole.exe", "conhost.exe", "mintty.exe", "bash.exe", "wsl.exe", "wslhost.exe",
            "regedit.exe", "taskmgr.exe", "mmc.exe", "gpedit.msc", "services.msc", "eventvwr.exe",
            "securityhealthhost.exe", "sechealthui.exe", "consent.exe", "credentialuibroker.exe"
        };

        static readonly Dictionary<string, string> levels = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
        static readonly HashSet<string> own = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        /** Programs the engine's lists or the user's own Never list rule out (decisions §89.4): never pushed aside either. */
        static readonly HashSet<string> neverToo = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        static readonly object gate = new object();

        /**
         * The user keeps working in other apps while the task runs (decisions §90.14): the
         * task sees pictures of its own windows only, nothing is hidden, and input goes to
         * the task's window where the app takes it. Off: the whole screen, as before.
         */
        public static volatile bool Background;

        /** Whether a window is one of the task's, remembered for a moment: asked on every key the user presses. */
        static readonly Dictionary<IntPtr, KeyValuePair<long, bool>> taskWindows = new Dictionary<IntPtr, KeyValuePair<long, bool>>();

        public static bool IsTask(IntPtr hwnd)
        {
            if (hwnd == IntPtr.Zero) return false;
            long now = Environment.TickCount;
            lock (gate)
            {
                KeyValuePair<long, bool> known;
                if (taskWindows.TryGetValue(hwnd, out known) && now - known.Key >= 0 && now - known.Key < 2000) return known.Value;
            }
            bool task = LevelOf(AppOf(hwnd)) != null;
            lock (gate)
            {
                if (taskWindows.Count > 200) taskWindows.Clear();
                taskWindows[hwnd] = new KeyValuePair<long, bool>(now, task);
            }
            return task;
        }

        /** Whose a window is has changed (decisions §92.2): nothing remembered about it holds. */
        public static void ForgetTaskWindows()
        {
            lock (gate) { taskWindows.Clear(); }
        }

        /**
         * The task's window at a point: the one nearest the front among the task's own, also
         * where a window of another program lies over it. Null when none of them is there.
         */
        /**
         * The task's windows from the front to the back, as the task sees them (§90.14): the
         * windows of the app it works in first, then its other apps, each in the order they
         * have on the screen. An app is opened without coming to the front, so on the screen
         * another of the task's apps may lie over it; in the task's pictures, and for the
         * points it clicks, the app it works in is on top.
         */
        public static List<WindowInfo> TaskOrder(List<WindowInfo> onScreen)
        {
            string working = Front.WorkingPath();
            List<WindowInfo> first = new List<WindowInfo>(), rest = new List<WindowInfo>();
            foreach (WindowInfo w in onScreen)
            {
                if (LevelOf(w.App) == null) continue;
                if (working.Length > 0 && string.Equals(w.App.Path, working, StringComparison.OrdinalIgnoreCase)) first.Add(w);
                else rest.Add(w);
            }
            first.AddRange(rest);
            return first;
        }

        public static WindowInfo TaskAt(int x, int y)
        {
            foreach (WindowInfo w in TaskOrder(OnScreen(false)))
            {
                if (x >= w.Rect.Left && x < w.Rect.Right && y >= w.Rect.Top && y < w.Rect.Bottom) return w;
            }
            return null;
        }

        /** The window an action at a point is meant for: the task's own there, or whatever the screen shows. */
        public static WindowInfo At(int x, int y)
        {
            return Background ? TaskAt(x, y) : RootAt(x, y);
        }

        public static bool IsNever(string path)
        {
            if (string.IsNullOrEmpty(path)) return true;
            string name = System.IO.Path.GetFileName(path);
            if (Never.Contains(name)) return true;
            try
            {
                string original = FileVersionInfo.GetVersionInfo(path).OriginalFilename ?? "";
                original = original.Replace(".mui", "");
                if (original.Length > 0 && Never.Contains(original)) return true;
            }
            catch { }
            return false;
        }

        /** The task's apps and their levels; Titan117's own programs are never among them. */
        public static void SetPolicy(IEnumerable<KeyValuePair<string, string>> apps, IEnumerable<string> ownPaths, IEnumerable<string> neverPaths)
        {
            lock (gate)
            {
                levels.Clear();
                taskWindows.Clear();
                own.Clear();
                neverToo.Clear();
                foreach (string path in neverPaths) neverToo.Add(path);
                foreach (string path in ownPaths) own.Add(path);
                own.Add(Process.GetCurrentProcess().MainModule.FileName);
                foreach (KeyValuePair<string, string> app in apps)
                {
                    if (app.Value != "full" && app.Value != "click" && app.Value != "view")
                        throw new Refused("Unknown level: " + app.Value);
                    if (own.Contains(app.Key)) throw new Refused("Titan117 itself is never controlled.");
                    if (IsNever(app.Key) || neverToo.Contains(app.Key)) throw new Refused(System.IO.Path.GetFileName(app.Key) + " is never controlled.");
                    levels[app.Key] = app.Value;
                }
            }
        }

        /** A program Titan117 never uses: by our own list, or because the engine said so for this task. */
        public static bool IsNeverApp(string path)
        {
            if (IsNever(path)) return true;
            lock (gate) { return neverToo.Contains(path); }
        }

        public static string LevelOf(AppInfo app)
        {
            // The user's own window of a program they are using is never the task's
            // (decisions §92.2), whatever level the program has.
            if (app.Window != IntPtr.Zero && Own.IsTheirs(app.Window, app.Path)) return null;
            lock (gate)
            {
                if (app.Elevated || app.Path.Length == 0 || own.Contains(app.Path)) return null;
                string level;
                return levels.TryGetValue(app.Path, out level) ? level : null;
            }
        }

        public static bool IsOwn(AppInfo app)
        {
            lock (gate) { return own.Contains(app.Path); }
        }

        public static AppInfo AppOf(IntPtr hwnd)
        {
            AppInfo info = new AppInfo();
            IntPtr top = Native.GetAncestor(hwnd, Native.GA_ROOT);
            info.Window = top == IntPtr.Zero ? hwnd : top;
            uint pid;
            Native.GetWindowThreadProcessId(hwnd, out pid);
            // A Store app's frame belongs to ApplicationFrameHost; the app itself is the window inside.
            if (ClassOf(hwnd) == "ApplicationFrameWindow")
            {
                IntPtr core = Native.FindWindowEx(hwnd, IntPtr.Zero, "Windows.UI.Core.CoreWindow", null);
                if (core != IntPtr.Zero)
                {
                    uint inner;
                    Native.GetWindowThreadProcessId(core, out inner);
                    if (inner != 0) pid = inner;
                }
            }
            info.Pid = pid;
            IntPtr process = Native.OpenProcess(Native.PROCESS_QUERY_LIMITED_INFORMATION, false, pid);
            if (process == IntPtr.Zero)
            {
                // A program we may not even look at runs with more rights than we have.
                info.Elevated = true;
                return info;
            }
            try
            {
                StringBuilder name = new StringBuilder(1024);
                uint size = (uint)name.Capacity;
                if (Native.QueryFullProcessImageName(process, 0, name, ref size)) info.Path = name.ToString();
                StringBuilder id = new StringBuilder(260);
                uint length = (uint)id.Capacity;
                if (Native.GetApplicationUserModelId(process, ref length, id) == 0) info.Aumid = id.ToString();
                IntPtr token;
                if (Native.OpenProcessToken(process, Native.TOKEN_QUERY, out token))
                {
                    uint elevated, returned;
                    if (Native.GetTokenInformation(token, Native.TokenElevation, out elevated, 4, out returned))
                        info.Elevated = elevated != 0;
                    Native.CloseHandle(token);
                }
                else info.Elevated = true;
            }
            finally { Native.CloseHandle(process); }
            return info;
        }

        public static string ClassOf(IntPtr hwnd)
        {
            StringBuilder cls = new StringBuilder(256);
            Native.GetClassName(hwnd, cls, cls.Capacity);
            return cls.ToString();
        }

        static bool Cloaked(IntPtr hwnd)
        {
            int cloaked;
            return Native.DwmGetWindowAttribute(hwnd, Native.DWMWA_CLOAKED, out cloaked, 4) == 0 && cloaked != 0;
        }

        static Native.RECT Bounds(IntPtr hwnd)
        {
            Native.RECT rect;
            if (Native.DwmGetWindowAttribute(hwnd, Native.DWMWA_EXTENDED_FRAME_BOUNDS, out rect, 16) != 0)
                Native.GetWindowRect(hwnd, out rect);
            return rect;
        }

        /** Every top-level window that is on screen, topmost first. */
        public static List<WindowInfo> OnScreen(bool withMinimized)
        {
            List<WindowInfo> list = new List<WindowInfo>();
            Native.EnumWindows(delegate(IntPtr hwnd, IntPtr l)
            {
                if (!Native.IsWindowVisible(hwnd) || Cloaked(hwnd)) return true;
                bool minimized = Native.IsIconic(hwnd);
                if (minimized && !withMinimized) return true;
                // Click-through overlays aren't windows anyone uses.
                if (IsOverlay(hwnd)) return true;
                WindowInfo w = new WindowInfo();
                w.Hwnd = hwnd;
                w.Minimized = minimized;
                w.Rect = Bounds(hwnd);
                if (!minimized && (w.Rect.Right <= w.Rect.Left || w.Rect.Bottom <= w.Rect.Top)) return true;
                StringBuilder title = new StringBuilder(512);
                Native.GetWindowText(hwnd, title, title.Capacity);
                w.Title = title.ToString();
                w.Class = ClassOf(hwnd);
                w.App = AppOf(hwnd);
                list.Add(w);
                return true;
            }, IntPtr.Zero);
            return list;
        }

        /** Windows a person would call an app: titled, not a tool window, not owned by another. */
        public static bool IsAppWindow(WindowInfo w)
        {
            if (w.Title.Length == 0) return false;
            long ex = Native.GetWindowLongPtr(w.Hwnd, Native.GWL_EXSTYLE).ToInt64();
            if ((ex & Native.WS_EX_TOOLWINDOW) != 0) return false;
            if (w.Class == "Progman" || w.Class == "WorkerW" || w.Class == "Shell_TrayWnd") return false;
            return true;
        }

        public static WindowInfo RootAt(int x, int y)
        {
            Native.POINT pt;
            pt.X = x; pt.Y = y;
            IntPtr hit = Native.WindowFromPoint(pt);
            if (hit == IntPtr.Zero) return null;
            IntPtr root = Native.GetAncestor(hit, Native.GA_ROOT);
            return Describe(root == IntPtr.Zero ? hit : root);
        }

        /**
         * A see-through window that lets the mouse through: Titan117's own overlay, where it
         * draws while a task runs (decisions §92.3), and those of screen recorders and input
         * helpers. Such a window is a drawing over the screen. It is never anyone's window
         * here: not listed, not the user's, not the task's, and not the window in front.
         */
        public static bool IsOverlay(IntPtr hwnd)
        {
            if (hwnd == IntPtr.Zero) return false;
            long ex = Native.GetWindowLongPtr(hwnd, Native.GWL_EXSTYLE).ToInt64();
            return (ex & Native.WS_EX_TRANSPARENT) != 0 && (ex & Native.WS_EX_LAYERED) != 0;
        }

        /**
         * The window in front. An overlay can't take the keyboard, but should Windows ever
         * say one is in front, the window in front is the app window under it.
         */
        public static IntPtr FrontHwnd()
        {
            IntPtr hwnd = Native.GetForegroundWindow();
            if (!IsOverlay(hwnd)) return hwnd;
            foreach (WindowInfo w in OnScreen(false))
                if (IsAppWindow(w)) return w.Hwnd;
            return IntPtr.Zero;
        }

        public static WindowInfo Foreground()
        {
            IntPtr hwnd = FrontHwnd();
            return hwnd == IntPtr.Zero ? null : Describe(hwnd);
        }

        public static WindowInfo Describe(IntPtr hwnd)
        {
            WindowInfo w = new WindowInfo();
            w.Hwnd = hwnd;
            StringBuilder title = new StringBuilder(512);
            Native.GetWindowText(hwnd, title, title.Capacity);
            w.Title = title.ToString();
            w.Class = ClassOf(hwnd);
            w.App = AppOf(hwnd);
            w.Rect = Bounds(hwnd);
            w.Minimized = Native.IsIconic(hwnd);
            return w;
        }

        /** The window must belong to one of the task's apps, at one of these levels. */
        public static void Require(WindowInfo w, string what, params string[] allowed)
        {
            if (w == null) throw new Refused("There is no window there. Nothing was done.");
            if (w.App.Elevated) throw new Refused("That window runs as administrator, which Titan117 never controls.");
            string level = LevelOf(w.App);
            string name = w.App.Path.Length > 0 ? System.IO.Path.GetFileName(w.App.Path) : "that program";
            if (level == null && Own.Shares(w.App.Path))
                throw new Refused("\"" + Short(w.Title) + "\" (" + name + ") is the user's own window: they are using " + name + ", so this task works only in the window it opened itself. Nothing was done.");
            if (level == null)
                throw new Refused("\"" + Short(w.Title) + "\" (" + name + ") isn't one of the apps approved for this task. Nothing was done.");
            if (Array.IndexOf(allowed, level) < 0)
                throw new Refused(name + " is " + (level == "view" ? "view only" : "click only") + ": " + what + " isn't allowed there. Nothing was done.");
        }

        public static string Short(string text)
        {
            text = (text ?? "").Replace('\r', ' ').Replace('\n', ' ').Trim();
            return text.Length > 80 ? text.Substring(0, 80) + "…" : text;
        }

        public static string Signer(string path)
        {
            try
            {
                X509Certificate cert = X509Certificate.CreateFromSignedFile(path);
                string subject = cert.Subject;
                int at = subject.IndexOf("CN=", StringComparison.Ordinal);
                if (at < 0) return subject;
                string rest = subject.Substring(at + 3);
                if (rest.StartsWith("\""))
                {
                    int close = rest.IndexOf('"', 1);
                    return close > 0 ? rest.Substring(1, close - 1) : rest;
                }
                int comma = rest.IndexOf(',');
                return comma > 0 ? rest.Substring(0, comma) : rest;
            }
            catch { return ""; }
        }

        public static Dictionary<string, object> Facts(string path)
        {
            Dictionary<string, object> facts = new Dictionary<string, object>();
            facts["path"] = path;
            string original = "", product = "";
            try
            {
                FileVersionInfo v = FileVersionInfo.GetVersionInfo(path);
                original = (v.OriginalFilename ?? "").Replace(".mui", "");
                product = v.FileDescription ?? v.ProductName ?? "";
            }
            catch { }
            facts["original"] = original;
            facts["product"] = product;
            facts["signer"] = File.Exists(path) ? Signer(path) : "";
            return facts;
        }
    }
}
