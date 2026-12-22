// Recording the user's steps in one desktop app, and replaying them by control
// names through UI Automation (decisions §89.9). Our own code; no reference copied.
//
// Recording: the low-level hook only notes that a click or a key happened. A
// worker thread reads the control afterwards, because UI Automation must never
// be called from inside a hook. A password field's value is never read.
using System;
using System.Collections.Generic;
using System.Reflection;
using System.Threading;
using System.Windows.Automation;

namespace Titan117.Computer
{
    internal static class Recorder
    {
        static readonly object gate = new object();
        static readonly Queue<long[]> queue = new Queue<long[]>();
        static volatile bool on;
        static string path = "";
        static Thread worker;
        /** The field being typed in: read when the typing ends, not key by key. */
        static AutomationElement typingIn;

        public static bool On { get { return on; } }

        static bool Same(string a, string b)
        {
            return string.Equals(a, b, StringComparison.OrdinalIgnoreCase);
        }

        public static void Start(string appPath)
        {
            if (appPath.Length == 0) throw new Refused("No app was named.");
            AppInfo app = new AppInfo();
            app.Path = appPath;
            if (Windows.LevelOf(app) != "full")
                throw new Refused("That app isn't approved for recording. Nothing is recorded.");
            lock (gate)
            {
                queue.Clear();
                path = appPath;
                typingIn = null;
                on = true;
                if (worker == null)
                {
                    worker = new Thread(Work);
                    worker.IsBackground = true;
                    worker.SetApartmentState(ApartmentState.MTA);
                    worker.Start();
                }
            }
        }

        /** Stops, after what was already done is written down. */
        public static void Stop()
        {
            if (!on) return;
            on = false;
            Enqueue(new long[] { 0 });
            long end = Environment.TickCount + 3000;
            while (Environment.TickCount < end)
            {
                lock (gate) { if (queue.Count == 0) break; }
                Thread.Sleep(20);
            }
        }

        static void Enqueue(long[] item)
        {
            lock (gate)
            {
                if (queue.Count > 2000) return;
                queue.Enqueue(item);
                Monitor.Pulse(gate);
            }
        }

        /** Called from the mouse hook: only the place is noted. */
        public static void Click(int x, int y)
        {
            if (on) Enqueue(new long[] { 1, x, y });
        }

        /** Called from the keyboard hook: only the key's number is noted, never kept. */
        public static void KeyDown(uint vk)
        {
            if (on) Enqueue(new long[] { 2, vk });
        }

        static void Work()
        {
            for (;;)
            {
                long[] item;
                lock (gate)
                {
                    while (queue.Count == 0) Monitor.Wait(gate);
                    item = queue.Peek();
                }
                try
                {
                    if (item[0] == 0) FlushTyping();
                    else if (item[0] == 1) OnClick((int)item[1], (int)item[2]);
                    else OnKey((uint)item[1]);
                }
                catch { }
                lock (gate) { if (queue.Count > 0) queue.Dequeue(); }
            }
        }

        static void OnClick(int x, int y)
        {
            FlushTyping();
            WindowInfo w = Windows.RootAt(x, y);
            if (w == null || w.App.Elevated || !Same(w.App.Path, path)) return;
            AutomationElement e = AutomationElement.FromPoint(new System.Windows.Point(x, y));
            if (e == null) return;
            // An icon or a label inside a button: the button is what was clicked.
            for (int i = 0; i < 3 && string.IsNullOrEmpty(e.Current.Name) && string.IsNullOrEmpty(e.Current.AutomationId); i++)
            {
                AutomationElement up = TreeWalker.ControlViewWalker.GetParent(e);
                if (up == null || up.Current.ControlType == ControlType.Window || up.Current.ControlType == ControlType.Pane) break;
                e = up;
            }
            Dictionary<string, object> d = new Dictionary<string, object>();
            d["kind"] = "click";
            d["target"] = Target(e, w.Title);
            Program.EventData("recorded", d);
        }

