import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";

class ResizeObserverMock {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}

globalThis.ResizeObserver = ResizeObserverMock;

// Testing Library desmonta los componentes entre pruebas. Hacerlo de forma
// explícita evita que una prueba deje botones o diálogos para la siguiente.
afterEach(() => cleanup());
