# SAVRM - Sistema de Acesso Virtual a Recursos de Hardware Movel

Protótipo web local para a disciplina de Sistemas Operativos. A aplicação demonstra, de forma
didática, como o SO intermedeia o acesso à câmara e ao microfone através de permissões, APIs,
chamadas de sistema, drivers, buffers e I/O assíncrono.

## Como executar

1. Abre o terminal nesta pasta.
2. Executa:

```powershell
python -m http.server 8000
```

3. Abre no navegador:

```text
http://127.0.0.1:8000
```

4. Clica em **Iniciar** e aceita a permissão da câmara e do microfone.

## Funcionalidades

- Acesso real à câmara e ao microfone via `navigator.mediaDevices.getUserMedia`.
- Seleção de câmara e microfone quando existe mais de um dispositivo.
- Simulação visual das camadas: aplicação, API/middleware, kernel, drivers e hardware.
- Trace educacional com chamadas como `open`, `ioctl`, `mmap`, `read` e `close`.
- Métricas simuladas de CPU, memória, latência e buffers.
- Medidor de áudio em tempo real.
- Captura de snapshot em PNG.
- Gravação de vídeo com áudio em WebM.

## Ligação aos conceitos de SO

- Gestão de dispositivos e drivers.
- Controlo de permissões e separação entre user space e kernel space.
- Chamadas de sistema e abstração de hardware.
- Gestão de buffers e I/O assíncrono.
- Escalonamento de processos/threads de captura.
- Virtualização de recursos de hardware móvel.

## Observação

O navegador só libera câmara e microfone em páginas seguras. `http://127.0.0.1` e
`http://localhost` são permitidos para desenvolvimento local.