        static void OnKey(uint vk)
        {
            WindowInfo w = Windows.Foreground();
            if (w == null || !Same(w.App.Path, path)) return;
            // Shift, Ctrl, Alt and the Windows keys by themselves say nothing.
            if ((vk >= 0x10 && vk <= 0x12) || vk == 0x5B || vk == 0x5C || (vk >= 0xA0 && vk <= 0xA5)) return;
            if (vk == 0x0D || vk == 0x1B)
            {
                FlushTyping();
                Dictionary<string, object> d = new Dictionary<string, object>();
                d["kind"] = "press";
                d["key"] = vk == 0x0D ? "Enter" : "Escape";
                Program.EventData("recorded", d);
                return;
            }
            if (vk == 0x09) { FlushTyping(); return; }
            if (typingIn == null)
            {
                try { typingIn = AutomationElement.FocusedElement; }
                catch { typingIn = null; }
            }
        }

        /** What the field holds once the typing is over: one "fill" step, or "the saved password". */
        static void FlushTyping()
        {
            AutomationElement e = typingIn;
            typingIn = null;
            if (e == null) return;
            Dictionary<string, object> d = new Dictionary<string, object>();
            d["kind"] = "fill";
            WindowInfo w = Windows.Foreground();
            d["target"] = Target(e, w == null ? "" : w.Title);
            if (Replay.IsPassword(e)) d["secret"] = true;
            else
            {
                object pattern;
                if (!e.TryGetCurrentPattern(ValuePattern.Pattern, out pattern)) return;
                string value = ((ValuePattern)pattern).Current.Value ?? "";
                d["value"] = value.Length > 5000 ? value.Substring(0, 5000) : value;
            }
            Program.EventData("recorded", d);
        }

        /** A control remembered several ways: its id, its name and kind, its place among its siblings, its window. */
        static Dictionary<string, object> Target(AutomationElement e, string window)
        {
            Dictionary<string, object> t = new Dictionary<string, object>();
            AutomationElement.AutomationElementInformation c = e.Current;
            if (!string.IsNullOrEmpty(c.AutomationId)) t["id"] = Windows.Short(c.AutomationId);
            if (!string.IsNullOrEmpty(c.Name)) t["name"] = Windows.Short(c.Name);
            t["kind"] = Replay.TypeName(c.ControlType);
            int index = -1;
            try
            {
                AutomationElement parent = TreeWalker.ControlViewWalker.GetParent(e);
                AutomationElement child = parent == null ? null : TreeWalker.ControlViewWalker.GetFirstChild(parent);
                int[] mine = e.GetRuntimeId();
                for (int i = 0, same = 0; child != null && i < 300; i++)
                {
                    if (child.Current.ControlType == c.ControlType)
                    {
                        if (Automation.Compare(child.GetRuntimeId(), mine)) { index = same; break; }
                        same++;
                    }
                    child = TreeWalker.ControlViewWalker.GetNextSibling(child);
                }
            }
            catch { }
            if (index >= 0) t["index"] = index;
            if (!string.IsNullOrEmpty(window)) t["window"] = Windows.Short(window);
            return t;
        }
    }

    /** Replay without AI: a control is found again by what was remembered, and used through UI Automation. */
    internal static class Replay
    {
        public static string TypeName(ControlType type)
        {
            string name = type == null ? "" : type.ProgrammaticName;
            return name.StartsWith("ControlType.") ? name.Substring(12) : name;
        }

        public static bool IsPassword(AutomationElement e)
        {
            try { return (bool)e.GetCurrentPropertyValue(AutomationElement.IsPasswordProperty); }
            catch { return false; }
        }

        public static ControlType TypeOf(string kind)
        {
            if (string.IsNullOrEmpty(kind)) return null;
            FieldInfo field = typeof(ControlType).GetField(kind, BindingFlags.Public | BindingFlags.Static);
            return field == null ? null : field.GetValue(null) as ControlType;
        }

        static string Str(Dictionary<string, object> t, string key)
        {
            object value;
            return t != null && t.TryGetValue(key, out value) && value != null ? Convert.ToString(value) : "";
        }

