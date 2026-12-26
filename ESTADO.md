# Estado de Drones de Combate · 25 de diciembre de 2026

**Vive en `Desktop\drones`** (antes `Desktop\maquinas`; se renombró el 15-ago
porque ya no comparte carpeta con ningún otro juego).

## El juego cambió de naturaleza (15-ago): ahora ES de drones, y de guerra

Joan pidió "completa todo hasta D3" y las cuatro fases del PLAN-GUERRA.md
quedaron construidas EN UN DÍA:

| Fase | Qué | Estado |
|---|---|---|
| D0 | Las misiones arrancan EN el dron; el garaje abre por el dron | ✅ verificado |
| D1 | Campo grande: 2,4 / 4,8 / 7,2 km, selector en 🌍 · la escala de las máquinas NO cambia | ✅ verificado a 4,8 km |
| D2 | **Duelo 1v1 por internet**: sala con código (como el mando), primero a 3 derribos | ✅ un duelo REAL de 3–0 entre dos pestañas, por el Supabase de verdad |
| D3 | **Guerra por territorios**: AZUL vs ROJO, 23 ciudades, pestaña ⚔️ Guerra | ✅ cliente listo; **falta que Joan aplique `guerra.sql`** (2 min, abajo) |

**El único paso pendiente de D3 es de Joan:** Supabase → SQL Editor → pegar
`guerra.sql` → Run. Hasta entonces la pestaña Guerra espera con un aviso
honesto; el juego no se rompe. El SQL es idempotente y sigue la regla de la
casa: RLS en todo, el cliente NO puede escribir el marcador (lo lleva un
trigger), y conquistar exige ventaja de 5 (la histéresis evita que una ciudad
cambie de manos con cada partida). Facciones FICTICIAS a propósito.

Cómo se probó el duelo sin dos computadores: dos pestañas del mismo navegador,
`DRONES.dueloCrear()` en una, `DRONES.dueloUnir(código)` en la otra, y
`DRONES.dueloEstado()` en ambas. La trampa de esa prueba: la pestaña oculta no
corre su bucle, así que su respawn no avanza hasta dispararle `simN()` — en
juego real no pasa. Y `rumbo()` es BRÚJULA: yaw=(180−g)°; para apuntar a un
punto: `g = 180 − atan2(dx,dz)·180/π` (costó 13 tiros errados descubrirlo).

---

# Estado anterior · 6 de agosto de 2026

Documento para retomar sin releer el historial. Lo que está hecho, lo que falta,
y las trampas que ya costaron tiempo una vez.

**En línea:** https://joanhispanista-star.github.io/simulador-de-guerra/
**Publicar:** `git push` desde `Desktop\drones`. Nada más.

---

## La revisión adversaria de D0–D3 (15-ago) — 33 defectos, 16 arreglados

Seis lentes en paralelo revisaron el código nuevo y cada hallazgo pasó por un
verificador que intentaba REFUTARLO leyendo el código. Sobrevivieron 33. Los
que introdujeron D0–D3 quedaron arreglados; el resto está listado abajo.

**Del duelo (todos eran míos):**
- `duelo.active` se encendía ANTES de construir el mundo. Si fallaba la
  descarga de teselas, el jugador volvía al menú con el duelo encendido: la
  misión siguiente lo teletransportaba a una esquina, el marcador se pintaba
  encima del objetivo y sus victorias dejaban de sumar en la guerra el resto
  de la sesión. Ahora `startRealMission` DEVUELVE si logró arrancar.
- Un segundo `hola` reiniciaba la partida a 0–0 y recargaba el mundo. Pasaba
  con solo caerse el wifi un segundo (supabase-js reemite `SUBSCRIBED` al
  reconectar), con doble clic, o si un tercero tecleaba los mismos 4 dígitos.
- Los mensajes de red actuaban con la simulación parada: te derribaban DENTRO
  del menú de pausa y el reloj de reaparición no corría. Ahora en duelo **no
  hay pausa** (el rival sigue ahí) y `pum`/`tiro` exigen `playing && !paused`.
- `dueloFin` no cerraba nada: el perdedor reaparecía 3 s después de perder.
  Ahora hay pantalla de resultado propia (⚔️ DUELO GANADO / PERDIDO).
- `dueloColocar` movía tu posición pero no la MALLA del blindado ni el puesto
  de mando: el chasis se quedaba dibujado en el centro del mapa y nacías con
  el enlace medido desde el sitio equivocado.
- Reiniciar desde la pausa no cerraba la sala y dejaba el juego congelado
  durante la descarga (`paused` seguía en true).

**Del campo grande:**
- `SIG_RANGE` estaba clavado en 280 u: en un campo de 7,2 km el enlace moría a
  1,3 km y el 90 % del mapa era inalcanzable — y en duelo los dos nacían fuera
  de alcance, sin poder disparar. Ahora escala con el campo (medido: a 1,6 km
  quedan 4 barras donde antes no había ninguna).
- El despliegue entero (enemigos, chatarra, extracción, puntos de recon) usaba
  radios absolutos: mapa gigante y toda la guerra apiñada en el kilómetro del
  centro. Ahora escalan con `escCampo()`, que vale exactamente 1 a 2,4 km.
- La rejilla de colisiones se cacheaba mirando solo CUÁNTOS obstáculos hay: al
  cambiar de tamaño de campo seguía usando la del mundo viejo y las colisiones
  desaparecían en media ciudad. Se invalida en `clearTerrain`.

**Del pivote a drones** (arrancar en el aire dejó al chasis aparcado, y medio
juego seguía mirándolo a él):
- El escuadrón aliado escoltaba al tanque vacío mientras tú volabas lejos.
- La zona de extracción solo contaba si llegaba el tanque.
- El radar se centraba en el tanque: volabas a un kilómetro y no salías en tu
  propio minimapa. Ahora los tres usan `activeUnitPos()`.

**De la guerra:** los partes de los 9 mapas de montaña y de "tu zona" los
rechazaba la llave foránea y **se perdían en silencio**. Se quitó la foránea y
el trigger ABRE el territorio la primera vez que alguien pelea ahí.

### Lo que queda sin arreglar (de otras sesiones, no de D0–D3)

Verificados y reales, anotados para quien siga: el UGV arranca flotando 2,6 m
(el `+0.5` son unidades, no metros); volver al tanque con F deja el dron
activo y congelado en el aire recargando batería; la mancha térmica sobrevive
entre misiones; el techo del dron cuelga de la cumbre del mapa en vez del
suelo que tiene debajo; y `computeGunnery` barre 420 u fijas.

## Lo que se hizo en esta sesión

Se partió de un juego que vivía suelto en una carpeta sin git y que en Bogotá
mostraba media ciudad. Ahora:

| Área | Estado |
|---|---|
| Ciudad real | 2.855 de 2.936 edificios (antes 1.500 de 2.936) |
| Techos | textura de losa, trastos de azotea, **tejados a dos aguas** y pretiles |
| Árboles | 3.100 con color propio, y arbolado de avenida |
| Calles | acera, asfalto y línea central discontinua; esquinas resueltas |
| Suelo | 0,59 m/píxel (antes 2,34 — el PC recibía calidad de móvil) |
| Horizonte | 21,6 km alrededor, con los cerros orientales |
| Máquinas | escala real: UGV 2,4 m, dron 0,9 m, perro robot 0,9 m |
| Modelos | ensamblador que fusiona piezas: ~100 piezas → 5 llamadas de dibujo |
| Armas | ametralladora con **trazadoras** de verdad (1 de cada 5) |
| Enemigos | **perros robot** con rifle y trote diagonal real |
| Vuelo | modo **FÁCIL** por defecto: sueltas y se para, mantiene altura |
| Cámara del dron | **gimbal** que baja solo al subir |
| Sonido | todo sintetizado; motor, rotores y viento continuos |
| **Modo foto** | `P`: congela, esconde el HUD, cámara libre, guarda a 2× |
| App de Windows | instalable, 2 MB, **abre sin internet** |
| **Copia del progreso** | ⬇ guardar / ⬆ restaurar en un archivo `.json` (14-ago) |
| **Teja de barro** | textura propia con canales de 16 cm y relieve (14-ago) |
| **Sombras** | siguen a la máquina y se afinan: 1,25 m → 0,33 m por punto (14-ago) |
| **Alero y cumbrera** | el tejado vuela 42 cm y remata en su hilera (14-ago) |
| **Chimeneas** | ~1.400, a caballo del caballete, instanciadas (14-ago) |
| **Losa de concreto** | de 0,46–0,56 de albedo a 0,30–0,40: ya no sale blanca |
| **Vuelo del dron** | inercia de giro, banqueo, horizonte que se inclina, FOV con la marcha, respiración en vuelo (14-ago) |
| **Batería** | 20 minutos de vuelo (eran 55 s) — decisión de Joan, 15-ago |
| **Misiones** | ciudades ×3 (24 enemigos con torretas y jammers), montañas ×2 |
| **Perros robot aliados** | garaje → Compañeros: ×2 veterano o Jauría ×4 élite; escoltan por tierra, ráfagas de 3 |
| **Plan de guerra** | `PLAN-GUERRA.md`: campo grande, duelo 1v1, guerra por territorios — fases con tiempos |

## El vuelo del dron: qué se pulió y cómo se prueba

Cinco cosas, todas de sensación — la física de FÁCIL/ACRO no cambió:

1. **Inercia de giro.** El yaw arrancaba y paraba EN SECO en el mismo cuadro;
   ahora la velocidad de giro persigue a la palanca (~⅓ s de rampa).
2. **Banqueo.** Girar inclina el aparato hacia el giro. Antes rotaba tieso,
   como una peonza.
3. **El horizonte se inclina** (FPV): la cámara toma el 60 % del roll del
   aparato. Un horizonte perfectamente recto en un giro se lee como "cámara
   en un raíl".
