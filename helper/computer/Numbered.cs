// Numbered controls (decisions §90.4). Each step's control list numbers its
// controls, and an action may name "#N" instead of a point. The engine sends
// back what the list remembered about that control (its id, name, kind, window
// and place among its siblings); just before acting, the control is found again
// here, and the action is refused when it is gone, has changed, or is now a
// final-step control the user wasn't asked about. A named control is used
// through UI Automation where it can be; otherwise the engine clicks its middle.
//
// The idea comes from freefall's element table and its "stale_target" refusal
// (MIT; see SOURCES.md). The code is ours.
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;
using System.Windows.Automation;

namespace Titan117.Computer
{
    /**
     * Words on a control that make pressing it a final step, by kind (decisions §89.3, §90.13).
     * The same lists as the engine's src/engine/lib/final-step.ts; a test keeps the two in step.
     */
    internal static class FinalStep
    {
        public const string Send = "send|share";
        public const string Publish = "publish|launch|go live";
        public const string Post = "post|tweet";
        public const string Submit = "submit|sign up|register";
        public const string Pay = "pay|subscribe|donate|transfer|confirm payment|submit payment";
        public const string Order = "buy|purchase|order|checkout|check out|place order|book now";
        public const string Delete = "delete|remove account";
        /** Words that keep a control asking although its name also says send or submit: money, an order, something removed. */
        public const string StillAsks = "payment|payments|paid|money|funds|invoice|bill|price|card|cart|basket|orders|trash|bin|erase|remove|wipe|discard|permanently|unsubscribe|cancel|account|password";

        static Regex Of(string words)
        {
            return new Regex("\\b(" + words + ")\\b", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);
        }

        static readonly Regex any = Of(Send + "|" + Publish + "|" + Post + "|" + Submit + "|" + Pay + "|" + Order + "|" + Delete);
        static readonly Regex four = Of(Send + "|" + Publish + "|" + Post + "|" + Submit);
        static readonly Regex always = Of(Pay + "|" + Order + "|" + Delete);
        static readonly Regex still = new Regex("\\b(" + StillAsks + ")\\b|[$\u20AC\u00A3\u00A5\u20B9]|[0-9]", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);

        public static bool Is(string name)
        {
            return !string.IsNullOrEmpty(name) && any.IsMatch(name);
        }

        /**
         * What the plan card's one yes covers (decisions §91.4): a name that sends, publishes,
         * posts or submits. Never one that also pays, orders or deletes, or that names money,
         * an order, a deletion or a number: those ask every time.
         */
        public static bool Covered(string name)
        {
            return Is(name) && four.IsMatch(name) && !always.IsMatch(name) && !still.IsMatch(name);
        }
    }

    internal static class Numbered
    {
        const string Again = " Read the controls again.";

        static string Str(Dictionary<string, object> t, string key)
        {
            object value;
            return t != null && t.TryGetValue(key, out value) && value != null ? Convert.ToString(value) : "";
        }

        static int Int(Dictionary<string, object> t, string key, int fallback)
        {
            object value;
            if (t == null || !t.TryGetValue(key, out value) || value == null) return fallback;
            return (int)Math.Round(Convert.ToDouble(value));
        }

        static bool Flag(Dictionary<string, object> t, string key)
        {
            object value;
            return t != null && t.TryGetValue(key, out value) && value != null && Convert.ToBoolean(value);
        }

        static string NameOf(AutomationElement e)
        {
            try { return Windows.Short(e.Current.Name); }
            catch { return ""; }
        }

        static string IdOf(AutomationElement e)
        {
            try { return Windows.Short(e.Current.AutomationId); }
            catch { return ""; }
        }

        static List<AutomationElement> All(AutomationElement root, Condition way)
        {
            List<AutomationElement> list = new List<AutomationElement>();
            try
            {
                foreach (AutomationElement e in root.FindAll(TreeScope.Descendants, way)) list.Add(e);
            }
            catch { }
            return list;
        }