        public static int SiblingIndex(AutomationElement e)
        {
            try
            {
                ControlType type = e.Current.ControlType;
                AutomationElement parent = TreeWalker.ControlViewWalker.GetParent(e);
                AutomationElement child = parent == null ? null : TreeWalker.ControlViewWalker.GetFirstChild(parent);
                int[] mine = e.GetRuntimeId();
                for (int i = 0, same = 0; child != null && i < 300; i++)
                {
                    if (child.Current.ControlType == type)
                    {
                        if (Automation.Compare(child.GetRuntimeId(), mine)) return same;
                        same++;
                    }
                    child = TreeWalker.ControlViewWalker.GetNextSibling(child);
                }
            }
            catch { }
            return -1;
        }

        /** The control in one of the app's windows: by its id, then by its name and kind, then by its place. */
        static AutomationElement Find(string path, Dictionary<string, object> target, out WindowInfo where)
        {
            Watch.RequireRunning();
            string id = Str(target, "id"), name = Str(target, "name"), kind = Str(target, "kind"), window = Str(target, "window");
            int index = -1;
            object raw;
            if (target != null && target.TryGetValue("index", out raw) && raw != null) index = (int)Math.Round(Convert.ToDouble(raw));
            if (id.Length == 0 && name.Length == 0) throw new Refused("The step doesn't say which control (its id or its name).");
            ControlType type = TypeOf(kind);
            List<WindowInfo> windows = new List<WindowInfo>();
            foreach (WindowInfo w in Windows.OnScreen(false))
            {
                if (!string.Equals(w.App.Path, path, StringComparison.OrdinalIgnoreCase)) continue;
                Windows.Require(w, "replaying a recording", "full");
                // The window it was recorded in comes first; a dialog with another title is still looked in.
                if (window.Length > 0 && Windows.Short(w.Title) == window) windows.Insert(0, w);
                else windows.Add(w);
            }
            if (windows.Count == 0) throw new Refused("The app has no window open.");
            foreach (WindowInfo w in windows)
            {
                AutomationElement root;
                try { root = AutomationElement.FromHandle(w.Hwnd); }
                catch { continue; }
                List<Condition> ways = new List<Condition>();
                if (id.Length > 0)
                    ways.Add(type == null
                        ? (Condition)new PropertyCondition(AutomationElement.AutomationIdProperty, id)
                        : new AndCondition(new PropertyCondition(AutomationElement.AutomationIdProperty, id), new PropertyCondition(AutomationElement.ControlTypeProperty, type)));
                if (name.Length > 0)
                    ways.Add(type == null
                        ? (Condition)new PropertyCondition(AutomationElement.NameProperty, name)
                        : new AndCondition(new PropertyCondition(AutomationElement.NameProperty, name), new PropertyCondition(AutomationElement.ControlTypeProperty, type)));
                foreach (Condition way in ways)
                {
                    AutomationElementCollection found;
                    try { found = root.FindAll(TreeScope.Descendants, way); }
                    catch { continue; }
                    if (found.Count == 0) continue;
                    where = w;
                    if (found.Count == 1 || index < 0) return found[0];
                    // Several with the same name (rows of a list): the one at the remembered place.
                    foreach (AutomationElement e in found)
                        if (SiblingIndex(e) == index) return e;
                    return found[0];
                }
            }
            throw new Refused("Couldn't find " + (name.Length > 0 ? "\"" + name + "\"" : "the control \"" + id + "\"") + " in the app's windows.");
        }

        static Dictionary<string, object> Describe(AutomationElement e, WindowInfo w)
        {
            Dictionary<string, object> d = new Dictionary<string, object>();
            AutomationElement.AutomationElementInformation c = e.Current;
            d["name"] = Windows.Short(c.Name);
            d["type"] = TypeName(c.ControlType);
            d["password"] = IsPassword(e);
            d["enabled"] = c.IsEnabled;
            d["hwnd"] = w.Hwnd.ToInt64();
            System.Windows.Rect r = c.BoundingRectangle;
            if (!r.IsEmpty && !double.IsInfinity(r.Width))
            {
                d["x"] = (int)(r.Left + r.Width / 2);
                d["y"] = (int)(r.Top + r.Height / 2);
            }
            return d;
        }