4. **La velocidad se ve:** el FOV se abre de 60° a 68° con la marcha.
5. **Respiración de vuelo:** meceo de centímetros y cabeceo de décimas de
   grado, más con viento. SOLO en el mesh — `drone.pos`, la física y el
   kamikaze no se enteran.

Probarlo sin teclado: `DRONES.palanca({yaw:1, pitch:0.6})` + `DRONES.simN(50)`
y mirar `DRONES.vuelo()` (yawVel, roll, fov, camRoll). `palanca(null)` devuelve
los controles. Verificado: rampa 1,1→2,6 rad/s en ⅓ s; girando a la derecha
roll +0,40 y camRoll −0,23; a fondo vel 5,75 u/s y FOV 68,0.

**La batería quedó en 20 minutos** (Joan, 15-ago) y las misiones se alargaron
a juego: ciudades con 24 enemigos (tanques, torretas, drones, perros y
jammers), montañas al doble. El redespliegue sigue sin recargar.

**Los perros robot aliados** reutilizan el cuerpo, la marcha y la ráfaga del
enemigo (en azul): dos perros que caminan distinto se notaría más que dos del
mismo color. El anillo de escolta va en UNIDADES (1,9 u ≈ 10 m) — el primer
intento lo puso a 7 creyendo metros y escoltaban a 36 m, invisibles a escala
real. `DRONES.pantalla(x,y,z)` dice en qué píxel cae un punto del mundo: es lo
que permitió fotografiarlos sin adivinar el encuadre.

## El error que hacía que los techos se vieran "lisos"

`computeVertexNormals` **suma** la normal de cada cara que toca un vértice. Los
tejados a dos aguas y los pretiles se dibujaban duplicando cada triángulo con la
vuelta al revés dentro de la misma malla, para poder verlos por dentro al volar
bajo. Las dos vueltas dan normales opuestas: **se anulan exactas y el vértice
queda con normal (0,0,0)**. Con normal cero `dot(N,luz)` es cero — el sol
sencillamente no llegaba a esas superficies. Quedaban iluminadas solo por la luz
ambiente: planas, sin cara clara y cara oscura, sin sombra propia. Justo lo
contrario de para lo que se pusieron.

No se veía como un fallo, se veía como una decisión de estilo. Comprobado con
three fuera del navegador: doble vuelta → `(0,0,0)`; una sola → `(0,1,0)`.

Ahora las dos caras las pone el **material** (`side: DoubleSide`), que es donde
va eso. Y `DRONES.normales()` lo vigila: en las mallas de la ciudad tiene que
salir `normalesEnCero: 0`. Si sale otra cosa, mira `deEsasConArea` — si es 0,
son triángulos degenerados (sin superficie) y no importan.

## El progreso: qué se resolvió y qué no

El progreso **sigue viviendo en `localStorage`**, y `localStorage` no viaja: se
borra al limpiar los datos del navegador, no lo ve otro navegador y no cruza de
un computador a otro. Lo que cambió el 14 de agosto es que **ya no es
irrecuperable**: en el menú, abajo, hay **⬇ Guardar copia** y **⬆ Restaurar
copia**. El archivo se llama `drones-progreso-AAAA-MM-DD.json` y lleva dentro
las misiones completadas, las mejores marcas, el garaje, la hora/clima y el
volumen.

El texto del menú ahora **lo dice**: "Tu progreso se guarda solo en este
navegador y en este equipo… se pierde". Antes decía "Guarda tu progreso en este
navegador", que sonaba a promesa.

**Lo que NO se hizo, a propósito:** sincronizar solo, sin que el jugador haga
nada. Eso pide cuenta y servidor, y Drones es independiente y **abre sin
internet** — no vale la pena romper eso por guardar diez misiones. Si algún día
se quiere, el formato ya está preparado: la copia lleva `juego` y `formato`, y
el importador rechaza lo que no reconoce en vez de dejar la partida a medias.

## "Techos quemados": medido, y NO era eso

Se midió con `DRONES.quemado()` sobre La Candelaria a mediodía, incluso mirando
en vertical con el cuadro lleno de techos: **0,00 % de píxeles quemados**, y el
percentil 99 en 206 de 255. **No hay nada pegado al blanco.** Tocar la exposición
habría oscurecido la ciudad entera para arreglar algo que no estaba roto.

Lo que sí pasa es que los techos de losa son muy **claros y de poco contraste**:
`colorTecho` los devuelve en torno a 0,47–0,56 de albedo, y un hormigón viejo de
Bogotá está más cerca de 0,30. Eso ya es gusto, no defecto — decisión de Joan.

## Los cuatro números que deciden cómo se ve la ciudad

Están todos juntos a propósito: son de gusto, se tocan en un segundo y no hay
que entender nada del motor para moverlos.

| Dónde | Qué es | Ahora |
|---|---|---|
| `ALERO_M` | cuánto vuela el tejado sobre el muro | 0,42 m |
| `losa()` | albedo del concreto visto desde arriba | 0,30–0,40 |
| `colorTecho` → `r<0.72` | cuántas casas con faldón llevan teja | 72 % |
| `ruidoCuadra(...) < 0.62` | cuántos tejados llevan chimenea | 62 % |

## Lo que falta, por orden de lo que yo haría

1. **La losa, ¿aún más oscura?** Se bajó de 0,46–0,56 a 0,30–0,40 y la ciudad
   dejó de ser un mar de sábanas, pero en picado sigue clara. Un concreto viejo
   de verdad está en 0,22–0,30. Es un número, y es gusto tuyo.
2. **Ventana en el hastial.** El triángulo del remate está liso; en La
   Candelaria casi todos tienen su ventanuco. Es la última cosa que se nota al
   pasar a ras de tejado.
3. **Microsoft Store** (19 USD una vez, la firma Microsoft, sin advertencia de
   SmartScreen). PWABuilder toma lo que ya hay. Solo cuando el juego esté más
   terminado.

## Decisión pendiente, y es de Joan

La raíz de `joanhispanista-star.github.io` enlaza a `/joan-te-presta/crm.html`,
el panel de Tu Garantía. Quien tenga el enlace del juego puede recortar la URL y
llegar. Pide clave, pero está publicado. **No se tocó porque es su página de
negocio.**


## 18-ago: el reescalado estaba a medias, y se notaba en veinte sitios

Joan reportó tres cosas: **"cosas negras volando"**, **"el vuelo del dron no es
tan realista"** y **"cuando activo la mirada es muy sensible y no apunta bien o
se mueve mucho"**. Las tres resultaron ser **la misma causa**.

Cuando se arreglaron las máquinas gigantes (1 unidad = 5,22 m), se reescalaron
**las mallas del tanque, el dron y el perro — y nada más**. Todo lo demás siguió
suponiendo que una unidad era un metro. Medido en vivo, esto es lo que quedaba:

| Cosa | Estaba en | Es de verdad |
|---|---|---|
| Escombros de explosión | 7,8 m y casi negros | 1,3 m |
| Impulso de la onda sobre esos escombros | 240 m/s, subían 250 m | 19 m/s, 13 m |
| Giro de los escombros | **17.400 rad/s** (46 vueltas por CUADRO) | 11 rad/s |
| Humo de explosión | 67 m, gris casi negro | 9,6 m, gris cálido |
| Gravedad del mundo físico | 22 u/s² = **11,7 g** | 9,81·M |
| Colisionador del UGV | 24 m de largo | 2,4 m |
| Bola de fuego de un obús de 90 mm | 161 m de diámetro | 11 m |
| Radio letal de un barril | 57 m | 8 m |
| Huella de la suspensión | 22 × 15 m | 2,4 × 1,24 m |
| Ojo del sensor de la IA | mástil de 10,4 m | 1,15 m |
| Velocímetro del HUD | dividía por 5,22 (108 km/h → "21") | correcto |
| Lluvia | gotas de 3,1 m a 313 m/s | 16 cm a 9 m/s |
| Sombra al atardecer | despegada hasta 17 m | 1 m |
| Zancada del perro | 83% deslizamiento | sin deslizar |

**La regla que salió de aquí, y que está escrita al principio del archivo:**
todo lo que tenga un tamaño físico se escribe **en metros y se multiplica por
M**. Lo único que va en unidades crudas son las coordenadas del mundo.

### El vuelo

No era falta de efectos: era que **la inclinación no causaba nada**. El dron
frenaba a 3,9 g estando plano (0,2° de inclinación), y un cuadricóptero no tiene
frenos — lo único que puede hacer es inclinar el disco de los rotores. Ahora
`θ = atan(a/g)` y la aceleración está topada a `g·tan(35°)`, así que postura y
movimiento no pueden volver a contradecirse.

| | Antes | Ahora | Un dron real |
|---|---|---|---|
| Aceleración | 16,8 g | 0,68 g | 0,5–0,8 g |
| Frena de 108 km/h en | 0,8 s y 5 m | 5,8 s y 66 m | 4–6 s, 45–75 m |
| Inclinación al frenar | 0,2° | 35° | 25–35° |

La cámara "FPV" además **no era FPV**: estaba 3,6 m detrás de un aparato de
0,9 m, con un brazo elástico que filtraba toda la vibración. Ahora va en el
morro (8 cm), sin suavizado, con gran angular de 95° y vibración de motores a
47–61 Hz. En ACRO el cabeceo del aparato entra en la mirada; en fácil manda el
gimbal, para no endurecer el modo fácil que Joan pidió.

### La mirada

| Giras la cabeza | Antes | Ahora |
|---|---|---|
| 10° | 219 °/s | 3,4 °/s |
| 20° | 544 °/s | 17,9 °/s |
| 45° | 1497 °/s | 60 °/s (tope) |