        /** The controls of the last list read in a window, as UI Automation handed them over. */
        static readonly Dictionary<string, AutomationElement> kept = new Dictionary<string, AutomationElement>();
        static IntPtr keptIn = IntPtr.Zero;

        static string Key(string kind, string id, string name, int index)
        {
            return kind + "\n" + id + "\n" + name + "\n" + index;
        }

        /** A new list is being read in this window: what the last one kept is forgotten. */
        public static void Forget(IntPtr hwnd)
        {
            kept.Clear();
            keptIn = hwnd;
        }

        /** Keeps a listed control, to find it again without searching the window (decisions §105.7). */
        public static void Keep(Dictionary<string, object> d, AutomationElement e)
        {
            string key = Key(Str(d, "type"), Str(d, "automationId"), Str(d, "name"), Int(d, "index", -1));
            // Two alike in one list: neither is kept, and the search decides as before.
            if (kept.ContainsKey(key)) kept[key] = null;
            else kept[key] = e;
        }

        /**
         * The listed control itself, when it is still there and still what the list said: the
         * same kind, id and name, in the same program. It is asked again now, so a control
         * that changed or went away is never used from memory; null sends the caller to search.
         */
        static AutomationElement Recall(IntPtr hwnd, WindowInfo w, ControlType type, string kind, string id, string name, int index)
        {
            if (hwnd != keptIn || (id.Length == 0 && name.Length == 0)) return null;
            AutomationElement e;
            if (!kept.TryGetValue(Key(kind, id, name, index), out e) || e == null) return null;
            try
            {
                AutomationElement.AutomationElementInformation c = e.Current;
                if (c.ControlType != type || (uint)c.ProcessId != w.App.Pid) return null;
                if (Windows.Short(c.AutomationId) != id || Windows.Short(c.Name) != name) return null;
                System.Windows.Rect r = c.BoundingRectangle;
                if (r.IsEmpty || double.IsInfinity(r.Width)) return null;
                return e;
            }
            catch { return null; }
        }

        /** Looks for the control in the window by what the list remembered. Refused when it isn't there or isn't the same. */
        static AutomationElement Search(IntPtr hwnd, Dictionary<string, object> target, ControlType type, string id, string name, int index)
        {
            AutomationElement root;
            try { root = AutomationElement.FromHandle(hwnd); }
            catch { throw new Refused("That control is gone: its window can't be read." + Again); }
            Condition ofKind = new PropertyCondition(AutomationElement.ControlTypeProperty, type);
            List<AutomationElement> same = new List<AutomationElement>();
            string nowNamed = null;
            if (id.Length == 0 && name.Length == 0)
            {
                // Nothing to know it by but its kind and its place: what is at that place now must be of that kind, and still unnamed.
                if (!target.ContainsKey("x") || !target.ContainsKey("y"))
                    throw new Refused("That control has no name, id or place to find it again by." + Again);
                int x = Int(target, "x", 0), y = Int(target, "y", 0);
                WindowInfo there = Windows.At(x, y);
                if (there == null || there.Hwnd != hwnd) throw new Refused("That control is gone: another window is there now." + Again);
                AutomationElement e = Actions.ElementAt(there, x, y);
                if (e == null || e.Current.ControlType != type || NameOf(e).Length > 0 || IdOf(e).Length > 0)
                    throw new Refused("That control has changed since the controls were read." + Again);
                same.Add(e);
            }
            else
            {
                List<AutomationElement> candidates = new List<AutomationElement>();
                if (id.Length > 0)
                    candidates = All(root, new AndCondition(new PropertyCondition(AutomationElement.AutomationIdProperty, id), ofKind));
                else
                    candidates = All(root, new AndCondition(new PropertyCondition(AutomationElement.NameProperty, name), ofKind));
                // A name or id that was shortened for the list, or carries spaces at its ends: looked for among all of its kind.
                if (candidates.Count == 0) candidates = All(root, ofKind);
                foreach (AutomationElement e in candidates)
                {
                    if (IdOf(e) != id) continue;
                    string current = NameOf(e);
                    if (current == name) same.Add(e);
                    else if (id.Length > 0 && nowNamed == null) nowNamed = current;
                }
            }
            if (same.Count == 0)
            {
                if (nowNamed != null)
                    throw new Refused("That control has changed since the controls were read: it was \"" + name + "\" and is now \"" + nowNamed + "\"." + Again);
                throw new Refused("That control is gone: " + (name.Length > 0 ? "\"" + name + "\"" : "it") + " is no longer in the window." + Again);
            }
            AutomationElement found = same[0];
            if (same.Count > 1)
            {
                // Several alike (rows of a list): only the one at the remembered place among its siblings.
                found = null;
                foreach (AutomationElement e in same)
                    if (index >= 0 && Replay.SiblingIndex(e) == index) { found = e; break; }
                if (found == null)
                    throw new Refused("That control has changed since the controls were read: several are called that now." + Again);
            }
            return found;
        }

