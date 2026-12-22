// Titan117's computer-use helper (decisions §89.12). Started only by the engine,
// which sends one JSON command per line on standard input and reads one JSON
// answer per line. It holds the task's apps and their levels and checks them
// again before every action; it shows the bar, and stops when the user presses
// Esc twice, clicks Stop, or uses their own mouse or keyboard. While the user
// keeps working in other apps (decisions §90.14) only their input into one of
// the task's own windows pauses it.
using System;
using System.Collections;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Web.Script.Serialization;
using System.Windows.Forms;

namespace Titan117.Computer
{
    /** The user's own mouse and keyboard, told apart from ours by Windows' "injected" mark. */
    internal static class Watch
    {
        static IntPtr keyHook = IntPtr.Zero, mouseHook = IntPtr.Zero;
        static Native.HookProc keyProc, mouseProc;
        static volatile bool on, paused, active;
        /** Pointer tolerance (decisions §100.12): small drift doesn't count as taking over. */
        static volatile bool assistive;
        static long lastEsc, quietUntil;
        static Native.POINT moveStart;
        static long moveStartAt;
        static int moves;

        /** Assistive: this many moves within this long, travelling this far in a straight line. */
        const int AssistiveMoves = 3;
        const int AssistiveWindowMs = 500;
        const double AssistiveTravel = 72;

        public static bool Paused { get { return paused; } }

        public static void RequireRunning()
        {
            if (Lock.Locked) throw new Refused("The laptop is locked: Windows keeps the mouse and keyboard off the lock screen. Nothing was done.");
            if (paused) throw new Refused("Paused: the user took over the mouse or keyboard. Nothing was done.");
        }

        /** Must be called on the thread that runs the message loop. */
        public static void Install()
        {
            keyProc = KeyEvent;
            mouseProc = MouseEvent;
            IntPtr module = Native.GetModuleHandle(null);
            keyHook = Native.SetWindowsHookEx(Native.WH_KEYBOARD_LL, keyProc, module, 0);
            mouseHook = Native.SetWindowsHookEx(Native.WH_MOUSE_LL, mouseProc, module, 0);
        }

        public static bool Installed { get { return keyHook != IntPtr.Zero && mouseHook != IntPtr.Zero; } }

        public static void Set(bool watching, bool assist)
        {
            on = watching;
            if (watching) { paused = false; assistive = assist; }
            // A card or the end: nothing is left held (decisions §100.11).
            else LetGoSoon();
            moveStartAt = 0;
        }

        /** Lets go of everything the task holds, off the hook's thread. */
        static void LetGoSoon()
        {
            ThreadPool.QueueUserWorkItem(delegate { Actions.LetGoAll(); });
        }

        /** A task is using the desktop (its bar shows): Esc twice stops it, paused or not. */
        public static void Active(bool using_)
        {
            active = using_;
            if (!using_) { on = false; paused = false; LetGoSoon(); }
            lastEsc = 0;
        }

        /** Continue was pressed on the bar. The hand leaving the mouse isn't taking over again. */
        public static void Resume()
        {
            quietUntil = Environment.TickCount + 1500;
            moveStartAt = 0;
            paused = false;
        }

        /**
         * Nothing more is done until the user answers: a step needs their mouse and keyboard
         * while they are using another app (decisions §90.14). Continue on the bar, or the
         * card in Titan117, lets it go on.
         */
        public static void Hold()
        {
            paused = true;
        }

        /** The user's own click or wheel landed on one of the task's windows. */
        static bool OnTask(Native.POINT pt)
        {
            IntPtr hit = Native.WindowFromPoint(pt);
            if (hit == IntPtr.Zero) return false;
            IntPtr root = Native.GetAncestor(hit, Native.GA_ROOT);
            return Windows.IsTask(root == IntPtr.Zero ? hit : root);
        }

        static void TookOver(string why)
        {
            if (!on || paused || Environment.TickCount < quietUntil) return;
            paused = true;
            // The user has the mouse and keyboard now: nothing of the task's stays held.
            LetGoSoon();
            Program.Paused();
            Program.Event("took-over", why);
        }

        static IntPtr KeyEvent(int code, IntPtr wParam, IntPtr lParam)
        {
            if (code >= 0 && Recorder.On)
            {
                Native.KBDLLHOOKSTRUCT r = (Native.KBDLLHOOKSTRUCT)Marshal.PtrToStructure(lParam, typeof(Native.KBDLLHOOKSTRUCT));
                int m = wParam.ToInt32();
                if ((r.flags & Native.LLKHF_INJECTED) == 0 && (m == Native.WM_KEYDOWN || m == Native.WM_SYSKEYDOWN)) Recorder.KeyDown(r.vkCode);
            }
            if (code >= 0 && (wParam.ToInt32() == Native.WM_KEYDOWN || wParam.ToInt32() == Native.WM_SYSKEYDOWN))
            {
                // Which window the user's own key went to, and when: for "an app the user is
                // using" (decisions §92.2). Never which key.
                Native.KBDLLHOOKSTRUCT u = (Native.KBDLLHOOKSTRUCT)Marshal.PtrToStructure(lParam, typeof(Native.KBDLLHOOKSTRUCT));
                if ((u.flags & Native.LLKHF_INJECTED) == 0) Usage.Key();
            }
            if (code >= 0 && (on || active))
            {
                Native.KBDLLHOOKSTRUCT k = (Native.KBDLLHOOKSTRUCT)Marshal.PtrToStructure(lParam, typeof(Native.KBDLLHOOKSTRUCT));
                int message = wParam.ToInt32();
                if ((k.flags & Native.LLKHF_INJECTED) == 0 && (message == Native.WM_KEYDOWN || message == Native.WM_SYSKEYDOWN))
                {
                    // Where the user's own key went: an app they are using is never pushed aside (decisions §91.6).
                    Front.UserKey();
                    long now = Environment.TickCount;
                    if (k.vkCode == 0x1B && lastEsc != 0 && now - lastEsc < 700)
                    {
                        paused = true;
                        on = false;
                        lastEsc = 0;
                        LetGoSoon();
                        Program.Event("stop", "esc");
                    }
                    else
                    {
                        lastEsc = k.vkCode == 0x1B ? now : 0;
                        // While the user works in other apps, only a key that goes into one of
                        // the task's own windows is taking over (decisions §90.14).
                        if (!Windows.Background || Windows.IsTask(Native.GetForegroundWindow())) TookOver("keyboard");
                    }
                }
            }
            return Native.CallNextHookEx(keyHook, code, wParam, lParam);
        }