Y **la deriva con la cabeza quieta pasó de 4,6 °/s a cero**. Cuatro causas, no
una: la zona muerta (1,15°) era menor que el ruido del sensor; la pose de cabeza
entraba sin filtrar; al yaw en radianes se le sumaba un número sin unidades del
iris que ganaba a la cabeza (y por el reflejo vestíbulo-ocular RESTABA, así que
la torreta arrancaba al revés); y el centrado tomaba **una** muestra a ciegas a
los 1,6 s sin comprobar siquiera que hubiera un rostro. Ahora: filtro "un euro",
zona muerta de 3° con histéresis, curva cuadrática con tope, los ojos fuera del
integrador de giro, centrado por mediana de 20 muestras y recentrado automático.
Y el parpadeo ya no pega el tirón vertical (el `||0.01` solo saltaba con el cero
exacto; al parpadear el divisor valía 0,0015).

### Herramientas de medida nuevas (con `?dbg`)

- `DRONES.aire()` — qué hay volando y **de qué tamaño en metros**. Es la que
  habría cazado esto en su día.
- `DRONES.curvaMirada()` — la tabla entera de grados de cabeza → °/s de torreta.
- `DRONES.tiro(n, metros)` — cuántos disparos aciertan y dónde mueren los que no.
- `DRONES.medidas()` **ya no miente**: medía la caja del sprite térmico y decía
  "UGV de 4,00 × 4,00 × 4,04 m" de un UGV de 2,4 m. Ahora mide solo mallas.

### Los tres cabos sueltos, ya cerrados

**Las escalas normalizaban una medida que no era la suya.** `ESC_UGV` decía "el
casco mide 4,2 u" cuando el modelo entero mide **7,07**, y `ESC_DRON` decía
"1,9 u de envergadura" cuando el dron mide **3,29**. Por eso las dos máquinas
salían 1,7 veces más grandes de lo que su propio comentario prometía. Los
denominadores ahora salen de medir con `DRONES.medidas()`, no de suponer:

| | Antes | Ahora |
|---|---|---|
| UGV (ancho × alto × largo) | 2,48 × 2,36 × 4,04 m | **1,84 × 1,75 × 3,00 m** |
| Dron | 1,56 × 0,51 × 1,55 m | **1,00 × 0,33 × 1,00 m** |
| Torreta (alto) | 1,46 m | **2,50 m**, como decía el comentario |

Con ellas se ajustaron el colisionador físico del UGV, la huella de la
suspensión y la posición de la cámara del morro (20 cm, no 42).

**Y `DRONES.tiro()` ya adelanta el tiro** (punto de intercepción por iteración
del tiempo de vuelo) y dispara siempre al MISMO blanco, dándole la vida entre
disparos. Con eso da la cifra que importa, que no es el porcentaje de acierto
sino **si el motor registra los tiros que sí pasan por encima del blanco**:

    50 m … 1500 m → pasaron dentro del radio: 19 · registrados: 19 · EXACTO

Tres cosas que costaron una hora de diagnóstico falso y conviene no repetir:
- **El contador medía la distancia a un cadáver.** El blanco moría al tercer
  tiro y los siguientes salían "a 66 metros"; parecía un 30% de acierto.
- **La propia herramienta de puntería tenía el signo del cabeceo invertido** y
  medía desde `player.pos` con un "+1 −2" en unidades. Los tiros caían nueve
  metros largos y la culpa parecía del motor.
- **La torreta seguía girando al disparar.** Con 0,75 s de espera, un blanco a
  la espalda daba la escalera 246 → 238 → 224 → … → 1 m. Ahora espera 3 s.


## 21-ago: el garaje pasa a ingeniería, y el juego explica

**El vehículo ya no son puntos: son kilos y kilovatios.** Cada pieza tiene masa
en kg, potencia en kW y energía en kWh o litros, y la punta, el arranque, la
autonomía y a qué distancia te oyen SALEN de ahí en vez de estar escritos a
mano. Las ecuaciones están en `ING` y el cálculo entero en `ficha(l)`, un solo
sitio del que beben el garaje, el HUD técnico y las explicaciones.

    P_rueda = ½·ρ·CdA·v³ + Crr·m·g·v        (punta, resuelta por bisección)
    a = mín( P/(m·v) , μ·g )                (arranque: potencia o agarre)
    autonomía = energía al eje / consumo medio

Lo que sale de montar cosas distintas, medido en el propio juego:

| | masa | punta | 0→X | autonomía | ruido |
|---|---|---|---|---|---|
| Eléctrico ligero | 356 kg | 60 km/h | 1,6 s | 39 min | 58 dB |
| Eléctrico blindado | 1.129 kg | 32 km/h | 2,0 s | 37 min | 62 dB |
| Diésel de patrulla | 866 kg | 30 km/h | 10,7 s | **16 h 7 min** | 78 dB |

Esa tabla ES el juego técnico: el eléctrico corre y no se oye pero dura una
mañana corta; el diésel es lento y ruidoso y dura el día entero. Y si el tren y
la fuente no casan (motor eléctrico con depósito de gasóleo) el vehículo no
anda y se dice por qué.

**Tres formas de explicar**, y una regla que las une: *nunca se inventa un
número*. Todo se lee del estado real o de la ficha.
- **¿POR QUÉ?** (tecla P o botón): explica lo que pasa AHORA, eligiendo el tema
  por urgencia. Pausa a propósito — leer mientras te disparan no es leer.
- **Ficha técnica por pieza** en el garaje: qué es un kWh traducido a *tus*
  minutos con *tu* consumo.
- **Modo técnico** (tecla T): el HUD pasa a instrumentos —
  `POT 0.7/7 kW · MASA 866 kg · GASÓLEO 40 L · RESTAN 967 min · T.MOTOR 90 °C`.

**Y dos modelos de movimiento nuevos**, porque lo que había era el del
cuadricóptero aplicado a cosas que no lo son:
- **Cascos** (lancha y submarino): empuje solo por el eje, y **sin arrancada no
  hay gobierno** — medido, 0 °/s con la máquina parada. Resistencia cuadrática,
  así que la punta sale sola: 72 km/h la lancha y 10,7 el sumergible. Y no
  frenan: 110 m de parada.
- **Ala fija**: el gas da EMPUJE, no velocidad. `dV/dt = (T−D)/m − g·sen γ`.
  Medido: 193 km/h a todo gas, 57 trepando y 165 picando.

### Trampas nuevas
- **El rendimiento se aplica UNA vez.** Multiplicarlo también en el consumo dio
  50 horas de autonomía a un diésel de 40 litros. `kWhEje` ya es energía al eje
  y `kW` es potencia al eje: el consumo NO se vuelve a multiplicar.
- **"0 a 30" no sirve si la punta es 30**: se acerca asintóticamente y sale «no
  llega», que es cierto e inútil. Se mide contra el 90% de su propia punta.


## 22-ago: la Historia documentada, Medio Oriente y el enjambre

**Pestaña 📜 Historia**: diez épocas de 1849 a hoy, con la regla de siempre —
nada inventado, hechos con fecha y sistemas con nombre (Kettering Bug, Queen
Bee, Firebee, Mole Cricket 19, Predator, TB2, Magura, fibra óptica, Telaraña).
Donde especula (el enjambre de Taiwán) dice HIPOTÉTICO en grande. Siete épocas
llevan misión jugable que **equipa sola el aparato de su tiempo** (Vietnam =
recon desarmado; Ucrania = FPV de fibra sobre la Avdíivka real; el enjambre =
ala fija contra 14 aparatos aéreos en Taroko). Verificadas jugando: Vietnam
completa (3 fotos → MISIÓN CUMPLIDA), la Becá con sus 6 baterías, el enjambre
con sus 22.

**Medio Oriente, con la línea de siempre**: geografía real + contexto
DOCUMENTADO + bandos ficticios. Se añadieron las zonas atadas a hitos
históricos de la guerra de drones — **Valle de la Becá** (1982, 259 m de
desnivel medidos) y **Mosul** (2016-17, primera guerra urbana de drones) — y
**Taipéi** (159 m) para el escenario futurista. NO se hizo un escenario de la
guerra actual con sus bandos reales: la regla del proyecto es que la guerra
jugable es ficticia, y la actualidad se cuenta en la Historia con texto.
**Bab el-Mandeb se sondeó y no tiene batimetría** (SIN DATOS): la época del
mar Rojo se cuenta, no se vuela, y la ficha lo dice.

### Trampas nuevas
- `misionFija` en un mapa se salta la campaña y la ficha de la zona: es para
  las misiones de época, donde la época manda.
- Al probar clics de interfaz con el juego corriendo: **cerrar la pantalla de
  resultado antes**, y no romper el bucle de espera en `playing===true` si la
  misión ANTERIOR sigue viva — dos lecturas falsas vinieron de ahí.


## 22-ago (2ª tanda): solo computador, documentales animados, Irán

**Solo computador** (decisión de Joan): puerta a pantalla completa en móvil
(puntero grueso + pantalla angosta + sin puntero fino — NO user agent, que
miente con tablets y portátiles táctiles). El arranque SIGUE debajo de la
puerta porque los botones del mando-celular se conectan durante el arranque:
cortarlo mataría la única función móvil legítima, ser el MANDO. El botón de la
puerta lleva directo al flujo de unirse con código. Verificado emulando móvil.

**🎬 Documentales animados** en las 11 épocas de la Historia. Decisión de
fondo: NO se incrusta metraje real de guerra (muertes reales como contenido de
juego, no; enlaces externos se pudren; el juego abre sin internet). Son
animaciones PROPIAS de sala de mando — siluetas, radares, rótulos con los
hechos documentados — sobre un motor mínimo: escena = lista de beats, beat =
{dur, cap, draw(g,t,W,H)}, y una docena de primitivas (DZ.*) para que añadir
la época del año que viene sea escribir datos. `DRONES.docuPrueba()` dibuja
cada beat a dos tiempos y compara: 26 beats, 22 animan, 4 estáticos a
propósito (tarjetas de precio y cierres).
⚠ Trampa: rAF NO corre en paneles ocultos — el reproductor parece congelado si
se mide así; docuPrueba() existe para eso.

