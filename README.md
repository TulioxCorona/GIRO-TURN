# Giro

App de Android para cronometrar el cubo de Rubik, hecha para el cubo inteligente GAN 12 ui. Funciona sin cuenta y sin internet.

## Descargar

**[Descargar Giro 0.34 (APK)](https://github.com/TulioxCorona/giro-turn/raw/main/descargas/Giro.apk)**

1. Abre el enlace desde tu teléfono Android (Android 8 o superior).
2. Abre el archivo descargado. Si Android lo pide, permite que tu navegador instale apps desconocidas.
3. Toca Instalar. Las versiones nuevas se instalan encima sin borrar tus tiempos.

- Conexión por Bluetooth con cubos GAN, cubo en 3D con giroscopio y mezcla guiada con flechas.
- Cronómetro con inspección, también sin cubo inteligente (fases con toques, dibujo de la mezcla, tiempos escritos a mano).
- Estadísticas: promedios, análisis por fases (cruz, F2L, OLL, PLL) con consejos, progreso, meta diaria y racha.
- Biblioteca de algoritmos del 3x3 (principiante, OLL y PLL) con animación.
- Entrenadores de OLL y PLL con el cubo (armado guiado, varios algoritmos, modo seguidos), juego para reconocer casos, práctica de cruz con solución óptima y ronda oficial (Ao5).
- Recordatorio diario opcional.
- Grabación en video de la vista del cubo, imagen para compartir tiempos, temas y modo horizontal.

## Compilar

Requiere Node 24, Java 21 y el SDK de Android.

```
npm install
npx vite build
npx cap sync android
cd android && ./gradlew assembleRelease
```

Para firmar el APK, crea `android/keystore.properties` con `storeFile`, `storePassword`, `keyAlias` y `keyPassword`. Ese archivo y la llave no se suben al repositorio.
