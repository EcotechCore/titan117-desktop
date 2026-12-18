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
// Acting without a fight for the focus is freefall's idea (MIT; see SOURCES.md).
// The code is ours.
using System;
using System.Collections.Generic;
using System.Threading;

namespace Titan117.Computer
{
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

        /** Refuses when what is in the way must not be pushed aside. */
        static void MayPushAside(WindowInfo inTheWay)
        {
            if (inTheWay == null || Windows.IsOwn(inTheWay.App)) return;
            if (inTheWay.App.Elevated)
                throw new Refused("A window that runs as administrator is in front, which Titan117 never controls or pushes aside. Nothing was done.");
            if (Windows.IsNeverApp(inTheWay.App.Path))
                throw new Refused(NameOf(inTheWay) + " is in front, and Titan117 never uses it or pushes it aside. Nothing was done.");
            // A real window of another app that the user's own last click or key went to: they are using it.
            if (Windows.IsAppWindow(inTheWay) && Used == inTheWay.Hwnd)
                throw new Refused("You are using " + NameOf(inTheWay) + ", which isn't one of this task's apps, so Titan117 didn't take the keyboard from it. Nothing was done.");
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

        static bool Settled(IntPtr hwnd, int ms)
        {
            for (int waited = 0; waited <= ms; waited += 30)
            {
                // The app may answer with a window of its own (a dialog it had open): that is the task's too.
                if (Native.GetForegroundWindow() == hwnd || TaskInFront()) return true;
                Thread.Sleep(30);
            }
            return false;
        }

        /** Windows lets a program choose the window in front only at times: three ways, each checked. */
        static void Raise(IntPtr hwnd)
        {
            if (Native.IsIconic(hwnd)) Native.ShowWindow(hwnd, Native.SW_RESTORE);
            Native.SetForegroundWindow(hwnd);
            if (Settled(hwnd, 150)) return;
            // A program that just made input may: a key no keyboard has, pressed and let go.
            Native.INPUT down = new Native.INPUT(), up = new Native.INPUT();
            down.type = up.type = Native.INPUT_KEYBOARD;
            down.ki.wVk = up.ki.wVk = NoKey;
            up.ki.dwFlags = Native.KEYEVENTF_KEYUP;
            Native.SendInput(2, new Native.INPUT[] { down, up }, 40);
            Native.SetForegroundWindow(hwnd);
            if (Settled(hwnd, 200)) return;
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
            Settled(hwnd, 250);
        }

        /**
         * One of the task's windows in front, for keys: the one that is there, or the task's
         * window brought back. Refused as the top of this file says, and when Windows didn't
         * bring it back.
         */
        public static WindowInfo Back()
        {
            Watch.RequireRunning();
            WindowInfo front = Windows.Foreground();
            if (front != null && Windows.LevelOf(front.App) != null)
            {
                Remember(front);
                return front;
            }
            MayPushAside(front);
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
        public static WindowInfo BackAt(int x, int y)
        {
            Watch.RequireRunning();
            WindowInfo there = Windows.RootAt(x, y);
            if (there != null && Windows.LevelOf(there.App) != null) return there;
            if (there != null && !Windows.IsOwn(there.App))
            {
                MayPushAside(there);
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
