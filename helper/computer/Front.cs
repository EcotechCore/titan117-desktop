// The window in front (decisions §91.6).
//
// Keys go to whatever window is in front, so before a key or a click the window
// there has to be one of the task's. It used to be a refusal when it wasn't. On
// the first real run that stopped a task after its address was typed: the user
// had answered a card in Titan117's own window, which stayed in front.
//
// Now the task's window is brought back and looked at again, when what is in
// front may be pushed aside: Titan117's own window, a notification, a pop-up of
// another program. It is still a refusal when
//   - the task has no window left to bring back,
//   - a program Titan117 never uses is in front (a terminal, an admin tool, a
//     window running as administrator, an app on the user's Never list),
//   - the user is using an app that isn't one of the task's: their own last
//     click or key went to the window in front.
// Nothing is acted on here. Every action makes its own checks afterwards, as before.
//
// Since decisions §90.14 the user keeps working in other apps while a task runs,
// and most steps go to the task's window without it coming to the front
// (Direct.cs). When a step does need the real mouse or keyboard and the user is
// using another app, the front isn't taken from them and the step isn't refused
// either: the engine is told (`Busy`), asks the user on the bar and in Titan117,
// and after their yes asks again with `take`. A window that runs as administrator
// is still never pushed aside, and neither is a program Titan117 never uses that
// came to the front by itself.
//
// Acting without a fight for the focus is freefall's idea (MIT; see SOURCES.md).
// The code is ours.
using System;
using System.Collections.Generic;
using System.Threading;

namespace Titan117.Computer
{
    /** The user is using another app, so the front wasn't taken from it (decisions §90.14). */
    internal class Busy : Refused
    {
        public readonly WindowInfo Window;
        public Busy(WindowInfo window, string message) : base(message) { Window = window; }
    }

    internal static class Front
    {
        /** A key no keyboard has (the one AutoHotkey masks with): pressed so Windows lets us choose the window in front. */
        const ushort NoKey = 0xE8;

        static readonly object gate = new object();
        static IntPtr task = IntPtr.Zero;
        static IntPtr used = IntPtr.Zero;

        /** A new list of apps: what was remembered belongs to the task before. */
        public static void Forget()
        {
            lock (gate) { task = IntPtr.Zero; used = IntPtr.Zero; }
        }

        /** The task's window that was last in front or acted on: the one to bring back. */
        public static void Remember(WindowInfo w)
        {
            if (w == null || Windows.LevelOf(w.App) == null) return;
            lock (gate) { task = w.Hwnd; }
        }

        /** From the keyboard hook: the user's own key went to the window in front. */
        public static void UserKey()
        {
            IntPtr front = Native.GetForegroundWindow();
            lock (gate) { used = front; }
        }

        /** From the mouse hook: the user's own click landed on this window. */
        public static void UserClick(int x, int y)
        {
            Native.POINT pt; pt.X = x; pt.Y = y;
            IntPtr hit = Native.WindowFromPoint(pt);
            if (hit == IntPtr.Zero) return;
            IntPtr root = Native.GetAncestor(hit, Native.GA_ROOT);
            lock (gate) { used = root == IntPtr.Zero ? hit : root; }
        }

        /** The window the user's own last click or key went to, or zero. */
        public static IntPtr Used { get { lock (gate) { return used; } } }

        static string NameOf(WindowInfo w)
        {
            string file = w.App.Path.Length > 0 ? System.IO.Path.GetFileName(w.App.Path) : "a program";
            return w.Title.Length > 0 ? "\"" + Windows.Short(w.Title) + "\" (" + file + ")" : file;
        }

        /**
         * Refuses when what is in the way must not be pushed aside. `take`: the user was just
         * asked and said Titan117 may take the mouse and keyboard from the app they are using.
         */
        static void MayPushAside(WindowInfo inTheWay, bool take)
        {
            if (inTheWay == null || Windows.IsOwn(inTheWay.App)) return;
            if (inTheWay.App.Elevated)
                throw new Refused("A window that runs as administrator is in front, which Titan117 never controls or pushes aside. Nothing was done.");
            // A real window of another app that the user's own last click or key went to: they are using it.
            bool using_ = Windows.IsAppWindow(inTheWay) && Used == inTheWay.Hwnd;
            if (using_ && take) return;
            // While the user works in other apps, that is a question for them, whatever the app is.
            if (using_ && Windows.Background)
                throw new Busy(inTheWay, "You are using " + NameOf(inTheWay) + ", so Titan117 didn't take the mouse and keyboard from it. Nothing was done.");
            if (Windows.IsNeverApp(inTheWay.App.Path))
                throw new Refused(NameOf(inTheWay) + " is in front, and Titan117 never uses it or pushes it aside. Nothing was done.");
            if (using_)
                throw new Refused("You are using " + NameOf(inTheWay) + ", which isn't one of this task's apps, so Titan117 didn't take the keyboard from it. Nothing was done.");
        }