**Irán**: época «2025 · los doce días» — documentada (guerra de junio 2025,
FPV de contrabando desactivando defensas desde dentro, alto el fuego el día
doce), con la nota explícita de que el juego documenta hasta inicios de 2026 y
NO afirma qué pasa hoy. Zona nueva: **Montes Alborz** (917 m de desnivel
medidos, sondeado con DRONES.sonda). Misión de época: fibra óptica contra
defensas y jammers, bandos ficticios como siempre. 22 chinchetas ya.

## 22-ago (3ª tanda): pulido con auditoría · 41 defectos hallados, 14 cerrados

Una revisión adversaria de cinco lentes (escala, código nuevo, ciclo de vida,
honestidad, jugabilidad) con verificación independiente encontró **41 defectos
reales**. Se cerraron los 14 más graves, todos **medidos antes y después**:

**Los cinco que este archivo ya daba por pendientes** (sección «Lo que queda
sin arreglar»), ahora cerrados:
- **El UGV flotaba 2,6 m al desplegar.** El `+0.5` iba en unidades y el origen
  del modelo está en las orugas. Medido: 2,61 m → 0,10 m (lo que queda es la
  suspensión).
- **La tecla F dejaba un dron zombi Y daba batería infinita.** Volver al tanque
  no lo recogía: seguía `active`, congelado (updateDrone solo corre en modo
  dron) y la recarga «en tierra» lo llenaba al 100 % en 25 s. Ahora REGRESA al
  blindado y la recarga exige `!drone.active`. Verificado: `state().dPos` pasa
  a null.
- **El techo del dron colgaba de la cumbre del mapa**, así que el número del
  garaje era mentira sobre el valle. Ahora se mide desde el suelo que tienes
  debajo y BAJA como mucho a 12 m/s, que era la razón por la que se puso la
  cumbre (cruzar de un pico a un valle no te arrastra). Verificado: 150 u de
  techo = 150 u sobre el suelo, exacto.
- **El telémetro barría 420 u FIJAS** (no crecía con el campo) con paso de
  10,4 m. Ahora el alcance sigue al enlace y afina a 1 m con los mismos pasos.
  Verificado contra un muro real: el terreno salta a los 12 m y lo clava; el
  viejo habría dicho 10,4.
- **La mancha térmica sobrevivía entre misiones.** `heatSprites.length=0`
  soltaba el registro y las mallas que SOBREVIVEN (el dron se reusa si es del
  mismo aparato) se quedaban con la mancha encendida y fuera del alcance de
  setSensor. Verificado con `DRONES.manchas()`: con IR 10 encendidas, en la
  misión siguiente 0.

**Los tres graves que encontró la auditoría:**
- **El mapamundi se quedaba EN BLANCO desde la segunda vez que se abría 🌍** —
  o sea, la campaña sin mapa. `cv.width=PX` borra el bitmap aunque el valor no
  cambie, y estaba ANTES del `if(mundoPintado) return`. Verificado: 72,9 de
  medio y 3.562 colores en la 1ª, 2ª y 3ª visita (antes: 0,0 y 1 color).
- **El dron del jugador NO tenía caja de impacto.** Como toda misión arranca EN
  el dron, se jugaba entero siendo inmortal: el auditor midió 227 proyectiles
  enemigos y CERO daño. `drone.hp=60` no lo restaba nadie. Ahora hay
  `damageDrone()` y derribarlo te devuelve al blindado. Verificado: 60 → 48 →
  36 → 24 → 12 → derribado.
- **La lancha y el submarino se aceleraban solos marcha atrás hasta NaN.** La
  resistencia usaba el MÓDULO de la velocidad, así que yendo de culo empujaba
  más hacia atrás (du/dt = +k·u²). Ahora va con signo sobre la proa.

**Escala, otra vez** (la causa raíz que ya mordió veinte veces el 18-ago):
- **El viento entraba crudo**: en lluvia soplaba a 44,3 m/s = 160 km/h en vez
  de 9. De ahí salían 4,5 g laterales en ACRO y 24 m/s² de empuje sobre una
  lancha cuya punta son 20. La línea de al lado (la caída de la gota) sí se
  había corregido: esta se saltó por un pelo.
- **Los drones enemigos volaban a 244 km/h** y los compañeros a **319**, contra
  los 108 km/h del cuadricóptero que pilotas — el mismo aparato. En el enjambre
  no se podía ni huir ni interceptar.

**Y tres de interfaz:** la tecla **P** estaba atada a DOS funciones a la vez
(modo foto y el panel ¿POR QUÉ?, que se muda a **U**); al perder el foco de la
ventana las teclas y el ratón se quedaban PEGADOS (nadie manda el keyup fuera
de la ventana); y `duelo.saludado` no se reiniciaba nunca, así que el segundo
duelo de la sesión se colgaba en «Conectando…» para siempre.

### Herramientas nuevas (con `?dbg`)
- `DRONES.boca()` — la BOCA del cañón, de donde sale el telémetro, con
  `bajoTierra`. Faltaba: `barrelY` suena a esto pero mide un BARRIL explosivo,
  y depurando el telémetro mandó la investigación por el camino falso una hora.
- `DRONES.manchas()` — prueba de regresión del borrón térmico: con el sensor en
  EO, `encendidas` tiene que dar 0 SIEMPRE.
- `droneInfo()` añade `hp` y `activo`; `sys().gunRange` ya no redondea a entero
  (escondía la precisión de 1 m que acaba de ganar el telémetro).

### ⚠ Un defecto que NO se arregló, a propósito
La auditoría tiene razón en que `resetPlay` saca las mallas de la escena y
**nunca las libera**: hay fuga de GPU misión tras misión. Pero el arreglo obvio
—`disposeGroup()` sobre enemigos y aliados— **rompe el juego**: `buildVehicle`,
`buildDrone` y `buildPerro` arman sus mallas con `geo()`, que es una CACHÉ
COMPARTIDA por nombre (`GEO[clave] ||= hacer()`). Liberar la malla de UN enemigo
libera la geometría de TODOS —incluida la del jugador— y deja la entrada muerta
en la caché para siempre. Se llegó a escribir y se revirtió tras comprobarlo.
El arreglo bueno pasa por distinguir lo cacheado de lo propio.

### Los 27 defectos que quedan en la lista
Confirmados y sin tocar, por si la siguiente sesión quiere seguir: el garaje
pasado de presupuesto tras una misión de época (y con el aparato de otra
época); «▶ Siguiente» tras una misión de época mete en la misión 1 de la
campaña; una misión de época conquista la zona saltándose su guarnición; la
puerta «solo computador» se abre entera con el botón del mando; el rendimiento
del tren se aplica DOS veces en la punta (29 km/h cuando la reductora da 45);
el puesto de mando es un mástil de 36,5 m (y el enlace mide la línea de vista
desde ahí); la copia de seguridad no lleva la campaña y aun así dice «Progreso
restaurado»; el presupuesto del garaje no impide nada; el menú de pausa deja
motores y rotores sonando congelados; la Guerra promete que las victorias
previas «contarán» y se pierden; el cañón de riel avisa de un castigo que nunca
se aplica; el blindaje compuesto promete 2× y da 1,62×; la firma térmica de la
ficha es adorno; la pestaña de Controles sigue enseñando a jugar en el móvil
después de bloquearlo; el Duelo se queda en «Conectando…» sin error; el aviso
de kamikaze lista 3 de 5 aparatos; la cámara del UGV se mete en la montaña; en
el dron el ratón no controla nada pero el cartel promete que sí; pierdes la
misión porque matan a un UGV aparcado que no ves ni oyes; `docuPrueba()` da por
estático un beat que sí anima; el polvo de las orugas exige 56 km/h que ningún
vehículo alcanza; la designación láser agarra a 157 m; `maxAlt` está en metros
en el catálogo pero se suma en unidades; y el alcance de la campaña solo se
respeta en las chinchetas, no en la lista de zonas.


## 23-ago: el acro de verdad, y la Escuela de vuelo

**El vuelo llegó a nivel de simulador serio.** El análisis encontró que lo que
se llamaba ACRO era MODO ÁNGULO (palanca pide inclinación, tope 60°) — eso en
un simulador serio se llama sport. El acro real es **MODO RATE** y ahora lo es:

- la palanca pide **grados por segundo** (540 °/s con expo 0,65, medido exacto)
- la actitud vive en un **cuaternión** y se integra libre: flips, loops y vuelo
  invertido (Euler tiene bloqueo de cardán justo donde el acro vive)
- el gas empuja **por el eje del aparato**: invertido y con gas te clavas —
  medido: invertido sin gas cae 8,4 m/s; CON gas, 27 m. La lección uno.
- motor lag τ≈55 ms, resistencia cuadrática (punta ~150 km/h emerge, no se
  escribe), y al soltar la palanca el GIRO para pero el ángulo se queda
- la cámara FPV en acro sale entera del cuaternión (invertido se ve invertido)

Y tres físicas que faltaban, en TODOS los modos:
- **sag de batería**: curva 100%→1,00 · 50%→0,93 · 15%→0,74 (era un escalón
  100%→30% al 4%); gestionar batería ya es parte de pilotar
- **viento racheado** (`vientoAhora()`): rachas 1,0→2,2 sobre media 1,6 medido
  con lluvia; dos senos de frecuencias sin múltiplos comunes + deriva de rumbo
- **efecto suelo** bajo 1,5 m: el colchón que hace flotar el aterrizaje

**🎓 Escuela de vuelo** (pestaña nueva): 6 misiones de pilotaje puro, sin
enemigos — estacionario con viento, puertas, aterrizaje de precisión (<1,5
m/s, con rebote pedagógico si llegas duro), primer rate, circuito FPV con
viento, y puertas grandes de ala fija. Con **horizonte artificial** y **visor
de palancas** en pantalla (también en modo técnico). Las 4 primeras verificadas
jugando hasta MISIÓN CUMPLIDA.

### Trampas nuevas
- El modo rate se ENTRA nivelado (quat desde el yaw actual) y se SALE poniendo
  pitch/roll a cero: heredar actitud entre modos aparece de espaldas.
