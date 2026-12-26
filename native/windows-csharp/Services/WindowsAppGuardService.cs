using System.Diagnostics;

namespace VeeraWindows.Services;

/// <summary>
/// Enforces parent-configured Windows app blocks synced from Veera Parental Control.
/// Uses an explicit allow-only blocklist of executable names and never terminates system processes.
/// </summary>
public sealed class WindowsAppGuardService
{
    private readonly HashSet<string> _blockedProcessNames = new(StringComparer.OrdinalIgnoreCase);
    private readonly object _sync = new();

    private static readonly HashSet<string> ProtectedSystemProcesses = new(StringComparer.OrdinalIgnoreCase)
    {
        "explorer", "svchost", "csrss", "winlogon", "lsass", "services", "system", "VeeraWindows"
    };

    public void UpdateBlockedApps(IEnumerable<string> processNames)
    {
        lock (_sync)
        {
            _blockedProcessNames.Clear();
            foreach (var name in processNames)
            {
                var trimmed = name.Trim().Replace(".exe", "", StringComparison.OrdinalIgnoreCase);
                if (!string.IsNullOrEmpty(trimmed) && !ProtectedSystemProcesses.Contains(trimmed))
                {
                    _blockedProcessNames.Add(trimmed);
                }
            }
        }
    }

    public int EnforceOnce()
    {
        string[] snapshot;
        lock (_sync)
        {
            snapshot = _blockedProcessNames.ToArray();
        }

        int closedCount = 0;
        foreach (var procName in snapshot)
        {
            foreach (var process in Process.GetProcessesByName(procName))
            {
                try
                {
                    if (!process.HasExited)
                    {
                        process.CloseMainWindow();
                        closedCount++;
                    }
                }
                catch
                {
                    // Skip processes without access rights
                }
                finally
                {
                    process.Dispose();
                }
            }
        }
        return closedCount;
    }
}
