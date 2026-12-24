# 结束本项目启动的无头浏览器、预览服务和 esbuild 子进程。
# 用法（在项目目录）：powershell -ExecutionPolicy Bypass -File scripts/cleanup.ps1
# 注意：只匹配本项目路径，不会碰你自己的 Edge 窗口。

$ErrorActionPreference = 'SilentlyContinue'
$killed = 0

foreach ($p in Get-CimInstance Win32_Process) {
    $cmd = $p.CommandLine
    if (-not $cmd) { continue }

    $isOurs =
        ($p.Name -eq 'msedge.exe' -and $cmd -like '*kittens-magical-tree\.edge*') -or
        ($p.Name -eq 'esbuild.exe') -or
        ($p.Name -eq 'node.exe' -and $cmd -like '*serve.mjs*')

    if ($isOurs) {
        try {
            Stop-Process -Id $p.ProcessId -Force -ErrorAction Stop
            Write-Host "killed $($p.Name) $($p.ProcessId)"
            $killed++
        } catch {
            Write-Host "skip $($p.ProcessId)"
        }
    }
}

Write-Host "done, $killed process(es) closed."
