// Titan117's computer-use helper (decisions §89.12). Started only by the engine,
// which sends one JSON command per line on standard input and reads one JSON
// answer per line. It holds the task's apps and their levels and checks them
// again before every action; it shows the bar, and stops when the user presses
// Esc twice, clicks Stop, or uses their own mouse or keyboard.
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
        static volatile bool on, paused;
        static long lastEsc;
        static Native.POINT moveStart;
        static long moveStartAt;

        public static bool Paused { get { return paused; } }

        public static void RequireRunning()
        {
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

        public static void Set(bool watching)
        {
            on = watching;
            if (watching) paused = false;
            lastEsc = 0;
            moveStartAt = 0;
        }

        static void TookOver(string why)
        {
            if (!on || paused) return;
            paused = true;
            Program.Event("took-over", why);
        }

        static IntPtr KeyEvent(int code, IntPtr wParam, IntPtr lParam)
        {
            if (code >= 0 && on)
            {
                Native.KBDLLHOOKSTRUCT k = (Native.KBDLLHOOKSTRUCT)Marshal.PtrToStructure(lParam, typeof(Native.KBDLLHOOKSTRUCT));
                int message = wParam.ToInt32();
                if ((k.flags & Native.LLKHF_INJECTED) == 0 && (message == Native.WM_KEYDOWN || message == Native.WM_SYSKEYDOWN))
                {
                    long now = Environment.TickCount;
                    if (k.vkCode == 0x1B && lastEsc != 0 && now - lastEsc < 700)
                    {
                        paused = true;
                        on = false;
                        Program.Event("stop", "esc");
                    }
                    else
                    {
                        lastEsc = k.vkCode == 0x1B ? now : 0;
                        TookOver("keyboard");
                    }
                }
            }
            return Native.CallNextHookEx(keyHook, code, wParam, lParam);
        }

        static IntPtr MouseEvent(int code, IntPtr wParam, IntPtr lParam)
        {
            if (code >= 0 && on && !paused)
            {
                Native.MSLLHOOKSTRUCT m = (Native.MSLLHOOKSTRUCT)Marshal.PtrToStructure(lParam, typeof(Native.MSLLHOOKSTRUCT));
                if ((m.flags & Native.LLMHF_INJECTED) == 0)
                {
                    if (wParam.ToInt32() != Native.WM_MOUSEMOVE) TookOver("mouse");
                    else
                    {
                        // A bumped desk isn't taking over: the pointer has to travel.
                        long now = Environment.TickCount;
                        if (moveStartAt == 0 || now - moveStartAt > 600) { moveStart = m.pt; moveStartAt = now; }
                        else if (Math.Abs(m.pt.X - moveStart.X) + Math.Abs(m.pt.Y - moveStart.Y) > 30) TookOver("mouse");
                    }
                }
            }
            return Native.CallNextHookEx(mouseHook, code, wParam, lParam);
        }
    }

    /** "Titan is using Excel" with Stop, always on top, never in a screenshot, never taking the focus. */
    internal class Bar : Form
    {
        readonly Label label = new Label();
        readonly Button stop = new Button();

        public Bar()
        {
            FormBorderStyle = FormBorderStyle.None;
            ShowInTaskbar = false;
            StartPosition = FormStartPosition.Manual;
            BackColor = Color.FromArgb(32, 33, 36);
            Font = new Font("Segoe UI", 10f);
            Height = 40;
            label.ForeColor = Color.White;
            label.AutoSize = true;
            label.Location = new Point(16, 10);
            stop.Text = "Stop";
            stop.FlatStyle = FlatStyle.Flat;
            stop.ForeColor = Color.White;
            stop.BackColor = Color.FromArgb(217, 48, 37);
            stop.FlatAppearance.BorderSize = 0;
            stop.Size = new Size(64, 26);
            stop.TabStop = false;
            stop.Click += delegate { Program.Event("stop", "button"); };
            Controls.Add(label);
            Controls.Add(stop);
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
        }

        public void Say(string text)
        {
            if (string.IsNullOrEmpty(text)) { Hide(); return; }
            label.Text = text + "  ·  Esc twice stops it";
            Width = label.PreferredWidth + 16 + 24 + stop.Width + 12;
            stop.Location = new Point(Width - stop.Width - 8, 7);
            Rectangle screen = Screen.PrimaryScreen.WorkingArea;
            Location = new Point(screen.Left + (screen.Width - Width) / 2, screen.Top + 6);
            if (!Visible) Show();
            TopMost = true;
        }
    }

    internal static class Program
    {
        static readonly object output = new object();
        static readonly JavaScriptSerializer json = new JavaScriptSerializer();
        static Bar bar;

        static void Write(Dictionary<string, object> message)
        {
            string line = json.Serialize(message);
            lock (output)
            {
                Console.Out.WriteLine(line);
                Console.Out.Flush();
            }
        }

        public static void Event(string name, string why)
        {
            Dictionary<string, object> message = new Dictionary<string, object>();
            message["event"] = name;
            message["why"] = why;
            ThreadPool.QueueUserWorkItem(delegate { Write(message); });
        }

        [STAThread]
        static int Main(string[] args)
        {
            Native.SetProcessDPIAware();
            json.MaxJsonLength = int.MaxValue;
            Console.InputEncoding = new UTF8Encoding(false);
            Console.SetOut(new StreamWriter(Console.OpenStandardOutput(), new UTF8Encoding(false)));
            Application.EnableVisualStyles();
            bar = new Bar();
            IntPtr handle = bar.Handle;
            Watch.Install();
            Thread reader = new Thread(Read);
            reader.IsBackground = true;
            reader.SetApartmentState(ApartmentState.MTA);
            reader.Start();
            Application.Run();
            return 0;
        }

        /** The engine closed our input or died: put the user's windows back and leave. */
        static void Leave()
        {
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
            Leave();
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

        static Dictionary<string, object> Run(Dictionary<string, object> c)
        {
            Dictionary<string, object> result = new Dictionary<string, object>();
            string name = Str(c, "cmd");
            switch (name)
            {
                case "hello":
                    result["version"] = 1;
                    result["hooks"] = Watch.Installed;
                    return result;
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
                    Windows.SetPolicy(apps, own);
                    result["apps"] = apps.Count;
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
                    return Actions.Screenshot(Int(c, "maxSide", 1370));
                case "crop":
                    return Actions.Crop(Int(c, "x", 0), Int(c, "y", 0), Int(c, "size", 240));
                case "controls":
                    return Actions.Controls(Hwnd(c), Int(c, "max", 250));
                case "at":
                    return Actions.At(Int(c, "x", 0), Int(c, "y", 0));
                case "window-at":
                {
                    // Which app is there, for the engine to ask about a new app: no control is read.
                    WindowInfo w = Windows.RootAt(Int(c, "x", 0), Int(c, "y", 0));
                    if (w != null) result["window"] = Actions.Describe(w);
                    return result;
                }
                case "foreground":
                {
                    WindowInfo w = Windows.Foreground();
                    if (w != null) result["window"] = Actions.Describe(w);
                    return result;
                }
                case "focused":
                    return Actions.Focused();
                case "activate":
                    Actions.Activate(Hwnd(c));
                    return result;
                case "click":
                    Actions.Click(Int(c, "x", 0), Int(c, "y", 0), Str(c, "button"), Int(c, "count", 1));
                    return result;
                case "drag":
                    Actions.Drag(Int(c, "x", 0), Int(c, "y", 0), Int(c, "x2", 0), Int(c, "y2", 0));
                    return result;
                case "scroll":
                    Actions.Scroll(Int(c, "x", 0), Int(c, "y", 0), Int(c, "dx", 0), Int(c, "dy", 0));
                    return result;
                case "type":
                    Actions.TypeText(Str(c, "text"));
                    return result;
                case "key":
                    Actions.Key(Str(c, "keys"));
                    return result;
                case "launch":
                {
                    string path = Str(c, "path");
                    AppInfo app = new AppInfo();
                    app.Path = path;
                    if (Windows.LevelOf(app) == null) throw new Refused("That app isn't approved for this task.");
                    Process.Start(new ProcessStartInfo(path) { UseShellExecute = false });
                    return result;
                }
                case "hide":
                    result["hidden"] = Actions.HideOthers();
                    return result;
                case "restore":
                    result["restored"] = Actions.RestoreOthers();
                    return result;
                case "watch":
                    Watch.Set(Convert.ToBoolean(c["on"]));
                    return result;
                case "status":
                    result["paused"] = Watch.Paused;
                    return result;
                case "bar":
                {
                    string text = Str(c, "text");
                    bar.BeginInvoke((MethodInvoker)delegate { bar.Say(text); });
                    return result;
                }
                default:
                    throw new Refused("Unknown command: " + name);
            }
        }
    }
}
