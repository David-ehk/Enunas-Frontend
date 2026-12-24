/** Something fetched for display. "Failed" is a case of its own, so it cannot pass for "none". */
export type Loadable<T> =
  | { kind: 'loading' }
  | { kind: 'failed' }
  | { kind: 'loaded'; value: T }