- La cámara en acro fija `camera.up` desde el cuaternión y lo RESTAURA a
  (0,1,0) después: las demás cámaras cuentan con el arriba del mundo.
- En las pruebas del estacionario el dron de prueba SE VA con el viento (es la
  gracia de la misión): sujetarlo re-teletransportando, no esperar quieto.


## 28-ago: el peso, las cargas explosivas y el crono

**El peso es física, no un modificador.** La relación empuje/peso (TWR) se
calcula de la masa del aparato + su carga, y de ella cuelgan el techo de
inclinación (acos(1/TWR)), la trepada, las tasas de giro (√ de la razón de
masas), el gasto de batería (∝ peso^1,5) y el hundimiento si TWR<1. Medido:

| | TWR | trepa |
|---|---|---|
| FPV limpio | 2,20 | 12 m/s |
| Carguero + antitanque (7,5 kg) | 1,32 | 3,3 m/s |
| FPV + antitanque | 0,59 | **se hunde 43 m: NO vuela** |

Eso último obligó a añadir el **hexacóptero carguero** (4,5 kg, tipo «Baba
Yagá»): la física exigía el aparato que el frente inventó por la misma razón.

**Ranura nueva en el garaje: la carga del FPV** — granadas ×4 (0,5 kg),
carga hueca kamikaze (1,2 kg) y antitanque pesada (3 kg), con masas reales.
- **La granada HEREDA tu velocidad al soltarla**: no cae donde estás, cae
  donde ibas. Probado: soltando quieto sobre tanques en movimiento, 0 bajas
  (¡el tanque se mueve durante la caída!); con adelanto, caen. dmg 90 porque
  cae al techo, que es el punto débil — con 45 la misión salía imposible
  (2 impactos × 3 tanques > 4 granadas).
- **El kamikaze detona con la carga montada** (hueca 150/3 m, pesada 240/6 m)
  y **lo que la espoleta tocó recibe el impacto entero**: la espoleta dispara
  a 4 m y la hueca solo dañaba a 3 — detonaba SOBRE el blanco sin hacerle
  nada. Pasó en la prueba; quedó escrito en el código.

**Crono con récord** en los circuitos de aros: arranca en el PRIMER aro (como
las carreras FPV), en vivo en el HUD, récord por misión en `store.cronos`,
y la ficha lo enseña («⏱ Récord: 0.80 s — bájalo»). Verificado: 2,67 → 0,80.

**Tres misiones tácticas** en la Escuela (7-9): Granadas en altura (adelantar
con el vuelo), El kamikaze (objetivo: jammer escoltado, fibra + carga hueca,
en rate — verificada hasta MISIÓN CUMPLIDA), y El ladrillo con hélices (el
circuito cronometrado con 7,5 kg: siente el peso).

### Trampas nuevas
- `mTot` se usa en el gasto de batería, que está ARRIBA en updateDrone: la
  masa se declara antes que la batería o revienta el arranque.
- En el cañón, el picado kamikaze choca con las lomas antes de llegar: el
  ataque se planea desde lejos y alineado, no desde encima (es la gracia).
- Los tanques SE MUEVEN mientras la granada cae: las pruebas automáticas
  deben adelantar el tiro midiendo el rumbo, o dan 0 bajas y parecen bug.


## 28-ago (2ª tanda): «el vuelo no es controlable» — dos causas reales, y el piloto facial

Joan reportó controles confusos y vuelo ingobernable. La auditoría encontró
DOS fallos de verdad, ninguno donde se esperaba:

1. **El clima de la escuela se quedaba pegado.** La lección del estacionario
   pone lluvia (con rachas) para enseñar el viento y nadie la quitaba: desde
   ese momento TODAS las misiones tenían viento invisible empujando el dron.
   Arreglo: resetPlay restaura TOD/WX desde store.env. Verificado: lluvia en
   la escuela → despejado en la misión siguiente.
2. **La cámara se miraba los pies.** El gimbal automático bajaba hasta −66°
   con la altura (pensado para observar), así que avanzando a 100 km/h veías
   el suelo. Regla nueva: en MARCHA, horizonte (−5°/−9°); quieto en altura,
   cae para observar. La marcha manda. Verificado: −11° quieto, −7° en marcha.

Además: **tarjeta de controles** 9 s al desplegar el dron (W/S/A/D · ESPACIO/
SHIFT · R/Q · B · C · F) — «no son claros» es un fallo tan real como cualquiera.

**🧑‍✈️ PILOTO FACIAL** (diseño de Joan, botón en la botonera): los ojos quietos
mirando la pantalla, la CABEZA es la palanca — lados = girar, mirar ABAJO =
avanzar (el gesto del FPV: morro abajo = acelerar), ARRIBA = retroceder;
ESPACIO/SHIFT suben y bajan, el beso 💋 dispara, G recentra. Reusa TODO el
saneamiento de la mirada (One Euro, zona muerta 3°, curva cuadrática, tope a
17°) — sin eso el ruido de la cámara pilotaría el dron. El teclado SUMA (se
puede corregir con W/S/A/D sin apagar nada), y el apuntado de torreta cede
cuando la cabeza pilota. Verificado con `DRONES.caraPrueba(yaw,pitch)`:
abajo 10° → palanca +0,25 · arriba → −0,25 · derecha → gira · 2° → 0. En
vuelo: 16,7 m avanzados solo con la cabeza.

### Trampa nueva
- Cualquier ajuste "temporal" de globales de entorno (WX/TOD) que haga una
  misión especial DEBE restaurarse en resetPlay, no confiar en que el jugador
  pase por el menú de clima.


## 28-ago (3ª tanda): el cero facial se GANA, no se supone

Joan: «tengo la cara derecha y el dron se va hacia un lado». Causa: el cero se
tomaba EN EL INSTANTE de encender el modo — si la cabeza estaba 4° girada
(mirando el botón que acababa de pulsar), ese sesgo quedaba de base. Y el
recentrado automático que existía era el del apuntado de torreta, que se apaga
justo cuando la cabeza pilota.

**El ritual de centrado** (`CFA` + `centradoFacialPaso`): no pilota hasta que
la cabeza esté QUIETA (26 lecturas ≈1,2 s con menos de 2,5° de excursión — si
te mueves, reinicia) y el cero es la MEDIANA de la ventana quieta. Un visor en
el centro de la pantalla muestra TU cabeza como un punto sobre una diana con
anillo de progreso: ves lo que la cámara lee y cuándo estás centrado. SIEMPRE
se pasa por el ritual al encender (también si la cámara ya estaba encendida
por la torreta: aquel cero era de otra cosa). G lo repite cuando quieras. Y en
vuelo, 2 s con la palanca en cero deslizan la base a tu postura real: el sesgo
residual se disuelve solo.

Verificado sin cámara con `DRONES.centradoPrueba(sesgo,ruido,n)` y
`DRONES.caraLee(yaw,pitch)` (lee la palanca SIN resetear la base — caraPrueba
la resetea y no sirve para esto):
- sesgo 6° + ruido 1° → centra en 26 lecturas, base 5,95°
- la postura natural de Joan tras centrar → palanca 0,0 (la queja, muerta)
- girar 20° desde SU cero → palanca 1,0 · barbilla 10° abajo → 0,25
- ruido de 4° (moviéndose) → NO completa nunca, la base no se toca


## 28-ago (4ª tanda): el trinquete facial, botones por modo, y el dron real

**La cara seguía descentrada, y la causa era MI arreglo anterior.** El
recentrado en reposo absorbía tu POSTURA cuando la palanca estaba en cero —
un trinquete: si compensabas el sesgo girando la cabeza, tu compensación se
volvía el nuevo cero y quedabas atrapado girado (el reporte exacto de Joan).
El absorbedor nuevo trabaja al revés: absorbe el DESVÍO PEQUEÑO SOSTENIDO
(1-8° casi constantes durante ~12 s — nadie ordena 6° fijos medio minuto: es
el encuadre que se movió). Verificado: sesgo de 6° que aparece tras centrar →
palanca 0 en 15 s sola; una orden real de 20° NO se absorbe (0,57 constante).
Más: **H = espejo** (hay cámaras que entregan el video invertido), zona muerta
de yaw a 4°, el **visor queda en pantalla en vuelo** (mini-diana abajo: la
deriva se VE cuando empieza), y **clic en la diana = recentrar**.

**Botones por modo** (reporte de Joan): MIRADA apunta la TORRETA — fuera del
modo dron; PILOTO FACIAL vuela el DRON — fuera del modo UGV. Verificado en
ambos sentidos.

**El dron más real**: pod de cámara FPV inclinado con lente, antena de video
de látigo, GPS sobre el bastidor — y **las palas se difuminan con el régimen**
(pasado el 45% de gas las palas se esconden y el disco de giro se carga:
opacidad 0,05+0,30·gas). Es el detalle que más «video de dron» da a la imagen.

**El viento, estudiado**: gradiente de capa límite (55% a ras del suelo, 100%
desde ~60 m — medido en vivo: 0,85 abajo vs 1,35 arriba) y turbulencia
mecánica bajo 12 m cuando pasas rápido. Abajo se está más tranquilo, y
aterrizar se planea ahí: media lección de vuelo real.

### Trampas nuevas
- Las misiones ARRANCAN en el dron: una prueba que quiera medir "modo UGV"
  tiene que llamar a toggleDrone explícitamente, no suponer el modo inicial.
- setEnv ANTES de start no sirve: resetPlay restaura el clima del jugador
  (ese es el arreglo de la 2ª tanda). El clima de prueba se pone DESPUÉS.


## 28-ago (5ª tanda): «el cabeceo casi no se lee» — definición y fusión con la nariz

Joan: girar la cabeza hacia adelante casi no se lee. Tres causas, tres arreglos:

1. **La cámara pedía 320×240.** La definición de la cámara ES la definición de
   los landmarks, y el cabeceo es la señal más débil de las tres. Ahora
   640×480: cuatro veces más píxeles, mismo costo (el modelo reescala él).
