using System.Windows;
using Microsoft.Web.WebView2.Core;

namespace VeeraParentalControl;

/// <summary>
/// Veera Parental Control for Windows.
/// Loads the exact same email/password login and parental control view as Android.
/// Restricts navigation and media permissions strictly to HTTPS on the configured Veera origin.
/// </summary>
public partial class MainWindow : Window
{
    private static readonly Uri VeeraParentUri =
        new("https://ais-pre-hakhm5zprt2a57ceyg7gzl-994341374433.asia-east1.run.app/?mode=parent");

    public MainWindow()
    {
        InitializeComponent();
        Loaded += OnLoadedAsync;
    }

    private async void OnLoadedAsync(object sender, RoutedEventArgs e)
    {
        await ParentalWebView.EnsureCoreWebView2Async();
        var settings = ParentalWebView.CoreWebView2.Settings;
        settings.IsScriptEnabled = true;
        settings.AreDefaultContextMenusEnabled = false;
        settings.AreDevToolsEnabled = false;

        // Grant media permissions only to the configured HTTPS Veera origin
        ParentalWebView.CoreWebView2.PermissionRequested += (_, args) =>
        {
            if (Uri.TryCreate(args.Uri, UriKind.Absolute, out var reqUri) &&
                reqUri.Scheme == Uri.UriSchemeHttps &&
                string.Equals(reqUri.Host, VeeraParentUri.Host, StringComparison.OrdinalIgnoreCase))
            {
                args.State = CoreWebView2PermissionState.Allow;
            }
            else
            {
                args.State = CoreWebView2PermissionState.Deny;
            }
        };

        // Keep in-app navigation restricted to HTTPS on the configured Veera host
        ParentalWebView.CoreWebView2.NavigationStarting += (_, args) =>
        {
            if (Uri.TryCreate(args.Uri, UriKind.Absolute, out var target))
            {
                var isAllowedScheme = target.Scheme == Uri.UriSchemeHttps;
                var isSameHost = string.Equals(target.Host, VeeraParentUri.Host, StringComparison.OrdinalIgnoreCase);
                if (!isAllowedScheme || !isSameHost)
                {
                    args.Cancel = true;
                }
            }
            else
            {
                args.Cancel = true;
            }
        };

        ParentalWebView.Source = VeeraParentUri;
    }
}
