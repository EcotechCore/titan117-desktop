// A screen that is always ready (decisions §90.5). While a task uses the desktop
// a worker thread looks at the screen a few times a second and keeps a frame
// only when a small grey thumbnail of it changed, plus one every two seconds or
// so. A step takes the latest frame instead of waiting for a screenshot; after
// an action it waits for the screen to change, or for a short settle time.
//
// Frames are drawn exactly as screenshots are (Actions.Compose): the task's
// apps only, everything else black. They are held in memory only: nothing in
// this file writes a file, and inside the virtual machine, where answers travel
// as files, the watcher is refused (Program, "frames").
//
// The change gate (thumbnail size, threshold, heartbeat) is translated from
// freefall's capture/gate.py (MIT; see SOURCES.md).
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Threading;

namespace Titan117.Computer
{
    internal class Frame
    {
        public Shot Shot;
        public long Seq;
        /** When its pixels were taken, in milliseconds on the watcher's own clock. */
        public long Tick;
        /** Kept because the screen changed, not because time passed. */
        public bool Changed;
        public byte[] Thumb;
    }

    internal static class Frames
    {
        /** How often the screen is looked at. */
        const int IntervalMs = 120;
        /** A frame is kept at least this often, so a step never works from an old view. */
        const int HeartbeatMs = 2000;
        /** Mean difference of two grey thumbnails, 0 to 255, from which the screen counts as changed. */
        const double Threshold = 1.5;
        /** The latest this many are kept (decisions §89.7: the latest 3 go with each step). */
        const int Keep = 3;
        /** After a change, how long the screen must stay still before a step takes the frame. */
        const int QuietMs = 150;
        const int MaxSide = 1370;

        static readonly object gate = new object();
        static readonly object capturing = new object();
        static readonly List<Frame> ring = new List<Frame>();
        static readonly Stopwatch clock = Stopwatch.StartNew();
        static Thread worker;
        static volatile bool on;
        /** Goes up when the task's apps change: a frame drawn under the old list is never kept. */
        static int generation;
        static long seq;
        static long acted = -1, lastChange = -1, lastSeen = -1;
        /** The last action's effect was read back from the control itself: by when its frame is taken at the latest. */
        static long readBack = -1;
        /** When the screen was seen to change lately, for the timing log (decisions §100.9). Times only. */
        static readonly List<long> changes = new List<long>();
        const int KeepChanges = 32;
        /** The last look differs from the newest kept frame, by less than a change. */
        static bool dirty;

        public static bool On { get { return on; } }

        public static void Start()
        {
            lock (gate)
            {
                Drop();
                on = true;
                if (worker != null) return;
                worker = new Thread(Work);
                worker.IsBackground = true;
                worker.SetApartmentState(ApartmentState.MTA);
                worker.Start();
            }
        }

        public static void Stop()
        {
            lock (gate)
            {
                on = false;
                Drop();
                Monitor.PulseAll(gate);
            }
        }

        /** The task's apps changed: what was kept may show a window that is no longer approved. */
        public static void Reset()
        {
            lock (gate) { Drop(); }
        }

        /** Under the gate. */
        static void Drop()
        {
            generation++;
            ring.Clear();
            changes.Clear();
            dirty = false;
            lastChange = lastSeen = -1;
        }

        /** An action was just done: the next step's frame must show the screen after it. */
        public static void Acted()
        {
            lock (gate) { acted = clock.ElapsedMilliseconds; readBack = -1; }
        }

        /**
         * As `Acted(began)`, for an action whose effect the helper read back from the control
         * itself (a field's value, a box's tick): the screen need not be seen to change, so the
         * next frame is taken once the screen stood still for the quiet time.
         */
        public static void ActedReadBack(long began)
        {
            Acted(began);
            lock (gate) { readBack = clock.ElapsedMilliseconds + QuietMs; }
        }

        /** The watcher's clock, to remember when an action began. */
        public static long Now()
        {
            return clock.ElapsedMilliseconds;
        }

        /**
         * An action that began at `began` was done and its effect was already waited for
         * (decisions §105.7): the screen's change counts from when it began, so the next
         * step's frame doesn't wait a second time for a change that was already seen. A frame
         * from before the action began is still never handed over.
         */
        public static void Acted(long began)
        {
            lock (gate)
            {
                long now = clock.ElapsedMilliseconds;
                acted = began >= 0 && began <= now && now - began <= 5000 ? began : now;
                readBack = -1;
            }
        }

        static void Work()
        {
            for (;;)
            {
                if (on)
                {
                    try { Capture(false); }
                    catch { }
                }
                Thread.Sleep(IntervalMs);
            }
        }

