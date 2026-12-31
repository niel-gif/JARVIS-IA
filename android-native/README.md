# JARVIS Android nativo

Este módulo é uma implementação Android independente em Kotlin e Jetpack Compose. Não utiliza Capacitor, React, HTML, CSS, JavaScript ou WebView para desenhar a interface.

## Build

Requer JDK 17, Android SDK 35 e Gradle 8.9:

```sh
gradle --no-daemon assembleDebug
```

APK: `app/build/outputs/apk/debug/app-debug.apk`

A interface e os controles são locais/nativos. O chat ainda chama o endpoint remoto de IA em `https://jarvis-ia-guts-cd80.vercel.app/api/chat`, portanto respostas de IA precisam de internet. O projeto ainda está em migração: voz, escuta em segundo plano, preferências, troca real de ícone e o renderizador 3D agora usa OpenGL ES nativo, com núcleo procedural, geometria orbital e partículas. A renderização ainda é uma adaptação nativa e não uma cópia pixel a pixel do renderizador Three.js/WebGL2 do site.

Build verificado após ajuste do AndroidView.