        /**
         * Whether the user's own pointer move is taking over. Standard: it travelled more than
         * 30 pixels within 0.6 s (a bumped desk isn't). Assistive (decisions §100.12): at least
         * three moves within 0.5 s that travel 72 pixels in a straight line, so a head pointer's
         * or a gamepad's drift never pauses a task while a deliberate move does. Clicks, the
         * wheel and keys take over in both. Mirrored in `src/engine/lib/computer/pointer.ts`.
         */
        static bool Moved(Native.POINT pt, long now)
        {
            int window = assistive ? AssistiveWindowMs : 600;
            if (moveStartAt == 0 || now - moveStartAt > window)
            {
                moveStart = pt;
                moveStartAt = now;
                moves = 1;
                return false;
            }
            moves++;
            double dx = pt.X - moveStart.X, dy = pt.Y - moveStart.Y;
            if (!assistive) return Math.Abs(dx) + Math.Abs(dy) > 30;
            return moves >= AssistiveMoves && Math.Sqrt(dx * dx + dy * dy) >= AssistiveTravel;
        }

        static IntPtr MouseEvent(int code, IntPtr wParam, IntPtr lParam)
        {
            if (code >= 0 && Recorder.On && wParam.ToInt32() == Native.WM_LBUTTONDOWN)
            {
                Native.MSLLHOOKSTRUCT r = (Native.MSLLHOOKSTRUCT)Marshal.PtrToStructure(lParam, typeof(Native.MSLLHOOKSTRUCT));
                if ((r.flags & Native.LLMHF_INJECTED) == 0) Recorder.Click(r.pt.X, r.pt.Y);
            }
            if (code >= 0 && (Native.IsButtonDown(wParam.ToInt32()) || wParam.ToInt32() == Native.WM_MOUSEWHEEL || wParam.ToInt32() == Native.WM_MOUSEHWHEEL))
            {
                // Which window the user's own click or wheel went to, and when (decisions §92.2).
                Native.MSLLHOOKSTRUCT g = (Native.MSLLHOOKSTRUCT)Marshal.PtrToStructure(lParam, typeof(Native.MSLLHOOKSTRUCT));
                if ((g.flags & Native.LLMHF_INJECTED) == 0) Usage.Mouse(g.pt.X, g.pt.Y);
            }
            // The wheel counts too: someone reading in a window is using it (decisions §92.2).
            if (code >= 0 && active && (Native.IsButtonDown(wParam.ToInt32()) || wParam.ToInt32() == Native.WM_MOUSEWHEEL || wParam.ToInt32() == Native.WM_MOUSEHWHEEL))
            {
                Native.MSLLHOOKSTRUCT u = (Native.MSLLHOOKSTRUCT)Marshal.PtrToStructure(lParam, typeof(Native.MSLLHOOKSTRUCT));
                if ((u.flags & Native.LLMHF_INJECTED) == 0) Front.UserClick(u.pt.X, u.pt.Y);
            }
            if (code >= 0 && on && !paused)
            {
                Native.MSLLHOOKSTRUCT m = (Native.MSLLHOOKSTRUCT)Marshal.PtrToStructure(lParam, typeof(Native.MSLLHOOKSTRUCT));
                if ((m.flags & Native.LLMHF_INJECTED) == 0)
                {
                    int what = wParam.ToInt32();
                    if (Windows.Background && !Actions.Driving)
                    {
                        // The user's mouse is their own while they work in other apps: only a
                        // click or the wheel on one of the task's windows is taking over.
                        if ((Native.IsButtonDown(what) || what == Native.WM_MOUSEWHEEL || what == Native.WM_MOUSEHWHEEL) && OnTask(m.pt))
                            TookOver("mouse");
                    }
                    else if (what != Native.WM_MOUSEMOVE) TookOver("mouse");
                    else if (Moved(m.pt, Environment.TickCount)) TookOver("mouse");
                }
            }
            return Native.CallNextHookEx(mouseHook, code, wParam, lParam);
        }
    }

    /** The lock screen (decisions §89.5): nothing is tried while it is up, and the engine is told when it comes and goes. */
    internal static class Lock
    {
        static volatile bool locked;