2. **El pitch de la matriz facial se refuerza con LA NARIZ**: la posición de
   la punta de la nariz respecto a la línea de los ojos se mueve mucho con la
   barbilla (proyección simple), y normalizada por la distancia interocular es
   inmune a acercarse o alejarse. Fusión 0,45·matriz + 1,30·nariz, filtro
   un-euro ENCIMA de la mezcla, cero absorbido por el ritual. (Corre en el
   camino de cámara real: verificado el cableado, no la cámara.)
3. **Cada eje con su recorrido**: la barbilla cómoda da 10-12°, no 17. El
   cabeceo ahora: 2° muerta, 10° a fondo. Medido: 10° → 0,98 de palanca
   (antes 0,25 — cuatro veces menos). El giro sigue 4°/17°.

La diana también pinta el cabeceo con ganancia doble: el punto BAJA visible.


## 28-ago (tandas 5-6): la gran pasada de realismo — 47 agentes auditando

Joan pidió que gráficos y experiencia se sientan reales para FORMAR pilotos de
los tres dominios, con presupuesto abierto. Una auditoría de 47 agentes en 6
lentes (imagen, fpv, tierra, mar, sonido, operador) dejó 29 hallazgos
verificados; se implementaron los 20 de mejor realismo-por-línea:

**Imagen**: NUBES en el shader del cielo (fbm 4 octavas, cobertura por clima:
llovía bajo cielo azul limpio), ESTRELLAS de noche (hash, titilan), el suelo
de biomas con grano real (repeat 240 en vez de 40: la baldosa pasó de 60 m a
10 m — el suelo ES la pantalla del piloto de UGV) + bumpMap, y LA LLUVIA MOJA
(roughness dinámica: asfalto 0,93→0,35, terreno, edificios).

**FPV**: OSD de controladora (voltaje 6S con sag real, RSSI, crono, ANGL/ACRO,
avisos parpadeando), vídeo que ROMPE en franjas al caer la señal, pitidos de
batería (30%/15%), grano; `forzarSenal()` y `osdInfo()` para probarlo.

**Tierra**: el polvo en metros (nacía a 8,3 m detrás y 1,6 de alto — faltaban
los ×M — y pedía 56 km/h; ahora desde 9 km/h y el giro neutral levanta),
CHOCAR FRENA (speed×0,35 + sacudida + sonido — antes el colisionador empujaba
en silencio), lluvia resta 25% de agarre y apaga el polvo, cámara de
conducción con temblor.

**Mar**: OLAS con normales ANALÍTICAS (la ola es función conocida: su normal
es su derivada — computeVertexNormals costaba 4-5 ms, así 0,6), el casco
flota sobre LA ola visible (proa/popa muestreadas), ESTELA de espuma + SPRAY,
agua DoubleSide, y BAJO EL AGUA LA NIEBLA ES AGUA (FogExp2 azul denso ~35 m
al sumergir la cámara; antes se veía el mapa entero nítido) + chapoteo.

**Sonido**: viento AERODINÁMICO (sube con la velocidad del dron), bocina de
STALL del ala fija (2 graznidos/s), la lancha y el submarino suenan a MOTOR
(no a cuadricóptero; sumergido se ahoga), chapoteo al cruzar la superficie.

**Operador**: FAILSAFE = RTH (sin enlace y sin fibra, el dron ignora palancas
y vuelve solo a casa — verificado: 209→151 m en 10 s; antes quedaba un 12% de
autoridad, que enseña lo contrario de la realidad) y GEOVALLA que avisa con
bip antes del límite.

### Trampas nuevas
- El RTH giraba AL REVÉS la primera vez: en modo fácil `drone.yaw -= yawVel`
  (la trampa de signos de la casa) — dr_yaw positivo DECRECE el ángulo. Todo
  piloto automático nuevo debe probarse midiendo si la distancia BAJA.
- computeVertexNormals cada cuadro es veneno: si la superficie es analítica,
  la normal se escribe con la derivada en el mismo bucle.

### Pendiente del plan de la auditoría (no entró hoy)
huellas de orugas, distorsión de barril FPV, ríos con envMap, ARM/despegue,
checklist prevuelo de escuela, replay del récord, drones enemigos audibles.


## 28-ago (7ª tanda): el salto de imagen — IBL, acabado de cámara y huellas

Joan pidió gráficos «un 50% mejores». Tres piezas, con métrica objetiva:

1. **El cielo ilumina el mundo (IBL)**: `scene.environment` con un PMREM
   generado DEL PROPIO CIELO (regenerado solo al cambiar clima/hora, ~10 ms
   una vez). Los metales dejaron de reflejar negro, los ríos dejaron de ser
   brea, el atardecer baña el mundo de naranja él solo. La hemisférica baja a
   ×0,6 SIEMPRE en applyEnvironment cuando hay entorno (no solo al regenerar:
   mojar materiales también pasa por ahí y duplicaba el ambiente).
2. **Acabado de cámara** (una pasada de GPU en el composer): viñeta, grano
   fino que respira, aberración cromática leve en bordes, curva S y +8% de
   saturación. La diferencia entre «render» y «imagen de cámara».
3. **Huellas de orugas**: InstancedMesh de 700 parches en anillo — el rastro
   persiste (como en tierra real), todo el rastro es UNA llamada de dibujo, y
   en lluvia se encharca a ratos. Es la herramienta del instructor para
   revisar la trazada.

**Medido** (fotoPrueba, tonos distintos en la imagen): día 74→98 (+32%), mar
107 (el agua reflejando el cielo), noche 42 de brillo con estrellas, lluvia
83 con nubes y suelo mojado. Lógica: 2,2-4,5 ms. 294 huellas tras 10 s de
conducción.

### Trampa nueva
- El PMREM comparte el MATERIAL del cielo (dos mallas, un material): si el
  shader del cielo cambia, el entorno cambia gratis — pero un error de
  compilación en ese shader ahora mata TAMBIÉN la iluminación. Probar noche
  y lluvia tras cualquier cambio del shader.


## 1 y 2-oct-2026: comparación con 61 simuladores y la tanda que salió de ella

**El plan** está en `PLAN-COMPARATIVO.md` (86 agentes: investigación web de Liftoff,
Velocidrone, DJI, Zephyr, RealFlight, VBS4… y 70 brechas verificadas en el código).

**Hecho y medido** (todo con `?dbg`, que ahora va MUDO — ver trampas):
- **Emisora RC / mando** por Gamepad API: asistente de 6 pasos (detecta TAER/AETR y
  ejes invertidos por movimiento), mando de consola Modo 2 en un clic, gas analógico
  (`inp.throttle`), rates con la fórmula EXACTA de Betaflight (perfil BF 670 °/s,
  ½ palanca 185), uptilt y lente elegibles, zona muerta. Panel 🎮 EMISORA.
- **Tres modos**: FÁCIL (GPS) → ÁNGULO (55°, se nivela, NO frena) → ACRO. B solo en
  multirrotor (con la lancha la B la hacía volar como un cuadricóptero).
- **Choques reales**: forma real de cada edificio (caja girada en ruinas, polígono
  OSM; el círculo chocaba a 30 m de una pared), azoteas posables, suelo a la altura
  del tren (0,13 m medido, era 1,2 m), hélices al 25 % por golpe, a 9 m/s se pierde
  el dron, modo «sin daño», X = reintentar / modo tortuga.
- **Escuela reparada y a escala**: Reintentar/Siguiente hacían startMission(-1)
  (TypeError); e3 era imposible. Aros de 3,5 m (2,5 en e5, 4 en t3, 8 en el ala) a
  3-5 m del suelo y ~20 m entre sí (eran de 22 m, a 40-105 m de altura); cuentan al
  CRUZAR el plano, por dentro y en su sentido; rozar = +2 s. **Nota 0-100 y medallas**
  (bronce 60 / plata 80 / oro 92), candado suave por bronce, récords `@v2`, bitácora
  de minutos por modo (solo en movimiento). Lección nueva **e7 «Se va el vídeo»**.
- **Repetición** (Y): 90 s a 30 Hz en anillo Float32Array, ±4×, cámara elegible; al
  salir restaura todo. **Fantasma del récord** en `drones_fantasmas_v1` (clave aparte).
- **Vista PILOTO** (C): el ojo del operador junto al puesto, FOV 50, «FUERA DE VISTA».
- **Enlace**: antenas en metros (el mástil medía 31 m), cada edificio en medio ×0,55
  (piso 0,2), el aviso dice por qué (edificio / relieve / distancia / agua). Rescate
  con histéresis que sube a 40 m y nivela.
- **Naval**: el giro del dron ya no gobierna cascos (la lancha giraba parada); timón
  con chorro (golpe de máquina = gira sin arrancada; atrás gobierna al revés),
  varada que deja salir marcha atrás, telemetría en nudos y sonda; el casco se bota
  en el agua más cercana y se opera desde ahí (en la misión 10 nacía sobre la isla);
  el submarino no sale del agua y se pilota por módem acústico (señal 0,2).

### Revisión adversaria antes de publicar (2-oct): 21 defectos confirmados, todos arreglados y medidos
- **El alabeo de ÁNGULO/ACRO estaba invertido** (palanca a la derecha → −10,9 m a la
  izquierda) y la **malla de FÁCIL se inclinaba hacia fuera** del giro. Ahora, medido
  con el rumbo FIJADO (`rumbo(180)`): los tres modos van a la derecha y la malla baja
  la derecha (`DRONES.malla()`). La lancha escora hacia dentro y el ala gira bien.
- Reloj de golpes que no volvía con la misión, choques repetidos en duelo, asistente
  que copiaba el disparo al modo, mapa de la emisora aplicado a otro mando (gas NaN),
  mando quieto que anulaba el teclado (ahora cede a los 4 s), repetición que congelaba
  la pausa o se deslizaba por los huecos, aterrizaje sobre el mar a 6 m/s, timón sin
  autoridad marcha atrás, ala fija con el gas y el elevador cruzados en la emisora,
  cortes de la e7 que se esquivaban con C, fantasma a velocidad equivocada.

