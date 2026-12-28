"use client";
import { useState, useEffect, useRef } from "react";

export function useLocalStorage<T>(key: string, valorInicial: T) {
  const [valor, setValor] = useState<T>(valorInicial);
  const [cargado, setCargado] = useState(false);
  // Último valor guardado: dos cambios seguidos (p. ej. cerrar una pauta y crear otra)
  // deben encadenarse; con el valor del render, el segundo pisaba al primero.
  const ultimo = useRef<T>(valorInicial);

  useEffect(() => {
    try {
      const item = window.localStorage.getItem(key);
      if (item) { const v = JSON.parse(item); ultimo.current = v; setValor(v); }
    } catch {
      // ignorar errores de parse
    }
    setCargado(true);
  }, [key]);

  const guardar = (nuevoValor: T | ((val: T) => T)) => {
    try {
      const valorAGuardar =
        nuevoValor instanceof Function ? nuevoValor(ultimo.current) : nuevoValor;
      ultimo.current = valorAGuardar;
      setValor(valorAGuardar);
      window.localStorage.setItem(key, JSON.stringify(valorAGuardar));
    } catch {
      // ignorar errores de escritura
    }
  };

  return [valor, guardar, cargado] as const;
}
