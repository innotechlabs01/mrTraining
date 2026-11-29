# T-043: QA Crashlytics ADB-induced crash hardening — Design Spec

> Feature: evitar que los crashes intencionales de QA (`adb shell am crash` →
> `RemoteServiceException$CrashedByAdbException`) contaminen el reporte de
> estabilidad de Crashlytics, sin suprimir crashes genuinos.
> Estado: diseño únicamente. No se modifica código de app.

---

## 1. Problema

El paquete QA `com.innotechlabssas.mrtraining.qa` tiene Crashlytics habilitado
(`app.config.js` activa el plugin y `crashlyticsEnabled` cuando el paquete
Android QA y el bundle iOS QA coinciden). Cuando QA ejecuta `adb shell am crash`
sobre ese paquete, Android lanza
`RemoteServiceException$CrashedByAdbException` en el proceso de la app y el
crash se reporta a Crashlytics. Ese evento crudo permanece en Crashlytics; no
existe un filtro por excepción soportado por el SDK para descartarlo antes de
enviarlo. No hay guía actual sobre cómo excluirlo del reporte de estabilidad
sin arriesgar silenciar crashes genuinos.

---

## 2. Root cause y confianza

**Root cause:** El SDK `@react-native-firebase/crashlytics` 27.2.0 expone
`checkForUnsentReports`, `deleteUnsentReports`, `sendUnsentReports` y
`setCrashlyticsCollectionEnabled`, pero la app repo **no los llama** y el SDK
no expone un callback `beforeSend` ni filtro por tipo de excepción.
`deleteUnsentReports()` borra **todos** los reportes pendientes (no es
selectivo), y `setCrashlyticsCollectionEnabled()` es estado pegajoso del SDK
(persiste entre reinicios), por lo que activarlo/desactivarlo alrededor de
crashes intencionales de QA arriesga silenciar crashes genuinos si no se
restaura con cuidado.

**Confianza:** Alta. Verificado contra código actual
(`crashlytics.ts`, tests, `app.config.js`). No se encontró `beforeSend`, ni
llamadas a `deleteUnsentReports`/`sendUnsentReports`/`setCrashlyticsCollectionEnabled`,
ni `am crash` en el repositorio.

**Guía rechazada:** Cualquier recomendación de implementar un `beforeSend` para
filtrar `CrashedByAdbException` es **no soportada** por el SDK y se rechaza
explícitamente. Cualquier guía de restauración de estado tipo
`SavedStateHandle`/`onSaveInstanceState` es **inaplicable**: esta es una app
React Native (MMKV, React Query persister, `SessionStateManager`), no Jetpack,
y `CrashedByAdbException` es muerte de proceso intencional de QA, no un defecto
de restauración de estado.

---

## 3. Opciones de exclusión soportadas (verificación de docs oficiales)

El evento crudo permanece en Crashlytics. Las opciones concretas de exclusión,
ordenadas de menor a mayor aislamiento, requieren verificación contra la
documentación oficial de Firebase Crashlytics antes de adoptarse:

| Opción | Qué hace | Requisito | Estado en repo |
|--------|----------|-----------|----------------|
| A. Triaje/mute en consola | Marcar el issue esperado como conocido/silenciado en Firebase Console, si la consola lo soporta para ese tipo de excepción | Acceso a Firebase Console QA; ver si soporta mute por tipo de excepción | No verificado; trabajo operativo externo al repo |
| B. Filtro en export | Excluir el tipo de excepción de dashboards/alertas de estabilidad mediante filtrado en BigQuery o Cloud Logging export de Crashlytics | Export de Crashlytics configurado hacia BigQuery/Cloud Logging | No verificado si export existe |
| C. Aislamiento fuerte | Firebase app/proyecto/applicationId dedicado para automatización de verificación de crashes intencionales | Trabajo externo de Firebase/admin (nuevo proyecto/app); no se puede fabricar en repo | Futuro, fuera de alcance actual |
| D. Toggle/delete a nivel de app | `setCrashlyticsCollectionEnabled()` / `deleteUnsentReports()` alrededor del crash intencional | Rechazado: no selectivo / estado pegajoso; arriesga silenciar crashes genuinos | Rechazado (AC-3, AC-4) |