        /** Must be called on the thread that runs the message loop. */
        public static void Install()
        {
            Microsoft.Win32.SystemEvents.SessionSwitch += delegate(object sender, Microsoft.Win32.SessionSwitchEventArgs e)
            {
                if (e.Reason == Microsoft.Win32.SessionSwitchReason.SessionLock)
                {
                    locked = true;
                    Program.Event("locked", "");
                }
                else if (e.Reason == Microsoft.Win32.SessionSwitchReason.SessionUnlock)
                {
                    locked = false;
                    Program.Event("unlocked", "");
                }
            };
        }

        public static bool Locked
        {
            get
            {
                if (locked) return true;
                // Asked of Windows too: the helper may have started after the laptop was locked.
                IntPtr desktop = Native.OpenInputDesktop(0, false, Native.DESKTOP_READOBJECTS);
                if (desktop == IntPtr.Zero) return true;
                try
                {
                    StringBuilder name = new StringBuilder(256);
                    int needed;
                    if (!Native.GetUserObjectInformation(desktop, Native.UOI_NAME, name, 512, out needed)) return false;
                    // The user's own desktop is "Default"; the lock screen's is another.
                    return !string.Equals(name.ToString(), "Default", StringComparison.OrdinalIgnoreCase);
                }
                finally { Native.CloseDesktop(desktop); }
            }
        }
    }

    /**
     * "Titan is using Excel" with Stop, always on top, never in a screenshot, never taking the focus.
     * When the user takes over it becomes "Paused: you took over" with Continue and Stop (decisions §89.5).
     */
    internal class Bar : Form
    {
        readonly Label label = new Label();
        readonly Button stop = new Button();
        readonly Button go = new Button();
        string using_ = "";
        /** What the red button reports: "stop" for a task, or a recording's or a notice's own event. */
        string stopEvent = "stop";
        /** What the bar asks while nothing happens, when it isn't "you took over". */
        string asking;

        // The bar follows the app's design rules (decisions §102.5): a white sheet with a hairline,
        // never black. Stop is quiet red words on white; Continue is the one filled button.
        static readonly Color Sheet = Color.FromArgb(255, 255, 255);
        static readonly Color Hairline = Color.FromArgb(218, 220, 224);
        static readonly Color Ink = Color.FromArgb(31, 31, 31);
        static readonly Color Soft = Color.FromArgb(95, 99, 104);
        static readonly Color Action = Color.FromArgb(31, 106, 224);
        static readonly Color ActionOver = Color.FromArgb(26, 95, 208);
        static readonly Color Bad = Color.FromArgb(180, 35, 24);
        static readonly Color BadBg = Color.FromArgb(253, 238, 238);
        static readonly Color BadLine = Color.FromArgb(243, 196, 191);
        const int BarHeight = 44;
        const int ButtonHeight = 28;

        public Bar()
        {
            FormBorderStyle = FormBorderStyle.None;
            ShowInTaskbar = false;
            StartPosition = FormStartPosition.Manual;
            BackColor = Sheet;
            DoubleBuffered = true;
            Font = new Font("Segoe UI", 9.75f);
            Height = BarHeight;
            label.ForeColor = Ink;
            label.BackColor = Sheet;
            label.AutoSize = true;
            label.Location = new Point(34, 12);
            stop.Text = "Stop";
            stop.FlatStyle = FlatStyle.Flat;
            stop.ForeColor = Bad;
            stop.BackColor = Sheet;
            stop.Font = new Font("Segoe UI Semibold", 9.5f);
            stop.FlatAppearance.BorderSize = 1;
            stop.FlatAppearance.BorderColor = BadLine;
            stop.FlatAppearance.MouseOverBackColor = BadBg;
            stop.FlatAppearance.MouseDownBackColor = BadBg;
            stop.Size = new Size(64, ButtonHeight);
            stop.Cursor = Cursors.Hand;
            stop.TabStop = false;
            stop.Click += delegate { Program.BarButton(stopEvent); };
            go.Text = "Continue";
            go.FlatStyle = FlatStyle.Flat;
            go.ForeColor = Color.White;
            go.BackColor = Action;
            go.Font = new Font("Segoe UI Semibold", 9.5f);
            go.FlatAppearance.BorderSize = 0;
            go.FlatAppearance.MouseOverBackColor = ActionOver;
            go.FlatAppearance.MouseDownBackColor = ActionOver;
            go.Size = new Size(92, ButtonHeight);
            go.Cursor = Cursors.Hand;
            go.TabStop = false;
            go.Visible = false;
            go.Click += delegate
            {
                Watch.Resume();
                Show_(using_, false);
                Program.Event("continue", "button");
            };
            Controls.Add(label);
            Controls.Add(go);
            Controls.Add(stop);
        }

        /** The hairline around the sheet, and Titan's dot in front of the words. */
        protected override void OnPaint(PaintEventArgs e)
        {
            base.OnPaint(e);
            Graphics g = e.Graphics;
            g.SmoothingMode = System.Drawing.Drawing2D.SmoothingMode.AntiAlias;
            using (Pen line = new Pen(Hairline))
                g.DrawRectangle(line, 0, 0, Width - 1, Height - 1);
            using (SolidBrush dot = new SolidBrush(go.Visible ? Soft : Action))
                g.FillEllipse(dot, 16, (Height - 9) / 2, 9, 9);
        }

        protected override bool ShowWithoutActivation { get { return true; } }

        protected override CreateParams CreateParams
        {
            get
            {
                CreateParams p = base.CreateParams;
                p.ExStyle |= (int)(Native.WS_EX_NOACTIVATE | Native.WS_EX_TOOLWINDOW | Native.WS_EX_TOPMOST);
                return p;
            }
        }

