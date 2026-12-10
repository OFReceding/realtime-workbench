using System;
using System.Diagnostics;
using System.IO;
using System.Text;
using System.Threading;
using System.Windows.Forms;

[assembly: System.Reflection.AssemblyTitle("实时工作台")]
[assembly: System.Reflection.AssemblyProduct("实时工作台")]
[assembly: System.Reflection.AssemblyVersion("1.0.4.0")]

internal static class InterviewAssistantLauncher
{
    private static readonly object LogLock = new object();
    private static StreamWriter _log;

    [STAThread]
    private static int Main(string[] args)
    {
        Application.EnableVisualStyles();

        string root = AppDomain.CurrentDomain.BaseDirectory;
        bool createdNew;
        using (var mutex = new Mutex(true, @"Local\InterviewAssistant.SourceLauncher", out createdNew))
        {
            if (!createdNew)
            {
                TerminateStaleWorkspaceProcesses(root);
                try
                {
                    createdNew = mutex.WaitOne(TimeSpan.FromSeconds(8));
                }
                catch (AbandonedMutexException)
                {
                    createdNew = true;
                }
                if (!createdNew)
                {
                    ShowError("旧版实时工作台未能正常退出。请按 Ctrl+Shift+Esc 结束 electron.exe 后再启动。");
                    return 4;
                }
            }

            string python = Path.Combine(root, ".venv", "Scripts", "python.exe");
            string startScript = Path.Combine(root, "start.py");
            if (!File.Exists(python))
            {
                ShowError("找不到现有虚拟环境：\n" + python);
                return 2;
            }
            if (!File.Exists(startScript))
            {
                ShowError("找不到启动脚本：\n" + startScript);
                return 2;
            }

            string logDirectory = Path.Combine(root, "log");
            Directory.CreateDirectory(logDirectory);
            _log = new StreamWriter(
                new FileStream(
                    Path.Combine(logDirectory, "launcher.log"),
                    FileMode.Append,
                    FileAccess.Write,
                    FileShare.ReadWrite
                ),
                new UTF8Encoding(false)
            );
            _log.AutoFlush = true;

            var startInfo = new ProcessStartInfo
            {
                FileName = python,
                Arguments = Quote(startScript) + BuildArguments(args),
                WorkingDirectory = root,
                UseShellExecute = false,
                CreateNoWindow = true,
                RedirectStandardOutput = true,
                RedirectStandardError = true,
                StandardOutputEncoding = new UTF8Encoding(false),
                StandardErrorEncoding = new UTF8Encoding(false),
            };
            startInfo.EnvironmentVariables["PYTHONUTF8"] = "1";
            startInfo.EnvironmentVariables["PYTHONUNBUFFERED"] = "1";
            startInfo.EnvironmentVariables["IA_HIDE_CONSOLE"] = "1";
            string scriptsPath = Path.Combine(root, ".venv", "Scripts");
            startInfo.EnvironmentVariables["PATH"] =
                scriptsPath + ";" + (startInfo.EnvironmentVariables["PATH"] ?? "");

            AppendLog("[launcher] start " + DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss"));
            using (var process = new Process { StartInfo = startInfo })
            {
                process.OutputDataReceived += (_, eventArgs) => AppendLog(eventArgs.Data);
                process.ErrorDataReceived += (_, eventArgs) => AppendLog(eventArgs.Data);
                try
                {
                    process.Start();
                    process.BeginOutputReadLine();
                    process.BeginErrorReadLine();
                    process.WaitForExit();
                    process.WaitForExit();
                }
                catch (Exception error)
                {
                    AppendLog("[launcher] failed: " + error);
                    ShowError("应用启动失败：\n" + error.Message);
                    return 3;
                }
                AppendLog("[launcher] exit code=" + process.ExitCode);
                return process.ExitCode;
            }
        }
    }

    private static void TerminateStaleWorkspaceProcesses(string root)
    {
        string normalizedRoot = root.TrimEnd('\\') + "\\";
        int currentPid = Process.GetCurrentProcess().Id;
        foreach (string processName in new[] { "electron", "RealtimeWorkbench" })
        {
            foreach (Process process in Process.GetProcessesByName(processName))
            {
                if (process.Id == currentPid)
                {
                    continue;
                }
                try
                {
                    string path = process.MainModule.FileName;
                    if (path.StartsWith(normalizedRoot, StringComparison.OrdinalIgnoreCase))
                    {
                        process.Kill();
                        process.WaitForExit(3000);
                    }
                }
                catch
                {
                    // An elevated or already-exiting process may deny inspection.
                }
                finally
                {
                    process.Dispose();
                }
            }
        }
    }

    private static string BuildArguments(string[] args)
    {
        if (args == null || args.Length == 0)
        {
            return "";
        }
        var builder = new StringBuilder();
        foreach (string argument in args)
        {
            builder.Append(' ');
            builder.Append(Quote(argument));
        }
        return builder.ToString();
    }

    private static string Quote(string value)
    {
        if (String.IsNullOrEmpty(value))
        {
            return "\"\"";
        }
        return "\"" + value.Replace("\"", "\\\"") + "\"";
    }

    private static void AppendLog(string line)
    {
        if (line == null || _log == null)
        {
            return;
        }
        lock (LogLock)
        {
            _log.WriteLine(line);
        }
    }

    private static void ShowError(string message)
    {
        MessageBox.Show(
            message,
            "实时工作台",
            MessageBoxButtons.OK,
            MessageBoxIcon.Error
        );
    }
}
