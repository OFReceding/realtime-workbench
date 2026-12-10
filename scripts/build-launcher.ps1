$ErrorActionPreference = "Stop"

$projectRoot = [System.IO.Path]::GetFullPath((Join-Path $PSScriptRoot ".."))
$compiler = Join-Path $env:WINDIR "Microsoft.NET\Framework64\v4.0.30319\csc.exe"
$source = Join-Path $projectRoot "launcher\InterviewAssistantLauncher.cs"
$icon = Join-Path $projectRoot "desktop\icon.ico"
$output = Join-Path $projectRoot "RealtimeWorkbench.exe"

if (-not (Test-Path -LiteralPath $compiler)) {
    throw "找不到 .NET Framework C# 编译器：$compiler"
}
if (-not (Test-Path -LiteralPath $source)) {
    throw "找不到启动器源码：$source"
}
if (-not (Test-Path -LiteralPath $icon)) {
    throw "找不到启动器图标：$icon"
}

& $compiler `
    /nologo `
    /target:winexe `
    /platform:x64 `
    /codepage:65001 `
    /optimize+ `
    "/win32icon:$icon" `
    "/out:$output" `
    /reference:System.Windows.Forms.dll `
    $source

if ($LASTEXITCODE -ne 0) {
    throw "启动器编译失败，退出码：$LASTEXITCODE"
}

Write-Host "已生成 $output"
