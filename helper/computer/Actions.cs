// Seeing (a picture of the approved windows, their controls) and acting (mouse, keys).
// Every action checks the window it lands in first (decisions §89.12).
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.IO;
using System.Threading;
using System.Windows.Automation;
using System.Windows.Forms;

namespace Titan117.Computer
{
    /** One picture of a screen, ready to send: the JPEG and how its pixels map onto the screen. */
    internal class Shot
    {
        public byte[] Jpeg;
        public int Width, Height, Screen, Screens, ScreenWidth, ScreenHeight, Left, Top, Windows;
        /** A picture of the task's own windows only, not of a whole screen (decisions §90.14). */
        public bool Only;
    }

    internal static class Actions
    {
        static readonly List<IntPtr> hidden = new List<IntPtr>();

        // ---- Seeing ----

        /**
         * The primary screen with only the task's apps in it: everything else is
         * black, so a window that isn't approved is never shown to a model.
         */
        /** The screens in an order that stays the same: the main one first, then left to right, top to bottom. */
        static Screen[] Screens()
        {
            List<Screen> all = new List<Screen>(Screen.AllScreens);
            all.Sort(delegate(Screen a, Screen b)
            {
                if (a.Primary != b.Primary) return a.Primary ? -1 : 1;
                if (a.Bounds.Left != b.Bounds.Left) return a.Bounds.Left.CompareTo(b.Bounds.Left);
                return a.Bounds.Top.CompareTo(b.Bounds.Top);
            });
            return all.ToArray();
        }

        /** The screen asked for, or the one showing the task's app that is furthest in front. */
        static int Choose(Screen[] screens, int wanted, List<WindowInfo> windows)
        {
            if (wanted >= 1 && wanted <= screens.Length) return wanted - 1;
            if (wanted != 0) throw new Refused("There is no screen " + wanted + ": this computer has " + screens.Length + ".");
            foreach (WindowInfo w in windows)
            {
                if (Windows.LevelOf(w.App) == null) continue;
                Point middle = new Point((w.Rect.Left + w.Rect.Right) / 2, (w.Rect.Top + w.Rect.Bottom) / 2);
                for (int i = 0; i < screens.Length; i++)
                    if (screens[i].Bounds.Contains(middle)) return i;
            }
            return 0;
        }

        public static Dictionary<string, object> Screenshot(int maxSide, int wanted)
        {
            Rectangle screen;
            int chosen, screens, shown;
            using (Bitmap seen = Compose(wanted, out screen, out chosen, out screens, out shown))
                return ShotResult(Encode(seen, maxSide, screen, chosen, screens, shown));
        }

        /**
         * A window's own picture, as the program draws it, also where another window lies
         * over it on the screen (decisions §90.14). `full` is the rectangle the picture
         * covers. Null when Windows couldn't make it.
         */
        public static Bitmap Grab(WindowInfo w, out Native.RECT full)
        {
            full = w.Rect;
            if (!Native.GetWindowRect(w.Hwnd, out full)) return null;
            int width = full.Right - full.Left, height = full.Bottom - full.Top;
            if (width <= 0 || height <= 0 || width > 16000 || height > 16000) return null;
            Bitmap picture = new Bitmap(width, height, PixelFormat.Format24bppRgb);
            bool drawn = false;
            try
            {
                using (Graphics g = Graphics.FromImage(picture))
                {
                    IntPtr dc = g.GetHdc();
                    try { drawn = Native.PrintWindow(w.Hwnd, dc, Native.PW_RENDERFULLCONTENT); }
                    finally { g.ReleaseHdc(dc); }
                }
            }
            catch { drawn = false; }
            if (drawn) return picture;
            picture.Dispose();
            return null;
        }

        /**
         * An area of the desktop as a task may see it. Screenshots, the always-ready frames
         * (decisions §90.5) and the small pictures of a spot are all made here, so they
         * follow the same rules: only the task's own windows are ever drawn.
         *
         * The whole screen (before §90.14): what the screen shows of the task's windows,
         * every other window black, also where it covers one of the task's.
         * The task's own windows (§90.14): each drawn from its own picture, from the back to
         * the front, so a window of another program that lies over one of them is simply not
         * there. Nothing of another program is read at all.
         */
        public static Bitmap Seen(Rectangle area, List<WindowInfo> windows, out int shown)
        {
            shown = 0;
            Bitmap seen = new Bitmap(area.Width, area.Height, PixelFormat.Format24bppRgb);
            try
            {
                Rectangle all = new Rectangle(0, 0, area.Width, area.Height);
                using (Graphics g = Graphics.FromImage(seen))
                {
                    g.Clear(Color.Black);
                    if (!Windows.Background)
                    {
                        using (Bitmap shot = new Bitmap(area.Width, area.Height, PixelFormat.Format24bppRgb))
                        {
                            using (Graphics from = Graphics.FromImage(shot))
                                from.CopyFromScreen(area.Left, area.Top, 0, 0, area.Size);
                            // From the back to the front, so what covers an approved window covers it here too.
                            for (int i = windows.Count - 1; i >= 0; i--)
                            {
                                WindowInfo w = windows[i];
                                Rectangle r = Rectangle.FromLTRB(w.Rect.Left - area.Left, w.Rect.Top - area.Top,
                                    w.Rect.Right - area.Left, w.Rect.Bottom - area.Top);
                                r.Intersect(all);
                                if (r.Width <= 0 || r.Height <= 0) continue;
                                if (Windows.LevelOf(w.App) != null)
                                {
                                    g.DrawImage(shot, r, r, GraphicsUnit.Pixel);
                                    shown++;
                                }
                                else g.FillRectangle(Brushes.Black, r);
                            }
                        }
                        return seen;
                    }
                    // In the task's own order: the app it works in on top (Windows.TaskOrder).
                    List<WindowInfo> order = Windows.TaskOrder(windows);
                    for (int i = order.Count - 1; i >= 0; i--)
                    {
                        WindowInfo w = order[i];
                        Rectangle r = Rectangle.FromLTRB(w.Rect.Left - area.Left, w.Rect.Top - area.Top,
                            w.Rect.Right - area.Left, w.Rect.Bottom - area.Top);
                        r.Intersect(all);
                        if (r.Width <= 0 || r.Height <= 0) continue;
                        Native.RECT full;
                        using (Bitmap own = Grab(w, out full))
                        {
                            if (own != null)
                            {
                                Rectangle from = new Rectangle(r.Left + area.Left - full.Left, r.Top + area.Top - full.Top, r.Width, r.Height);
                                g.DrawImage(own, r, from, GraphicsUnit.Pixel);
                                shown++;
                                continue;
                            }
                        }
                        // Windows gave no picture of it: what the screen shows of it, and black
                        // wherever another window lies over it on the screen. One of the task's
                        // that is over it in the task's order too is drawn after it.
                        using (Bitmap shot = new Bitmap(r.Width, r.Height, PixelFormat.Format24bppRgb))
                        {
                            using (Graphics from = Graphics.FromImage(shot))
                                from.CopyFromScreen(r.Left + area.Left, r.Top + area.Top, 0, 0, r.Size);
                            g.DrawImage(shot, r.Left, r.Top);
                        }
                        shown++;
                        foreach (WindowInfo o in windows)
                        {
                            if (o.Hwnd == w.Hwnd) break;
                            Rectangle c = Rectangle.FromLTRB(o.Rect.Left - area.Left, o.Rect.Top - area.Top,
                                o.Rect.Right - area.Left, o.Rect.Bottom - area.Top);
                            c.Intersect(r);
                            if (c.Width > 0 && c.Height > 0) g.FillRectangle(Brushes.Black, c);
                        }
                    }
                }
                return seen;
            }
            catch
            {
                seen.Dispose();
                throw;
            }
        }