        /**
         * The control the list remembered, as it is now. Refused when its window is gone or no
         * longer one of the task's, when the control can't be found, or when it isn't the same
         * any more: another name, a password field now, switched off, or off the screen.
         */
        static AutomationElement Find(IntPtr hwnd, Dictionary<string, object> target, string what, out WindowInfo w, params string[] levels)
        {
            Watch.RequireRunning();
            if (target == null) throw new Refused("No control was named.");
            if (!Native.IsWindow(hwnd)) throw new Refused("That control is gone: its window was closed." + Again);
            w = Windows.Describe(hwnd);
            Windows.Require(w, what, levels);
            // A control the task uses is in the window it works in (decisions §90.14): the
            // point at its middle is that window's, also under another of the task's apps.
            if (Windows.Background) Front.Remember(w);
            string id = Str(target, "id"), name = Str(target, "name"), kind = Str(target, "kind");
            int index = Int(target, "index", -1);
            ControlType type = Replay.TypeOf(kind);
            if (type == null) throw new Refused("That control can't be found again by its kind." + Again);
            AutomationElement found = Recall(hwnd, w, type, kind, id, name, index);
            if (found == null) found = Search(hwnd, target, type, id, name, index);
            AutomationElement.AutomationElementInformation c = found.Current;
            if (Replay.IsPassword(found) != Flag(target, "password"))
                throw new Refused("That control has changed since the controls were read: it is " + (Replay.IsPassword(found) ? "a password field now" : "no longer a password field") + "." + Again);
            if (c.IsOffscreen) throw new Refused("That control is no longer on the screen." + Again);
            if (!c.IsEnabled) throw new Refused("\"" + Windows.Short(c.Name) + "\" is switched off in the app right now." + Again);
            return found;
        }

        static Dictionary<string, object> Describe(AutomationElement e, WindowInfo w)
        {
            Dictionary<string, object> d = Actions.Element(e);
            d["hwnd"] = w.Hwnd.ToInt64();
            d["window"] = Actions.Describe(w);
            return d;
        }

        /** The control as it is now, without using it: the engine reads its name before a final step. */
        public static Dictionary<string, object> Peek(IntPtr hwnd, Dictionary<string, object> target)
        {
            WindowInfo w;
            AutomationElement e = Find(hwnd, target, "looking", out w, "full", "click", "view");
            return Describe(e, w);
        }

