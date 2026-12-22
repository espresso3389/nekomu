namespace NekomuPerch;

// Positions only. Window titles and contents are never read.
internal sealed record Pane(long Id, int L, int T, int R, int B);

internal sealed record DeskState(IReadOnlyList<Pane> Windows, Rect? Bar, bool Hidden);

internal static class Desk
{
    private static readonly HashSet<string> Shell =
    [
        "Progman", "WorkerW", "Shell_TrayWnd", "Shell_SecondaryTrayWnd",
        "XamlExplorerHostIslandWindow", "ForegroundStaging", "MultitaskingViewFrame",
        // Start, search and the input panel are far larger than what they show.
        // Store apps are not affected: their frame is an ApplicationFrameWindow.
        "Windows.UI.Core.CoreWindow",
    ];

    // Front to back, relative to the top left corner of the screen in use.
    public static DeskState Read(IntPtr self, Rectangle screen)
    {
        var windows = new List<Pane>();
        Native.EnumWindows((window, _) =>
        {
            if (window != self && Bounds(window) is { } r)
            {
                var area = Rectangle.FromLTRB(r.Left, r.Top, r.Right, r.Bottom);
                if (area.Width >= 120 && area.Height >= 60 && area.IntersectsWith(screen))
                    windows.Add(new Pane(window, r.Left - screen.X, r.Top - screen.Y, r.Right - screen.X, r.Bottom - screen.Y));
            }
            return true;
        }, IntPtr.Zero);
        return new DeskState(windows, Taskbar(screen), Fullscreen(self, screen));
    }

    private static Rect? Bounds(IntPtr window)
    {
        if (!Native.IsWindowVisible(window) || Native.IsIconic(window)) return null;
        var style = (long)Native.GetWindowLong(window, Native.ExStyle);
        // Tooltips, other overlays and menus are not furniture.
        if ((style & (Native.ToolWindow | Native.NoActivate)) != 0) return null;
        if ((style & Native.Layered) != 0 && (style & Native.Transparent) != 0) return null;
        // Windows on another virtual desktop and suspended apps are cloaked.
        if (Native.DwmGetWindowAttribute(window, Native.Cloaked, out int cloaked, sizeof(int)) == 0 && cloaked != 0) return null;
        if (Shell.Contains(Native.ClassOf(window))) return null;
        // The visible frame, without the invisible resize border.
        return Native.DwmGetWindowAttribute(window, Native.FrameBounds, out Rect r, 16) == 0 ? r : null;
    }

    private static Rect? Taskbar(Rectangle screen)
    {
        var bar = Native.FindWindow("Shell_TrayWnd", null);
        if (bar == IntPtr.Zero || !Native.IsWindowVisible(bar) || !Native.GetWindowRect(bar, out var r)) return null;
        // An auto-hidden bar leaves a couple of pixels on screen.
        if (r.Right - r.Left < screen.Width / 2 || r.Top < screen.Y + screen.Height / 2 || screen.Bottom - r.Top < 12) return null;
        return new Rect { Left = r.Left - screen.X, Top = r.Top - screen.Y, Right = r.Right - screen.X, Bottom = r.Bottom - screen.Y };
    }

    // Stay out of games, films and presentations.
    private static bool Fullscreen(IntPtr self, Rectangle screen)
    {
        var front = Native.GetForegroundWindow();
        if (front == IntPtr.Zero || front == self || Shell.Contains(Native.ClassOf(front))) return false;
        return Bounds(front) is { } r && r.Left <= screen.Left && r.Top <= screen.Top &&
            r.Right >= screen.Right && r.Bottom >= screen.Bottom;
    }
}
