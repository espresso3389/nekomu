namespace NekomuPerch;

internal static class Program
{
    [STAThread]
    private static void Main()
    {
        using var single = new Mutex(true, "nekomu-perch", out var first);
        if (!first) return;
        ApplicationConfiguration.Initialize();
        using var overlay = new Overlay();
        var menu = new ContextMenuStrip();
        menu.Items.Add("覗く", null, (_, _) => overlay.Play("peek"));
        menu.Items.Add("飛び移る", null, (_, _) => overlay.Play("jump"));
        menu.Items.Add("裏へ隠れる", null, (_, _) => overlay.Play("behind"));
        menu.Items.Add("よじ登る", null, (_, _) => overlay.Play("climb"));
        menu.Items.Add("梯子で登る", null, (_, _) => overlay.Play("ladder"));
        menu.Items.Add("縁にぶら下がる", null, (_, _) => overlay.Play("hang"));
        menu.Items.Add("背中を向けて座る", null, (_, _) => overlay.Play("back"));
        menu.Items.Add(new ToolStripSeparator());
        var capture = new ToolStripMenuItem("画面共有や録画に映さない") { CheckOnClick = true };
        capture.CheckedChanged += (_, _) => overlay.HideFromCapture(capture.Checked);
        menu.Items.Add(capture);
        menu.Items.Add(new ToolStripSeparator());
        menu.Items.Add("おうちに帰す（終了）", null, (_, _) => Application.Exit());
        using var image = typeof(Program).Assembly.GetManifestResourceStream("nekomu.ico")!;
        using var catIcon = new Icon(image, SystemInformation.SmallIconSize);
        using var icon = new NotifyIcon
        {
            Icon = catIcon, Text = "nekomu", ContextMenuStrip = menu, Visible = true,
        };
        Application.Run(overlay);
    }
}