        /**
         * What a step is shown. Before §90.14: one whole screen. With it: the part of that
         * screen the task's own windows take up, so the picture is of them and nothing else.
         * `screen` is the rectangle of the desktop the picture covers: points in the picture
         * are mapped back through it.
         */
        public static Bitmap Compose(int wanted, out Rectangle screen, out int chosen, out int screens, out int shown)
        {
            Screen[] all = Screens();
            List<WindowInfo> windows = Windows.OnScreen(false);
            chosen = Choose(all, wanted, windows);
            screens = all.Length;
            screen = all[chosen].Bounds;
            if (Windows.Background)
            {
                Rectangle box = Rectangle.Empty;
                foreach (WindowInfo w in windows)
                {
                    if (Windows.LevelOf(w.App) == null) continue;
                    Rectangle r = Rectangle.FromLTRB(w.Rect.Left, w.Rect.Top, w.Rect.Right, w.Rect.Bottom);
                    r.Intersect(screen);
                    if (r.Width <= 0 || r.Height <= 0) continue;
                    box = box.IsEmpty ? r : Rectangle.Union(box, r);
                }
                // None of them is on this screen: the screen's own size, all black.
                if (!box.IsEmpty) screen = box;
            }
            return Seen(screen, windows, out shown);
        }

        /** The picture a model is given: scaled to `maxSide` on its long side, as a JPEG. */
        public static Shot Encode(Bitmap seen, int maxSide, Rectangle screen, int chosen, int screens, int shown)
        {
            double scale = Math.Min(1.0, (double)maxSide / Math.Max(screen.Width, screen.Height));
            int width = Math.Max(1, (int)Math.Round(screen.Width * scale));
            int height = Math.Max(1, (int)Math.Round(screen.Height * scale));
            using (Bitmap small = new Bitmap(width, height, PixelFormat.Format24bppRgb))
            {
                using (Graphics g = Graphics.FromImage(small))
                {
                    g.InterpolationMode = InterpolationMode.HighQualityBicubic;
                    g.DrawImage(seen, new Rectangle(0, 0, width, height));
                }
                Shot s = new Shot();
                s.Jpeg = Jpeg(small, 72);
                s.Width = width;
                s.Height = height;
                s.Screen = chosen + 1;
                s.Screens = screens;
                s.ScreenWidth = screen.Width;
                s.ScreenHeight = screen.Height;
                s.Left = screen.Left;
                s.Top = screen.Top;
                s.Windows = shown;
                s.Only = Windows.Background;
                return s;
            }
        }

        public static Dictionary<string, object> ShotResult(Shot s)
        {
            Dictionary<string, object> result = new Dictionary<string, object>();
            result["jpeg"] = Convert.ToBase64String(s.Jpeg);
            result["width"] = s.Width;
            result["height"] = s.Height;
            result["screen"] = s.Screen;
            result["screens"] = s.Screens;
            result["screenWidth"] = s.ScreenWidth;
            result["screenHeight"] = s.ScreenHeight;
            result["left"] = s.Left;
            result["top"] = s.Top;
            result["windows"] = s.Windows;
            if (s.Only) result["only"] = true;
            return result;
        }

        public const int ThumbWidth = 96, ThumbHeight = 60;

        /**
         * A small grey picture of what a task may see, to tell whether the screen changed
         * (decisions §90.5). Every pixel counts towards it, so a little change still shows.
         */
        public static byte[] Thumb(Bitmap seen)
        {
            using (Bitmap small = new Bitmap(ThumbWidth, ThumbHeight, PixelFormat.Format24bppRgb))
            {
                using (Graphics g = Graphics.FromImage(small))
                {
                    g.InterpolationMode = InterpolationMode.HighQualityBilinear;
                    g.PixelOffsetMode = PixelOffsetMode.Half;
                    g.DrawImage(seen, new Rectangle(0, 0, ThumbWidth, ThumbHeight));
                }
                BitmapData data = small.LockBits(new Rectangle(0, 0, ThumbWidth, ThumbHeight), ImageLockMode.ReadOnly, PixelFormat.Format24bppRgb);
                try
                {
                    byte[] row = new byte[data.Stride];
                    byte[] grey = new byte[ThumbWidth * ThumbHeight];
                    for (int y = 0; y < ThumbHeight; y++)
                    {
                        System.Runtime.InteropServices.Marshal.Copy(new IntPtr(data.Scan0.ToInt64() + (long)y * data.Stride), row, 0, data.Stride);
                        for (int x = 0; x < ThumbWidth; x++)
                            grey[y * ThumbWidth + x] = (byte)((row[x * 3 + 2] * 299 + row[x * 3 + 1] * 587 + row[x * 3] * 114) / 1000);
                    }
                    return grey;
                }
                finally { small.UnlockBits(data); }
            }
        }

        /**
         * A small picture around a point: for the card that asks about an unnamed control, and
         * for the activity log's picture of a click. Like a screenshot, it shows only this task's
         * apps: whatever else is in the area (another app's window on top) stays black.
         */
        public static Dictionary<string, object> Crop(int x, int y, int size)
        {
            WindowInfo w = Windows.At(x, y);
            Windows.Require(w, "looking", "full", "click", "view");
            // Every screen: the point may be on a second one.
            Rectangle screen = SystemInformation.VirtualScreen;
            Rectangle area = new Rectangle(x - size / 2, y - size / 2, size, size);
            area.Intersect(Rectangle.FromLTRB(w.Rect.Left, w.Rect.Top, w.Rect.Right, w.Rect.Bottom));
            area.Intersect(screen);
            if (area.Width <= 0 || area.Height <= 0) throw new Refused("That point isn't on the screen.");
            int shown;
            using (Bitmap crop = Seen(area, Windows.OnScreen(false), out shown))
            {
                using (Graphics g = Graphics.FromImage(crop))
                using (Pen pen = new Pen(Color.Red, 2))
                    g.DrawEllipse(pen, x - area.Left - 9, y - area.Top - 9, 18, 18);
                Dictionary<string, object> result = new Dictionary<string, object>();
                result["jpeg"] = Convert.ToBase64String(Jpeg(crop, 80));
                result["width"] = area.Width;
                result["height"] = area.Height;
                return result;
            }
        }

