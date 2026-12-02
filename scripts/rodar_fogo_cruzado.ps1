# Atalho: pergunta e-mail e senha do Fogo Cruzado, baixa os tiroteios e monta o site.
# A senha fica escondida ao digitar e só existe na memória enquanto o script roda.
# Uso (na pasta do projeto):  powershell -ExecutionPolicy Bypass -File scripts\rodar_fogo_cruzado.ps1

$raiz = Split-Path -Parent $PSScriptRoot
Set-Location $raiz

Write-Host ""
Write-Host "=== Download dos tiroteios (Instituto Fogo Cruzado) ===" -ForegroundColor Yellow
$email = Read-Host "Digite o e-mail do seu cadastro no Fogo Cruzado e aperte Enter"
$seg = Read-Host "Digite a senha (ela não aparece na tela) e aperte Enter" -AsSecureString
$bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($seg)

try {
    $env:FOGO_EMAIL = $email.Trim()
    $env:FOGO_SENHA = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr)
    Write-Host ""
    Write-Host "Baixando... (uma linha por mês; pode levar alguns minutos)" -ForegroundColor Cyan
    py -3.12 scripts/03_fogo_cruzado.py
    if ($LASTEXITCODE -eq 0) {
        Write-Host ""
        Write-Host "Atualizando os dados do site..." -ForegroundColor Cyan
        py -3.12 scripts/09_montar_site.py
        Write-Host ""
        Write-Host "TUDO PRONTO. Pode avisar no chat: terminou." -ForegroundColor Green
    } else {
        Write-Host ""
        Write-Host "Deu erro no download. Pode avisar no chat: deu erro." -ForegroundColor Red
    }
}
finally {
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr)
    Remove-Item Env:FOGO_SENHA -ErrorAction SilentlyContinue
    Remove-Item Env:FOGO_EMAIL -ErrorAction SilentlyContinue
}