        /**
         * The window the task works in, without bringing it anywhere: the one in front when
         * it is the task's, else the one remembered, else the task's window nearest the front.
         */
        public static WindowInfo TaskWindow()
        {
            WindowInfo front = Windows.Foreground();
            if (front == null || Windows.LevelOf(front.App) == null) return Target();
            if (!Windows.Background) return front;
            // While the user works in other apps, a window is opened without coming to the
            // front: the task works in the one it last opened or acted on, not in another of
            // its apps that happens to be in front. A window of the same program (a dialog
            // it opened) is the one to work in.
            WindowInfo working = Target();
            return SameApp(front, working) ? front : working;
        }

        static bool SameApp(WindowInfo a, WindowInfo b)
        {
            return a.Hwnd == b.Hwnd || (a.App.Path.Length > 0 && string.Equals(a.App.Path, b.App.Path, StringComparison.OrdinalIgnoreCase));
        }

        /**
         * While the user works in other apps: the window in front, when it isn't one of the
         * task's (the user's own app, or Titan117's window). Zero otherwise.
         */
        public static IntPtr Theirs()
        {
            if (!Windows.Background) return IntPtr.Zero;
            WindowInfo front = Windows.Foreground();
            return front == null || Windows.LevelOf(front.App) != null ? IntPtr.Zero : front.Hwnd;
        }

        /**
         * After a window of the task was used where it is: if that app brought itself to the
         * front (some do when a control of theirs is pressed or filled), the window the user
         * was in is put back in front. Nothing is done when they went somewhere else themselves.
         */
        public static void GiveBack(IntPtr theirs)
        {
            if (theirs == IntPtr.Zero || !Native.IsWindow(theirs) || !Native.IsWindowVisible(theirs)) return;
            // An app that does it does it a moment later.
            for (int waited = 0; waited <= 150; waited += 30)
            {
                if (Native.GetForegroundWindow() != theirs) break;
                Thread.Sleep(30);
            }
            for (int tries = 0; tries < 2; tries++)
            {
                IntPtr now = Native.GetForegroundWindow();
                if (now == theirs) return;
                if (now != IntPtr.Zero && Windows.LevelOf(Windows.Describe(now).App) == null) return;
                if (tries == 1)
                {
                    // A program that just made input may choose the window in front (see Raise).
                    Native.INPUT down = new Native.INPUT(), up = new Native.INPUT();
                    down.type = up.type = Native.INPUT_KEYBOARD;
                    down.ki.wVk = up.ki.wVk = NoKey;
                    up.ki.dwFlags = Native.KEYEVENTF_KEYUP;
                    Native.SendInput(2, new Native.INPUT[] { down, up }, 40);
                }
                Native.SetForegroundWindow(theirs);
                Thread.Sleep(60);
            }
        }

        /** The program of the window the task works in (the one remembered), or empty. */
        public static string WorkingPath()
        {
            IntPtr remembered;
            lock (gate) { remembered = task; }
            if (remembered == IntPtr.Zero || !Native.IsWindow(remembered)) return "";
            WindowInfo w = Windows.Describe(remembered);
            return Windows.LevelOf(w.App) == null ? "" : w.App.Path;
        }

        /** The window to bring back: the one remembered, else the task's window nearest the front. */
        static WindowInfo Target()
        {
            IntPtr remembered;
            lock (gate) { remembered = task; }
            if (remembered != IntPtr.Zero && Native.IsWindow(remembered) && Native.IsWindowVisible(remembered))
            {
                WindowInfo w = Windows.Describe(remembered);
                if (Windows.LevelOf(w.App) != null) return w;
            }
            // The remembered one closed (a dialog that is done): another window of the task's apps.
            foreach (bool minimized in new bool[] { false, true })
                foreach (WindowInfo w in Windows.OnScreen(minimized))
                    if (w.Minimized == minimized && Windows.IsAppWindow(w) && Windows.LevelOf(w.App) != null) return w;
            throw new Refused("None of this task's windows is open any more, so there is nothing to bring back to the front. Nothing was done.");
        }

        static bool TaskInFront()
        {
            WindowInfo now = Windows.Foreground();
            return now != null && Windows.LevelOf(now.App) != null;
        }

        /** `exact`: another of the task's apps is in front, so only this window's own program counts. */
        static bool Settled(IntPtr hwnd, int ms, bool exact)
        {
            for (int waited = 0; waited <= ms; waited += 30)
            {
                // The app may answer with a window of its own (a dialog it had open): that is the task's too.
                if (Native.GetForegroundWindow() == hwnd) return true;
                if (!exact && TaskInFront()) return true;
                if (exact)
                {
                    WindowInfo now = Windows.Foreground();
                    if (now != null && Windows.LevelOf(now.App) != null && SameApp(now, Windows.Describe(hwnd))) return true;
                }
                Thread.Sleep(30);
            }
            return false;
        }

        /** Windows lets a program choose the window in front only at times: three ways, each checked. */
        static void Raise(IntPtr hwnd) { Raise(hwnd, false); }