**Conclusión:** Las opciones A, B y C son operativas/Firebase, no de código de app. La opción D queda rechazada. Este spec no promete exclusión automática en Crashlytics sin un mecanismo soportado verificado.

---

## 4. Estado actual de Crashlytics por entorno

- **Producción:** Crashlytics está **deshabilitado** (`crashlyticsEnabled` solo `true` cuando paquete Android QA **y** bundle iOS QA coinciden). La separación QA/producción ya está satisfecha; no hay bug del bucket de producción.
- **QA:** Crashlytics habilitado; los crashes intencionales de QA llegan al mismo bucket que crashes genuinos de QA.
- **Bucket de verificación de crashes intencionales:** mejora operativa futura (opción C), no un bug actual del bucket de producción.

---

## 5. Roles y orden

| Rol | Por qué participa | Orden / paralelismo |
|-----|------------------|---------------------|
| architect | Escribe este spec, define AC, rechaza guías no soportadas | Primero (este spec) |
| dev-react-native | Aplica cambios de app si/ cuando estén justificados | Después del spec (ninguno justificado hoy) |
| qa | Verifica AC empíricas en emulador/dispositivo Android; ejecuta script/runbook de verificación | Paralelo a dev |
| code-reviewer | Revisa diff: no se agrega complejidad innecesaria, no hay `beforeSend` inventado | Después de dev |
| security-hacker | Confirma que no se suprime crashes genuinos y que no hay secretos en bundle/script | Después de code-reviewer |

**Omisiones justificadas:** No se requiere `dev-backend` ni `dev-database` (sin cambios de API/DB/migraciones). No se requiere `ux-ui-designer` (sin cambio de UI visible). No se requiere trabajo de Firebase/admin en este spec (opción C es futura).

---

## 6. Criterios de aceptación (AC)

Formato Given / When / Then. Cada AC distingue **verificación de código** (estática, en repo) de **verificación de subida a Firebase** (requiere dispositivo/emulador y upload real; nunca se afirma por inspección de fuente).

- [ ] **AC-1 (código):** Given el código actual, When se inspecciona
  `src/infrastructure/monitoring/crashlytics.ts`, Then no existe ningún filtro
  `beforeSend` ni callback por excepción implementado; `initializeCrashlytics()`
  solo se activa en QA (`crashlyticsEnabled === true`).
- [ ] **AC-2 (código):** Given el spec, When se ejecuta
  `npx tsc --noEmit && npm test` en `apps/mobile`, Then todo pasa y **no se
  modificó código de implementación de app**.
- [ ] **AC-3 (código/docs):** Given `deleteUnsentReports()` y
  `setCrashlyticsCollectionEnabled()`, When se considera usarlos para excluir
  crashes de ADB, Then se documenta que `deleteUnsentReports()` borra **todos**
  los reportes pendientes (incluidos genuinos) y que
  `setCrashlyticsCollectionEnabled()` es estado pegajoso; no se implementa
  toggle sin manejo de estado persistente.
- [ ] **AC-4 (código):** Given guías previas de
  `SavedStateHandle`/`onSaveInstanceState`, When se revisa este spec, Then se
  rechazan explícitamente: React Native, no Jetpack; persistencia ya existe vía
  MMKV / React Query / `SessionStateManager`; `CrashedByAdbException` no es un
  defecto de restauración.
- [ ] **AC-5 (subida a Firebase, dispositivo/emulador):** Given un build QA con
  Crashlytics habilitado, When se ejecuta `adb shell am crash` sobre
  `com.innotechlabssas.mrtraining.qa` en un emulador/dispositivo Android real,
  Then el crash llega a Crashlytics (mecanismo preservado, no se suprime a nivel
  de SDK). **Si no hay emulador/disponible, este AC queda bloqueado/limitado; no
  se afirma pass por inspección de fuente.**
- [ ] **AC-6 (operativo/documentado):** Given el script/runbook de verificación
  de QA, When se ejecuta una run intencional de ADB, Then se genera un
  artefacto de evidencia determinista (dispositivo, paquete, commit, resultado)
  y se documenta por separado el paso de exclusión de métrica en Crashlytics
  (opción A/B/C), sin prometer exclusión automática sin mecanismo soportado.