        static byte[] Jpeg(Bitmap bitmap, long quality)
        {
            ImageCodecInfo codec = null;
            foreach (ImageCodecInfo c in ImageCodecInfo.GetImageEncoders())
                if (c.FormatID == ImageFormat.Jpeg.Guid) codec = c;
            using (EncoderParameters p = new EncoderParameters(1))
            using (MemoryStream stream = new MemoryStream())
            {
                p.Param[0] = new EncoderParameter(System.Drawing.Imaging.Encoder.Quality, quality);
                bitmap.Save(stream, codec, p);
                return stream.ToArray();
            }
        }

        static string TypeName(ControlType type)
        {
            string name = type == null ? "" : type.ProgrammaticName;
            return name.StartsWith("ControlType.") ? name.Substring(12) : name;
        }

        static bool IsPassword(AutomationElement e)
        {
            try { return (bool)e.GetCurrentPropertyValue(AutomationElement.IsPasswordProperty); }
            catch { return false; }
        }

        public static Dictionary<string, object> Element(AutomationElement e)
        {
            Dictionary<string, object> d = new Dictionary<string, object>();
            AutomationElement.AutomationElementInformation c = e.Current;
            bool password = IsPassword(e);
            d["type"] = TypeName(c.ControlType);
            d["name"] = Windows.Short(c.Name);
            d["automationId"] = Windows.Short(c.AutomationId);
            d["password"] = password;
            d["enabled"] = c.IsEnabled;
            System.Windows.Rect r = c.BoundingRectangle;
            if (!r.IsEmpty && !double.IsInfinity(r.Width))
            {
                d["x"] = (int)(r.Left + r.Width / 2);
                d["y"] = (int)(r.Top + r.Height / 2);
                d["w"] = (int)r.Width;
                d["h"] = (int)r.Height;
            }
            if (!password)
            {
                object pattern;
                if (e.TryGetCurrentPattern(ValuePattern.Pattern, out pattern))
                {
                    try { d["value"] = Windows.Short(((ValuePattern)pattern).Current.Value); }
                    catch { }
                }
            }
            return d;
        }

        static readonly HashSet<string> Skipped = new HashSet<string> { "Pane", "Group", "Window", "Custom", "Separator", "Thumb", "TitleBar", "ScrollBar", "Image" };

        /** The controls of an approved window, as UI Automation names them. */
        public static Dictionary<string, object> Controls(IntPtr hwnd, int max)
        {
            WindowInfo w = Windows.Describe(hwnd);
            if (!Native.IsWindow(hwnd)) throw new Refused("That window is gone.");
            Windows.Require(w, "reading controls", "full", "click", "view");
            AutomationElement root = AutomationElement.FromHandle(hwnd);
            List<object> list = new List<object>();
            bool more = false;
            // In one request a control (decisions §105.7): its kind, name, id and place come
            // with it, where asking for each took most of the time. An app whose controls can't
            // be read that way is read as before. Either way the reading has a time limit.
            walkClock = System.Diagnostics.Stopwatch.StartNew();
            try
            {
                Numbered.Forget(hwnd);
                WalkCached(root, 0, list, max, ref more);
            }
            catch (Refused) { throw; }
            catch
            {
                list.Clear();
                more = false;
                Numbered.Forget(hwnd);
                Walk(root, 0, list, max, ref more);
            }
            Dictionary<string, object> result = new Dictionary<string, object>();
            result["title"] = Windows.Short(w.Title);
            result["controls"] = list;
            result["more"] = more;
            return result;
        }

        /** How long reading one window's controls may take; what was read by then is the list. */
        const int WalkMs = 4000;
        static System.Diagnostics.Stopwatch walkClock = System.Diagnostics.Stopwatch.StartNew();

        static CacheRequest listRequest;

        /** What the list needs of a control, asked for together with the control itself. */
        static CacheRequest ListRequest()
        {
            if (listRequest != null) return listRequest;
            CacheRequest r = new CacheRequest();
            r.TreeFilter = Automation.ControlViewCondition;
            r.TreeScope = TreeScope.Element;
            r.AutomationElementMode = AutomationElementMode.Full;
            r.Add(AutomationElement.ControlTypeProperty);
            r.Add(AutomationElement.NameProperty);
            r.Add(AutomationElement.AutomationIdProperty);
            r.Add(AutomationElement.IsEnabledProperty);
            r.Add(AutomationElement.IsOffscreenProperty);
            r.Add(AutomationElement.BoundingRectangleProperty);
            r.Add(AutomationElement.IsPasswordProperty);
            r.Add(AutomationElement.IsValuePatternAvailableProperty);
            listRequest = r;
            return r;
        }

        /**
         * As `Element`, from what came with the control. A field's value is not among it: it is
         * read afterwards, and only from a field that isn't a password field, as before.
         */
        static Dictionary<string, object> ElementCached(AutomationElement e)
        {
            Dictionary<string, object> d = new Dictionary<string, object>();
            AutomationElement.AutomationElementInformation c = e.Cached;
            bool password = false;
            try { password = (bool)e.GetCachedPropertyValue(AutomationElement.IsPasswordProperty); }
            catch { password = IsPassword(e); }
            d["type"] = TypeName(c.ControlType);
            d["name"] = Windows.Short(c.Name);
            d["automationId"] = Windows.Short(c.AutomationId);
            d["password"] = password;
            d["enabled"] = c.IsEnabled;
            System.Windows.Rect r = c.BoundingRectangle;
            if (!r.IsEmpty && !double.IsInfinity(r.Width))
            {
                d["x"] = (int)(r.Left + r.Width / 2);
                d["y"] = (int)(r.Top + r.Height / 2);
                d["w"] = (int)r.Width;
                d["h"] = (int)r.Height;
            }
            if (!password)
            {
                bool valued = false;
                try { valued = (bool)e.GetCachedPropertyValue(AutomationElement.IsValuePatternAvailableProperty); }
                catch { valued = true; }
                object pattern;
                if (valued && e.TryGetCurrentPattern(ValuePattern.Pattern, out pattern))
                {
                    try { d["value"] = Windows.Short(((ValuePattern)pattern).Current.Value); }
                    catch { }
                }
            }
            return d;
        }

        /** `Walk`, with each control's facts fetched in the request that fetches the control. */
        static readonly HashSet<string> Rows = new HashSet<string> { "List", "Tree", "DataGrid", "Table", "ComboBox" };
        /** In a list, this many rows off the screen in a row end the reading of that list. */
        const int RowsOff = 8;