        /** Mean absolute difference of two grey thumbnails; 255 when there is nothing to compare with. */
        static double Difference(byte[] a, byte[] b, out bool same)
        {
            same = false;
            if (a == null || b == null || a.Length != b.Length) return 255.0;
            long sum = 0;
            for (int i = 0; i < a.Length; i++) sum += Math.Abs(a[i] - b[i]);
            same = sum == 0;
            return (double)sum / a.Length;
        }

        /** Looks at the screen once. The frame is kept when it changed, when time is up, or when asked for. */
        static Frame Capture(bool force)
        {
            lock (capturing)
            {
                int drawnUnder;
                Frame newest;
                lock (gate)
                {
                    if (!on) return null;
                    drawnUnder = generation;
                    newest = ring.Count > 0 ? ring[ring.Count - 1] : null;
                }
                long tick = clock.ElapsedMilliseconds;
                Rectangle screen;
                int chosen, screens, shown;
                using (Bitmap seen = Actions.Compose(0, out screen, out chosen, out screens, out shown))
                {
                    byte[] thumb = Actions.Thumb(seen);
                    bool same;
                    double score = Difference(newest == null ? null : newest.Thumb, thumb, out same);
                    bool changed = score >= Threshold;
                    bool heartbeat = newest == null || tick - newest.Tick >= HeartbeatMs;
                    if (!changed && !heartbeat && !force)
                    {
                        lock (gate)
                        {
                            if (drawnUnder == generation) { dirty = !same; lastSeen = tick; }
                        }
                        return null;
                    }
                    Frame frame = new Frame();
                    frame.Shot = Actions.Encode(seen, MaxSide, screen, chosen, screens, shown);
                    frame.Tick = tick;
                    frame.Changed = changed;
                    frame.Thumb = thumb;
                    lock (gate)
                    {
                        // Drawn under a list of apps that has changed since: thrown away.
                        if (!on || drawnUnder != generation) return null;
                        frame.Seq = ++seq;
                        ring.Add(frame);
                        while (ring.Count > Keep) ring.RemoveAt(0);
                        dirty = false;
                        lastSeen = tick;
                        if (changed)
                        {
                            lastChange = tick;
                            changes.Add(tick);
                            if (changes.Count > KeepChanges) changes.RemoveAt(0);
                        }
                        Monitor.PulseAll(gate);
                    }
                    return frame;
                }
            }
        }

        /**
         * The latest frame. After an action it waits until the screen changed and stood still
         * again, or until `settleMs` passed since the action; a frame from before the action
         * is never handed over.
         */
        public static Dictionary<string, object> Latest(int settleMs)
        {
            if (!on) throw new Refused("The screen isn't being watched: no task is using the desktop.");
            settleMs = Math.Max(0, Math.Min(settleMs, 5000));
            long waited = clock.ElapsedMilliseconds;
            Frame frame = null;
            bool settled = false;
            lock (gate)
            {
                for (;;)
                {
                    if (!on) throw new Refused("The screen isn't being watched: no task is using the desktop.");
                    long now = clock.ElapsedMilliseconds;
                    Frame newest = ring.Count > 0 ? ring[ring.Count - 1] : null;
                    long deadline = acted + settleMs;
                    if (readBack >= 0 && readBack < deadline) deadline = readBack;
                    if (acted < 0 || now >= deadline)
                    {
                        // Nothing was done lately: the newest frame is the screen, unless a small change was seen since.
                        if (newest != null && newest.Tick > acted && !dirty && lastSeen > acted) frame = newest;
                        break;
                    }
                    if (newest != null && newest.Tick > acted && lastChange > acted)
                    {
                        long still = lastChange + QuietMs;
                        if (now >= still)
                        {
                            if (!dirty) frame = newest;
                            settled = true;
                            break;
                        }
                        Monitor.Wait(gate, (int)Math.Max(1, Math.Min(still, deadline) - now));
                        continue;
                    }
                    Monitor.Wait(gate, (int)Math.Max(1, Math.Min(deadline - now, IntervalMs)));
                }
            }
            if (frame == null) frame = Capture(true);
            if (frame == null) throw new Refused("The screen isn't being watched: no task is using the desktop.");
            Dictionary<string, object> result = Actions.ShotResult(frame.Shot);
            result["seq"] = frame.Seq;
            result["changed"] = settled || frame.Changed;
            result["waited"] = clock.ElapsedMilliseconds - waited;
            long at = clock.ElapsedMilliseconds;
            result["age"] = at - frame.Tick;
            List<object> ago = new List<object>();
            lock (gate)
            {
                for (int i = changes.Count - 1; i >= 0; i--) ago.Add(at - changes[i]);
            }
            result["changedAgo"] = ago;
            return result;
        }
    }
}
