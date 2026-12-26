using Microsoft.UI.Xaml;
using VeeraWindows.Services;

namespace VeeraWindows;

public sealed partial class MainWindow : Window
{
    private const string VeeraServerUrl =
        "https://ais-pre-hakhm5zprt2a57ceyg7gzl-994341374433.asia-east1.run.app";
    private const string DefaultDeviceId = "kid-arav";

    private readonly VeeraSecureClient _client = new(VeeraServerUrl);
    private readonly CancellationTokenSource _cts = new();

    public MainWindow()
    {
        this.InitializeComponent();
        this.Closed += (_, _) =>
        {
            _cts.Cancel();
            _client.Dispose();
        };
        _ = ConnectLiveAsync();
    }

    private async Task ConnectLiveAsync()
    {
        try
        {
            await _client.ConnectWebSocketAsync(_ =>
            {
                DispatcherQueue.TryEnqueue(() =>
                {
                    ConnectionStatusText.Text = "Connected securely via encrypted WebSocket.";
                });
            }, _cts.Token);
        }
        catch (Exception ex)
        {
            ConnectionStatusText.Text = $"Offline: {ex.Message}";
        }
    }

    private async void OnLockClick(object sender, RoutedEventArgs e)
    {
        await _client.SetDeviceLockAsync(DefaultDeviceId, true);
        ResultText.Text = "Locked Arav's device remotely.";
    }

    private async void OnPauseClick(object sender, RoutedEventArgs e)
    {
        await _client.PauseDeviceAsync(DefaultDeviceId, 30);
        ResultText.Text = "Paused non-essential apps for 30 minutes.";
    }

    private async void OnUnlockClick(object sender, RoutedEventArgs e)
    {
        await _client.SetDeviceLockAsync(DefaultDeviceId, false);
        ResultText.Text = "Unlocked Arav's device.";
    }

    private async void OnAiBriefingClick(object sender, RoutedEventArgs e)
    {
        ResultText.Text = "Generating AI family safety briefing...";
        try
        {
            var json = await _client.RequestAiBriefingAsync(DefaultDeviceId);
            ResultText.Text = json;
        }
        catch (Exception ex)
        {
            ResultText.Text = $"AI briefing error: {ex.Message}";
        }
    }

    private async void OnScanRiskClick(object sender, RoutedEventArgs e)
    {
        var input = ScanInputBox.Text?.Trim();
        if (string.IsNullOrEmpty(input))
        {
            ResultText.Text = "Enter a message or link to scan first.";
            return;
        }
        ResultText.Text = "Scanning content for safety risks...";
        try
        {
            var json = await _client.ScanMessageRiskAsync(DefaultDeviceId, input);
            ResultText.Text = json;
        }
        catch (Exception ex)
        {
            ResultText.Text = $"AI scan error: {ex.Message}";
        }
    }
}