        /** What the step would use, without using it: the engine reads its name before a final step. */
        public static Dictionary<string, object> Peek(string path, Dictionary<string, object> target)
        {
            WindowInfo w;
            AutomationElement e = Find(path, target, out w);
            return Describe(e, w);
        }

        /** Runs something that may open a dialog and not come back until it closes: it isn't waited for. */
        public static bool Soon(ThreadStart work)
        {
            return Soon(work, null);
        }

        /**
         * As `Soon`, and it stops waiting once `shown` holds (decisions §105.7): a press that
         * opens a dialog doesn't come back until the dialog is closed, and the dialog on the
         * screen is the press's effect. Asked every 50 ms, after the first 100.
         */
        public static bool Soon(ThreadStart work, Func<bool> shown)
        {
            Exception failed = null;
            ManualResetEvent done = new ManualResetEvent(false);
            Thread t = new Thread(delegate ()
            {
                try { work(); }
                catch (Exception error) { failed = error; }
                done.Set();
            });
            t.IsBackground = true;
            t.SetApartmentState(ApartmentState.MTA);
            t.Start();
            if (shown == null)
            {
                if (done.WaitOne(3000) && failed != null) return false;
                return true;
            }
            if (done.WaitOne(100)) return failed == null;
            for (int waited = 100; waited < 3000; waited += 50)
            {
                bool there = false;
                try { there = shown(); }
                catch { }
                if (there) return true;
                if (done.WaitOne(50)) return failed == null;
            }
            return true;
        }

        /** Presses, toggles, selects or opens the control. `done` false: it has to be clicked at its middle. */
        public static Dictionary<string, object> Press(string path, Dictionary<string, object> target)
        {
            WindowInfo w;
            AutomationElement e = Find(path, target, out w);
            Dictionary<string, object> d = Describe(e, w);
            if (!e.Current.IsEnabled) throw new Refused("\"" + d["name"] + "\" is switched off in the app right now.");
            object pattern;
            bool done = false;
            if (e.TryGetCurrentPattern(InvokePattern.Pattern, out pattern))
            {
                InvokePattern p = (InvokePattern)pattern;
                done = Soon(delegate () { p.Invoke(); });
                d["how"] = "invoke";
            }
            else if (e.TryGetCurrentPattern(TogglePattern.Pattern, out pattern))
            {
                TogglePattern p = (TogglePattern)pattern;
                done = Soon(delegate () { p.Toggle(); });
                d["how"] = "toggle";
            }
            else if (e.TryGetCurrentPattern(SelectionItemPattern.Pattern, out pattern))
            {
                SelectionItemPattern p = (SelectionItemPattern)pattern;
                done = Soon(delegate () { p.Select(); });
                d["how"] = "select";
            }
            else if (e.TryGetCurrentPattern(ExpandCollapsePattern.Pattern, out pattern))
            {
                ExpandCollapsePattern p = (ExpandCollapsePattern)pattern;
                done = Soon(delegate () { p.Expand(); });
                d["how"] = "expand";
            }
            d["done"] = done;
            return d;
        }

        /**
         * Sets a field's text. A password field takes only the saved password (`secret`), and the
         * saved password goes only into a password field. `done` false: click it and type.
         */
        public static Dictionary<string, object> Fill(string path, Dictionary<string, object> target, string text, bool secret)
        {
            WindowInfo w;
            AutomationElement e = Find(path, target, out w);
            Dictionary<string, object> d = Describe(e, w);
            bool password = IsPassword(e);
            if (password && !secret) throw new Refused("That is a password field: only the saved password for this app goes in it.");
            if (secret && !password) throw new Refused("That isn't a password field any more: the saved password wasn't typed.");
            if (!e.Current.IsEnabled) throw new Refused("\"" + d["name"] + "\" is switched off in the app right now.");
            object pattern;
            bool done = false;
            if (e.TryGetCurrentPattern(ValuePattern.Pattern, out pattern))
            {
                ValuePattern p = (ValuePattern)pattern;
                if (!p.Current.IsReadOnly)
                {
                    try { p.SetValue(text); done = true; }
                    catch { done = false; }
                }
            }
            d["done"] = done;
            return d;
        }
    }
}