        static void Raise(IntPtr hwnd, bool exact)
        {
            if (Native.IsIconic(hwnd)) Native.ShowWindow(hwnd, Native.SW_RESTORE);
            Native.SetForegroundWindow(hwnd);
            if (Settled(hwnd, 150, exact)) return;
            // A program that just made input may: a key no keyboard has, pressed and let go.
            Native.INPUT down = new Native.INPUT(), up = new Native.INPUT();
            down.type = up.type = Native.INPUT_KEYBOARD;
            down.ki.wVk = up.ki.wVk = NoKey;
            up.ki.dwFlags = Native.KEYEVENTF_KEYUP;
            Native.SendInput(2, new Native.INPUT[] { down, up }, 40);
            Native.SetForegroundWindow(hwnd);
            if (Settled(hwnd, 200, exact)) return;
            // As part of the input of the window that is in front now.
            uint other;
            uint theirs = Native.GetWindowThreadProcessId(Native.GetForegroundWindow(), out other);
            uint ours = Native.GetCurrentThreadId();
            bool attached = theirs != 0 && theirs != ours && Native.AttachThreadInput(ours, theirs, true);
            try
            {
                Native.BringWindowToTop(hwnd);
                Native.SetForegroundWindow(hwnd);
            }
            finally { if (attached) Native.AttachThreadInput(ours, theirs, false); }
            Settled(hwnd, 250, exact);
        }

        /**
         * One of the task's windows in front, for keys: the one that is there, or the task's
         * window brought back. Refused as the top of this file says, and when Windows didn't
         * bring it back.
         */
        public static WindowInfo Back() { return Back(false); }

        public static WindowInfo Back(bool take)
        {
            Watch.RequireRunning();
            WindowInfo front = Windows.Foreground();
            if (front != null && Windows.LevelOf(front.App) != null)
            {
                // Another of the task's apps is in front than the one it works in (it was
                // opened without coming to the front, decisions §90.14): that one comes forward.
                WindowInfo working = Windows.Background ? Target() : front;
                if (SameApp(front, working))
                {
                    Remember(front);
                    return front;
                }
                Raise(working.Hwnd, true);
                WindowInfo there = Windows.Foreground();
                if (there == null || Windows.LevelOf(there.App) == null || !SameApp(there, working))
                    throw new Refused("Titan117 couldn't bring " + NameOf(working) + " to the front" + (there == null ? "" : ": " + NameOf(there) + " stayed there") + ". Nothing was done.");
                Remember(there);
                return there;
            }
            MayPushAside(front, take);
            WindowInfo target = Target();
            Raise(target.Hwnd);
            // Looked at again: only what is in front now counts.
            WindowInfo now = Windows.Foreground();
            if (now == null || Windows.LevelOf(now.App) == null)
                throw new Refused("Titan117 couldn't bring " + NameOf(target) + " back to the front" + (now == null ? "" : ": " + NameOf(now) + " stayed there") + ". Nothing was done.");
            Remember(now);
            return now;
        }

        /**
         * For a click at a point that something covers. Only Titan117's own window and windows
         * nobody works in (a notification, a tool window) are pushed aside here: a real window
         * of another app at that point is the engine's to ask about. Returns the window at the
         * point afterwards, which the caller checks as it always did.
         */
        public static WindowInfo BackAt(int x, int y) { return BackAt(x, y, false); }

        public static WindowInfo BackAt(int x, int y, bool take)
        {
            Watch.RequireRunning();
            WindowInfo there = Windows.RootAt(x, y);
            if (Windows.Background)
            {
                // The real mouse takes the front for the window it clicks: never from an app
                // the user is using, unless they just said so (decisions §90.14).
                WindowInfo front = Windows.Foreground();
                bool theirs = front != null && Windows.LevelOf(front.App) == null && !Windows.IsOwn(front.App);
                if (theirs) MayPushAside(front, take);
                // The task's own window at that point, under whatever lies over it.
                WindowInfo under = there != null && Windows.LevelOf(there.App) != null ? there : Windows.TaskAt(x, y);
                if (under == null) return there;
                if (under != there && there != null && (front == null || there.Hwnd != front.Hwnd)) MayPushAside(there, take);
                // Showing at the point, and nobody else's window in front: nothing to bring anywhere.
                if (under == there && !theirs) return there;
                Raise(under.Hwnd);
                WindowInfo uncovered = Windows.RootAt(x, y);
                if (uncovered != null && Windows.LevelOf(uncovered.App) != null) Remember(uncovered);
                return uncovered;
            }
            if (there != null && Windows.LevelOf(there.App) != null) return there;
            if (there != null && !Windows.IsOwn(there.App))
            {
                MayPushAside(there, false);
                if (Windows.IsAppWindow(there)) return there;
            }
            // The task's window that is at that point, behind what covers it.
            WindowInfo target = null;
            foreach (WindowInfo w in Windows.OnScreen(false))
            {
                if (Windows.LevelOf(w.App) == null || !Windows.IsAppWindow(w)) continue;
                if (x >= w.Rect.Left && x < w.Rect.Right && y >= w.Rect.Top && y < w.Rect.Bottom) { target = w; break; }
            }
            if (target == null) return there;
            Raise(target.Hwnd);
            WindowInfo now = Windows.RootAt(x, y);
            if (now != null && Windows.LevelOf(now.App) != null) Remember(now);
            return now;
        }
    }
}