        static void WalkCached(AutomationElement parent, int depth, List<object> list, int max, ref bool more)
        {
            WalkCached(parent, "", depth, list, max, ref more);
        }

        static void WalkCached(AutomationElement parent, string parentType, int depth, List<object> list, int max, ref bool more)
        {
            if (depth > 28) return;
            CacheRequest request = ListRequest();
            AutomationElement child = TreeWalker.ControlViewWalker.GetFirstChild(parent, request);
            int siblings = 0;
            // A list's rows follow each other: past the ones on the screen there are only more
            // rows off it, and walking them all cost most of the reading's time (decisions §105.7).
            bool rows = Rows.Contains(parentType);
            int shownRows = 0, offRows = 0;
            Dictionary<int, int> places = new Dictionary<int, int>();
            while (child != null)
            {
                if (list.Count >= max) { more = true; return; }
                if (++siblings > 60) { more = true; return; }
                if (walkClock.ElapsedMilliseconds > WalkMs) { more = true; return; }
                try
                {
                    AutomationElement.AutomationElementInformation c = child.Cached;
                    int place;
                    places.TryGetValue(c.ControlType.Id, out place);
                    places[c.ControlType.Id] = place + 1;
                    if (c.IsOffscreen)
                    {
                        if (rows && shownRows > 0 && ++offRows >= RowsOff) { more = true; return; }
                    }
                    else
                    {
                        shownRows++;
                        offRows = 0;
                        string type = TypeName(c.ControlType);
                        bool named = !string.IsNullOrEmpty(c.Name);
                        if (!Skipped.Contains(type) || (named && type == "Custom"))
                        {
                            Dictionary<string, object> d = ElementCached(child);
                            d["index"] = place;
                            if (d.ContainsKey("x") && (named || type != "Text"))
                            {
                                list.Add(d);
                                Numbered.Keep(d, child);
                            }
                        }
                        WalkCached(child, type, depth + 1, list, max, ref more);
                    }
                }
                catch (ElementNotAvailableException) { }
                try { child = TreeWalker.ControlViewWalker.GetNextSibling(child, request); }
                catch (ElementNotAvailableException) { return; }
            }
        }

        static void Walk(AutomationElement parent, int depth, List<object> list, int max, ref bool more)
        {
            if (depth > 28) return;
            AutomationElement child;
            try { child = TreeWalker.ControlViewWalker.GetFirstChild(parent); }
            catch { return; }
            int siblings = 0;
            // A control's place among the siblings of its kind: one of the ways it is found again (decisions §90.4).
            Dictionary<int, int> places = new Dictionary<int, int>();
            while (child != null)
            {
                if (list.Count >= max) { more = true; return; }
                // A long list or table: the first rows say what it holds.
                if (++siblings > 60) { more = true; return; }
                if (walkClock.ElapsedMilliseconds > WalkMs) { more = true; return; }
                try
                {
                    AutomationElement.AutomationElementInformation c = child.Current;
                    int place;
                    places.TryGetValue(c.ControlType.Id, out place);
                    places[c.ControlType.Id] = place + 1;
                    if (!c.IsOffscreen)
                    {
                        string type = TypeName(c.ControlType);
                        bool named = !string.IsNullOrEmpty(c.Name);
                        if (!Skipped.Contains(type) || (named && type == "Custom"))
                        {
                            Dictionary<string, object> d = Element(child);
                            d["index"] = place;
                            if (d.ContainsKey("x") && (named || type != "Text"))
                            {
                                list.Add(d);
                                Numbered.Keep(d, child);
                            }
                        }
                        Walk(child, depth + 1, list, max, ref more);
                    }
                }
                catch (ElementNotAvailableException) { }
                try { child = TreeWalker.ControlViewWalker.GetNextSibling(child); }
                catch { return; }
            }
        }

        static readonly HashSet<string> Pressable = new HashSet<string> { "Button", "MenuItem", "ListItem", "Hyperlink", "TabItem", "CheckBox", "RadioButton", "SplitButton", "TreeItem", "DataItem" };

        static bool Holds(AutomationElement e, int x, int y)
        {
            try
            {
                AutomationElement.AutomationElementInformation c = e.Current;
                if (c.IsOffscreen) return false;
                System.Windows.Rect r = c.BoundingRectangle;
                return !r.IsEmpty && !double.IsInfinity(r.Width) && r.Contains(new System.Windows.Point(x, y));
            }
            catch { return false; }
        }

        /**
         * The control of a window at a point. Where the window shows there, Windows says
         * which. Where another window lies over it (decisions §90.14), the window's own
         * controls are walked down to the innermost one at that point, so nothing of the
         * window on top is ever read.
         */
        public static AutomationElement ElementAt(WindowInfo w, int x, int y)
        {
            WindowInfo shown = Windows.RootAt(x, y);
            if (shown != null && shown.Hwnd == w.Hwnd)
                return AutomationElement.FromPoint(new System.Windows.Point(x, y));
            AutomationElement e = AutomationElement.FromHandle(w.Hwnd);
            int looked = 0;
            for (int depth = 0; depth < 40; depth++)
            {
                AutomationElement inner = null, child;
                try { child = TreeWalker.ControlViewWalker.GetFirstChild(e); }
                catch { break; }
                // The last of the children there: what is drawn later lies on top.
                for (int i = 0; child != null && i < 300 && looked < 3000; i++, looked++)
                {
                    if (Holds(child, x, y)) inner = child;
                    try { child = TreeWalker.ControlViewWalker.GetNextSibling(child); }
                    catch { break; }
                }
                if (inner == null) break;
                e = inner;
            }
            return e;
        }

        /** What is at a point: the control's own name, or the button it sits in. */
        public static Dictionary<string, object> At(int x, int y)
        {
            WindowInfo w = Windows.At(x, y);
            Windows.Require(w, "looking", "full", "click", "view");
            AutomationElement e = ElementAt(w, x, y);
            Dictionary<string, object> d = Element(e);
            string name = (string)d["name"];
            AutomationElement up = e;
            for (int i = 0; i < 3 && name.Length == 0; i++)
            {
                try { up = TreeWalker.ControlViewWalker.GetParent(up); }
                catch { break; }
                if (up == null) break;
                AutomationElement.AutomationElementInformation c = up.Current;
                if (!Pressable.Contains(TypeName(c.ControlType))) break;
                name = Windows.Short(c.Name);
                d["type"] = TypeName(c.ControlType);
            }
            d["name"] = name;
            d["window"] = Describe(w);
            return d;
        }