        /**
         * Presses, toggles, selects or opens the control through UI Automation. `done` false:
         * it can't be used that way and has to be clicked at its middle. `asked`: the user
         * approved this press as a final step. `covered`: the task's plan was approved, and its
         * yes covers sending, publishing, posting and submitting (decisions §91). Without either
         * a control whose name is a final step is refused; a name that pays, orders or deletes
         * is refused unless the user was asked, whatever the engine says about the plan.
         */
        public static Dictionary<string, object> Press(IntPtr hwnd, Dictionary<string, object> target, bool asked, bool covered)
        {
            WindowInfo w;
            AutomationElement e = Find(hwnd, target, "clicking", out w, "full", "click");
            Dictionary<string, object> d = Describe(e, w);
            // Checked here again, by this program's own lists: only sending, publishing, posting
            // and submitting pass under the plan's yes; paying, ordering and deleting never.
            if (!asked && FinalStep.Is((string)d["name"]) && !(covered && FinalStep.Covered((string)d["name"])))
                throw new Refused("\"" + d["name"] + "\" is a final step (it may pay, order or delete) and the user wasn't asked. Nothing was pressed.");
            Front.Remember(w);
            // The effect is checked (decisions §90.10): the control's own state where it has one,
            // otherwise whether the window came to look different. `effect` says which.
            object pattern;
            bool done = false;
            string effect = null;
            long began = Frames.Now();
            if (e.TryGetCurrentPattern(InvokePattern.Pattern, out pattern))
            {
                InvokePattern p = (InvokePattern)pattern;
                byte[] before = Direct.Look(w);
                // A press that opens a dialog holds the window back until the dialog is closed:
                // the window switched off is that press's effect, and nothing more is waited for.
                bool held = false;
                done = Replay.Soon(delegate () { p.Invoke(); }, delegate ()
                {
                    held = Native.IsWindow(w.Hwnd) && !Native.IsWindowEnabled(w.Hwnd);
                    return held;
                });
                d["how"] = "invoke";
                // A press has no state to read back. It is never pressed a second time with the
                // mouse when nothing was seen: "unseen" tells the engine to look before going on.
                if (done) effect = held ? "state" : Direct.SawChange(w, before) ? "frame" : "unseen";
            }
            else if (e.TryGetCurrentPattern(TogglePattern.Pattern, out pattern))
            {
                TogglePattern p = (TogglePattern)pattern;
                ToggleState was = p.Current.ToggleState;
                done = Replay.Soon(delegate () { p.Toggle(); }) && Direct.Until(delegate () { return p.Current.ToggleState != was; });
                d["how"] = "toggle";
                if (done) effect = "state";
            }
            else if (e.TryGetCurrentPattern(SelectionItemPattern.Pattern, out pattern))
            {
                SelectionItemPattern p = (SelectionItemPattern)pattern;
                done = Replay.Soon(delegate () { p.Select(); }) && Direct.Until(delegate () { return p.Current.IsSelected; });
                d["how"] = "select";
                if (done) effect = "state";
            }
            else if (e.TryGetCurrentPattern(ExpandCollapsePattern.Pattern, out pattern))
            {
                ExpandCollapsePattern p = (ExpandCollapsePattern)pattern;
                done = Replay.Soon(delegate () { p.Expand(); }) && Direct.Until(delegate ()
                {
                    ExpandCollapseState now = p.Current.ExpandCollapseState;
                    return now == ExpandCollapseState.Expanded || now == ExpandCollapseState.PartiallyExpanded;
                });
                d["how"] = "expand";
                if (done) effect = "state";
            }
            d["done"] = done;
            if (effect != null) d["effect"] = effect;
            // A tick or a choice read back from the control needs no change on the screen to
            // be believed; a press does, and a dialog or an opened list takes a moment to be drawn.
            if (done && effect == "state" && ((string)d["how"] == "toggle" || (string)d["how"] == "select")) Frames.ActedReadBack(began);
            else if (done) Frames.Acted(began);
            return d;
        }

        static readonly Condition itemKinds = new OrCondition(
            new PropertyCondition(AutomationElement.ControlTypeProperty, ControlType.ListItem),
            new PropertyCondition(AutomationElement.ControlTypeProperty, ControlType.TreeItem),
            new PropertyCondition(AutomationElement.ControlTypeProperty, ControlType.DataItem));

