export {};

declare global {
  namespace jest {
    interface Matchers<R> {
      toMatchFileSnapshot(filepath?: string, options?: any): R;
    }
  }
}