        protected override void OnHandleCreated(EventArgs e)
        {
            base.OnHandleCreated(e);
            Native.SetWindowDisplayAffinity(Handle, Native.WDA_EXCLUDEFROMCAPTURE);
            // Rounded corners and a soft edge where Windows draws them (Windows 11); older
            // Windows keeps the square sheet with its hairline.
            try
            {
                int round = Native.DWMWCP_ROUND;
                Native.DwmSetWindowAttribute(Handle, Native.DWMWA_WINDOW_CORNER_PREFERENCE, ref round, 4);
                int edge = Hairline.R | (Hairline.G << 8) | (Hairline.B << 16);
                Native.DwmSetWindowAttribute(Handle, Native.DWMWA_BORDER_COLOR, ref edge, 4);
            }
            catch (Exception) { }
        }

        public string Using { get { return using_; } }

        /** "Recording Excel" with Stop and save, or "Titan is about to use Excel" with Cancel (decisions §89.9). */
        public void SayAs(string text, string button, string reports)
        {
            stop.Text = button;
            stop.Width = TextRenderer.MeasureText(button, Font).Width + 24;
            stopEvent = reports;
            using_ = text ?? "";
            asking = null;
            Show_(using_, false);
        }

        public void Say(string text)
        {
            stop.Text = "Stop";
            stop.Width = 64;
            stopEvent = "stop";
            using_ = text ?? "";
            asking = null;
            Show_(using_, false);
        }

        /** The user took over: nothing more happens until they choose. */
        public void Pause()
        {
            asking = null;
            if (using_.Length > 0) Show_(using_, true);
        }

        /** A step needs the user's mouse and keyboard while they use another app: Continue lets it. */
        public void Ask(string question)
        {
            asking = string.IsNullOrEmpty(question) ? null : question;
            if (using_.Length > 0) Show_(using_, true);
        }

        void Show_(string text, bool paused)
        {
            if (string.IsNullOrEmpty(text)) { Hide(); return; }
            label.Text = paused ? (asking ?? "Paused: you took over") : stopEvent == "stop" ? text + "  ·  Esc twice stops it" : text;
            go.Visible = paused;
            Width = 34 + label.PreferredWidth + 20 + stop.Width + 8 + (paused ? go.Width + 8 : 0);
            int top = (BarHeight - ButtonHeight) / 2;
            // Stop keeps its place at the end; Continue, the thing to press, sits before it.
            stop.Location = new Point(Width - stop.Width - 8, top);
            go.Location = new Point(stop.Left - go.Width - 8, top);
            Invalidate();
            Rectangle screen = Screen.PrimaryScreen.WorkingArea;
            Location = new Point(screen.Left + (screen.Width - Width) / 2, screen.Top + 8);
            if (!Visible) Show();
            TopMost = true;
        }
    }

    internal static class Program
    {
        static readonly object output = new object();
        static readonly JavaScriptSerializer json = new JavaScriptSerializer();
        static Bar bar;

        /**
         * Inside the virtual machine (decisions §89.13) there are no pipes to the engine:
         * commands and answers are small files in a folder both sides see.
         */
        static string exchange;
        static long written;
        static volatile bool leaving;

        static void Write(Dictionary<string, object> message)
        {
            string line = json.Serialize(message);
            lock (output)
            {
                if (exchange == null)
                {
                    Console.Out.WriteLine(line);
                    Console.Out.Flush();
                    return;
                }
                try
                {
                    // Whole or not at all: written beside, then renamed.
                    string name = (++written).ToString("D8");
                    string folder = Path.Combine(exchange, "out");
                    string beside = Path.Combine(folder, name + ".tmp");
                    File.WriteAllText(beside, line, new UTF8Encoding(false));
                    File.Move(beside, Path.Combine(folder, name + ".json"));
                }
                catch
                {
                    // The folder is gone: the engine closed the virtual machine's side.
                    leaving = true;
                }
            }
        }

        public static void Paused()
        {
            bar.BeginInvoke((MethodInvoker)delegate { bar.Pause(); });
        }

        public static void Event(string name, string why)
        {
            Dictionary<string, object> message = new Dictionary<string, object>();
            message["event"] = name;
            message["why"] = why;
            ThreadPool.QueueUserWorkItem(delegate { Write(message); });
        }

        /** An event that carries more than a word: a recorded step. */
        public static void EventData(string name, Dictionary<string, object> data)
        {
            Dictionary<string, object> message = new Dictionary<string, object>(data);
            message["event"] = name;
            message["why"] = "";
            // In order: steps are written down as they were done.
            Write(message);
        }

        static readonly ManualResetEvent noticeCancelled = new ManualResetEvent(false);

        public static void BarButton(string reports)
        {
            if (reports == "notice-cancel") noticeCancelled.Set();
            else Event(reports, "button");
        }

        static Dictionary<string, object> Target(Dictionary<string, object> c)
        {
            object value;
            return c.TryGetValue("target", out value) ? value as Dictionary<string, object> : null;
        }