        /**
         * The control with the focus. `hwnd`: of that window of the task's, also when it
         * isn't in front (decisions §90.14); then only a field that is a window of its own
         * can be told, and without one the engine judges a key as if anything could have it.
         */
        public static Dictionary<string, object> Focused(IntPtr hwnd)
        {
            Dictionary<string, object> d = new Dictionary<string, object>();
            if (hwnd != IntPtr.Zero && hwnd != Native.GetForegroundWindow())
            {
                if (!Native.IsWindow(hwnd)) return d;
                WindowInfo behind = Windows.Describe(hwnd);
                d["window"] = Describe(behind);
                if (Windows.LevelOf(behind.App) == null) return d;
                d["behind"] = true;
                IntPtr field = Direct.FocusChild(behind);
                if (field == IntPtr.Zero || field == hwnd) return d;
                try { d["control"] = Element(AutomationElement.FromHandle(field)); }
                catch { }
                return d;
            }
            WindowInfo w = Windows.Foreground();
            if (w == null) return d;
            d["window"] = Describe(w);
            if (Windows.LevelOf(w.App) == null) return d;
            try
            {
                AutomationElement e = AutomationElement.FocusedElement;
                if (e != null) d["control"] = Element(e);
            }
            catch { }
            return d;
        }

        public static Dictionary<string, object> Describe(WindowInfo w)
        {
            Dictionary<string, object> d = new Dictionary<string, object>();
            d["hwnd"] = w.Hwnd.ToInt64();
            d["title"] = Windows.Short(w.Title);
            d["path"] = w.App.Path;
            d["pid"] = (long)w.App.Pid;
            d["elevated"] = w.App.Elevated;
            d["minimized"] = w.Minimized;
            d["level"] = Windows.LevelOf(w.App);
            d["own"] = Windows.IsOwn(w.App);
            // In a program the user is using: the user's own window, or the task's (decisions §92.2).
            string whose = Own.Whose(w.Hwnd, w.App.Path);
            if (whose != null) d["whose"] = whose;
            if (w.App.Aumid.Length > 0) d["aumid"] = w.App.Aumid;
            // Where it is, for "scroll down" said of the window in front (decisions §90.8).
            d["left"] = w.Rect.Left;
            d["top"] = w.Rect.Top;
            d["width"] = Math.Max(0, w.Rect.Right - w.Rect.Left);
            d["height"] = Math.Max(0, w.Rect.Bottom - w.Rect.Top);
            return d;
        }

        // ---- Acting ----

        static void Send(params Native.INPUT[] inputs)
        {
            if (Native.SendInput((uint)inputs.Length, inputs, 40) != inputs.Length)
                throw new Refused("Windows didn't accept the input (a window with more rights may be in front).");
        }

        static Native.INPUT Mouse(uint flags, int dx, int dy, uint data)
        {
            Native.INPUT input = new Native.INPUT();
            input.type = Native.INPUT_MOUSE;
            input.mi.dx = dx; input.mi.dy = dy; input.mi.mouseData = data; input.mi.dwFlags = flags;
            return input;
        }

        static Native.INPUT MoveTo(int x, int y)
        {
            int left = Native.GetSystemMetrics(Native.SM_XVIRTUALSCREEN), top = Native.GetSystemMetrics(Native.SM_YVIRTUALSCREEN);
            int width = Native.GetSystemMetrics(Native.SM_CXVIRTUALSCREEN), height = Native.GetSystemMetrics(Native.SM_CYVIRTUALSCREEN);
            int nx = (int)Math.Round((x - left) * 65535.0 / Math.Max(1, width - 1));
            int ny = (int)Math.Round((y - top) * 65535.0 / Math.Max(1, height - 1));
            return Mouse(Native.MOUSEEVENTF_MOVE | Native.MOUSEEVENTF_ABSOLUTE | Native.MOUSEEVENTF_VIRTUALDESK, nx, ny, 0);
        }

        /** Ctrl, Alt and Shift held around a click, a scroll or a drag. Keyboard input: the app needs full use. */
        static List<ushort> Held(string hold, int x, int y)
        {
            List<ushort> codes = new List<ushort>();
            if (string.IsNullOrEmpty(hold)) return codes;
            foreach (string raw in hold.Split('+'))
            {
                string part = raw.Trim().ToLowerInvariant();
                if (part == "ctrl" || part == "control") codes.Add(0x11);
                else if (part == "alt") codes.Add(0x12);
                else if (part == "shift") codes.Add(0x10);
                else throw new Refused("Only Ctrl, Alt and Shift can be held.");
            }
            Windows.Require(Windows.RootAt(x, y), "holding keys", "full");
            return codes;
        }

        static void Hold(List<ushort> codes)
        {
            foreach (ushort code in codes) Send(KeyInput(code, false));
        }

        /** Always runs, also after a refusal: a key is never left down. */
        static void Release(List<ushort> codes)
        {
            for (int i = codes.Count - 1; i >= 0; i--)
            {
                Native.INPUT[] up = new Native.INPUT[] { KeyInput(codes[i], true) };
                Native.SendInput(1, up, 40);
            }
        }

        public static void Click(int x, int y, string button, int count, string hold)
        {
            Watch.RequireRunning();
            // Titan117's own window or a notification over the spot is pushed aside first (decisions §91.6).
            WindowInfo w = Front.BackAt(x, y);
            Windows.Require(w, "clicking", "full", "click");
            Front.Remember(w);
            List<ushort> held = Held(hold, x, y);
            uint down = button == "right" ? Native.MOUSEEVENTF_RIGHTDOWN : button == "middle" ? Native.MOUSEEVENTF_MIDDLEDOWN : Native.MOUSEEVENTF_LEFTDOWN;
            uint up = button == "right" ? Native.MOUSEEVENTF_RIGHTUP : button == "middle" ? Native.MOUSEEVENTF_MIDDLEUP : Native.MOUSEEVENTF_LEFTUP;
            Driving = true;
            try
            {
                Send(MoveTo(x, y));
                Thread.Sleep(60);
                // The window under the pointer is checked again now that the pointer is there.
                Windows.Require(Windows.RootAt(x, y), "clicking", "full", "click");
                StillThere(x, y, "clicked");
                Watch.RequireRunning();
                Hold(held);
                for (int i = 0; i < Math.Max(1, Math.Min(3, count)); i++)
                {
                    Send(Mouse(down, 0, 0, 0), Mouse(up, 0, 0, 0));
                    Thread.Sleep(70);
                }
            }
            finally { Driving = false; Release(held); Frames.Acted(); }
        }

        /**
         * The real pointer is being moved by Titan117 right now. While the user keeps working
         * in other apps (decisions §90.14) their own mouse doesn't pause the task, except in
         * these moments, when two hands would be on one pointer.
         */
        public static volatile bool Driving;