- [ ] **AC-7 (seguridad):** Given el script/runbook, When se inspecciona, Then
  requiere opt-in explícito, se niega a ejecutar sobre paquete de producción,
  no expone credenciales y no deshabilita la colección de Crashlytics de forma
  silenciosa.

---

## 7. Descomposición (subtareas ordenadas)

1. **Verificar superficie del SDK** — Confirmar que los métodos existen en el
   SDK 27.2.0 pero la app no los llama, y que no existe `beforeSend`. (Hecho en
   este spec; basarse en docs oficiales de Android/Firebase y fuente del SDK.)
2. **Escribir este spec** — Documentar root cause, AC, riesgos, alcance, opciones
   de exclusión soportadas, rechazo de guías no soportadas, y decisión de que no
   hay cambio de código de app justificado para filtrado por excepción.
3. **Crear script/runbook de verificación QA** — Archivo nuevo en
   `apps/mobile/scripts/` (ver sección 8). Debe: opt-in explícito; rechazar
   paquete de producción; mostrar dispositivo/paquete/commit; no credenciales;
   artefacto de evidencia determinista; no deshabilitar colección silenciosamente;
   documentar paso de exclusión de métrica por separado.
4. **Verificar documentación de Firebase Crashlytics** — Confirmar si la consola
   soporta mute por tipo de excepción (opción A) y si existe export hacia
   BigQuery/Cloud Logging para filtrado (opción B). Resultado documentado en el
   spec o en notas del runbook.
5. **Revisión de código** — `code-reviewer` confirma que no se agregó complejidad
   innecesaria ni `beforeSend` inventado.
6. **Revisión de seguridad** — `security-hacker` confirma que no se suprime
   crashes genuinos y que el script/runbook no expone secretos ni deshabilita
   colección silenciosamente.
7. **USER GATE** — Resumen + evidencia al usuario; aprobación explícita antes de Done.

---

## 8. Archivos y tests propuestos

**Archivos nuevos:**
- `docs/superpowers/specs/2026-11-29-t043-crashlytics-adb-crash-hardening-design.md` — este spec.
- `apps/mobile/scripts/qa-adb-crash-verification.sh` — script/runbook de verificación QA para crashes intencionales de ADB (requisitos en sección 6, AC-7).

**Archivos con posible cambio (solo docs/script, sin implementación de app):**
- Ningún cambio a `crashlytics.ts` ni a `crashlytics.test.ts`. Los tests existentes ya cubren el alcance de inicialización QA (`crashlyticsEnabled`). No se agrega test que afirme ausencia de `beforeSend` (prueba superficie del SDK, no comportamiento de app; no justificado sin lógica de app nueva).

**Conclusión sobre cambio de código:** No hay cambio de código de app justificado para el filtrado de `CrashedByAdbException`, porque el SDK no soporta `beforeSend` ni filtro por excepción, y `deleteUnsentReports()`/`setCrashlyticsCollectionEnabled()` son instrumentos no selectivos o de estado pegajoso que arriesgan silenciar crashes genuinos. La solución mantenible es documentación + script/runbook de verificación QA + verificación de opciones de exclusión en Firebase, sin tocar la app.

---

## 9. Riesgos y límites de no-tocar

| Riesgo | Impacto | Mitigación |
|--------|---------|------------|
| Silenciar crashes genuinos si `setCrashlyticsCollectionEnabled` se usa sin restaurar estado pegajoso | Alto | No implementar toggle; documentar el riesgo; AC-3 |
| `deleteUnsentReports()` borra reportes genuinos junto con los de ADB | Alto | Documentar que es todo-o-nada; no usarlo selectivamente; AC-3 |
| Prometer exclusión automática en Crashlytics sin mecanismo soportado | Alto | No prometer exclusión; opciones A/B/C requieren verificación externa; AC-6 |
| Implementar `beforeSend` no soportado = código muerto / falsa sensación de control | Medio | Rechazar explícitamente; AC-1 |
| Confundir `CrashedByAdbException` con defecto de restauración de estado | Medio | Rechazar guía Jetpack; AC-4; persistencia actual es MMKV/React Query/SessionStateManager |
| Afirmar pass de AC-5 por inspección de fuente sin dispositivo | Alto | AC-5 marcado bloqueado/limitado si no hay emulador/dispositivo |
| Agregar complejidad de app innecesaria | Medio | Conclusión del spec: ningún cambio de código de app justificado |