        [STAThread]
        static int Main(string[] args)
        {
            Native.SetProcessDPIAware();
            json.MaxJsonLength = int.MaxValue;
            // A program without a console window: only the pipes the engine gave us, read and written as UTF-8.
            Console.SetOut(new StreamWriter(Console.OpenStandardOutput(), new UTF8Encoding(false)));
            Application.EnableVisualStyles();
            bar = new Bar();
            IntPtr handle = bar.Handle;
            Watch.Install();
            Lock.Install();
            for (int i = 0; i + 1 < args.Length; i++)
                if (args[i] == "--exchange") exchange = Path.GetFullPath(args[i + 1]);
            Thread reader = new Thread(exchange == null ? (ThreadStart)Read : ReadExchange);
            reader.IsBackground = true;
            reader.SetApartmentState(ApartmentState.MTA);
            reader.Start();
            Application.Run();
            return 0;
        }

        /** The engine closed our input or died: put the user's windows back and leave. */
        static void Leave()
        {
            try { Actions.LetGoAll(); } catch { }
            try { Actions.RestoreOthers(); } catch { }
            Environment.Exit(0);
        }

        static void Read()
        {
            TextReader input = new StreamReader(Console.OpenStandardInput(), new UTF8Encoding(false));
            string line;
            while ((line = input.ReadLine()) != null)
            {
                if (line.Trim().Length == 0) continue;
                Handle(line);
            }
            Leave();
        }

        /** The same commands, one file each, in the order of their names. */
        static void ReadExchange()
        {
            string folder = Path.Combine(exchange, "in");
            string done = "";
            try
            {
                Directory.CreateDirectory(folder);
                Directory.CreateDirectory(Path.Combine(exchange, "out"));
            }
            catch { Leave(); }
            while (!leaving)
            {
                string[] files;
                try { files = Directory.GetFiles(folder, "*.json"); }
                catch { break; }
                Array.Sort(files, StringComparer.Ordinal);
                foreach (string file in files)
                {
                    string name = Path.GetFileName(file);
                    // Never twice, even when a file couldn't be removed.
                    if (string.CompareOrdinal(name, done) <= 0)
                    {
                        try { File.Delete(file); } catch { }
                        continue;
                    }
                    string line;
                    try { line = File.ReadAllText(file, Encoding.UTF8); }
                    catch { break; }
                    done = name;
                    try { File.Delete(file); } catch { }
                    if (line.Trim().Length > 0) Handle(line);
                    if (leaving) break;
                }
                Thread.Sleep(40);
            }
            Leave();
        }

        static void Handle(string line)
        {
            {
                Dictionary<string, object> answer = new Dictionary<string, object>();
                try
                {
                    Dictionary<string, object> command = json.Deserialize<Dictionary<string, object>>(line);
                    answer["id"] = command.ContainsKey("id") ? command["id"] : null;
                    Dictionary<string, object> result = Run(command);
                    answer["ok"] = true;
                    foreach (KeyValuePair<string, object> pair in result) answer[pair.Key] = pair.Value;
                }
                catch (Refused refused)
                {
                    answer["ok"] = false;
                    answer["refused"] = true;
                    answer["error"] = refused.Message;
                }
                catch (Exception error)
                {
                    answer["ok"] = false;
                    answer["error"] = error.Message;
                }
                Write(answer);
            }
        }

        static bool Flag(Dictionary<string, object> c, string key)
        {
            object value;
            return c.TryGetValue(key, out value) && value != null && Convert.ToBoolean(value);
        }

        static IntPtr HwndOr(Dictionary<string, object> c)
        {
            object value;
            if (!c.TryGetValue("hwnd", out value) || value == null) return IntPtr.Zero;
            return new IntPtr(Convert.ToInt64(value));
        }

        static string Str(Dictionary<string, object> c, string key)
        {
            object value;
            return c.TryGetValue(key, out value) && value != null ? Convert.ToString(value) : "";
        }

        static int Int(Dictionary<string, object> c, string key, int fallback)
        {
            object value;
            if (!c.TryGetValue(key, out value) || value == null) return fallback;
            return (int)Math.Round(Convert.ToDouble(value));
        }

        static IntPtr Hwnd(Dictionary<string, object> c)
        {
            object value;
            if (!c.TryGetValue("hwnd", out value) || value == null) throw new Refused("No window was named.");
            return new IntPtr(Convert.ToInt64(value));
        }

        /** The commands that use a window where it is, without bringing it to the front (decisions §90.14). */
        static readonly HashSet<string> Behind = new HashSet<string> {
            "scroll-direct", "type-direct", "click-direct", "drag-direct", "key-direct", "control-press", "control-fill",
            // A window of the task's own opens in front; the user's window gets the front back (decisions §92.2).
            "open-own"
        };

        /** The commands that act: a window that appears right after one may be the task's (decisions §92.2). */
        static readonly HashSet<string> Acting = new HashSet<string> {
            "click", "drag", "scroll", "type", "key", "launch", "press", "fill",
            "scroll-direct", "type-direct", "click-direct", "drag-direct", "key-direct", "control-press", "control-fill",
            "move", "hold", "release", "control-focus", "control-select", "open-address", "open-folder"
        };

        static Dictionary<string, object> Run(Dictionary<string, object> c)
        {
            if (Acting.Contains(Str(c, "cmd")))
            {
                try { return Behind.Contains(Str(c, "cmd")) ? RunBehind(c) : Do(c); }
                finally { Own.Acted(); }
            }
            if (!Behind.Contains(Str(c, "cmd"))) return Do(c);
            return RunBehind(c);
        }

        static Dictionary<string, object> RunBehind(Dictionary<string, object> c)
        {
            // Some apps bring themselves to the front when they are used this way. The window
            // the user was in gets the front back at once: what they type next is still theirs.
            IntPtr theirs = Front.Theirs();
            try { return Do(c); }
            finally { Front.GiveBack(theirs); }
        }

