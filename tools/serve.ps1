# 개발용 정적 서버 (설치 필요 없음): powershell -ExecutionPolicy Bypass -File tools/serve.ps1
param([int]$Port = 5173)
$root = (Resolve-Path (Join-Path $PSScriptRoot '..\public')).Path
$types = @{ '.html'='text/html; charset=utf-8'; '.js'='text/javascript; charset=utf-8'; '.css'='text/css; charset=utf-8'; '.json'='application/json'; '.png'='image/png'; '.jpg'='image/jpeg'; '.webp'='image/webp'; '.svg'='image/svg+xml' }
$l = New-Object Net.HttpListener
$l.Prefixes.Add("http://localhost:$Port/")
$l.Start()
Write-Host "http://localhost:$Port"
while ($l.IsListening) {
    $c = $l.GetContext()
    try {
        $p = [Uri]::UnescapeDataString($c.Request.Url.AbsolutePath).TrimStart('/')
        if (-not $p) { $p = 'index.html' }
        $f = [IO.Path]::GetFullPath((Join-Path $root $p))
        if ($f.StartsWith($root + '\') -and (Test-Path -LiteralPath $f -PathType Leaf)) {
            $b = [IO.File]::ReadAllBytes($f)
            $t = $types[[IO.Path]::GetExtension($f).ToLower()]
            if (-not $t) { $t = 'application/octet-stream' }
            $c.Response.ContentType = $t
            $c.Response.Headers.Add('Cache-Control', 'no-store')
            $c.Response.OutputStream.Write($b, 0, $b.Length)
        } else { $c.Response.StatusCode = 404 }
    } catch { Write-Host $_ } finally { try { $c.Response.Close() } catch {} }
}