        /** The pointer is still where it was put: the user's own hand didn't move it meanwhile. */
        static void StillThere(int x, int y, string what)
        {
            if (!Windows.Background) return;
            Native.POINT now;
            if (!Native.GetCursorPos(out now)) return;
            if (Math.Abs(now.X - x) > 6 || Math.Abs(now.Y - y) > 6)
                throw new Refused("The pointer was moved while Titan117 was using it, so nothing was " + what + ". Look again before the next step.");
        }

        public static void Drag(int x1, int y1, int x2, int y2, string hold)
        {
            Watch.RequireRunning();
            Windows.Require(Windows.RootAt(x1, y1), "dragging", "full");
            Windows.Require(Windows.RootAt(x2, y2), "dragging", "full");
            List<ushort> held = Held(hold, x1, y1);
            Driving = true;
            bool down = false;
            try
            {
                Send(MoveTo(x1, y1));
                Thread.Sleep(80);
                StillThere(x1, y1, "dragged");
                Watch.RequireRunning();
                Hold(held);
                Send(Mouse(Native.MOUSEEVENTF_LEFTDOWN, 0, 0, 0));
                down = true;
                for (int i = 1; i <= 8; i++)
                {
                    Thread.Sleep(25);
                    Send(MoveTo(x1 + (x2 - x1) * i / 8, y1 + (y2 - y1) * i / 8));
                }
                Thread.Sleep(80);
            }
            finally
            {
                // The button is never left down, whatever stopped the drag.
                if (down) Native.SendInput(1, new Native.INPUT[] { Mouse(Native.MOUSEEVENTF_LEFTUP, 0, 0, 0) }, 40);
                Driving = false;
                Release(held);
                Frames.Acted();
            }
        }

        public static void Scroll(int x, int y, int dx, int dy, string hold)
        {
            Watch.RequireRunning();
            Windows.Require(Windows.RootAt(x, y), "scrolling", "full", "click");
            List<ushort> held = Held(hold, x, y);
            Driving = true;
            try
            {
                Send(MoveTo(x, y));
                Thread.Sleep(50);
                StillThere(x, y, "scrolled");
                Watch.RequireRunning();
                Hold(held);
                if (dy != 0) Send(Mouse(Native.MOUSEEVENTF_WHEEL, 0, 0, unchecked((uint)(-dy * 120))));
                if (dx != 0) Send(Mouse(Native.MOUSEEVENTF_HWHEEL, 0, 0, unchecked((uint)(dx * 120))));
            }
            finally { Driving = false; Release(held); Frames.Acted(); }
        }

        /**
         * Keys go to the window in front, which has to be one of the task's, with full use.
         * When it isn't, the task's window is brought back and looked at again (decisions
         * §91.6); `Front.Back` says when that is refused instead.
         */
        internal static WindowInfo RequireKeys(string what)
        {
            Watch.RequireRunning();
            WindowInfo w = Front.Back();
            Windows.Require(w, what, "full");
            return w;
        }

        /** In the middle of typing: whatever came to the front is never typed into, and nothing is brought back. */
        internal static WindowInfo StillKeys(string what)
        {
            Watch.RequireRunning();
            WindowInfo w = Windows.Foreground();
            Windows.Require(w, what, "full");
            return w;
        }

        public static void TypeText(string text)
        {
            IntPtr into = RequireKeys("typing").Hwnd;
            try
            {
                AutomationElement e = AutomationElement.FocusedElement;
                if (e != null && IsPassword(e))
                    throw new Refused("That is a password field. Titan117 never types into one: the user types it.");
            }
            catch (Refused) { throw; }
            catch { }
            int typed = 0;
            try
            {
            foreach (char ch in text)
            {
                if (ch < 32 && ch != '\t') throw new Refused("Only plain text can be typed; use a key for Enter.");
                Native.INPUT down = new Native.INPUT(), up = new Native.INPUT();
                down.type = up.type = Native.INPUT_KEYBOARD;
                if (ch == '\t') { down.ki.wVk = up.ki.wVk = 0x09; }
                else
                {
                    down.ki.wScan = up.ki.wScan = ch;
                    down.ki.dwFlags = Native.KEYEVENTF_UNICODE;
                    up.ki.dwFlags = Native.KEYEVENTF_UNICODE;
                }
                up.ki.dwFlags |= Native.KEYEVENTF_KEYUP;
                // The window in front may change while typing (a dialog, or the user going back
                // to their own app): looked at before every character, so none lands elsewhere.
                if (Native.GetForegroundWindow() != into) into = StillKeys("typing").Hwnd;
                Send(down, up);
                Thread.Sleep(6);
                if (++typed % 20 == 0) StillKeys("typing");
            }
            }
            finally { Frames.Acted(); }
        }

        static readonly Dictionary<string, ushort> Keys = new Dictionary<string, ushort>(StringComparer.OrdinalIgnoreCase) {
            { "enter", 0x0D }, { "return", 0x0D }, { "tab", 0x09 }, { "escape", 0x1B }, { "esc", 0x1B },
            { "space", 0x20 }, { "backspace", 0x08 }, { "delete", 0x2E }, { "del", 0x2E }, { "insert", 0x2D },
            { "home", 0x24 }, { "end", 0x23 }, { "pageup", 0x21 }, { "pagedown", 0x22 },
            { "up", 0x26 }, { "down", 0x28 }, { "left", 0x25 }, { "right", 0x27 },
            { "ctrl", 0x11 }, { "control", 0x11 }, { "alt", 0x12 }, { "shift", 0x10 },
            { "plus", 0xBB }, { "minus", 0xBD }, { "comma", 0xBC }, { "period", 0xBE }
        };
        static readonly HashSet<ushort> Extended = new HashSet<ushort> { 0x2E, 0x2D, 0x24, 0x23, 0x21, 0x22, 0x26, 0x28, 0x25, 0x27 };

        /** One key or a combination such as "ctrl+s". The Windows key is never pressed. */
        public static void Key(string combo)
        {
            RequireKeys("pressing keys");
            List<ushort> codes = Codes(combo);
            List<Native.INPUT> inputs = new List<Native.INPUT>();
            foreach (ushort code in codes) inputs.Add(KeyInput(code, false));
            for (int i = codes.Count - 1; i >= 0; i--) inputs.Add(KeyInput(codes[i], true));
            Send(inputs.ToArray());
            Frames.Acted();
        }

        public static bool IsExtended(ushort code) { return Extended.Contains(code); }

        // ---- Reach (decisions §100.11) ----

        static readonly object heldGate = new object();
        /** Keys and mouse buttons a task holds now: let go of on every stop. */
        static readonly List<ushort> heldKeys = new List<ushort>();
        static readonly List<string> heldButtons = new List<string>();

        /** Where the pointer is, in screen pixels: for the user's own "click" (decisions §100.10). */
        public static Dictionary<string, object> Pointer()
        {
            Dictionary<string, object> result = new Dictionary<string, object>();
            Native.POINT p;
            if (Native.GetCursorPos(out p)) { result["x"] = p.X; result["y"] = p.Y; }
            return result;
        }

