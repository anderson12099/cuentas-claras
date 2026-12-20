---
name: adr
description: Registrar una decisión de arquitectura del proyecto de gimnasios en docs/DECISIONES_ARQUITECTONICAS.md con formato ADR numerado. Usar cuando se toma, cambia o propone una decisión técnica.
---

# ADR

1. Lee `docs/DECISIONES_ARQUITECTONICAS.md` y toma el siguiente número (ADR-001, ADR-002…).
2. Agrega al final:

```
## ADR-NNN: <título corto>
- Estado: propuesta | aceptada | reemplazada por ADR-MMM
- Fecha: AAAA-MM-DD
- Contexto: el problema y la evidencia (verificado / hipótesis).
- Decisión: qué se elige.
- Alternativas: cada una con ventajas, desventajas y costo.
- Consecuencias: qué habilita, qué cuesta, riesgos.
- Pendiente de: quién aprueba y qué información falta.
```

3. Nunca reescribas un ADR aceptado: crea uno nuevo y marca el anterior como reemplazado.
4. Solo el responsable (Jhon García) pasa un ADR a "aceptada".
