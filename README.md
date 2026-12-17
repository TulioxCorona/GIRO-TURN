# Giro

App de Android para cronometrar el cubo de Rubik, hecha para el cubo inteligente GAN 12 ui. Funciona sin cuenta y sin internet.

- Conexión por Bluetooth con cubos GAN, cubo en 3D con giroscopio y mezcla guiada con flechas.
- Cronómetro con inspección, también sin cubo inteligente (fases con toques, dibujo de la mezcla, tiempos escritos a mano).
- Estadísticas: promedios, análisis por fases (cruz, F2L, OLL, PLL), progreso, meta diaria y racha.
- Biblioteca de algoritmos del 3x3 (principiante, OLL y PLL) con animación.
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