        /** Moves the pointer there; nothing is clicked. */
        public static void Move(int x, int y)
        {
            Watch.RequireRunning();
            WindowInfo w = Front.BackAt(x, y);
            Windows.Require(w, "moving the pointer", "full", "click");
            Driving = true;
            try
            {
                Send(MoveTo(x, y));
                Thread.Sleep(40);
            }
            finally { Driving = false; Frames.Acted(); }
        }

        /** Holds Ctrl, Alt or Shift down in the window in front, which has full use. */
        public static void HoldKey(string name)
        {
            List<ushort> codes = Codes(name);
            if (codes.Count != 1 || (codes[0] != 0x10 && codes[0] != 0x11 && codes[0] != 0x12))
                throw new Refused("Only Ctrl, Alt and Shift can be held.");
            RequireKeys("holding keys");
            lock (heldGate)
            {
                if (heldKeys.Contains(codes[0])) return;
                Send(KeyInput(codes[0], false));
                heldKeys.Add(codes[0]);
            }
        }

        /** Holds a mouse button down where the pointer is, over a window with full use. */
        public static void HoldMouse(string button)
        {
            Watch.RequireRunning();
            Native.POINT p;
            if (!Native.GetCursorPos(out p)) throw new Refused("Where the pointer is couldn't be read.");
            Windows.Require(Windows.RootAt(p.X, p.Y), "holding the mouse", "full");
            string b = button == "right" ? "right" : "left";
            lock (heldGate)
            {
                if (heldButtons.Contains(b)) return;
                Send(Mouse(b == "right" ? Native.MOUSEEVENTF_RIGHTDOWN : Native.MOUSEEVENTF_LEFTDOWN, 0, 0, 0));
                heldButtons.Add(b);
            }
            Frames.Acted();
        }

        /** Lets go of one key or button the task holds. Never throws once it is held. */
        public static void Let(string key, string button)
        {
            lock (heldGate)
            {
                if (key.Length > 0)
                    foreach (ushort code in Codes(key))
                        if (heldKeys.Remove(code)) Native.SendInput(1, new Native.INPUT[] { KeyInput(code, true) }, 40);
                string b = button == "right" ? "right" : "left";
                if (button.Length > 0 && heldButtons.Remove(b))
                    Native.SendInput(1, new Native.INPUT[] { Mouse(b == "right" ? Native.MOUSEEVENTF_RIGHTUP : Native.MOUSEEVENTF_LEFTUP, 0, 0, 0) }, 40);
            }
            Frames.Acted();
        }

        /** Every key and button the task holds is let go. Always runs and never throws; how many there were. */
        public static int LetGoAll()
        {
            lock (heldGate)
            {
                int n = heldKeys.Count + heldButtons.Count;
                foreach (string b in heldButtons)
                    Native.SendInput(1, new Native.INPUT[] { Mouse(b == "right" ? Native.MOUSEEVENTF_RIGHTUP : Native.MOUSEEVENTF_LEFTUP, 0, 0, 0) }, 40);
                for (int i = heldKeys.Count - 1; i >= 0; i--)
                    Native.SendInput(1, new Native.INPUT[] { KeyInput(heldKeys[i], true) }, 40);
                heldKeys.Clear();
                heldButtons.Clear();
                return n;
            }
        }

        /**
         * A close-up of part of the screen at full resolution (decisions §100.11): only the
         * task's apps are drawn, as in every picture. No `jpeg` when none of them is there.
         */
        public static Dictionary<string, object> Inspect(int x, int y, int w, int h)
        {
            Dictionary<string, object> result = new Dictionary<string, object>();
            Rectangle area = new Rectangle(x, y, Math.Max(1, Math.Min(w, 2000)), Math.Max(1, Math.Min(h, 2000)));
            area.Intersect(SystemInformation.VirtualScreen);
            if (area.Width <= 0 || area.Height <= 0) return result;
            int shown;
            using (Bitmap seen = Seen(area, Windows.OnScreen(false), out shown))
            {
                if (shown == 0) return result;
                result["jpeg"] = Convert.ToBase64String(Jpeg(seen, 85));
                result["width"] = area.Width;
                result["height"] = area.Height;
            }
            return result;
        }

        /**
         * A web address in the default browser, or a mailto: draft in the default mail app
         * (decisions §100.10). Checked again here: http, https and mailto only, nothing that
         * could be read as a program or its options. Opening a draft never sends it.
         */
        public static void OpenAddress(string url)
        {
            Watch.RequireRunning();
            if (url.Length == 0 || url.Length > 2000 || url.IndexOfAny(new char[] { ' ', '"', '<', '>', '\\', '\r', '\n', '\t' }) >= 0)
                throw new Refused("That address can't be opened.");
            string scheme = url.Split(':')[0].ToLowerInvariant();
            if (scheme != "http" && scheme != "https" && scheme != "mailto")
                throw new Refused("Only web addresses and mail drafts are opened.");
            if (scheme != "mailto")
            {
                Uri parsed;
                if (!Uri.TryCreate(url, UriKind.Absolute, out parsed) || parsed.Host.Length == 0)
                    throw new Refused("That address can't be read.");
            }
            ProcessStartInfo start = new ProcessStartInfo(url);
            start.UseShellExecute = true;
            Process.Start(start);
            Frames.Acted();
        }

