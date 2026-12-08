# Pasos en vivo y conciliación con Health Connect

**Fuentes.** Health Connect da el total consolidado del día (teléfono, reloj y otras apps, ya sin duplicados según la prioridad que elegiste). Mientras **Inicio** o **Pasos** están en pantalla, Evento X escucha además el sensor de pasos del teléfono (`TYPE_STEP_COUNTER` como referencia, `TYPE_STEP_DETECTOR` para reaccionar a cada paso). Pide el permiso «Actividad física» desde la tarjeta «Ver tus pasos en vivo», no al abrir la app. Sin sensor o sin permiso, todo sigue con Health Connect.

**Regla.** Cada tramo en que el sensor escucha guarda su inicio, su fin y los pasos contados. Lo que se muestra es:

```
total = total de Health Connect + Σ max(0, pasos del tramo − pasos que Health Connect tiene dentro del horario de ese tramo)
```

Cada consulta a Health Connect (al abrir, cada minuto mientras mirás, con «Actualizar ahora») corta el tramo abierto: así cada ventana compara el sensor y Health Connect sobre los mismos minutos.

| Caso | Qué pasa |
|---|---|
| Abro con 4.200 y camino 30 | 4.200 + 30 = **4.230** al instante |
| Health Connect suma 12 de esos 30 | 4.212 + (30 − 12) = **4.230** |
| Health Connect suma los 30 | 4.230 + 0 = **4.230** (se estabiliza) |
| El reloj contó esa caminata como 33 | 4.233 + max(0, 30 − 33) = **4.233**, sin doble conteo |
| Llegan pasos demorados de la mañana | solo sube el total de Health Connect |
| Camino otra vez después de esa sincronización | el tramo nuevo se compara solo con sus propios minutos |

**Cuando no se puede saber con certeza**, se cuenta de menos, nunca dos veces: un registro de Health Connect que cruza el borde de un tramo se acredita al tramo tal como Health Connect lo informa para esa ventana; una consulta que falla conserva lo último conocido; si no hay un total de Health Connect de hoy, no se muestra ningún número como «de hoy». No se guardan recorridos ni pasos individuales: solo inicio, fin y cantidad de cada tramo del día.

**Ciclo de vida.** La escucha se detiene al cambiar de pantalla, al salir de la app o al bloquear el teléfono, y vuelve al regresar. Cada tramo empieza en 0, así que un reinicio del teléfono (que pone el contador en 0) no afecta. A medianoche empieza un día vacío.

**Widget.** Al salir de la app recibe el último número con su día y hora («Lun 8 · 18:42»). Con la app cerrada: WorkManager cada 30 minutos (Android admite periódicos desde 15 minutos y `updatePeriodMillis` desde 30) si Health Connect permite la lectura en segundo plano, y una alarma `setAndAllowWhileIdle` 20 s después de medianoche, que puede correr en reposo y no necesita permiso de alarmas exactas. Como Android puede demorarla, el texto siempre dice qué día es el número: nunca se lee el de ayer como de hoy.
