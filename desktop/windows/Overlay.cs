using System.Text.Json;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace NekomuPerch;

// A transparent window over the primary screen. It never takes the focus and
// every click passes through to whatever is underneath.
internal sealed class Overlay : Form
{
    private const string Host = "nekomu-perch.example";
    private static readonly JsonSerializerOptions Json = new() { PropertyNamingPolicy = JsonNamingPolicy.CamelCase };
    private readonly WebView2 web = new() { Dock = DockStyle.Fill, DefaultBackgroundColor = Color.Transparent };
    private readonly System.Windows.Forms.Timer timer = new() { Interval = 15 };
    private Rectangle screen;
    private Point pointer;
    private string sent = "";
    private int tick;
    private bool ready;

    public Overlay()
    {
        Text = "nekomu";
        FormBorderStyle = FormBorderStyle.None;
        ShowInTaskbar = false;
        StartPosition = FormStartPosition.Manual;
        TopMost = true;
        Cover();
        Controls.Add(web);
        timer.Tick += (_, _) => Watch();
    }

    protected override bool ShowWithoutActivation => true;

    protected override CreateParams CreateParams
    {
        get
        {
            var p = base.CreateParams;
            p.ExStyle |= Native.Transparent | Native.Layered | Native.ToolWindow | Native.NoActivate | Native.TopMost;
            return p;
        }
    }

    // The desktop shows through only where nothing is painted.
    protected override void OnPaintBackground(PaintEventArgs e) => e.Graphics.Clear(Color.Transparent);

    protected override void OnHandleCreated(EventArgs e)
    {
        base.OnHandleCreated(e);
        Native.SetLayeredWindowAttributes(Handle, 0, 255, 2);
        // An empty blur region turns on per-pixel alpha without any blur.
        var region = Native.CreateRectRgn(0, 0, -1, -1);
        var blur = new BlurBehind { Flags = 3, Enable = 1, Region = region };
        Native.DwmEnableBlurBehindWindow(Handle, ref blur);
        Native.DeleteObject(region);
    }

    protected override async void OnLoad(EventArgs e)
    {
        base.OnLoad(e);
        try
        {
            await Open();
        }
        catch (Exception error)
        {
            MessageBox.Show("猫を呼べませんでした。\n\n" + error.Message, "nekomu", MessageBoxButtons.OK, MessageBoxIcon.Error);
            Application.Exit();
        }
    }

    private async Task Open()
    {
        var data = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "nekomu-perch");
        // The overlay is always on top, but Chromium may still judge it hidden.
        var options = new CoreWebView2EnvironmentOptions("--disable-features=CalculateNativeWinOcclusion");
        await web.EnsureCoreWebView2Async(await CoreWebView2Environment.CreateAsync(null, data, options));
        var core = web.CoreWebView2;
        core.Settings.AreDefaultContextMenusEnabled = false;
        core.Settings.AreBrowserAcceleratorKeysEnabled = false;
        core.Settings.IsStatusBarEnabled = false;
        core.SetVirtualHostNameToFolderMapping(Host, Path.Combine(AppContext.BaseDirectory, "web"),
            CoreWebView2HostResourceAccessKind.Deny);
        core.WebMessageReceived += (_, _) =>
        {
            ready = true;
            sent = "";
        };
        core.Navigate($"https://{Host}/index.html");
        timer.Start();
    }

    private void Cover()
    {
        screen = Screen.PrimaryScreen!.Bounds;
        // One row short of the full screen, so Windows does not treat this as a fullscreen app.
        Bounds = new Rectangle(screen.X, screen.Y, screen.Width, screen.Height - 1);
    }

    private void Watch()
    {
        if (!ready) return;
        tick++;
        // A window can only follow the pointer while the button is down.
        var dragging = Native.GetAsyncKeyState(1) < 0;
        if (dragging || tick % 6 == 0) SendDesk();
        var at = Cursor.Position;
        if (at != pointer)
        {
            pointer = at;
            var k = Density;
            Post(new { type = "cursor", x = (at.X - screen.X) / k, y = (at.Y - screen.Y) / k });
        }
        if (tick % 60 != 0) return;
        if (Screen.PrimaryScreen!.Bounds != screen) Cover();
        // Clicking the taskbar raises it above other topmost windows.
        Native.SetWindowPos(Handle, new IntPtr(-1), 0, 0, 0, 0, 0x0001 | 0x0002 | 0x0010);
    }

    private double Density => DeviceDpi / 96.0;

    private void SendDesk()
    {
        var k = Density;
        var state = Desk.Read(Handle, screen);
        var message = JsonSerializer.Serialize(new
        {
            type = "desk",
            w = screen.Width / k,
            h = screen.Height / k,
            hidden = state.Hidden,
            bar = state.Bar is { } b ? new { l = b.Left / k, t = b.Top / k, r = b.Right / k, b = b.Bottom / k } : null,
            windows = state.Windows.Select(w => new { id = w.Id, l = w.L / k, t = w.T / k, r = w.R / k, b = w.B / k }),
        }, Json);
        if (message == sent) return;
        sent = message;
        web.CoreWebView2.PostWebMessageAsJson(message);
    }

    private void Post(object message) => web.CoreWebView2.PostWebMessageAsJson(JsonSerializer.Serialize(message, Json));

    public void Play(string name)
    {
        if (ready) _ = web.CoreWebView2.ExecuteScriptAsync($"nekomuPerch.play('{name}')");
    }

    public void HideFromCapture(bool hide) =>
        Native.SetWindowDisplayAffinity(Handle, hide ? Native.ExcludeFromCapture : 0);

    public Task<string> State() => web.CoreWebView2.ExecuteScriptAsync("nekomuPerch.state()");
}