        /** What a program may be started with to get a new window (decisions §92.2). Nothing else. */
        static readonly HashSet<string> NewWindowArgs = new HashSet<string>(StringComparer.Ordinal) {
            "--new-window", "-new-window", "about:blank", "/w", "/x", "/n", "/B"
        };

        static Dictionary<string, object> Do(Dictionary<string, object> c)
        {
            Dictionary<string, object> result = new Dictionary<string, object>();
            string name = Str(c, "cmd");
            switch (name)
            {
                case "hello":
                    result["version"] = 1;
                    // 1: the always-ready screen and numbered controls (decisions §90).
                    result["speed"] = 1;
                    // 1: the task's window is brought back to the front, and the plan's yes covers sending (decisions §91).
                    result["front"] = 1;
                    // 1: the user keeps working in other apps (decisions §90.14).
                    result["background"] = 1;
                    // 1: a window of the task's own in an app the user is using (decisions §92.2).
                    result["own"] = 1;
                    // 1: how long the user's hands have been off, for going on without a card (decisions §99).
                    result["seamless"] = 1;
                    // 1: move, hold and release, inspect, focus, the pointer, opening addresses
                    // and folders, and pointer tolerance (decisions §100.11, §100.12).
                    result["reach"] = 1;
                    result["hooks"] = Watch.Installed;
                    result["vm"] = exchange != null;
                    return result;
                case "leave":
                    // The engine is done with the virtual machine's helper.
                    if (exchange == null) throw new Refused("Only inside the virtual machine.");
                    leaving = true;
                    return result;
                case "shutdown":
                {
                    // Closing the virtual machine: Windows Sandbox goes away when its Windows shuts down.
                    // Only there: its one user is always WDAGUtilityAccount.
                    if (exchange == null || Environment.UserName != "WDAGUtilityAccount")
                        throw new Refused("Only inside the virtual machine.");
                    ProcessStartInfo off = new ProcessStartInfo(
                        Path.Combine(Environment.SystemDirectory, "shutdown.exe"), "/s /f /t 0");
                    off.UseShellExecute = false;
                    off.CreateNoWindow = true;
                    Process.Start(off);
                    leaving = true;
                    return result;
                }
                case "policy":
                {
                    List<KeyValuePair<string, string>> apps = new List<KeyValuePair<string, string>>();
                    foreach (object item in (IEnumerable)c["apps"])
                    {
                        Dictionary<string, object> app = (Dictionary<string, object>)item;
                        apps.Add(new KeyValuePair<string, string>(Str(app, "path"), Str(app, "level")));
                    }
                    List<string> own = new List<string>();
                    if (c.ContainsKey("own")) foreach (object path in (IEnumerable)c["own"]) own.Add(Convert.ToString(path));
                    List<string> never = new List<string>();
                    if (c.ContainsKey("never")) foreach (object path in (IEnumerable)c["never"]) never.Add(Convert.ToString(path));
                    Windows.SetPolicy(apps, own, never);
                    // What was remembered about the window in front belongs to the list before, unless
                    // the task only gained an app.
                    object keep;
                    if (!(c.TryGetValue("keep", out keep) && keep != null && Convert.ToBoolean(keep)))
                    {
                        Front.Forget();
                        // Whose window is whose belonged to the task before (decisions §92.2).
                        Own.Forget();
                    }
                    // A frame kept under the old list may show a window that is no longer approved.
                    Frames.Reset();
                    result["apps"] = apps.Count;
                    return result;
                }
                case "background":
                {
                    // The user keeps working in other apps (decisions §90.14): pictures of the
                    // task's own windows, input to them, a pause only for input into them.
                    bool wanted = Flag(c, "on");
                    if (wanted && exchange != null) throw new Refused("Not inside the virtual machine.");
                    Windows.Background = wanted;
                    // A frame drawn the other way is never handed over.
                    Frames.Reset();
                    result["on"] = Windows.Background;
                    return result;
                }
                case "in-use":
                {
                    // Which app windows the user is using (decisions §92.2): the one in front,
                    // and how long ago their own mouse or keyboard went to each.
                    List<string> ours = new List<string>();
                    if (c.ContainsKey("own")) foreach (object path in (IEnumerable)c["own"]) ours.Add(Convert.ToString(path));
                    return Own.InUse(ours);
                }
                case "idle":
                    // How long the user's mouse and keyboard have been quiet (decisions §99): anywhere
                    // (`ms`), and in the task's own windows (`task`, -1 when none was seen there).
                    // Nothing about what was typed or clicked. Titan sends no input while paused.
                    result["ms"] = Native.IdleMs();
                    result["task"] = Usage.TaskAgo();
                    return result;
                case "own-window":
                {
                    // The user is using this approved program: its windows are theirs from now
                    // on, and the task works in one it opens itself. `on` false: they are done with it.
                    string path = Str(c, "path");
                    AppInfo shared = new AppInfo();
                    shared.Path = path;
                    if (Windows.LevelOf(shared) == null) throw new Refused("That app isn't approved for this task.");
                    if (!Windows.Background) throw new Refused("Only while the user keeps working in other apps.");
                    result["theirs"] = Own.Share(path, Flag(c, "on"));
                    return result;
                }
                case "open-own":
                {
                    // A window of the task's own in a program shared with the user. Only the
                    // few ways of asking a program for a new window that we know; nothing else
                    // is ever passed to a program.
                    string path = Str(c, "path");
                    AppInfo shared = new AppInfo();
                    shared.Path = path;
                    if (Windows.LevelOf(shared) == null) throw new Refused("That app isn't approved for this task.");
                    Watch.RequireRunning();
                    List<string> args = new List<string>();
                    if (c.ContainsKey("args"))
                        foreach (object arg in (IEnumerable)c["args"])
                        {
                            string each = Convert.ToString(arg);
                            if (!NewWindowArgs.Contains(each)) throw new Refused("That isn't a way of asking for a new window. Nothing was started.");
                            args.Add(each);
                        }
                    WindowInfo opened = Own.Open(path, Str(c, "aumid"), string.Join(" ", args.ToArray()), Int(c, "wait", 8000));
                    if (opened != null) result["window"] = Actions.Describe(opened);
                    return result;
                }
                case "task-window":
                {
                    // The window the task works in, where it is: nothing is brought to the front.
                    result["window"] = Actions.Describe(Front.TaskWindow());
                    return result;
                }
                case "need":
                {
                    // A step needs the real mouse and keyboard while the user is using another
                    // app: nothing happens until they say so, on the bar or in Titan117.
                    string question = Str(c, "text");
                    Watch.Hold();
                    bar.BeginInvoke((MethodInvoker)delegate { bar.Ask(question); });
                    return result;
                }
                case "windows":
                {
                    List<object> list = new List<object>();
                    foreach (WindowInfo w in Windows.OnScreen(true))
                        if (Windows.IsAppWindow(w)) list.Add(Actions.Describe(w));
                    result["windows"] = list;
                    return result;
                }
                case "facts":
                    return Windows.Facts(Str(c, "path"));
                case "screenshot":
                    return Actions.Screenshot(Int(c, "maxSide", 1370), Int(c, "screen", 0));
                case "crop":
                    return Actions.Crop(Int(c, "x", 0), Int(c, "y", 0), Int(c, "size", 240));
                case "controls":
                    return Actions.Controls(Hwnd(c), Int(c, "max", 250));
                case "at":
                    return Actions.At(Int(c, "x", 0), Int(c, "y", 0));
                case "window-at":
                {
                    // Which app is there, for the engine to ask about a new app: no control is read.
                    // While the user works in other apps: the task's own window there, whatever lies over it.
                    WindowInfo w = Windows.At(Int(c, "x", 0), Int(c, "y", 0));
                    if (w != null) result["window"] = Actions.Describe(w);
                    return result;
                }
                case "foreground":
                {
                    WindowInfo w = Windows.Foreground();
                    if (w != null) result["window"] = Actions.Describe(w);
                    return result;
                }
                case "bring-back":
                {
                    // The task's window back in front (decisions §91.6), or what is at a point uncovered.
                    // `take`: the user was asked and lets Titan117 take the front from the app they use.
                    try
                    {
                        WindowInfo w = c.ContainsKey("x") && c.ContainsKey("y")
                            ? Front.BackAt(Int(c, "x", 0), Int(c, "y", 0), Flag(c, "take"))
                            : Front.Back(Flag(c, "take"));
                        if (w != null) result["window"] = Actions.Describe(w);
                    }
                    catch (Busy busy)
                    {
                        // The user is using another app: nothing was brought anywhere, and the engine asks them.
                        result["busy"] = Actions.Describe(busy.Window);
                    }
                    return result;
                }
                case "focused":
                    return Actions.Focused(HwndOr(c));
                case "activate":
                    Actions.Activate(Hwnd(c), Flag(c, "quiet") && Windows.Background);
                    return result;
                case "click":
                    Actions.Click(Int(c, "x", 0), Int(c, "y", 0), Str(c, "button"), Int(c, "count", 1), Str(c, "hold"));
                    return result;
                case "drag":
                    Actions.Drag(Int(c, "x", 0), Int(c, "y", 0), Int(c, "x2", 0), Int(c, "y2", 0), Str(c, "hold"));
                    return result;
                case "scroll":
                    Actions.Scroll(Int(c, "x", 0), Int(c, "y", 0), Int(c, "dx", 0), Int(c, "dy", 0), Str(c, "hold"));
                    return result;
                case "type":
                    Actions.TypeText(Str(c, "text"));
                    return result;
                // Straight to the app's window, without the pointer or the keyboard (decisions §90.10).
                // `done` false: the app ignored it, and the engine uses "scroll" or "type" instead.
                case "scroll-direct":
                {
                    string how = Direct.Scroll(Int(c, "x", 0), Int(c, "y", 0), Int(c, "dx", 0), Int(c, "dy", 0));
                    result["done"] = how != null;
                    if (how != null) result["how"] = how;
                    return result;
                }
                case "type-direct":
                {
                    string how = Direct.Type(Str(c, "text"), HwndOr(c));
                    result["done"] = how != null;
                    if (how != null) result["how"] = how;
                    return result;
                }
                // Clicks, drags and single keys as messages to the task's window (decisions §90.14).
                // `done` false: nothing was sent, and the real mouse or keys are used. `effect`
                // "unseen": it was sent and nothing was seen to change; it is never sent twice.
                case "click-direct":
                    return Direct.Click(Int(c, "x", 0), Int(c, "y", 0), Str(c, "button"), Int(c, "count", 1));
                case "drag-direct":
                    return Direct.Drag(Int(c, "x", 0), Int(c, "y", 0), Int(c, "x2", 0), Int(c, "y2", 0));
                case "key-direct":
                    return Direct.Key(Hwnd(c), Str(c, "keys"));
                case "key":
                    Actions.Key(Str(c, "keys"));
                    return result;
                // Reach (decisions §100.11).
                case "pointer":
                    return Actions.Pointer();
                case "move":
                    Actions.Move(Int(c, "x", 0), Int(c, "y", 0));
                    return result;
                case "hold":
                    if (Str(c, "mouse").Length > 0) Actions.HoldMouse(Str(c, "mouse"));
                    else Actions.HoldKey(Str(c, "key"));
                    return result;
                case "release":
                    Actions.Let(Str(c, "key"), Str(c, "mouse"));
                    return result;
                case "release-all":
                    result["released"] = Actions.LetGoAll();
                    return result;
                case "inspect":
                    return Actions.Inspect(Int(c, "x", 0), Int(c, "y", 0), Int(c, "w", 1), Int(c, "h", 1));
                case "control-focus":
                    return Numbered.Focus(Hwnd(c), Target(c));
                case "control-select":
                    return Numbered.Select(Hwnd(c), Target(c), Str(c, "item"), Flag(c, "asked"), Flag(c, "covered"));
                case "open-address":
                    Actions.OpenAddress(Str(c, "url"));
                    return result;
                case "open-folder":
                    Actions.OpenFolder(Str(c, "path"));
                    return result;
                case "launch":
                {
                    string path = Str(c, "path");
                    AppInfo app = new AppInfo();
                    app.Path = path;
                    if (Windows.LevelOf(app) == null) throw new Refused("That app isn't approved for this task.");
                    string aumid = Str(c, "aumid");
                    if (aumid.Length > 0) Actions.StartPackaged(path, aumid);
                    else Actions.StartProgram(path, "");
                    return result;
                }
                case "hide":
                    result["hidden"] = Actions.HideOthers();
                    return result;
                case "restore":
                    result["restored"] = Actions.RestoreOthers();
                    return result;
                case "watch":
                {
                    bool watching = Convert.ToBoolean(c["on"]);
                    Watch.Set(watching, Str(c, "tolerance") == "assistive");
                    // Answered in Titan117 instead of on the bar: the bar goes back to normal.
                    if (watching) bar.BeginInvoke((MethodInvoker)delegate { bar.Say(bar.Using); });
                    return result;
                }
                case "status":
                    result["paused"] = Watch.Paused;
                    result["locked"] = Lock.Locked;
                    result["background"] = Windows.Background;
                    return result;
                case "bar":
                {
                    string text = Str(c, "text");
                    Watch.Active(text.Length > 0);
                    bar.BeginInvoke((MethodInvoker)delegate { bar.Say(text); });
                    return result;
                }
                case "record":
                {
                    // Recording one app (decisions §89.9): the user's own clicks and keys while it is in front.
                    if (Convert.ToBoolean(c["on"]))
                    {
                        Recorder.Start(Str(c, "path"));
                        string text = Str(c, "text");
                        bar.BeginInvoke((MethodInvoker)delegate { bar.SayAs(text, "Stop and save", "record-stop"); });
                    }
                    else
                    {
                        Recorder.Stop();
                        bar.BeginInvoke((MethodInvoker)delegate { bar.Say(""); });
                    }
                    return result;
                }
                case "notice":
                {
                    // Before a scheduled replay: "Titan is about to use Excel" with Cancel, for some seconds.
                    string text = Str(c, "text");
                    int seconds = Math.Max(0, Math.Min(Int(c, "seconds", 10), 60));
                    noticeCancelled.Reset();
                    bar.BeginInvoke((MethodInvoker)delegate { bar.SayAs(text, "Cancel", "notice-cancel"); });
                    bool cancelled = noticeCancelled.WaitOne(seconds * 1000);
                    bar.BeginInvoke((MethodInvoker)delegate { bar.Say(""); });
                    result["cancelled"] = cancelled;
                    return result;
                }
                case "frames":
                {
                    // The always-ready screen (decisions §90.5), in memory only. Inside the virtual
                    // machine answers travel as files, so no frame is ever made there.
                    bool watching = Convert.ToBoolean(c["on"]);
                    if (watching && exchange != null)
                        throw new Refused("Frames are kept in memory only, and inside the virtual machine answers are files.");
                    if (watching) Frames.Start();
                    else Frames.Stop();
                    result["on"] = Frames.On;
                    return result;
                }
                case "frame":
                    return Frames.Latest(Int(c, "settle", 500));
                case "control-peek":
                    return Numbered.Peek(Hwnd(c), Target(c));
                case "control-press":
                {
                    object asked, covered;
                    return Numbered.Press(Hwnd(c), Target(c),
                        c.TryGetValue("asked", out asked) && asked != null && Convert.ToBoolean(asked),
                        c.TryGetValue("covered", out covered) && covered != null && Convert.ToBoolean(covered));
                }
                case "control-fill":
                    return Numbered.Fill(Hwnd(c), Target(c), Str(c, "text"));
                case "peek":
                    return Replay.Peek(Str(c, "path"), Target(c));
                case "press":
                    return Replay.Press(Str(c, "path"), Target(c));
                case "fill":
                {
                    object secret;
                    return Replay.Fill(Str(c, "path"), Target(c), Str(c, "text"),
                        c.TryGetValue("secret", out secret) && secret != null && Convert.ToBoolean(secret));
                }
                default:
                    throw new Refused("Unknown command: " + name);
            }
        }
    }
}