### Trampa nueva (la más cara del día)
- **Una medición de sentido sin fijar el rumbo no vale.** El 1-oct "comprobé" que el
  alabeo acro coincidía con el fácil comparando desplazamientos con rumbo libre y
  velocidad residual: coincidió por casualidad. Fijar `rumbo(180)` (yaw 0: derecha =
  −X, adelante = +Z), dejar que la velocidad muera (200 cuadros en fácil) y medir.

### Trampas nuevas
- **`?dbg` NO SUENA** (guardia `MUDO_PRUEBAS` en `despertar`). El 1-oct el juego sonó
  en el computador de Joan durante una prueba. Cerrar la pestaña al acabar.
- **`DRONES.render()` sin argumento APAGA el render** (`render:(on)=>RENDER_ON=!!on`).
- Ya existía una rama de cámara acro (0,44 rad fija); la mía quedó detrás, muerta, y
  la prueba de uptilt «pasaba» porque 25° = 0,44 rad. Probar con un valor DISTINTO
  del de fábrica (10° y 40°).
- No meter código entre `if(...) minY=` y su `else`: el `else` se cuelga del if nuevo.
- En la misión 10 las pruebas navales deben fijar el loadout (`setLoadout`) y recordar
  que persiste entre pruebas.


## 3-oct-2026: viento honesto y estación del instructor

- **Viento con rumbo por misión** (FNV-1a del id: el mismo cada vez que se repite;
  antes soplaba siempre hacia el mismo lado) y **arrastre sobre el aire relativo**
  en ÁNGULO/ACRO (antes el viento era una aceleración y el arrastre frenaba contra el
  suelo). Medido con 8 m/s: la deriva sube 2,9 → 5,9 m/s en 5 s; la punta no cambia.
  El ala fija va con la masa de aire entera (×1,0, antes ×0,6). Flecha de viento en
  el OSD. `VIENTO_INST` se borra en resetPlay (la trampa del viento pegado).
- **🎓 INSTRUCTOR** (panel nuevo): viento (velocidad, de dónde viene, rachas,
  turbulencia), una ráfaga ya, y FALLAS: motor (cuadri al 45 % y girando: se hunde
  5 m en 2 s; hexa al 83 %: aguanta), GPS (FÁCIL pasa a ATTI: deriva 6,2 m/s frente a
  1,2 con GPS; el rescate sin GPS solo aterriza), brújula, vídeo, enlace, celda
  (−2,6 V y vacía al doble). «Avisar» desmarcado = falla sin aviso.
- **Anillo de vórtice** en los modos físicos: bajar en vertical a más de 4 m/s y dar
  gas → empuje −45 % y bamboleo; el OSD dice «VÓRTICE: AVANZA».
- **VUELVE YA** en el OSD: la batería apenas alcanza para volver (con 25 % de
  margen). Con 20 min de batería y mapas de 2,4 km solo salta con carga pesada lejos
  o una celda dañada — es honesto que sea raro.
- **Parada segura del UGV** sin enlace.

### Trampa nueva
- Estado de un modo que no se recalcula en otro (drone.vrs solo vive en los modos
  físicos): reiniciarlo al desplegar y al salir del modo, o se arrastra de una prueba
  a otra y da avisos falsos.


## 14-nov-2026: ametralladora, ratón, tanques naturales y una misión 1 que se entiende

Pedido de Joan (3-oct, cerrado el 14-nov): «el control del dron está muy difícil, la
misión 1 no es clara, los tanques disparan balas muy grandes, que sea ametralladora,
usar el ratón, los tanques se movían como locos».

- **Ametralladora en vez de cañón** (jugador, enemigos y aliados). El "cañón" tiraba
  esferas de 2 m de diámetro con munición infinita. Ahora el arma principal es una
  estación remota: 7,62 mm (750 cartuchos), 12,7 mm (400) o lanzagranadas de 40 mm
  (96). Munición contada (se repone parado junto al MÁSTIL del puesto, que está a
  37 m de la salida), el cañón se calienta (17 s de gatillo = bloqueo de 2,5 s; una
  ráfaga de 8 tiros se enfría en 1,5 s), vainas, y el modelo ya no lleva el cañón
  grande. Clic derecho = mira (FOV 60 → 22); el misil pasa a la E.
- **Blindados enemigos con orugas de verdad**: 18 km/h de crucero y 10 en combate
  (eran 32 de golpe), aceleran en ~3 s, giran 34 °/s y con más de 60° de error giran
  parados, se quedan a ~200 m disparando en vez de embestir, e histéresis de parada.
- **El dron se pilota con el ratón**: con el ratón tomado, mover a los lados gira
  (200 px = 25°), arriba/abajo inclina la cámara, W/S avanza y A/D se desplaza de
  lado. El ratón se toma en el clic de Desplegar. Sensibilidad e invertir Y en EMISORA.
  Con teclado el giro bajó de 150 a 100 °/s.
- **Misión 1 con instructor**. La causa real de «no es clara»: TODAS las misiones
  arrancan en el dron (decisión de Joan, 15-ago) y la 1 decía «prueba del UGV». Ahora
  el instructor enseña en ese orden (dron → F → conducir → disparar) con una flecha al
  enemigo más cercano, y el briefing explica los dos vehículos.

### Trampas nuevas
- Antes de escribir un tutorial o un texto de misión: **mirar en qué vehículo arranca**
  (`deployMission` acaba con `toggleDrone()`). El primer instructor solo hablaba del
  blindado y no habría aparecido nunca.
- Un límite que nunca salta no es un límite: el calor se enfriaba (14 %/s) más rápido
  de lo que el gatillo lo calentaba (9 %/s). Medir el caso extremo, no solo el normal.
- `IS_TOUCH` arranca en true si el equipo declara pantalla táctil y pasa a false con el
  primer movimiento real de ratón: en las pruebas hay que despachar un `mousemove`.
- Heredocs largos con comillas revientan en Git Bash: parches a archivo .py.

## 14-nov-2026 (2ª tanda): pasada de gráficos — escala, ruinas y suelo

Pedido de Joan: «sigue puliendo los gráficos». Trabajo directo, sin agentes. Se miraron
tres vistas (dron sobre el desierto, blindado en persecución, ciudad en ruinas) y se
arregló lo que se VEÍA mal, no lo que se suponía.

- **Tres defectos de escala míos** (un factor `*M*4` heredado): las huellas de oruga
  medían más que el vehículo, el polvo nacía 6 m detrás y el fogonazo de la
  ametralladora era una bola de 1,6 m. Ahora: huella de 30 × 66 cm cada ~45 cm (solapan,
  rastro continuo), polvo en la zaga, fogonazo de 14-28 cm según el arma.
- **El OSD del dron pisaba el HUD** (GPS sobre el nombre, RSSI sobre las barras, ALT
  sobre los botones). Anclas nuevas en `dibujarOSD` (`oxI, oxB, oxD, oxR, oyT`).
- **La tarjeta «Controles del dron» tapaba los objetivos** los primeros 9 s de cada
  misión (todas arrancan en el dron). Ahora se coloca debajo de `#objText`.
- **Ruinas que parecen ruinas**: eran cajas lisas de un color. Textura propia
  `hacerTexturaRuina()` (8×8 ventanas distintas: vidrio, reventada con hollín, tapiada;
  grietas y chorreones), UV por ventana ENTERA y con desfase por edificio, azotea
  aparte, 18 cascotes al pie de cada una (UNA malla instanciada) y el terreno
  oscurecido y sin color alrededor (ceniza), pintado en los vértices tras `buildProps`.
- **Terreno**: manchas de tono de 60-150 m (`macro`) y `esparcirSuelo()` — piedras y
  matorrales instanciados por bioma, dos llamadas de dibujo.
- Fachadas (ciudad real y ruinas) con `anisotropy=8`: de refilón se emborronaban.

Llamadas de dibujo medidas con `D.dibujo()` al arrancar cada misión (0-9):
127, 142, 168, 159, 252, 76, 229, 233, 147, 200.

### Trampas nuevas
- Un material por cara en un `BoxGeometry` son **6 llamadas de dibujo por caja**. Se
  reordena el índice en 2 grupos (muros `0..24`, azotea `24..36`).
- Una textura que se repite y lleva degradados que cruzan el borde deja una raya en
  cada costura: lo que cruza se pinta también al otro lado (±W).
- `D.start(n)` va de 0 a 9: `D.start(10)` revienta con «reading 'biome'» y NO es un
  fallo del juego.
- El panel del navegador a veces arranca con el lienzo en una esquina: `resize_window`
  1280×720 + `dispatchEvent(new Event('resize'))` antes de la captura.

## 25-dic-2026: terrenos de verdad, FPV al centro y lo que no cuadraba (v0.51)

Pedido de Joan: *«que se vea como un simulador real de drones […] que muestres
terrenos como jungla y ciudad y montañas y analices los errores y lo que no
cuadra […] tanto para drones como para vehículos terrestres, pero el enfoque son
los FPV»*.

**El juego ya no es un solo archivo.** `drones.html` importa `terrenos.js` (aire,
suelo, agua, árboles, matas), `mundos.js` (selva, montaña, cañón, desierto,
nieve, mar) y `ciudad.js` (ciudad y ruinas). ⚠ Los tres van en DOS listas y si
falta uno el juego publicado no arranca: la lista blanca de
`.github/workflows/publicar.yml` y `CASCARON` de `sw-drones.js`. Hay un solo
`terrenos.js` en memoria: los tres lo importan con la misma ruta; ponerle `?v=`
a una sola de las importaciones carga dos copias y se rompen el viento y la bruma.