        /** The item of that name in a list, a tree, a table or a drop-down; null when it has none. `names`: a few it does have. */
        static AutomationElement ItemOf(AutomationElement list, string wanted, List<string> names)
        {
            AutomationElement found = null;
            try
            {
                found = list.FindFirst(TreeScope.Descendants, new AndCondition(
                    new PropertyCondition(AutomationElement.NameProperty, wanted, PropertyConditionFlags.IgnoreCase), itemKinds));
            }
            catch { }
            if (found != null) return found;
            // A list that makes its rows only when they are shown: asked for the row itself.
            object pattern;
            try
            {
                if (list.TryGetCurrentPattern(ItemContainerPattern.Pattern, out pattern))
                {
                    AutomationElement e = ((ItemContainerPattern)pattern).FindItemByProperty(null, AutomationElement.NameProperty, wanted);
                    if (e != null)
                    {
                        object made;
                        if (e.TryGetCurrentPattern(VirtualizedItemPattern.Pattern, out made)) ((VirtualizedItemPattern)made).Realize();
                        return e;
                    }
                }
            }
            catch { }
            // Not by its whole name: the one item that begins with it, among the first few hundred.
            AutomationElement begins = null;
            int beginning = 0, seen = 0;
            System.Diagnostics.Stopwatch clock = System.Diagnostics.Stopwatch.StartNew();
            try
            {
                CacheRequest request = new CacheRequest();
                request.Add(AutomationElement.NameProperty);
                request.AutomationElementMode = AutomationElementMode.Full;
                AutomationElementCollection all;
                using (request.Activate()) all = list.FindAll(TreeScope.Descendants, itemKinds);
                foreach (AutomationElement e in all)
                {
                    if (++seen > 400 || clock.ElapsedMilliseconds > 2000) break;
                    string name = Windows.Short(e.Cached.Name ?? "").Trim();
                    if (name.Length == 0) continue;
                    if (names.Count < 6) names.Add(name);
                    if (name.StartsWith(wanted, StringComparison.OrdinalIgnoreCase)) { beginning++; begins = e; }
                }
            }
            catch { }
            return beginning == 1 ? begins : null;
        }

        /**
         * Chooses an item by its name in a numbered list, tree, table or drop-down (decisions
         * §105.9), without scrolling to it by hand. The same checks as a press: the control is
         * found again in a window of the task's apps, never a password field, and an item whose
         * name pays, orders or deletes is chosen only when the user was asked. `done` false:
         * the control has no items that can be chosen this way.
         */
        public static Dictionary<string, object> Select(IntPtr hwnd, Dictionary<string, object> target, string item, bool asked, bool covered)
        {
            WindowInfo w;
            AutomationElement e = Find(hwnd, target, "choosing an item", out w, "full", "click");
            Dictionary<string, object> d = Describe(e, w);
            string wanted = (item ?? "").Trim();
            if (wanted.Length == 0) throw new Refused("No item was named. Nothing was chosen.");
            if (Replay.IsPassword(e)) throw new Refused("That is a password field. Titan117 never uses one: the user types it.");
            if (!asked && FinalStep.Is(wanted) && !(covered && FinalStep.Covered(wanted)))
                throw new Refused("\"" + Windows.Short(wanted) + "\" is a final step (it may pay, order or delete) and the user wasn't asked. Nothing was chosen.");
            Front.Remember(w);
            long began = Frames.Now();
            List<string> names = new List<string>();
            AutomationElement found = ItemOf(e, wanted, names);
            // A drop-down that has its items only while it is open: opened, and closed again after.
            ExpandCollapsePattern opened = null;
            object pattern;
            if (found == null && names.Count == 0 && e.TryGetCurrentPattern(ExpandCollapsePattern.Pattern, out pattern))
            {
                ExpandCollapsePattern p = (ExpandCollapsePattern)pattern;
                if (p.Current.ExpandCollapseState == ExpandCollapseState.Collapsed)
                {
                    bool open = Replay.Soon(delegate () { p.Expand(); }) && Direct.Until(delegate ()
                    {
                        return p.Current.ExpandCollapseState != ExpandCollapseState.Collapsed;
                    });
                    if (open)
                    {
                        opened = p;
                        found = ItemOf(e, wanted, names);
                    }
                }
            }
            bool done = false;
            try
            {
                if (found == null)
                {
                    if (names.Count == 0) { d["done"] = false; return d; }
                    throw new Refused("It has no item called \"" + Windows.Short(wanted) + "\". Its first items: " + string.Join(", ", names.ToArray()) + ". Nothing was chosen.");
                }
                string name = Windows.Short(found.Current.Name ?? "").Trim();
                // The name it has, not only the one asked for: an item found by how it begins.
                if (!asked && FinalStep.Is(name) && !(covered && FinalStep.Covered(name)))
                    throw new Refused("\"" + name + "\" is a final step (it may pay, order or delete) and the user wasn't asked. Nothing was chosen.");
                if (!found.Current.IsEnabled) throw new Refused("\"" + name + "\" is switched off in the app right now. Nothing was chosen.");
                d["item"] = name;
                try
                {
                    if (found.TryGetCurrentPattern(ScrollItemPattern.Pattern, out pattern)) ((ScrollItemPattern)pattern).ScrollIntoView();
                }
                catch { }
                if (found.TryGetCurrentPattern(SelectionItemPattern.Pattern, out pattern))
                {
                    SelectionItemPattern p = (SelectionItemPattern)pattern;
                    done = Replay.Soon(delegate () { p.Select(); }) && Direct.Until(delegate () { return p.Current.IsSelected; });
                }
            }
            finally
            {
                if (opened != null)
                {
                    try { Replay.Soon(delegate () { opened.Collapse(); }); }
                    catch { }
                }
            }
            d["done"] = done;
            d["how"] = "select";
            if (done)
            {
                d["effect"] = "state";
                Frames.ActedReadBack(began);
            }
            return d;
        }