        /** A folder in File Explorer: a full path that is a folder, nothing else. */
        public static void OpenFolder(string path)
        {
            Watch.RequireRunning();
            if (path.Length == 0 || !Path.IsPathRooted(path) || path.StartsWith("\\\\") || path.IndexOf('"') >= 0 || !Directory.Exists(path))
                throw new Refused("That isn't a folder on this laptop.");
            ProcessStartInfo start = new ProcessStartInfo(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Windows), "explorer.exe"), "\"" + Path.GetFullPath(path) + "\"");
            start.UseShellExecute = false;
            Process.Start(start);
            Frames.Acted();
        }

        /** The keys of a combination, checked: the ones that are never pressed are refused here, however they are sent. */
        public static List<ushort> Codes(string combo)
        {
            List<ushort> codes = new List<ushort>();
            foreach (string raw in combo.Split('+'))
            {
                string part = raw.Trim();
                ushort code;
                if (part.Length == 0) throw new Refused("Unknown key: " + combo);
                string lower = part.ToLowerInvariant();
                if (lower == "win" || lower == "windows" || lower == "meta" || lower == "cmd" || lower == "super")
                    throw new Refused("The Windows key is never pressed (it opens the Start menu and the Run box).");
                if (Keys.TryGetValue(part, out code)) codes.Add(code);
                else if (part.Length == 1 && char.IsLetterOrDigit(part[0])) codes.Add((ushort)char.ToUpperInvariant(part[0]));
                else if (lower.Length >= 2 && lower[0] == 'f' && int.TryParse(lower.Substring(1), out fn) && fn >= 1 && fn <= 12) codes.Add((ushort)(0x6F + fn));
                else throw new Refused("Unknown key: " + part);
            }
            bool ctrl = codes.Contains(0x11), alt = codes.Contains(0x12);
            if (ctrl && codes.Contains(0x1B)) throw new Refused("Ctrl+Esc opens the Start menu, which is never used.");
            if (alt && codes.Contains(0x09)) throw new Refused("Alt+Tab isn't pressed: click the window you want instead.");
            if (alt && codes.Contains(0x1B)) throw new Refused("Alt+Esc isn't pressed: click the window you want instead.");
            if (ctrl && alt && codes.Contains(0x2E)) throw new Refused("Ctrl+Alt+Delete is never pressed.");
            return codes;
        }

        static int fn;

        static Native.INPUT KeyInput(ushort code, bool up)
        {
            Native.INPUT input = new Native.INPUT();
            input.type = Native.INPUT_KEYBOARD;
            input.ki.wVk = code;
            input.ki.dwFlags = (up ? Native.KEYEVENTF_KEYUP : 0) | (Extended.Contains(code) ? Native.KEYEVENTF_EXTENDEDKEY : 0);
            return input;
        }

        /**
         * Bring an approved window to the front (it may be minimized). `quiet`: the user keeps
         * working in other apps (decisions §90.14), so it is only remembered as the window
         * the task works in, and shown again without taking the front when it was minimized.
         */
        public static void Activate(IntPtr hwnd, bool quiet)
        {
            Watch.RequireRunning();
            WindowInfo w = Windows.Describe(hwnd);
            Windows.Require(w, "using it", "full", "click", "view");
            if (quiet)
            {
                if (w.Minimized) Native.ShowWindow(hwnd, Native.SW_SHOWNOACTIVATE);
                Front.Remember(w);
                return;
            }
            if (w.Minimized) Native.ShowWindow(hwnd, Native.SW_RESTORE);
            Native.SetForegroundWindow(hwnd);
            Front.Remember(w);
        }

        // ---- Other windows step aside ----

        /**
         * A packaged (Store) app can't be started by its file: Windows starts it by its package's name.
         * The name must be the approved program's own: its package folder carries the same name and publisher.
         */
        public static void StartPackaged(string path, string aumid)
        {
            int bang = aumid.IndexOf('!');
            string family = bang > 0 ? aumid.Substring(0, bang) : aumid;
            int split = family.LastIndexOf('_');
            if (split <= 0 || split == family.Length - 1) throw new Refused("That isn't a packaged app's name. Nothing was started.");
            string name = family.Substring(0, split), publisher = family.Substring(split + 1);
            bool same = false;
            foreach (string part in path.Split('\\', '/'))
            {
                if (string.Equals(part, family, StringComparison.OrdinalIgnoreCase)) same = true;
                else if (part.StartsWith(name + "_", StringComparison.OrdinalIgnoreCase)
                    && part.EndsWith("_" + publisher, StringComparison.OrdinalIgnoreCase)) same = true;
            }
            if (!same) throw new Refused("That name isn't the approved program's own. Nothing was started.");
            IApplicationActivationManager manager = (IApplicationActivationManager)new ApplicationActivationManager();
            uint pid;
            int hr = manager.ActivateApplication(aumid, null, 0, out pid);
            if (hr < 0) throw new Refused("Windows couldn't start that app (0x" + hr.ToString("X8") + ").");
        }

        /**
         * The signed-in user's own environment, as Windows makes it for a program they start
         * themselves. The helper runs with almost none (the engine gives it only what it
         * needs), and a program started with that looks for its data in the wrong place: on
         * the first real run of decisions §92.2, Edge opened with a fresh profile in a
         * temporary folder instead of the user's own. Null when Windows couldn't say.
         */
        static Dictionary<string, string> UserEnvironment()
        {
            IntPtr token;
            // TOKEN_QUERY | TOKEN_DUPLICATE | TOKEN_IMPERSONATE
            if (!Native.OpenProcessToken(Native.GetCurrentProcess(), 0x0008 | 0x0002 | 0x0004, out token)) return null;
            IntPtr block = IntPtr.Zero;
            try
            {
                if (!Native.CreateEnvironmentBlock(out block, token, false) || block == IntPtr.Zero) return null;
                Dictionary<string, string> env = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
                IntPtr at = block;
                for (int i = 0; i < 4000; i++)
                {
                    string entry = System.Runtime.InteropServices.Marshal.PtrToStringUni(at);
                    if (string.IsNullOrEmpty(entry)) break;
                    at = new IntPtr(at.ToInt64() + (entry.Length + 1) * 2);
                    // "=C:=C:\..." entries are the drives' current folders, not variables.
                    int eq = entry.IndexOf('=', 1);
                    if (entry[0] == '=' || eq <= 0) continue;
                    env[entry.Substring(0, eq)] = entry.Substring(eq + 1);
                }
                return env.Count > 0 ? env : null;
            }
            catch { return null; }
            finally
            {
                if (block != IntPtr.Zero) Native.DestroyEnvironmentBlock(block);
                Native.CloseHandle(token);
            }
        }

        /** Starts an approved program as the user would: with their environment, never through a shell. */
        public static void StartProgram(string path, string arguments)
        {
            ProcessStartInfo start = new ProcessStartInfo(path, arguments ?? "");
            start.UseShellExecute = false;
            Dictionary<string, string> env = UserEnvironment();
            if (env != null)
            {
                start.EnvironmentVariables.Clear();
                foreach (KeyValuePair<string, string> pair in env) start.EnvironmentVariables[pair.Key] = pair.Value;
            }
            Process.Start(start);
        }

        public static int HideOthers()
        {
            int count = 0;
            lock (hidden)
            {
                foreach (WindowInfo w in Windows.OnScreen(false))
                {
                    if (!Windows.IsAppWindow(w) || Windows.LevelOf(w.App) != null || Windows.IsOwn(w.App)) continue;
                    if (hidden.Contains(w.Hwnd)) continue;
                    Native.ShowWindow(w.Hwnd, Native.SW_SHOWMINNOACTIVE);
                    hidden.Add(w.Hwnd);
                    count++;
                }
            }
            return count;
        }

        public static int RestoreOthers()
        {
            int count = 0;
            lock (hidden)
            {
                for (int i = hidden.Count - 1; i >= 0; i--)
                {
                    if (Native.IsWindow(hidden[i]) && Native.IsIconic(hidden[i]))
                    {
                        Native.ShowWindow(hidden[i], Native.SW_SHOWNOACTIVATE);
                        count++;
                    }
                }
                hidden.Clear();
            }
            return count;
        }
    }
}