**Lo nuevo que se ve:**
- Pestaña **🛸 Volar** (la primera): ocho terrenos con foto, escoger dron y modo de
  vuelo, volar o manejar sin misión. Dron nuevo `carrera` (FPV de 5", 7:1, sin arma).
- Misiones 11-13, abiertas desde el principio: ciudad, selva y montaña.
- Escuela: lecciones 8 «Eslalon en el bosque» y 9 «Por dentro del edificio».
- Calidad de gráficos (auto / alta / rápida). La resolución se ajusta sola para
  sostener ~55 cuadros por segundo.

**Errores encontrados y corregidos** (cada uno, medido antes y después):

| Qué pasaba | Por qué |
|---|---|
| Los vehículos no tenían sombra y parecían flotar | el `bias` va en fracción de la profundidad de la caja de sombra: 0,0004 eran 1,86 m |
| El vehículo subía acantilados de 87° | la tracción nunca bajaba del 28 %. Ahora sube 37° como mucho, patina y resbala; no vadea más de 90 cm |
| Los blindados enemigos se quedaban empujando una pared | ahora rodean pared, lago y ladera (`rodable`, `e.desvT`) |
| Dos circuitos de la escuela cruzaban la roca del cañón | el trazado sumaba giros sin mirar el terreno. Récords y fantasmas pasan a `@v3` |
| La térmica de noche salía NEGRA y las nubes blancas | era la imagen normal en grises. `luzTermica()` ilumina parejo y enfría el cielo |
| La lluvia parecía nieve y viajaba pegada a la cámara | cuadrados; ahora rayas del largo que ve el obturador, y el dron las atraviesa |
| Llovía bajo cielo azul; en niebla se veían montañas a 3 km | cielo y visibilidad (`vis_m`, en metros) los pone el clima, teñidos por la hora |
| La foto guardada salía recortada y con otros colores | se dibujaba sin pasar por el acabado de cámara |
| «No se pudo iniciar» tapaba un juego que sí cargó | el aviso salía a los 12 s y nadie lo quitaba. Ahora a los 45 y se quita solo |
| La cámara de atrás atravesaba paredes y el cerro | `camaraLibre()` |
| En la misión 10 los tres blindados arrancaban en el fondo del mar, hasta a 73 m | 14 intentos al azar y, si ninguno caía en isla, el sitio salía a ciegas (`enemySpot`). Ahora 18 de 18 en tierra |
| En el mundo real el puesto quedaba colgado de una ladera | el centro del mapa se usaba tal cual. Chicamocha: de cuesta 0,84 a 0,26, corriéndose 63 m |
| La misión 8 se perdía en 43 s sin tocar nada: mataban el blindado vacío y no había aviso | lo veían a 1,2 km. Parado y sin nadie al mando se detecta a un tercio (`alcanceEfectivo`, `player.tTripulado`); los drones enemigos van por el dron; avisa «Atacan tu blindado». Volando a 235 m: 2 minutos con 161-170 de 170 |
| Al manejar el vehículo salían los controles del dron | la tarjeta era una sola. ⚠ `mostrarControles(true)` lo dice quien llama: al desplegar el dron `mode` todavía vale `tank` |

**Física por dron** (medida con `D.volar`): carrera 207 km/h en acro y 103 en Fácil;
ataque 182; reconocimiento 110; carguero 80. Flotan con 25, 39 y 60 % de gas.

**Choques** (cientos de pasadas): edificios 159/160, cables 120/120, placas 168/168,
troncos entre 96 y 100 %, tendido eléctrico 58/60.

**Cómo se prueba sin invadir el PC de Joan:** Edge sin ventana y mudo. En `?dbg`
hay funciones nuevas: `camara`, `libreTierra`, `libreCon(dron,modo)`,
`volar(órdenes,seg)`, y `motor()` entrega `colliders`, `MUNDO`, `terrH`, `water`.
Con `&sombreadores` los errores de sombreador salen en la consola (carga lento).

**Cuadros por segundo en una pantalla como la de Joan** (1440×810 a 2×, con el PC al
100 % por otras sesiones, que es como se pudo medir): ciudad 38-43, selva 71, montaña
27 y, cuando el PC aflojó, 55-67. La resolución baja sola hasta 864×486 y vuelve a
subir. Falta medirlo con el PC libre.

## Trampas que ya costaron tiempo

- **La rama de este repo es `main`, no `master`.** Otros proyectos de Joan usan
  `master`, así que `git push origin master` falla aquí con "src refspec master
  does not match any" — que suena a repositorio roto y solo es el nombre. Usar
  `git push origin HEAD`.
- **Renombrar la carpeta:** Windows la da por ocupada al primer intento
  (`Device or resource busy`) porque OneDrive la tiene. `Rename-Item` de
  PowerShell sí puede, y si no, reintentar unas veces. El renombrado salió
  barato porque `servidor.js` usa `__dirname` y `JUGAR.bat` usa `%~dp0`: rutas
  relativas. Lo único absoluto estaba en los dos `launch.json` (el del proyecto
  y el de PLAZA, que es desde donde se levanta el servidor).

- **Drones es INDEPENDIENTE: no enlaza a nada.** Se sacaron del repositorio
  `plaza.html` (el índice de todos los proyectos de Joan, que se publicó una vez
  por error), `tanques.html` y su LEEME. El enlace "← Plaza" se eliminó del
  juego entero. El despliegue usa **lista blanca**: si un archivo no está en
  `publicar.yml`, no viaja. La copia buena de Tanques vive en
  `Desktop/plaza-miniapps/tanques/` y está publicada aparte, en Vercel.
- **El service worker sirve versiones viejas.** Al probar, subir `VERSION` en
  `sw-drones.js` o Ctrl+F5. Pasó varias veces.
- **Al medir, fijar el tamaño primero:** `DRONES.tamano(1280,720)`. Con la
  ventana oculta `innerWidth` vale 0, el lienzo queda en 0×0 y dibujar no cuesta
  nada — se mide humo. Los FPS medidos así son basura.
- **`requestAnimationFrame` no corre con la ventana oculta.** Por eso existen
  `DRONES.sim()` y `DRONES.fotoPaso()`: para avanzar el juego a mano.
- **Con la ventana oculta los TIEMPOS tampoco valen.** El navegador estrangula la
  GPU en segundo plano: seis medidas seguidas de la MISMA escena dieron entre 2,5
  y 72,9 ms. Para medir rendimiento hay que tener el juego a la vista.
- **Overpass no siempre devuelve lo mismo.** Tres cargas seguidas de la misma
  caja de La Candelaria dieron 2.301, 1.595 y 2.331 tejados. Si comparas dos
  capturas, la ciudad puede no ser la misma: no lo achaques al cambio.
- **Overpass es gratuito y se satura.** Devuelve 0 edificios y no es un fallo del
  código. Reintentar. Además `overpass.osm.ch` contesta 200 con cero elementos
  mientras `overpass-api.de` trae los 2.936 de la misma caja.
- **Todo lo continuo (sonido) va en `sonidoAmbiente()`,** que corre siempre. El
  motor estaba dentro de la rama del tanque y se quedaba congelado a todo volumen
  al pilotar el dron.

## Cómo medir sin jugar

`?dbg` en la URL expone `window.DRONES`.

```javascript
DRONES.tamano(1280,720)   // SIEMPRE primero
DRONES.realInfo()         // edificios, calles, árboles, tejados, nitidez
DRONES.medidas()          // tamaño de cada máquina EN METROS
DRONES.dibujo()           // triángulos y llamadas de dibujo
DRONES.cronometro()       // ms por cuadro
DRONES.audio()            // nivel de sonido REAL (no "no dio error")
DRONES.bucles()           // ganancia de motor, rotores y viento por separado
DRONES.fotoPrueba()       // comprueba la captura sin descargarla
DRONES.rumbo(90)          // apuntar el dron al este (los cerros)
DRONES.aislar({sombras:false})  // apagar partes para ver qué cuesta
DRONES.progreso()         // misiones, marcas, garaje, hora/clima, volumen
DRONES.copia()            // el MISMO texto que descarga "⬇ Guardar copia"
DRONES.restaurar(texto)   // {ok,msg} — prueba restaurar sin abrir el diálogo
DRONES.quemado(1280,720)  // % de píxeles pegados al blanco; el p99 dice más
DRONES.normales()         // normales en cero por malla — tiene que ser 0
DRONES.sombra()           // metrosPorPunto: lo fino que es el borde de sombra
DRONES.foto64(700)        // la imagen en base64, para MIRARLA fuera del navegador
DRONES.aTejado(210,14,7)  // te pone al lado de una casa de teja y te la apunta
DRONES.palanca({yaw:1})   // palanca virtual del dron; palanca(null) = controles reales
DRONES.vuelo()            // yawVel, roll, fov, camRoll, batería
```

⚠ `sim(4)` es UN paso de 4 segundos, no 4 pasos — para pasos de cuadro usa
`simN(n)`. Medir una rampa con `sim(4)` da la rampa ya convergida y parece
que no existe (pasó).

**Para revisar un cambio VISUAL sin poder ver la ventana** (que es lo normal
aquí): la captura de pantalla del navegador falla porque con el panel oculto la
página no compone cuadros — pero `readPixels` sí funciona. `DRONES.foto64(700)`
devuelve la imagen; se descarga con un `<a download>` y se abre desde el disco.
Es lo único que sirve: los números dicen si está roto, no si está feo.

Para probar la copia sin tocar el disco: `DRONES.restaurar(DRONES.copia())`.
Y para comprobar que rechaza basura: `DRONES.restaurar('{"juego":"otra-cosa"}')`
debe devolver `ok:false` **y dejar el progreso intacto**.

## Números de referencia (1280×720, misión 5)

- 0,9–6,7 ms por cuadro según lo que haya en pantalla
- ~1,0–1,8 ms de lógica
- Bogotá centro: 2.855 edificios · 740 calles · ~3.100 árboles · 2.840 trastos
- La Candelaria: 2.314 tejados a dos aguas de 3.564 edificios (65%)
