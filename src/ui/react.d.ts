/** Minimal local typings so the project type-checks without downloading @types/react. */
declare module 'react' {
  export type Node = unknown;
  export function useState<T>(i: T | (() => T)): [T, (v: T | ((p: T) => T)) => void];
  export function useEffect(f: () => void | (() => void), d?: unknown[]): void;
  export function useRef<T>(i: T): { current: T };
  export function useSyncExternalStore<T>(s: (cb: () => void) => () => void, g: () => T): T;
  export class Component<P = {}, S = {}> { constructor(p: P); props: P & { children?: unknown }; state: S; setState(s: Partial<S>): void; render(): unknown }
}
declare module 'react-dom/client' { export function createRoot(el: Element): { render(n: unknown): void } }
declare module 'react/jsx-runtime' {
  export const jsx: unknown; export const jsxs: unknown; export const Fragment: unknown;
  export namespace JSX { type Element = any; interface IntrinsicElements { [k: string]: any } interface IntrinsicAttributes { key?: string | number } interface ElementChildrenAttribute { children: unknown } }
}
declare const __PREVIEW__: boolean;