---

## 9.1 Security review feedback — loop 1

Security review (`ctx_97f97d8c20bc`) failed with two medium and two low
findings. They must be resolved before the security gate can pass:

1. **Medium — arbitrary-location evidence write** (`qa-adb-crash-verification.sh`):
   a symlink-controlled `--evidence-dir`/`QA_EVIDENCE_DIR` can redirect the
   artifact write outside the intended directory. The fix must canonicalize and
   validate the destination, refuse symlinked paths, create the artifact
   atomically without clobbering, and ensure the serial cannot influence the
   artifact path.
2. **Medium — attacker-controlled ADB executable:** `ADB_BIN` can select an
   arbitrary executable before any safety check. Remove that untrusted override
   or constrain it to a trusted, canonical Android SDK binary with explicit
   ownership/permission validation.
3. **Low — same-second artifact overwrite:** concurrent/repeated runs can
   reuse the same filename. Use an atomic unique create or equivalent
   no-clobber strategy.
4. **Low — evidence permissions:** a default artifact under `/tmp` can expose
   the device serial to other local users. Create the evidence directory and
   artifact with private permissions.

The fix must preserve: dry-run default, explicit `--execute`, QA package
allowlist, production refusal before mutation, real ADB exit status, evidence
content, and truthful reporting. No app source/config/dependency changes.

### Security review feedback — loop 2

Security review (`ctx_6eafbde9f4f1`) failed with one medium finding. `resolve_adb()` selected the first `adb` on `PATH` and accepted `ANDROID_HOME`/`ANDROID_SDK_ROOT` without ownership or permission validation; a fake executable first on `PATH` was executed. **Remediated:** `adb` is now resolved only from trusted canonical SDK locations derived from the real current account (macOS `dscl` / Linux `getent passwd` queried by numeric `id -u`, never from the forgeable `$USER` or `$HOME`) plus fixed system SDK locations. Each candidate is canonicalized and validated (regular executable file, owner is the real current uid or root 0, not group-writable, not other-writable) before execution. `PATH`, `ANDROID_HOME`, `ANDROID_SDK_ROOT`, `HOME`, and `USER` are never trusted or accepted, and no bypass flag or env override exists. If platform-home derivation fails, the script fails safely instead of falling back to `$HOME`. A fake binary in a temp dir or attacker-selected SDK root never executes, and a forged `$USER` cannot redirect resolution to an attacker-owned account/home.

---

## 10. Referencias

- `apps/mobile/app.config.js` — activación QA-scopiada de Crashlytics (`crashlyticsEnabled`).
- `apps/mobile/src/infrastructure/monitoring/crashlytics.ts` — `initializeCrashlytics()` lazy, QA-guardado.
- `apps/mobile/src/infrastructure/monitoring/__tests__/crashlytics.test.ts` — tests existentes (3 suites); cubren inicialización QA.
- `apps/mobile/AGENTS.md` — reglas de mobile, contrato API (Go API única fuente de verdad).
- `apps/rules/MASTER_PROMPT.md` — principios de producto e ingeniería.
- `apps/rules/14-team-workflow.md` — stage machine y roles.
- `apps/rules/mobile-rules/03-mobile-testing.md` — cobertura mínima 90 %, qué no testear.
- `apps/rules/mobile-rules/06-mobile-bug-hunter.md` — prevención de regresiones.
- `docs/qa/QA_TEST_STRATEGY.md`, `QA_TEST_MATRIX.md` — niveles de prueba QA.
- AOSP: `RemoteServiceException.CrashedByAdbException` para `adb shell am crash`; `ActivityThread` lo lanza en el proceso de la app objetivo.
- SDK: `@react-native-firebase/crashlytics` 27.2.0 — `checkForUnsentReports`, `deleteUnsentReports`, `sendUnsentReports`, `setCrashlyticsCollectionEnabled` expuestos; sin `beforeSend` soportado; app no los llama.

---

## Verificación

```
cd apps/mobile && npx tsc --noEmit && npm test
```

Deben pasar: tsc sin errores y todos los tests de Jest. No se espera cambio de código de implementación; solo este spec y el script/runbook de verificación QA (ya creados). AC-5 requiere emulador/dispositivo Android real; si no está disponible, queda marcado como bloqueado/limitado.