        /**
         * Puts the keyboard in a numbered control (decisions §100.11): only in an app with full
         * use, never in a password field. `done` false: it doesn't take the keyboard this way.
         */
        public static Dictionary<string, object> Focus(IntPtr hwnd, Dictionary<string, object> target)
        {
            Watch.RequireRunning();
            WindowInfo w;
            AutomationElement e = Find(hwnd, target, "putting the keyboard in a control", out w, "full");
            Dictionary<string, object> d = Describe(e, w);
            if (Replay.IsPassword(e))
                throw new Refused("That is a password field. Titan117 never puts the keyboard in one: the user types it.");
            bool done = false;
            long began = Frames.Now();
            try
            {
                if (e.Current.IsKeyboardFocusable)
                {
                    e.SetFocus();
                    done = Direct.Until(delegate () { return e.Current.HasKeyboardFocus; });
                }
            }
            catch { done = false; }
            d["done"] = done;
            if (done) Frames.Acted(began);
            return d;
        }

        public static Dictionary<string, object> Fill(IntPtr hwnd, Dictionary<string, object> target, string text)
        {
            WindowInfo w;
            AutomationElement e = Find(hwnd, target, "typing", out w, "full");
            Dictionary<string, object> d = Describe(e, w);
            if (Replay.IsPassword(e))
                throw new Refused("That is a password field. Titan117 never types into one: the user types it.");
            foreach (char ch in text)
                if (ch < 32 && ch != '\t') throw new Refused("Only plain text can be typed; use a key for Enter.");
            object pattern;
            bool done = false;
            long began = Frames.Now();
            if (e.TryGetCurrentPattern(ValuePattern.Pattern, out pattern))
            {
                ValuePattern p = (ValuePattern)pattern;
                if (!p.Current.IsReadOnly)
                {
                    // Read back (decisions §90.10): a field that didn't take the text is clicked and typed into.
                    try { p.SetValue(text); done = Direct.Until(delegate () { return (p.Current.Value ?? "") == text; }); }
                    catch { done = false; }
                }
            }
            d["done"] = done;
            if (done) Frames.ActedReadBack(began);
            return d;
        }
    }
}
