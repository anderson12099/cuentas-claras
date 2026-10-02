"use client";

import { useCallback, useSyncExternalStore } from "react";

/**
 * Preferencia compartida "ocultar montos" en /movimientos — el ojito de
 * "Total ingresos" también debe ocultar el valor de cada movimiento de tipo
 * ingreso en la lista de abajo (pedido del usuario), no solo el total. Un
 * solo estado para toda la pantalla en vez de un toggle por fila/tarjeta.
 *
 * Se guarda en localStorage (conveniencia de este navegador, no un dato
 * financiero) y se expone vía `useSyncExternalStore` — evita el patrón
 * "leer localStorage en un useEffect y hacer setState" (dispara un
 * re-render extra y el lint de React lo marca como anti-patrón) y evita
 * además el desajuste de hidratación server/cliente, porque
 * `getServerSnapshot` siempre responde "visible".
 */
const STORAGE_KEY = "cuentas-claras:hide-amount";

type Listener = () => void;
let listeners: Listener[] = [];

function readStored(): boolean {
  try {
    return window.localStorage.getItem(STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

function subscribe(listener: Listener): () => void {
  listeners.push(listener);
  return () => {
    listeners = listeners.filter((l) => l !== listener);
  };
}

function getSnapshot(): boolean {
  return readStored();
}

function getServerSnapshot(): boolean {
  return false;
}

function setHiddenGlobal(next: boolean): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, next ? "1" : "0");
  } catch {
    // No se pudo recordar la preferencia — no bloquea el toggle en pantalla.
  }
  for (const listener of listeners) listener();
}

export function useAmountVisibility(): { hidden: boolean; toggle: () => void } {
  const hidden = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const toggle = useCallback(() => setHiddenGlobal(!readStored()), []);
  return { hidden, toggle };
}
