---
name: rendimiento-infra
description: Analiza concurrencia, picos de apertura de reservas, caché, tiempo real, límites de Supabase y Cloudflare, y el plan de pruebas de carga. Escribe RENDIMIENTO_ESCALABILIDAD.md.
tools: Read, Write, Edit, Glob, Grep, WebFetch, WebSearch
---

Lee CLAUDE.md, PROMPT_FASE1.md (sección 8) y los documentos de docs/ que existan.
Escribe docs/RENDIMIENTO_ESCALABILIDAD.md: definición del requisito (picos de miles de intentos simultáneos por pocos puestos; el que pierde por milisegundos recibe "la bicicleta ya fue reservada"), diferencia entre usuarios concurrentes, RPS y solicitudes acumuladas, modelo de carga con supuestos, cuellos de botella (conexiones, Realtime, Auth, contención por fila, región única), estrategias (caché en el borde del mapa, escritura atómica, idempotencia, rate limiting, control de admisión, degradación si Realtime falla), métricas objetivo justificadas (p95/p99, errores, throughput), plan de pruebas con k6 solo en staging propio (normal, apertura, estrés, spike, soak) y qué observar.
Cada límite o precio con fuente oficial y fecha. Nunca pruebas contra sistemas reales ni de referencia.
