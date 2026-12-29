# Minimal static file server for Hold Still solo play (ES modules need http://, not file://).
# For online co-op (Host/Join rooms), use play-multiplayer.cmd or `npm start` instead.
# Usage:  powershell -ExecutionPolicy Bypass -File serve.ps1 [-Port 8081] [-Lan]
#   -Lan listens on all interfaces so phones on the same Wi-Fi can connect
#   (requires an elevated prompt or a one-time `netsh http add urlacl url=http://+:8081/ user=Everyone`).
param(
  [int]$Port = 8081,
  [switch]$Lan
)

$root = [IO.Path]::GetFullPath((Split-Path -Parent $MyInvocation.MyCommand.Path))
$mime = @{
  '.html' = 'text/html; charset=utf-8'
  '.js' = 'text/javascript; charset=utf-8'
  '.css' = 'text/css; charset=utf-8'
  '.json' = 'application/json'
  '.webmanifest' = 'application/manifest+json'
  '.svg' = 'image/svg+xml'
  '.png' = 'image/png'
  '.ico' = 'image/x-icon'
}

$listener = [System.Net.HttpListener]::new()
$prefix = if ($Lan) { "http://+:$Port/" } else { "http://localhost:$Port/" }
$listener.Prefixes.Add($prefix)
try {
  $listener.Start()
} catch {
  Write-Host "Could not listen on $prefix : $($_.Exception.Message)" -ForegroundColor Red
  if ($Lan) { Write-Host "Run as administrator, or: netsh http add urlacl url=http://+:$Port/ user=Everyone" }
  exit 1
}

Write-Host "Hold Still running at http://localhost:$Port/  (Ctrl+C to stop)" -ForegroundColor Cyan
if ($Lan) {
  Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue |
    Where-Object { $_.IPAddress -notlike '127.*' -and $_.IPAddress -notlike '169.254.*' } |
    ForEach-Object { Write-Host "  On your phone: http://$($_.IPAddress):$Port/" }
}

try {
  while ($listener.IsListening) {
    $task = $listener.GetContextAsync()
    while (-not $task.AsyncWaitHandle.WaitOne(250)) { }
    $ctx = $task.GetAwaiter().GetResult()
    $res = $ctx.Response
    try {
      $path = [Uri]::UnescapeDataString($ctx.Request.Url.AbsolutePath)
      if ($path -eq '/') { $path = '/index.html' }
      if ($path -eq '/play' -or $path -eq '/play/') { $path = '/play/index.html' }
      # Root invite links: ?room=CODE → /play/?room=CODE
      if (($path -eq '/index.html') -and $ctx.Request.Url.Query -match '[?&]room=') {
        $res.Redirect('/play/' + $ctx.Request.Url.Query)
        continue
      }
      $file = [IO.Path]::GetFullPath((Join-Path $root $path.TrimStart('/')))
      if ($file.StartsWith($root, [StringComparison]::OrdinalIgnoreCase) -and (Test-Path -LiteralPath $file -PathType Leaf)) {
        $bytes = [IO.File]::ReadAllBytes($file)
        $ext = [IO.Path]::GetExtension($file).ToLowerInvariant()
        $res.ContentType = if ($mime.ContainsKey($ext)) { $mime[$ext] } else { 'application/octet-stream' }
        $res.Headers['Cache-Control'] = 'no-cache'
        $res.ContentLength64 = $bytes.Length
        $res.OutputStream.Write($bytes, 0, $bytes.Length)
      } else {
        $res.StatusCode = 404
      }
    } catch {
      $res.StatusCode = 500
    } finally {
      $res.Close()
    }
  }
} finally {
  $listener.Stop()
}
